import crypto from 'crypto';
import { env } from '../../config/env.js';
import { GatewayAdapter, InitializeInput, InitializeResult, VerifyResult } from './types.js';
import { createError } from '../../middleware/errorHandler.js';
import { providerFetch, timingSafeStringEqual } from './providerHttp.js';

// ---- Flutterwave (pan-African gateway, secondary Nigerian) ----
// v3 API: /payments + reference verification. Webhooks accept the current
// HMAC `flutterwave-signature` and legacy dashboard `verif-hash`, both using a
// dedicated webhook secret hash — never the API secret key.

const BASE = 'https://api.flutterwave.com/v3';

export const flutterwaveGateway: GatewayAdapter = {
  name: 'FLUTTERWAVE',

  isConfigured() {
    return Boolean(env.FLUTTERWAVE_SECRET_KEY);
  },

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Flutterwave is not configured');
    const res = await providerFetch(`${BASE}/payments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.FLUTTERWAVE_SECRET_KEY}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': input.reference,
      },
      body: JSON.stringify({
        tx_ref: input.reference,
        amount: input.amount,
        currency: input.currency,
        redirect_url: `${env.FRONTEND_URL}/checkout?tx_ref=${input.reference}`,
        customer: { email: input.email },
        meta: input.metadata,
      }),
    }, { provider: 'Flutterwave', operation: 'initialize', retryable: true });
    const json = await res.json() as any;
    if (!res.ok || json.status !== 'success') {
      throw createError(502, 'GATEWAY_ERROR', json.message || 'Flutterwave initialization failed');
    }
    return {
      gateway: 'FLUTTERWAVE',
      reference: input.reference,
      authorizationUrl: json.data.link,
      providerTransactionId: json.data.tx_ref != null ? String(json.data.tx_ref) : undefined,
      amount: input.amount,
      currency: input.currency,
      raw: json.data,
    };
  },

  async verify(reference: string): Promise<VerifyResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Flutterwave is not configured');
    const res = await providerFetch(`${BASE}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${env.FLUTTERWAVE_SECRET_KEY}` },
    }, { provider: 'Flutterwave', operation: 'verify', retryable: true });
    const json = await res.json() as any;
    if (!res.ok || json.status !== 'success') {
      throw createError(502, 'GATEWAY_ERROR', json.message || 'Flutterwave verification failed');
    }
    const d = json.data;
    const status = d.status === 'successful' ? 'SUCCESS' : d.status === 'pending' ? 'PENDING' : 'FAILED';
    // Bind the result to the exact transaction (tx_ref) + verified amount/currency.
    // `completed_at` is the captured time — never the order creation/update time.
    return {
      status,
      reference: d.tx_ref,
      providerTransactionId: d.tx_id != null ? String(d.tx_id) : undefined,
      amount: d.amount != null ? Number(d.amount) : undefined,
      currency: d.currency,
      paidAt: d.completed_at ?? d.updated_at ?? new Date().toISOString(),
      paidAtSource: d.completed_at ? 'provider_capture' : d.updated_at ? 'provider_update' : 'verification_timestamp',
      raw: d,
    };
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Flutterwave is not configured');
    const webhookSecret = env.FLUTTERWAVE_WEBHOOK_SECRET_HASH;
    if (!webhookSecret) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'FLUTTERWAVE_WEBHOOK_SECRET_HASH is not set');
    const legacyHash = headers['verif-hash'];
    const hmacSignature = headers['flutterwave-signature'];
    const expectedHmac = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('base64');
    const valid = timingSafeStringEqual(legacyHash, webhookSecret) || timingSafeStringEqual(hmacSignature, expectedHmac);
    if (!valid) throw createError(401, 'INVALID_SIGNATURE', 'Invalid Flutterwave webhook signature');

    const event = JSON.parse(rawBody) as any;
    if (event.event === 'charge.completed' && event.data?.tx_ref) {
      return {
        status: 'SUCCESS',
        reference: event.data.tx_ref,
        providerTransactionId: event.data.tx_id != null ? String(event.data.tx_id) : undefined,
        amount: event.data.amount != null ? Number(event.data.amount) : undefined,
        currency: event.data.currency,
        paidAt: event.data.completed_at ?? event.data.updated_at ?? new Date().toISOString(),
        paidAtSource: event.data.completed_at ? 'provider_capture' : event.data.updated_at ? 'provider_update' : 'verification_timestamp',
        raw: event,
      };
    }
    return null;
  },
};
