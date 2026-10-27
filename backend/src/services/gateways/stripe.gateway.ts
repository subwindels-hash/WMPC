import crypto from 'crypto';
import { env } from '../../config/env.js';
import { GatewayAdapter, InitializeInput, InitializeResult, VerifyResult } from './types.js';
import { createError } from '../../middleware/errorHandler.js';
import { providerFetch, timingSafeStringEqual } from './providerHttp.js';

// ---- Stripe ----
// PaymentIntents API; webhooks verified with the endpoint secret
// (STRIPE_WEBHOOK_SECRET) using the t=<ts>,v1=<sig> scheme.

const BASE = 'https://api.stripe.com/v1';

export const stripeGateway: GatewayAdapter = {
  name: 'STRIPE',

  isConfigured() {
    return Boolean(env.STRIPE_SECRET_KEY);
  },

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Stripe is not configured');
    const body = new URLSearchParams({
      amount: String(Math.round(input.amount * 100)),
      currency: input.currency.toLowerCase(),
      'metadata[reference]': input.reference,
      'metadata[email]': input.email,
      'automatic_payment_methods[enabled]': 'true',
      'automatic_payment_methods[allow_redirects]': 'always',
    });
    const res = await providerFetch(`${BASE}/payment_intents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': input.reference,
      },
      body,
    }, { provider: 'Stripe', operation: 'initialize', retryable: true });
    const json = await res.json() as any;
    if (!res.ok) {
      throw createError(502, 'GATEWAY_ERROR', json.error?.message || 'Stripe initialization failed');
    }
    return {
      gateway: 'STRIPE',
      reference: input.reference,
      authorizationUrl: json.next_action?.redirect_to_url?.url,
      providerTransactionId: json.id,
      amount: input.amount,
      currency: input.currency,
      raw: json,
    };
  },

  async verify(reference: string): Promise<VerifyResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Stripe is not configured');
    // Provider-side metadata search avoids false PENDING results once the
    // account has more than 100 recent intents. Escape quotes for the
    // metadata query; the RESULT is then matched against the exact reference
    // (a search hit whose metadata differs is never trusted).
    const safeReference = reference.replace(/'/g, "''");
    const query = new URLSearchParams({ query: `metadata['reference']:'${safeReference}'`, limit: '10' });
    const res = await providerFetch(`${BASE}/payment_intents/search?${query}`, {
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
    }, { provider: 'Stripe', operation: 'verify', retryable: true });
    const json = await res.json() as any;
    if (!res.ok) throw createError(502, 'GATEWAY_ERROR', json.error?.message || 'Stripe verification failed');
    const intents = Array.isArray(json.data) ? json.data : [];
    const intent = intents.find((candidate: any) => candidate?.metadata?.reference === reference);
    if (!intent) return { status: 'PENDING' };

    // Partial capture: the verified amount is what was actually captured.
    const capturedCents = intent.amount_captured != null ? intent.amount_captured : intent.amount;
    const capture = intent.charges?.data?.[0];
    const capturedAt = capture?.captured_at ?? capture?.created;
    return {
      status: intent.status === 'succeeded' ? 'SUCCESS' : intent.status === 'requires_payment_method' ? 'FAILED' : 'PENDING',
      reference: intent.metadata?.reference,
      providerTransactionId: intent.id,
      amount: capturedCents != null ? Number(capturedCents) / 100 : undefined,
      currency: intent.currency?.toUpperCase(),
      paidAt: capturedAt ? new Date(Number(capturedAt) * 1000).toISOString() : undefined,
      paidAtSource: capture?.captured_at ? 'provider_capture' : capture?.created ? 'provider_capture' : 'verification_timestamp',
      raw: intent,
    };
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Stripe is not configured');
    const signature = headers['stripe-signature'];
    if (!signature) throw createError(400, 'INVALID_WEBHOOK', 'Missing Stripe signature');
    if (!env.STRIPE_WEBHOOK_SECRET) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'STRIPE_WEBHOOK_SECRET is not set');

    // Verify every v1 candidate and reject replayed signatures outside the
    // configured timestamp tolerance.
    const fields = signature.split(',').map((part) => part.trim().split('=', 2));
    const timestamp = fields.find(([key]) => key === 't')?.[1];
    const signatures = fields.filter(([key]) => key === 'v1').map(([, value]) => value);
    const timestampSeconds = Number(timestamp);
    if (!timestamp || !Number.isFinite(timestampSeconds)) throw createError(400, 'INVALID_WEBHOOK', 'Malformed Stripe signature');
    if (Math.abs(Date.now() / 1000 - timestampSeconds) > env.WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS) {
      throw createError(401, 'STALE_SIGNATURE', 'Stripe webhook signature timestamp is outside tolerance');
    }
    const expected = crypto
      .createHmac('sha256', env.STRIPE_WEBHOOK_SECRET)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex');
    if (!signatures.some((candidate) => timingSafeStringEqual(candidate, expected))) {
      throw createError(401, 'INVALID_SIGNATURE', 'Invalid Stripe webhook signature');
    }

    const event = JSON.parse(rawBody) as any;
    if (event.type === 'payment_intent.succeeded' && event.data?.object?.metadata?.reference) {
      const intent = event.data.object;
      const capturedCents = intent.amount_captured != null ? intent.amount_captured : intent.amount;
      const capture = intent.charges?.data?.[0];
      const capturedAt = capture?.captured_at ?? capture?.created;
      return {
        status: 'SUCCESS',
        reference: intent.metadata.reference,
        providerTransactionId: intent.id,
        amount: capturedCents != null ? Number(capturedCents) / 100 : undefined,
        currency: intent.currency?.toUpperCase(),
        paidAt: capturedAt ? new Date(Number(capturedAt) * 1000).toISOString() : undefined,
        paidAtSource: capture?.captured_at ? 'provider_capture' : capture?.created ? 'provider_capture' : 'verification_timestamp',
        raw: event,
      };
    }
    return null;
  },
};
