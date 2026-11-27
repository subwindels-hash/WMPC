import { env } from '../../config/env.js';
import type { GatewayAdapter, InitializeInput, InitializeResult, VerifyContext, VerifyResult } from './types.js';
import { createError } from '../../middleware/errorHandler.js';

// ---- Blockonomics Payment Intents (BTC checkout) ----
// A fiat intent is created server-side, then priced in BTC through the payer
// API. Callbacks are GET requests and are not signed, so a random callback
// secret is checked before the intent is read back from the authenticated API.

const BASE = 'https://www.blockonomics.co/api';

function record(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
}

/** Parse callback query parameters from the URL supplied by the GET route. */
export function blockonomicsCallbackRef(callbackUrl: string): { secret: string | null; ref: string | null; id: string | null } {
  const params = new URLSearchParams(callbackUrl.includes('?') ? callbackUrl.slice(callbackUrl.indexOf('?') + 1) : callbackUrl);
  return { secret: params.get('secret'), ref: params.get('ref'), id: params.get('id') };
}

async function providerJson(response: Response, operation: string): Promise<Record<string, any>> {
  let payload: Record<string, any>;
  try { payload = record(await response.json()); } catch { payload = {}; }
  if (!response.ok) {
    throw createError(502, 'GATEWAY_ERROR', payload.message ?? payload.error?.message ?? `Blockonomics ${operation} failed (HTTP ${response.status})`);
  }
  return payload;
}

async function getIntent(intentId: string): Promise<Record<string, any>> {
  if (!/^pi_[A-Za-z0-9_-]{8,100}$/.test(intentId)) throw createError(400, 'INVALID_WEBHOOK', 'Invalid Blockonomics payment intent ID');
  const response = await fetch(`${BASE}/v2/payment_intents/${encodeURIComponent(intentId)}`, {
    headers: { Authorization: `Bearer ${env.BLOCKONOMICS_API_KEY}` },
  });
  const payload = await providerJson(response, 'payment intent lookup');
  const intent = record(payload.data ?? payload);
  if (intent.id !== intentId) throw createError(502, 'GATEWAY_ERROR', 'Blockonomics returned a different payment intent');
  return intent;
}

function normalizeIntent(intent: Record<string, any>, expectedReference?: string): VerifyResult {
  const reference = typeof intent.extra_data === 'string' ? intent.extra_data : undefined;
  if (!reference || (expectedReference && reference !== expectedReference)) return { status: 'PENDING' };
  const payments: Array<Record<string, any>> = Array.isArray(intent.payments) ? intent.payments : [];
  const confirmed = payments.filter((payment) => payment.status === 'confirmed');
  const latest = confirmed.sort((a, b) => Number(b.paid_timestamp ?? 0) - Number(a.paid_timestamp ?? 0))[0];
  const paidAt = Number(latest?.paid_timestamp ?? 0);
  return {
    status: intent.status === 'paid' ? 'SUCCESS' : 'PENDING',
    reference,
    providerTransactionId: String(intent.id),
    amount: Number.isFinite(Number(intent.amount)) ? Number(intent.amount) : undefined,
    currency: typeof intent.currency === 'string' ? intent.currency.toUpperCase() : undefined,
    paidAt: paidAt > 0 ? new Date(paidAt * 1000).toISOString() : undefined,
    paidAtSource: paidAt > 0 ? 'provider_capture' : 'verification_timestamp',
    raw: intent,
  };
}

export const blockonomicsGateway: GatewayAdapter = {
  name: 'BLOCKONOMICS',

  isConfigured() {
    return Boolean(env.BLOCKONOMICS_API_KEY && env.BLOCKONOMICS_CALLBACK_SECRET);
  },

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Blockonomics API key and callback secret (at least 32 characters) are required');

    const callbackPath = typeof input.metadata?.callbackPath === 'string'
      ? input.metadata.callbackPath
      : '/api/v1/payments/webhook/blockonomics';
    if (!/^\/api\/v1\/[A-Za-z0-9/_-]+$/.test(callbackPath)) {
      throw createError(400, 'INVALID_CALLBACK_PATH', 'Blockonomics callback path must be an internal /api/v1 path');
    }

    // `match_callback` selects the configured Blockonomics store whose callback
    // URL contains this path. That store must use the same callback secret.
    const intentRes = await fetch(`${BASE}/v2/payment_intents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.BLOCKONOMICS_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: input.amount.toFixed(2),
        currency: input.currency.toUpperCase(),
        extra_data: input.reference,
        match_callback: callbackPath,
      }),
    });
    const intentPayload = await providerJson(intentRes, 'payment intent creation');
    const intent = record(intentPayload.data ?? intentPayload);
    const intentId = typeof intent.id === 'string' ? intent.id : '';
    if (!/^pi_[A-Za-z0-9_-]{8,100}$/.test(intentId)) throw createError(502, 'GATEWAY_ERROR', 'Blockonomics did not return a payment intent ID');

    // BTC amounts from the payer API are in satoshis. No local exchange-rate
    // arithmetic is used, so the quoted amount is tied to the fiat intent.
    const quoteRes = await fetch(`${BASE}/v2/pay/${encodeURIComponent(intentId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crypto: 'BTC' }),
    });
    const quotePayload = await providerJson(quoteRes, 'BTC quote creation');
    const quote = record(quotePayload.data ?? quotePayload);
    const address = typeof quote.address === 'string' ? quote.address : '';
    const satoshis = Number(quote.crypto_amount);
    if (!address || !Number.isFinite(satoshis) || satoshis <= 0) throw createError(502, 'GATEWAY_ERROR', 'Blockonomics returned an invalid BTC payment quote');
    const btcAmount = (satoshis / 1e8).toFixed(8);
    const authorizationUrl = new URL('/checkout/blockonomics', env.FRONTEND_URL);
    authorizationUrl.searchParams.set('intentId', intentId);

    return {
      gateway: 'BLOCKONOMICS',
      reference: input.reference,
      authorizationUrl: authorizationUrl.toString(),
      providerTransactionId: intentId,
      amount: input.amount,
      currency: input.currency,
      raw: { intentId, address, crypto: 'BTC', cryptoAmount: btcAmount, satoshis, expiresTimestamp: quote.expires_timestamp },
    };
  },

  async verify(reference: string, context?: VerifyContext): Promise<VerifyResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Blockonomics is not configured');
    if (!context?.providerTransactionId) return { status: 'PENDING', reference };
    const intent = await getIntent(context.providerTransactionId);
    return normalizeIntent(intent, reference);
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Blockonomics is not configured');
    const { secret, id } = blockonomicsCallbackRef(headers['x-callback-url'] ?? '');
    if (!secret) throw createError(400, 'INVALID_WEBHOOK', 'Missing callback secret');
    if (!id) throw createError(400, 'INVALID_WEBHOOK', 'Missing Blockonomics intent ID');
    if (secret !== env.BLOCKONOMICS_CALLBACK_SECRET) throw createError(401, 'INVALID_SIGNATURE', 'Blockonomics callback secret is invalid');

    // Callback status, amount and reference are not trusted. Fetch canonical
    // intent data and use its private extra_data field as our WMPC reference.
    let callback: Record<string, unknown> = {};
    try { callback = record(rawBody ? JSON.parse(rawBody) : {}); } catch { /* GET query payload may be empty on legacy callers. */ }
    const intent = await getIntent(id);
    const result = normalizeIntent(intent);
    return { ...result, raw: { callback, verification: intent } };
  },
};
