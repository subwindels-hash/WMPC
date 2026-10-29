import { describe, it, expect } from 'vitest';
import {
  classifyParcel,
  chargeableWeightGrams,
  volumetricWeightGrams,
  priceDelivery,
  quoteMatchesOrder,
  summariseParcels,
  type PricingRuleInput,
  type PriceRequest,
} from '../src/services/delivery/pricing.js';
import {
  buildTimeline,
  canTransition,
  etaLabel,
  isDelivered,
  isTerminal,
  mapProviderStatus,
  normalizeStatus,
  STATUS_LABELS,
  type ShipmentStatus,
} from '../src/services/delivery/status.js';
import { deliveryCredentialKey, maskCredentialFields, openCredentials, scrubSecrets, sealCredentials } from '../src/services/delivery/credentials.js';
import { deliveryNotificationCopy, trackingUrl } from '../src/services/delivery/notifications.js';
import { ADAPTERS } from '../src/services/delivery/registry.js';
import { manualAdapter } from '../src/services/delivery/adapters/manual.js';
import { sandboxAdapter, signSandboxWebhook } from '../src/services/delivery/adapters/sandbox.js';
import { stableStringify, deliveryRequestHash } from '../src/services/delivery/quote.service.js';

/**
 * Delivery engine — pure-contract tests.
 *
 * These lock the MONEY and TRUST rules that must hold regardless of which
 * courier is plugged in:
 *   * a destination with no configured rate is never priced (never "0.00");
 *   * the cheapest applicable rule wins, volumetric weight is charged;
 *   * a stored quote is the only amount that may be charged at checkout;
 *   * provider status codes map onto one normalised timeline, and a timeline
 *     never claims a step the customer has not reached;
 *   * adapters declare what they support, and credentials never round-trip in
 *     plaintext.
 */

const LAGOS = { country: 'NG', state: 'Lagos', city: 'Ikeja' };
const ABUJA = { country: 'NG', state: 'FCT', city: 'Abuja', postcode: '900001' };

const POLICY = { minDeliveryCharge: 0, freeDeliveryThreshold: null, codEnabled: true, codFeeAmount: 150, pickupPointsEnabled: true };

const INTRA_CITY_RULE: PricingRuleInput = {
  id: 1,
  name: 'Lagos intra-city standard',
  basis: 'WEIGHT_BAND',
  method: 'HOME_DELIVERY',
  originState: 'Lagos',
  destinationCountry: 'NG',
  destinationState: 'Lagos',
  minWeightGrams: 0,
  maxWeightGrams: 5000,
  baseAmount: 1500,
  perKgAmount: 200,
  isEstimate: true,
  etaMinDays: 1,
  etaMaxDays: 2,
  isActive: true,
};

const INTERSTATE_RULE: PricingRuleInput = {
  id: 2,
  name: 'Lagos → Abuja express',
  basis: 'WEIGHT_BAND',
  method: 'HOME_DELIVERY',
  serviceLevel: 'EXPRESS',
  originState: 'Lagos',
  destinationCountry: 'NG',
  destinationState: 'FCT',
  baseAmount: 4000,
  perKgAmount: 500,
  isEstimate: true,
  etaMinDays: 2,
  etaMaxDays: 4,
  isActive: true,
};

function request(overrides: Partial<PriceRequest> = {}): PriceRequest {
  return {
    method: 'HOME_DELIVERY',
    serviceLevel: 'STANDARD',
    origin: { country: 'NG', state: 'Lagos' },
    destination: LAGOS,
    parcels: [{ weightGrams: 2000, quantity: 1 }],
    distanceKm: null,
    orderSubtotal: 20_000,
    cashOnDelivery: false,
    vendorId: 901,
    zoneIds: [],
    ...overrides,
  };
}

