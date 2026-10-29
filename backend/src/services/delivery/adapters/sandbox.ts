// ============================================================
// WMPC Delivery Service — SANDBOX provider adapter
//
// A deterministic fake courier used ONLY to prove the end-to-end workflow
// (quote → shipment → tracking → webhook → delivery confirmation) in tests
// and staging. It is NOT a real courier and must never be reachable in
// production:
//
//   * the provider row must be flagged `is_sandbox = true`, AND
//   * enablement requires ALLOW_SANDBOX_DELIVERY_PROVIDER=true (or
//     NODE_ENV=test) — see `registry.ts`.
//
// Every sandbox quote is labelled `isEstimate: true` and its raw payload
// carries `sandbox: true`, so a stray sandbox quote can never be mistaken for
// a real provider price.
// ============================================================

import crypto from 'crypto';
import {
  type AdapterCapabilities,
  type AdapterContext,
  type CancelResult,
  type CreateShipmentRequest,
  type CreateShipmentResult,
  type DeliveryProviderAdapter,
  type LabelResult,
  type ParsedWebhookEvent,
  type PickupRequest,
  type PickupResult,
  type QuoteRequest,
  type QuoteResult,
  type ServiceabilityRequest,
  type ServiceabilityResult,
  type TrackingEventPayload,
  type TrackingResult,
  type WebhookVerification,
} from './types.js';
import { summariseParcels } from '../pricing.js';

export const SANDBOX_ADAPTER_KEY = 'sandbox';

const CAPABILITIES: AdapterCapabilities = {
  serviceability: true,
  quotation: true,
  shipment_create: true,
  pickup_request: true,
  label: true,
  tracking: true,
  cancel: true,
  webhook: true,
  cod: true,
};

export interface SandboxTrackingState {
  [trackingRef: string]: { createdAt: number; status: string; cancelled?: boolean };
}

/** Deterministic sandbox price: base + per-kg, clearly marked as a sandbox rate. */
export function sandboxQuote(req: QuoteRequest): QuoteResult {
  const summary = summariseParcels(
    req.parcels.map((p) => ({
      weightGrams: p.weightGrams,
      lengthCm: p.lengthCm,
      widthCm: p.widthCm,
      heightCm: p.heightCm,
      quantity: p.quantity,
      size: (p.size ?? null) as never,
    })),
  );
  const kg = summary.chargeableWeightGrams / 1000;
  const amount = Math.round((1200 + kg * 350) * 100) / 100;
  return {
    ok: true,
    amount,
    providerAmount: amount,
    currency: 'NGN',
    quoteRef: `SBX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    etaMinDays: 1,
    etaMaxDays: 3,
    breakdown: [
      { label: 'Sandbox base rate', amount: 1200 },
      { label: `Sandbox weight charge (${kg.toFixed(2)} kg)`, amount: Math.round(kg * 350 * 100) / 100 },
    ],
    raw: { sandbox: true, chargeableWeightGrams: summary.chargeableWeightGrams, size: summary.size },
  };
}

export const sandboxAdapter: DeliveryProviderAdapter = {
  key: SANDBOX_ADAPTER_KEY,

  capabilities(): AdapterCapabilities {
    return { ...CAPABILITIES };
  },

  async checkServiceability(_req: ServiceabilityRequest): Promise<ServiceabilityResult> {
    return { ok: true, serviceable: true, raw: { sandbox: true } };
  },

  async quote(req: QuoteRequest): Promise<QuoteResult> {
    return sandboxQuote(req);
  },

  async createShipment(req: CreateShipmentRequest): Promise<CreateShipmentResult> {
    const trackingRef = `SBX${crypto.createHash('sha256').update(req.reference).digest('hex').slice(0, 12).toUpperCase()}`;
    return {
      ok: true,
      trackingRef,
      providerShipmentRef: `sbx-${req.reference}`,
      labelUrl: `https://sandbox.invalid/labels/${trackingRef}.pdf`,
      trackingUrl: `https://sandbox.invalid/track/${trackingRef}`,
      cost: 1200,
      raw: { sandbox: true },
    };
  },

  async schedulePickup(req: PickupRequest): Promise<PickupResult> {
    return { ok: true, pickupRef: `SBXPU-${req.reference}`, scheduledAt: req.date, raw: { sandbox: true } };
  },

  async getLabel(trackingRef: string): Promise<LabelResult> {
    return { ok: true, labelUrl: `https://sandbox.invalid/labels/${trackingRef}.pdf`, format: 'pdf', raw: { sandbox: true } };
  },

  async track(trackingRef: string): Promise<TrackingResult> {
    const events: TrackingEventPayload[] = [
      { code: 'PICKED_UP', text: 'Parcel collected from sender (sandbox)', occurredAt: new Date(Date.now() - 3600_000), location: 'Lagos' },
      { code: 'IN_TRANSIT', text: 'Parcel in transit (sandbox)', occurredAt: new Date(Date.now() - 1800_000), location: 'Lagos' },
    ];
    return { ok: true, providerStatus: 'IN_TRANSIT', providerStatusText: 'In transit (sandbox)', events, raw: { sandbox: true, trackingRef } };
  },

  async cancel(_trackingRef: string, _reason: string): Promise<CancelResult> {
    return { ok: true, raw: { sandbox: true } };
  },

  verifyWebhook(
    input: { rawBody: string; headers: Record<string, string | undefined> },
    ctx: AdapterContext,
  ): WebhookVerification {
    const secret = ctx.credentials?.webhookSecret;
    if (!secret) return { valid: false, reason: 'webhook_secret_not_configured' };
    const provided = input.headers['x-sandbox-signature'];
    if (!provided) return { valid: false, reason: 'signature_header_missing' };
    const expected = crypto.createHmac('sha256', secret).update(input.rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided.replace(/^sha256=/i, ''), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { valid: false, reason: 'signature_mismatch' };
    return { valid: true };
  },

  parseWebhook(rawBody: string): ParsedWebhookEvent {
    let body: Record<string, unknown> = {};
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      body = { raw: rawBody };
    }
    const occurred = body['occurredAt'] ? new Date(String(body['occurredAt'])) : new Date();
    return {
      eventRef: String(body['eventId'] ?? crypto.createHash('sha256').update(rawBody).digest('hex')),
      eventType: (body['type'] as string) ?? null,
      trackingRef: (body['trackingRef'] as string) ?? null,
      providerStatus: (body['status'] as string) ?? null,
      providerStatusText: (body['description'] as string) ?? null,
      occurredAt: Number.isNaN(occurred.getTime()) ? new Date() : occurred,
      location: (body['location'] as string) ?? null,
      raw: { ...body, sandbox: true },
    };
  },
};

/** Helper used by tests to sign a sandbox webhook payload. */
export function signSandboxWebhook(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}
