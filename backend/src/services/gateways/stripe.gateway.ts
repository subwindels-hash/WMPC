import crypto from 'crypto';
import { env } from '../../config/env.js';
import { GatewayAdapter, InitializeInput, InitializeResult, VerifyResult } from './types.js';
import { createError } from '../../middleware/errorHandler.js';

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
      automatic_payment_methods: JSON.stringify({ enabled: true, allow_redirects: 'always' }),
      'automatic_payment_methods[enabled]': 'true',
    });
    const res = await fetch(`${BASE}/payment_intents`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    const json = await res.json() as any;
    if (!res.ok) {
      throw createError(502, 'GATEWAY_ERROR', json.error?.message || 'Stripe initialization failed');
    }
    return {
      reference: input.reference,
      authorizationUrl: json.next_action?.redirect_to_url?.url,
      raw: json,
    };
  },

  async verify(reference: string): Promise<VerifyResult> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Stripe is not configured');
    // Look up the intent via metadata reference (list + filter)
    const res = await fetch(`${BASE}/payment_intents?limit=100`, {
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
    });
    const json = await res.json() as any;
    const intent = (json.data ?? []).find((p: any) => p.metadata?.reference === reference);
    if (!intent) return { status: 'PENDING' };
    return {
      status: intent.status === 'succeeded' ? 'SUCCESS' : intent.status === 'requires_payment_method' ? 'FAILED' : 'PENDING',
      amount: intent.amount ? intent.amount / 100 : undefined,
      currency: intent.currency?.toUpperCase(),
      raw: intent,
    };
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'Stripe is not configured');
    const signature = headers['stripe-signature'];
    if (!signature) throw createError(400, 'INVALID_WEBHOOK', 'Missing Stripe signature');
    if (!env.STRIPE_WEBHOOK_SECRET) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'STRIPE_WEBHOOK_SECRET is not set');

    // Verify HMAC (scheme: t=<ts>,v1=<sig>[,v0=...])
    const parts = Object.fromEntries(signature.split(',').map((p) => p.split('=').map((x) => x.trim())));
    const expected = crypto
      .createHmac('sha256', env.STRIPE_WEBHOOK_SECRET)
      .update(`${parts.t}.${rawBody}`)
      .digest('hex');
    if (expected !== parts.v1) throw createError(401, 'INVALID_SIGNATURE', 'Invalid Stripe webhook signature');

    const event = JSON.parse(rawBody) as any;
    if (event.type === 'payment_intent.succeeded' && event.data?.object?.metadata?.reference) {
      return {
        status: 'SUCCESS',
        reference: event.data.object.metadata.reference,
        amount: event.data.object.amount ? event.data.object.amount / 100 : undefined,
        currency: event.data.object.currency?.toUpperCase(),
        raw: event,
      };
    }
    return null;
  },
};
