// ============================================================
// WMPC Delivery Service — MANUAL provider adapter
//
// The authorized manual workflow. Used for a courier/partner WMPC has a
// commercial arrangement with but no API access (or no API for a given
// function). It performs NO network calls and claims NO capability it does
// not have:
//
//   * quotations / shipment creation / labels / pickup scheduling / cancel /
//     tracking / webhooks  → all unsupported
//   * the operator records the waybill number and status updates by hand,
//     through the admin/vendor API, and every manual event is audited with
//     the actor's id.
//
// This is the honest default: a provider row with the `manual` adapter is
// fully usable for real shipments and cannot pretend to have API coverage.
// ============================================================

import type {
  AdapterCapabilities,
  AdapterContext,
  CancelResult,
  CreateShipmentRequest,
  CreateShipmentResult,
  DeliveryProviderAdapter,
  LabelResult,
  PickupRequest,
  PickupResult,
  QuoteRequest,
  QuoteResult,
  ServiceabilityRequest,
  ServiceabilityResult,
  TrackingResult,
  WebhookVerification,
} from './types.js';

export const MANUAL_ADAPTER_KEY = 'manual';

const UNSUPPORTED_CAPABILITIES: AdapterCapabilities = {
  serviceability: false,
  quotation: false,
  shipment_create: false,
  pickup_request: false,
  label: false,
  tracking: false,
  cancel: false,
  webhook: false,
  cod: true, // COD collection is arranged manually at handover, evidenced by the operator
};

export const manualAdapter: DeliveryProviderAdapter = {
  key: MANUAL_ADAPTER_KEY,

  capabilities(): AdapterCapabilities {
    return { ...UNSUPPORTED_CAPABILITIES };
  },

  async checkServiceability(_req: ServiceabilityRequest, _ctx: AdapterContext): Promise<ServiceabilityResult> {
    return {
      ok: false,
      serviceable: false,
      reason: 'manual_provider_has_no_api — serviceability is confirmed by the operator, not by an API call',
    };
  },

  async quote(_req: QuoteRequest, _ctx: AdapterContext): Promise<QuoteResult> {
    // A manual provider has no quotation API. WMPC prices manual routes from
    // its own configured pricing rules (label: configured rate), never from a
    // pretended provider quote.
    return {
      ok: false,
      amount: 0,
      providerAmount: 0,
      currency: 'NGN',
      reason: 'manual_provider_has_no_quotation_api',
    };
  },

  async createShipment(_req: CreateShipmentRequest, _ctx: AdapterContext): Promise<CreateShipmentResult> {
    return { ok: false, reason: 'manual_provider_has_no_shipment_api — record the waybill through the manual waybill endpoint' };
  },

  async schedulePickup(_req: PickupRequest, _ctx: AdapterContext): Promise<PickupResult> {
    return { ok: false, reason: 'manual_provider_has_no_pickup_api — schedule the pickup with the partner and record it' };
  },

  async getLabel(_trackingRef: string, _ctx: AdapterContext): Promise<LabelResult> {
    return { ok: false, reason: 'manual_provider_has_no_label_api' };
  },

  async track(_trackingRef: string, _ctx: AdapterContext): Promise<TrackingResult> {
    return { ok: false, reason: 'manual_provider_has_no_tracking_api — status is entered by an authorized operator' };
  },

  async cancel(_trackingRef: string, _reason: string, _ctx: AdapterContext): Promise<CancelResult> {
    return { ok: false, reason: 'manual_provider_has_no_cancel_api' };
  },

  verifyWebhook(_input: { rawBody: string; headers: Record<string, string | undefined> }, _ctx: AdapterContext): WebhookVerification {
    return { valid: false, reason: 'manual_provider_has_no_webhook' };
  },
};
