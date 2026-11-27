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

/** PayPal webhook signature headers presence check — pure (Session 30 DB2). */
export function paypalWebhookSignatureHeaders(headers: Record<string, string | undefined>): { ok: boolean; missing: string[] } {
  const required = ['paypal-transmission-id', 'paypal-transmission-time', 'paypal-transmission-sig', 'paypal-cert-url', 'paypal-auth-algo'] as const;
  const missing = required.filter((h) => !headers[h]);
  return { ok: missing.length === 0, missing };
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
          custom_id: input.reference,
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
    return {
      gateway: 'PAYPAL',
      reference: input.reference,
      authorizationUrl: approveLink?.href,
      providerTransactionId: json.id,
      amount: input.amount,
      currency: input.currency,
      raw: json,
    };
  },

  async verify(reference: string, context?: { providerTransactionId?: string }): Promise<VerifyResult> {
    const token = await getAccessToken();
    const headers = { Authorization: `Bearer ${token}` } as const;
    let order: any;
    if (context?.providerTransactionId) {
      // Preferred: we stored the PayPal order id at initialize.
      const res = await fetch(`${getBase()}/v2/checkout/orders/${encodeURIComponent(context.providerTransactionId)}`, { headers });
      const json = await res.json() as any;
      if (!res.ok) throw createError(502, 'GATEWAY_ERROR', json.message || `PayPal order lookup failed (HTTP ${res.status})`);
      order = json;
    } else {
      // Fallback: list recent orders and match by the reference_id we set at
      // initialize. Only an order whose purchase_unit reference_id equals the
      // requested reference is accepted (a different order is NOT a match).
      const res = await fetch(`${getBase()}/v2/checkout/orders`, { headers });
      const json = await res.json() as any;
      if (!res.ok) throw createError(502, 'GATEWAY_ERROR', json.message || `PayPal order search failed (HTTP ${res.status})`);
      const orders: any[] = Array.isArray(json.orders) ? json.orders : [];
      order = orders.find((o) => o?.purchase_units?.[0]?.reference_id === reference);
    }
    if (!order) return { status: 'PENDING' };

    const pu = order.purchase_units?.[0];
    const orderReference = pu?.reference_id;
    if (orderReference !== reference) {
      // A search hit for a different reference is not a payment for this invoice.
      return { status: 'PENDING' };
    }
    const captures: any[] = pu?.payments?.captures ?? [];
    const completed = captures.filter((c) => c.status === 'COMPLETED');
    // Order COMPLETED alone is not a verified capture: at least one COMPLETED
    // capture (and no outstanding authorization) must be present.
    const isFinal = order.status === 'COMPLETED' && completed.length > 0 && completed.length === captures.length;
    const status = isFinal ? 'SUCCESS' : order.status === 'APPROVED' ? 'PENDING' : 'FAILED';
    const capture = completed[0] ?? captures[0];
    const captureAmount = capture?.amount?.value ?? pu?.amount?.value;
    return {
      status,
      reference: orderReference,
      providerTransactionId: order.id,
      amount: captureAmount != null ? Number(captureAmount) : undefined,
      currency: capture?.amount?.currency_code ?? pu?.amount?.currency_code,
      paidAt: capture?.update_time ?? capture?.create_time,
      paidAtSource: capture?.update_time ? 'provider_capture' : 'verification_timestamp',
      raw: order,
    };
  },

  async verifyWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<VerifyResult | null> {
    // Session 30 Deep Batch 2 — real signature verification via PayPal's
    // /v1/notifications/verify-webhook-signature endpoint. Unsigned or
    // unconfigured webhooks are rejected 503/400/401 (S32.1 security decision:
    // unsigned provider webhooks are never accepted — sandbox finalizes via
    // authenticated /confirm, never via unsigned webhooks).
    if (!this.isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'PayPal is not configured');
    if (!env.PAYPAL_WEBHOOK_ID) {
      throw createError(503, 'GATEWAY_NOT_CONFIGURED', 'PAYPAL_WEBHOOK_ID is not set — unsigned PayPal webhooks are never accepted');
    }
    const { ok: sigHeadersOk, missing } = paypalWebhookSignatureHeaders(headers);
    if (!sigHeadersOk) {
      throw createError(400, 'INVALID_WEBHOOK', `Missing PayPal signature headers (${missing.join(', ')})`);
    }
    const transmissionId = headers['paypal-transmission-id'];
    const transmissionTime = headers['paypal-transmission-time'];
    const transmissionSig = headers['paypal-transmission-sig'];
    const certUrl = headers['paypal-cert-url'];
    const authAlgo = headers['paypal-auth-algo'];
    let event: any;
    try {
      event = JSON.parse(rawBody);
    } catch {
      throw createError(400, 'INVALID_WEBHOOK', 'Malformed PayPal webhook payload');
    }
    if (!event?.event_type || !event?.resource) {
      throw createError(400, 'INVALID_WEBHOOK', 'Malformed PayPal webhook payload');
    }
    const token = await getAccessToken();
    const verifyRes = await fetch(`${getBase()}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        auth_algo: authAlgo,
        cert_url: certUrl,
        transmission_id: transmissionId,
        transmission_sig: transmissionSig,
        transmission_time: transmissionTime,
        webhook_id: env.PAYPAL_WEBHOOK_ID,
        webhook_event: event,
      }),
    });
    const verifyJson = await verifyRes.json() as any;
    if (!verifyRes.ok) throw createError(502, 'GATEWAY_ERROR', verifyJson.message || 'PayPal webhook verification failed');
    if (verifyJson.verification_status !== 'SUCCESS') {
      throw createError(401, 'INVALID_SIGNATURE', `PayPal webhook signature verification ${verifyJson.verification_status ?? 'failed'}`);
    }
    const resource = event.resource;
    // `custom_id` is set on the purchase_unit at initialize, so capture events
    // carry our reference even though the capture object has no reference_id.
    const reference = resource.custom_id || resource.reference_id;
    const providerTransactionId = resource.id != null ? String(resource.id) : undefined;
    if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
      if (reference) {
        return {
          status: 'SUCCESS',
          reference,
          providerTransactionId: providerTransactionId ?? resource.id,
          amount: resource.amount?.value ? Number(resource.amount.value) : undefined,
          currency: resource.amount?.currency_code,
          paidAt: resource.update_time || event.create_time,
          paidAtSource: resource.update_time ? 'provider_capture' : 'verification_timestamp',
          raw: event,
        };
      }
    }
    if (event.event_type === 'CHECKOUT.ORDER.APPROVED') {
      // Authorized is NOT captured — a successful-only contract must never
      // authorise fulfilment on approval. Report PENDING and wait for the
      // PAYMENT.CAPTURE.COMPLETED event (or an authenticated /confirm).
      if (reference) {
        return {
          status: 'PENDING',
          reference,
          providerTransactionId,
          amount: resource.amount?.value ? Number(resource.amount.value) : undefined,
          currency: resource.amount?.currency_code,
          paidAt: resource.update_time || event.create_time,
          paidAtSource: 'provider_update',
          raw: event,
        };
      }
    }
    return null;
  },
};
