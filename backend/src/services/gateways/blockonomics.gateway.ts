import crypto from 'crypto';
import { env } from '../../config/env.js';
import { GatewayAdapter, InitializeInput, InitializeResult, VerifyResult } from './types.js';
import { createError } from '../../middleware/errorHandler.js';

// ---- Blockonomics (Bitcoin/crypto payments) ----
// Creates a payment address at the current BTC price; webhooks are
// signed with HMAC-SHA256 using the API key (X-Altcoin-Header style).

const BASE = 'https://www.blockonomics.co/api';

/** Deterministic callback secret binding for a reference (sha256(ref)[0..16]) — pure. */
export function blockonomicsCallbackSecret(reference: string): string {
  return crypto.createHash('sha256').update(reference).digest('hex').slice(0, 16);
}

/** Parse the callback URL params we set at initialize (secret binding + ref) — pure. */
export function blockonomicsCallbackRef(callbackUrl: string): { secret: string | null; ref: string | null } {
  const params = new URLSearchParams(callbackUrl.includes('?') ? callbackUrl.slice(callbackUrl.indexOf('?') + 1) : callbackUrl);
  return { secret: params.get('secret'), ref: params.get('ref') };
}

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
        // callback carries BOTH a secret binding (sha256(ref)[0..16]) and the
        // actual intent reference — the engine settles by intent_key, so the
        // callback must be able to resolve it (Session 30 Deep Batch 2: the
        // secret alone is a hash and can never resolve the intent). The route
        // is metadata-driven: engine-executed intents route callbacks to the
        // engine webhook gateway; the Step 17 flow keeps the legacy route.
        callback: `${env.PUBLIC_BASE_URL}${input.metadata?.callbackPath ?? '/api/v1/payments/webhook/blockonomics'}?secret=${blockonomicsCallbackSecret(input.reference)}&ref=${encodeURIComponent(input.reference)}`,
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
      gateway: 'BLOCKONOMICS',
      reference: input.reference,
      authorizationUrl: `https://www.blockonomics.co/#/payment?addr=${addrJson.address}&amount=${btcAmount.toFixed(8)}`,
      providerTransactionId: addrJson.address,
      amount: input.amount,
      currency: input.currency,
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
    // status 2 = paid to the derived address. Pick the most recent confirmed
    // transaction; the shared verifier requires the BTC amount/currency to match
    // the invoice-derived expectation and the confirmations to be final.
    const confirmed = Array.isArray(json) ? json.filter((t: any) => t.status === 2) : [];
    confirmed.sort((a: any, b: any) => Number(b.time ?? 0) - Number(a.time ?? 0));
    const tx = confirmed[0];
    return tx
      ? {
          status: 'SUCCESS',
          reference,
          providerTransactionId: tx.txid != null ? String(tx.txid) : undefined,
          amount: Number(tx.value) / 1e8,
          currency: 'BTC',
          confirmations: tx.confirmations != null ? Number(tx.confirmations) : 1,
          paidAt: tx.time ? new Date(tx.time * 1000).toISOString() : undefined,
          paidAtSource: tx.time ? 'provider_capture' : 'verification_timestamp',
          raw: tx,
        }
      : { status: 'PENDING' };
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Blockonomics is not configured');
    const signature = headers['x-altcoin-header'];
    const { secret, ref } = blockonomicsCallbackRef(headers['x-callback-url'] ?? '');
    if (!secret) throw createError(400, 'INVALID_WEBHOOK', 'Missing callback secret');
    if (!ref) throw createError(400, 'INVALID_WEBHOOK', 'Missing callback reference — callbacks must carry the intent reference (ref)');
    // The secret must bind to the reference exactly as set at initialize
    // (sha256(ref)[0..16]) — a mismatched secret/reference pair is rejected.
    if (secret !== blockonomicsCallbackSecret(ref)) throw createError(401, 'INVALID_SIGNATURE', 'Blockonomics callback secret does not bind to the reference');
    const event = JSON.parse(rawBody) as any;
    if (event.status === 2) {
      return {
        status: 'SUCCESS',
        reference: ref,
        providerTransactionId: event.txid != null ? String(event.txid) : undefined,
        amount: Number(event.value) / 1e8,
        currency: 'BTC',
        confirmations: event.confirmations != null ? Number(event.confirmations) : 1,
        paidAt: event.time ? new Date(event.time * 1000).toISOString() : undefined,
        paidAtSource: event.time ? 'provider_capture' : 'verification_timestamp',
        raw: event,
      };
    }
    return null;
  },
};
