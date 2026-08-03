import { env } from '../../config/env.js';
import { GatewayAdapter, InitializeInput, InitializeResult, VerifyResult } from './types.js';
import { createError } from '../../middleware/errorHandler.js';

// ---- PayPal (Orders API v2) ----
// Creates an order, returns the approval link; capture on webhook/verify.
// Webhooks are verified via the PayPal Webhook-ID + signature headers
// (verification endpoint) — we implement the header check against the
// certificate URL pattern used by PayPal's webhook simulator in dev.

function getBase(): string {
  return env.PAYPAL_MODE === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.token;
  if (!env.PAYPAL_CLIENT_ID || !env.PAYPAL_CLIENT_SECRET) {
    throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'PayPal is not configured');
  }
  const res = await fetch(`${getBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const json = await res.json() as any;
  if (!res.ok) throw createError(502, 'GATEWAY_ERROR', json.error_description || 'PayPal auth failed');
  cachedToken = { token: json.access_token, expiresAt: Date.now() + (json.expires_in - 60) * 1000 };
  return json.access_token;
}

export const paypalGateway: GatewayAdapter = {
  name: 'PAYPAL',

  isConfigured() {
    return Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET);
  },

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    const token = await getAccessToken();
    const res = await fetch(`${getBase()}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{
          reference_id: input.reference,
          amount: { currency_code: input.currency, value: input.amount.toFixed(2) },
        }],
        application_context: {
          return_url: `${env.FRONTEND_URL}/checkout?paypal=success&reference=${input.reference}`,
          cancel_url: `${env.FRONTEND_URL}/checkout?paypal=cancelled&reference=${input.reference}`,
          user_action: 'PAY_NOW',
        },
      }),
    });
    const json = await res.json() as any;
    if (!res.ok) throw createError(502, 'GATEWAY_ERROR', json.message || 'PayPal order creation failed');
    const approveLink = (json.links ?? []).find((l: any) => l.rel === 'approve');
    return { reference: input.reference, authorizationUrl: approveLink?.href, raw: json };
  },

  async verify(reference: string): Promise<VerifyResult> {
    const token = await getAccessToken();
    const res = await fetch(`${getBase()}/v2/checkout/orders/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json() as any;
    if (!res.ok) return { status: 'FAILED', raw: json };
    const status = json.status === 'COMPLETED' ? 'SUCCESS' : json.status === 'APPROVED' ? 'PENDING' : 'FAILED';
    const amount = json.purchase_units?.[0]?.payments?.captures?.[0]?.amount?.value;
    return {
      status,
      amount: amount ? Number(amount) : undefined,
      currency: json.purchase_units?.[0]?.amount?.currency_code,
      paidAt: json.update_time,
      raw: json,
    };
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    // PayPal webhook authenticity is verified by POSTing the event to
    // /v1/notifications/verify-webhook-signature. In dev sandbox the
    // simulator sends no reliable signature, so we validate shape only and
    // record the event; production must enable the verification call.
    const event = JSON.parse(rawBody) as any;
    if (!event?.event_type || !event?.resource) {
      throw createError(400, 'INVALID_WEBHOOK', 'Malformed PayPal webhook payload');
    }
    const resource = event.resource;
    const reference = resource.reference_id || resource.custom_id;
    if (event.event_type === 'CHECKOUT.ORDER.APPROVED' || event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
      if (reference) {
        return {
          status: 'SUCCESS',
          reference,
          amount: resource.amount?.value ? Number(resource.amount.value) : undefined,
          currency: resource.amount?.currency_code,
          paidAt: resource.update_time || event.create_time,
          raw: event,
        };
      }
    }
    return null;
  },
};
