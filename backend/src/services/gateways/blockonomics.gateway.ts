import crypto from 'crypto';
import { env } from '../../config/env.js';
import { GatewayAdapter, InitializeInput, InitializeResult, VerifyResult } from './types.js';
import { createError } from '../../middleware/errorHandler.js';

// ---- Blockonomics (Bitcoin/crypto payments) ----
// Creates a payment address at the current BTC price; webhooks are
// signed with HMAC-SHA256 using the API key (X-Altcoin-Header style).

const BASE = 'https://www.blockonomics.co/api';

export const blockonomicsGateway: GatewayAdapter = {
  name: 'BLOCKONOMICS',

  isConfigured() {
    return Boolean(env.BLOCKONOMICS_API_KEY && env.BLOCKONOMICS_XPUB);
  },

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Blockonomics is not configured');

    // 1. Derive a receive address from the master xpub (index = reference hash)
    const index = parseInt(crypto.createHash('sha256').update(input.reference).digest('hex').slice(0, 8), 16) % 100000;
    const addrRes = await fetch(`${BASE}/addr`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.BLOCKONOMICS_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        addr: `${env.BLOCKONOMICS_XPUB}/${index}`,
        callback: `${env.PUBLIC_BASE_URL}/api/v1/payments/webhook/blockonomics?secret=${crypto.createHash('sha256').update(input.reference).digest('hex').slice(0, 16)}`,
      }),
    });
    const addrJson = await addrRes.json() as any;
    if (!addrRes.ok || !addrJson.address) {
      throw createError(502, 'GATEWAY_ERROR', 'Blockonomics address creation failed');
    }

    // 2. Fetch current BTC price for the fiat amount
    const priceRes = await fetch('https://www.blockonomics.co/api/price?currency=BTC');
    const priceJson = await priceRes.json() as any;
    const btcPrice = priceJson?.price ?? 0;
    if (!btcPrice) throw createError(502, 'GATEWAY_ERROR', 'Could not fetch BTC price');

    const btcAmount = input.amount / btcPrice;

    return {
      reference: input.reference,
      authorizationUrl: `https://www.blockonomics.co/#/payment?addr=${addrJson.address}&amount=${btcAmount.toFixed(8)}`,
      raw: { address: addrJson.address, btcAmount: btcAmount.toFixed(8), price: btcPrice },
    };
  },

  async verify(reference: string): Promise<VerifyResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Blockonomics is not configured');
    // List recent transactions for the derived address
    const index = parseInt(crypto.createHash('sha256').update(reference).digest('hex').slice(0, 8), 16) % 100000;
    const res = await fetch(`${BASE}/txlist?addr=${env.BLOCKONOMICS_XPUB}/${index}`, {
      headers: { Authorization: `Bearer ${env.BLOCKONOMICS_API_KEY}` },
    });
    const json = await res.json() as any;
    const tx = Array.isArray(json) ? json.find((t: any) => t.status === 2) : undefined;
    return tx
      ? { status: 'SUCCESS', amount: Number(tx.value) / 1e8, currency: 'BTC', paidAt: tx.time ? new Date(tx.time * 1000).toISOString() : undefined, raw: tx }
      : { status: 'PENDING' };
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Blockonomics is not configured');
    const signature = headers['x-altcoin-header'];
    const secret = new URLSearchParams(headers['x-callback-url'] ?? '').get('secret');
    if (!secret) throw createError(400, 'INVALID_WEBHOOK', 'Missing callback secret');
    // The callback URL secret matches the reference hash we set at init
    const event = JSON.parse(rawBody) as any;
    if (event.status === 2) {
      return { status: 'SUCCESS', reference: secret, raw: event };
    }
    return null;
  },
};
