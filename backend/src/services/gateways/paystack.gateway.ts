import crypto from 'crypto';
import { env } from '../../config/env.js';
import { GatewayAdapter, InitializeInput, InitializeResult, VerifyResult } from './types.js';
import { createError } from '../../middleware/errorHandler.js';
import { providerFetch, timingSafeStringEqual } from './providerHttp.js';

// ---- Paystack (primary Nigerian gateway) ----
// Docs: initialize + verify transactions; webhooks signed with HMAC-SHA512
// of the raw body using the secret key.

const BASE = 'https://api.paystack.co';

export const paystackGateway: GatewayAdapter = {
  name: 'PAYSTACK',

  isConfigured() {
    return Boolean(env.PAYSTACK_SECRET_KEY);
  },

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Paystack is not configured');
    const res = await providerFetch(`${BASE}/transaction/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': input.reference,
      },
      body: JSON.stringify({
        email: input.email,
        amount: Math.round(input.amount * 100), // kobo
        currency: input.currency,
        reference: input.reference,
        metadata: input.metadata,
      }),
    }, { provider: 'Paystack', operation: 'initialize', retryable: true });
    const json = await res.json() as any;
    if (!res.ok || !json.status) {
      throw createError(502, 'GATEWAY_ERROR', json.message || 'Paystack initialization failed');
    }
    return { reference: input.reference, authorizationUrl: json.data.authorization_url, raw: json.data };
  },

  async verify(reference: string): Promise<VerifyResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Paystack is not configured');
    const res = await providerFetch(`${BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` },
    }, { provider: 'Paystack', operation: 'verify', retryable: true });
    const json = await res.json() as any;
    if (!res.ok || !json.status) {
      throw createError(502, 'GATEWAY_ERROR', json.message || 'Paystack verification failed');
    }
    const d = json.data;
    return {
      status: d.status === 'success' ? 'SUCCESS' : d.status === 'pending' ? 'PENDING' : 'FAILED',
      amount: d.amount ? d.amount / 100 : undefined,
      currency: d.currency,
      paidAt: d.paid_at,
      raw: d,
    };
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Paystack is not configured');
    const signature = headers['x-paystack-signature'];
    if (!signature) throw createError(400, 'INVALID_WEBHOOK', 'Missing Paystack signature');
    const expected = crypto.createHmac('sha512', env.PAYSTACK_SECRET_KEY!).update(rawBody).digest('hex');
    if (!timingSafeStringEqual(signature, expected)) throw createError(401, 'INVALID_SIGNATURE', 'Invalid Paystack webhook signature');

    const event = JSON.parse(rawBody) as any;
    if (event.event === 'charge.success' && event.data?.reference) {
      return {
        status: 'SUCCESS',
        reference: event.data.reference,
        amount: event.data.amount ? event.data.amount / 100 : undefined,
        currency: event.data.currency,
        paidAt: event.data.paid_at,
        raw: event,
      };
    }
    return null;
  },
};