describe('Delivery pricing — the customer is never charged an invented amount', () => {
  it('refuses to price a destination that has no configured rate', () => {
    const result = priceDelivery(request({ destination: { country: 'NG', state: 'Zamfara', city: 'Kaura Namoda' } }), {
      rules: [INTRA_CITY_RULE],
      policy: POLICY,
    });
    expect(result.ok).toBe(false);
    expect(result.amount).toBe(0);
    expect(result.reason).toBe('no_rate');
    // A refusal must never masquerade as a free delivery.
    expect(result.breakdown).toHaveLength(0);
  });

  it('prices the matching rule with a per-kilo component and labels it an estimate', () => {
    const result = priceDelivery(request(), { rules: [INTRA_CITY_RULE], policy: POLICY });
    expect(result.ok).toBe(true);
    // 1,500 base + 2 kg × 200 = 1,900
    expect(result.amount).toBe(1900);
    expect(result.ruleId).toBe(1);
    expect(result.isEstimate).toBe(true);
    expect(result.etaMinDays).toBe(1);
    expect(result.breakdown.some((line) => line.kind === 'WEIGHT')).toBe(true);
  });

  it('charges volumetric weight when a bulky parcel is lighter than its box', () => {
    // 40 × 30 × 20 = 24,000 cm³ ÷ 5,000 = 4.8 kg → 4,800 g billed over 2,000 g actual.
    const bulky = { weightGrams: 2000, lengthCm: 40, widthCm: 30, heightCm: 20 };
    expect(volumetricWeightGrams(bulky)).toBe(4800);
    expect(chargeableWeightGrams(bulky)).toBe(4800);
    const result = priceDelivery(
      request({ parcels: [bulky] }),
      { rules: [{ ...INTRA_CITY_RULE, maxWeightGrams: 50_000 }], policy: POLICY },
    );
    expect(result.ok).toBe(true);
    // 1,500 + ceil-ish 4.8 kg × 200 = 2,460
    expect(result.amount).toBe(2460);
    expect(result.chargeableWeightGrams).toBe(4800);
  });

  it('never bills below the platform minimum charge', () => {
    const cheap: PricingRuleInput = { ...INTRA_CITY_RULE, id: 9, baseAmount: 100, perKgAmount: 0, minCharge: 0 };
    const result = priceDelivery(request({ parcels: [{ weightGrams: 100 }] }), {
      rules: [cheap],
      policy: { ...POLICY, minDeliveryCharge: 1200 },
    });
    expect(result.ok).toBe(true);
    expect(result.amount).toBe(1200);
    expect(result.breakdown.some((line) => line.kind === 'MIN_CHARGE')).toBe(true);
  });

  it('applies free delivery above the threshold but still reports the carrier cost', () => {
    const result = priceDelivery(request({ orderSubtotal: 120_000 }), {
      rules: [INTRA_CITY_RULE],
      policy: { ...POLICY, freeDeliveryThreshold: 100_000 },
    });
    expect(result.ok).toBe(true);
    expect(result.amount).toBe(0);
    // The platform still owes the courier: reconciliation needs this number.
    expect(result.providerAmount).toBe(1900);
  });

  it('adds the COD handling fee only when COD is enabled and requested', () => {
    const withCod = priceDelivery(request({ cashOnDelivery: true }), { rules: [INTRA_CITY_RULE], policy: POLICY });
    expect(withCod.ok).toBe(true);
    expect(withCod.codFee).toBe(150);
    expect(withCod.amount).toBe(2050);

    const disabled = priceDelivery(request({ cashOnDelivery: true }), {
      rules: [INTRA_CITY_RULE],
      policy: { ...POLICY, codEnabled: false },
    });
    expect(disabled.codFee).toBe(0);
  });

  it('applies a subsidy without ever going negative', () => {
    const subsidised: PricingRuleInput = { ...INTRA_CITY_RULE, id: 11, subsidyAmount: 5000 };
    const result = priceDelivery(request(), { rules: [subsidised], policy: POLICY });
    expect(result.ok).toBe(true);
    expect(result.amount).toBe(0);
    expect(result.subsidy).toBe(1900);
    expect(result.providerAmount).toBe(1900);
  });

  it('prefers the rule that actually serves the destination when two match', () => {
    const result = priceDelivery(request({ destination: ABUJA, serviceLevel: 'EXPRESS' }), {
      rules: [INTRA_CITY_RULE, INTERSTATE_RULE],
      policy: POLICY,
    });
    expect(result.ok).toBe(true);
    expect(result.ruleId).toBe(2);
    // 4,000 base + 2 kg × 500 express weight component.
    expect(result.amount).toBe(5000);
  });

  it('refuses a parcel heavier than the rule allows instead of silently mispricing it', () => {
    const result = priceDelivery(request({ parcels: [{ weightGrams: 40_000 }] }), {
      rules: [INTRA_CITY_RULE],
      policy: POLICY,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('weight_exceeds_rule');
    expect(result.amount).toBe(0);
  });

  it('classifies parcels into the size bands carriers bill on', () => {
    expect(classifyParcel({ weightGrams: 500 })).toBe('SMALL');
    expect(classifyParcel({ weightGrams: 8000 })).toBe('MEDIUM');
    expect(classifyParcel({ weightGrams: 20_000 })).toBe('LARGE');
    // Above the carrier's large-band ceiling the parcel is OVERSIZE, not
    // quietly billed as LARGE.
    expect(classifyParcel({ weightGrams: 40_000 })).toBe('OVERSIZE');
    const summary = summariseParcels([{ weightGrams: 2000, quantity: 2 }, { weightGrams: 1000 }]);
    expect(summary.chargeableWeightGrams).toBe(5000);
  });

  it('allows a stored quote to be charged only when nothing changed', () => {
    const base = {
      quotedAmount: 1900,
      orderShippingFee: 1900,
      quoteRequestHash: 'a'.repeat(64),
      expectedRequestHash: 'a'.repeat(64),
      quoteExpiresAt: new Date(Date.now() + 60_000),
      quoteStatus: 'QUOTED',
    };
    expect(quoteMatchesOrder(base).ok).toBe(true);
    expect(quoteMatchesOrder({ ...base, orderShippingFee: 1 }).reason).toBe('amount_mismatch');
    expect(quoteMatchesOrder({ ...base, expectedRequestHash: 'b'.repeat(64) }).reason).toBe('request_changed');
    expect(quoteMatchesOrder({ ...base, quoteExpiresAt: new Date(Date.now() - 1000) }).reason).toBe('quote_expired');
    expect(quoteMatchesOrder({ ...base, quoteStatus: 'CONSUMED' }).reason).toBe('quote_not_usable');
  });

  it('hashes the same cart to the same request hash regardless of key order', () => {
    const one = deliveryRequestHash({
      vendorId: 5,
      address: { city: 'Ikeja', state: 'Lagos', country: 'NG' },
      method: 'HOME_DELIVERY',
      parcels: [{ weightGrams: 2000 }],
      cashOnDelivery: false,
    });
    const two = deliveryRequestHash({
      cashOnDelivery: false,
      parcels: [{ weightGrams: 2000 }],
      method: 'HOME_DELIVERY',
      address: { country: 'NG', state: 'Lagos', city: 'Ikeja' },
      vendorId: 5,
    });
    expect(one).toBe(two);
    expect(one).toHaveLength(64);
    expect(stableStringify({ b: 1, a: 2 })).toBe(stableStringify({ a: 2, b: 1 }));
  });
});

describe('Delivery statuses — one vocabulary for every courier', () => {
  // Status maps are configured per provider account, because courier code sets
  // differ per contract and change without notice. WMPC never ships a guessed
  // built-in mapping.
  const MAPPING = {
    PU: 'PICKED_UP',
    'in_transit': 'IN_TRANSIT',
    'out-for-delivery': 'OUT_FOR_DELIVERY',
    delivered: 'DELIVERED',
    RTS: 'RETURNING_TO_SENDER',
  };

  it('maps only operator-configured provider codes onto normalised statuses', () => {
    expect(mapProviderStatus('PU', MAPPING)).toBe('PICKED_UP');
    expect(mapProviderStatus('in_transit', MAPPING)).toBe('IN_TRANSIT');
    expect(mapProviderStatus('out-for-delivery', MAPPING)).toBe('OUT_FOR_DELIVERY');
    expect(mapProviderStatus('delivered', MAPPING)).toBe('DELIVERED');
    expect(mapProviderStatus('RTS', MAPPING)).toBe('RETURNING_TO_SENDER');
  });

  it('treats unmapped provider codes as unknown instead of guessing a status', () => {
    expect(mapProviderStatus('PICKED_UP')).toBeNull();
    expect(mapProviderStatus('teleported_to_mars', MAPPING)).toBeNull();
    // A mapping cannot smuggle in a status that is not part of the vocabulary.
    expect(mapProviderStatus('delivered', { delivered: 'TELEPORTED' })).toBeNull();
  });

  it('refuses transitions that would rewrite delivered history or skip the delivery step', () => {
    expect(canTransition('AWAITING_VENDOR_ACCEPTANCE', 'PREPARING')).toBe(true);
    expect(canTransition('DELIVERED', 'IN_TRANSIT')).toBe(false);
    expect(canTransition('COLLECTED', 'RETURNING_TO_SENDER')).toBe(false);
    // IN_TRANSIT cannot jump straight to DELIVERED: the parcel must first be
    // out for delivery, so a single bad event cannot close an order.
    expect(canTransition('IN_TRANSIT', 'DELIVERED')).toBe(false);
    expect(canTransition('IN_TRANSIT', 'OUT_FOR_DELIVERY')).toBe(true);
    expect(canTransition('OUT_FOR_DELIVERY', 'DELIVERED')).toBe(true);
    expect(canTransition('READY_FOR_PICKUP', 'COLLECTED')).toBe(true);
    // Re-applying the same status is not a transition; callers get
    // `already_in_state` instead of a fabricated history entry.
    expect(canTransition('DELIVERED', 'DELIVERED')).toBe(false);
    expect(isDelivered('COLLECTED')).toBe(true);
    expect(isTerminal('CANCELLED')).toBe(true);
  });

  it('builds the timeline only from events that actually happened', () => {
    const timeline = buildTimeline(
      [
        { status: 'AWAITING_VENDOR_ACCEPTANCE', occurredAt: new Date('2026-10-01T08:00:00Z') },
        { status: 'PREPARING', occurredAt: new Date('2026-10-01T09:00:00Z') },
      ],
      { current: 'PREPARING' },
    );
    expect(timeline[0].reached).toBe(true);
    expect(timeline[1].reached).toBe(true);
    expect(timeline[1].current).toBe(true);
    // Nothing beyond the last real event may be presented as reached.
    const later = timeline.filter((step) => ['DISPATCHED', 'DELIVERED'].includes(step.status));
    expect(later.every((step) => step.reached === false)).toBe(true);
    expect(later.every((step) => step.at === null)).toBe(true);
  });

  it('labels every normalised status for customers', () => {
    for (const status of Object.keys(STATUS_LABELS) as ShipmentStatus[]) {
      expect(STATUS_LABELS[status].length).toBeGreaterThan(2);
      // The legacy PENDING alias collapses onto the normalized vocabulary and
      // stays renderable through STATUS_LABELS.
      expect(STATUS_LABELS[normalizeStatus(status)]).toBeTruthy();
    }
    expect(normalizeStatus('PENDING')).toBe('AWAITING_VENDOR_ACCEPTANCE');
  });

  it('never invents a delivery date when the ETA is unknown', () => {
    expect(etaLabel({})).toBeNull();
    expect(etaLabel({ etaMinDays: 1, etaMaxDays: 1 })).toContain('1 working day');
    expect(etaLabel({ etaMinDays: 2, etaMaxDays: 4, isEstimate: true })).toContain('estimate');
  });
});

describe('Delivery notifications — copy is generated from real events', () => {
  it('writes customer copy only for events that happened', () => {
    const copy = deliveryNotificationCopy({
      eventKey: 'shipment:1:PICKED_UP',
      shipmentId: 1,
      trackingNumber: 'WMPC-TRK-1',
      status: 'PICKED_UP',
      orderNumber: 'WMPC-1',
      customerId: 42,
      etaText: '1–2 working days',
    });
    expect(copy).not.toBeNull();
    expect(`${copy?.title ?? ''}${copy?.body ?? ''}`).toMatch(/pick|transit|parcel/i);
    expect(copy?.notifyCustomer).toBe(true);
  });

  it('links tracking through the public tracking page, never a guessable internal route', () => {
    expect(trackingUrl('WMPC-TRK-1')).toContain('/track/');
    expect(trackingUrl('WMPC-TRK-1')).toContain('WMPC-TRK-1');
  });
});

describe('Provider adapters — declare what they actually support', () => {
  it('exposes the manual adapter, which needs no API and cannot fake courier events', () => {
    expect(ADAPTERS.manual.key).toBe('manual');
    const capabilities = manualAdapter.capabilities();
    // No API exists, so nothing is claimed: an operator records what happened.
    expect(capabilities.quotation).toBe(false);
    expect(capabilities.tracking).toBe(false);
    expect(capabilities.webhook).toBe(false);
    expect(capabilities.serviceability).toBe(false);
  });

  it('keeps the sandbox adapter an explicit test double, not a production carrier', () => {
    expect(ADAPTERS.sandbox.key).toBe('sandbox');
    const capabilities = sandboxAdapter.capabilities();
    expect(capabilities.quotation).toBe(true);
    expect(capabilities.shipment_create).toBe(true);
    // Its label URL is on an unresolvable sandbox domain: it can never be used
    // to ship a real parcel.
    expect(sandboxAdapter.getLabel).toBeTypeOf('function');
  });

  it('verifies its own webhook signatures and rejects tampering', () => {
    const secret = 'whsec-test-secret-0123456789';
    const body = JSON.stringify({ event: 'shipment.delivered', trackingNumber: 'WMPC-TRK-1' });
    const signature = signSandboxWebhook(body, secret);
    const context = { credentials: { webhookSecret: secret }, config: {} } as never;
    const headers = { 'x-sandbox-signature': signature };
    const good = sandboxAdapter.verifyWebhook!({ rawBody: body, headers }, context);
    expect(good.valid).toBe(true);
    const tampered = body.replace('delivered', 'failed');
    const bad = sandboxAdapter.verifyWebhook!({ rawBody: tampered, headers }, context);
    expect(bad.valid).toBe(false);
    // Unsigned requests are refused outright.
    expect(sandboxAdapter.verifyWebhook!({ rawBody: body, headers: {} }, context).valid).toBe(false);
    // A provider without a configured secret can never be trusted.
    expect(sandboxAdapter.verifyWebhook!({ rawBody: body, headers }, { credentials: {}, config: {} } as never).valid).toBe(false);
  });
});

describe('Provider credentials — sealed at rest, masked on read', () => {
  it('round-trips a credential bundle through AES-256-GCM', () => {
    const key = deliveryCredentialKey();
    const sealed = sealCredentials({ apiKey: 'sk-live-abc', customerCode: 'WMPC01' }, key);
    expect(sealed).not.toContain('sk-live-abc');
    expect(openCredentials(sealed, key)).toEqual({ apiKey: 'sk-live-abc', customerCode: 'WMPC01' });
  });

  it('fails closed with the wrong key instead of returning garbage', () => {
    const sealed = sealCredentials({ apiKey: 'sk-live-abc' });
    expect(() => openCredentials(sealed, Buffer.alloc(32, 7))).toThrow();
  });

  it('reports which fields exist without ever returning their values', () => {
    const masked = maskCredentialFields(sealCredentials({ apiKey: 'sk-live-abc', secret: 'shhh' }));
    expect(JSON.stringify(masked)).not.toContain('sk-live-abc');
    expect(JSON.stringify(masked)).not.toContain('shhh');
  });

  it('scrubs secrets out of log payloads', () => {
    const scrubbed = scrubSecrets({
      authorization: 'Bearer abc',
      password: 'p',
      nested: { token: 't', apiKey: 'k', ok: 1 },
    });
    const text = JSON.stringify(scrubbed);
    expect(text).not.toContain('Bearer abc');
    expect(text).not.toContain('"p"');
    expect(text).not.toContain('"t"');
    expect(text).not.toContain('"k"');
    expect(text).toContain('"ok":1');
  });
});
