// ============================================================
// WMPC Delivery Service — pricing engine (pure)
//
// The ONLY place a delivery price is produced. Product pages, the cart and
// the checkout UI never compute a fee: they display a quote this engine (or
// an authorized provider adapter) returned, and the order charges the amount
// stored on that quote.
//
// Rules are admin-configured rows (DeliveryPricingRule) + platform policy
// (DeliveryPolicy). When no rule matches, the engine REFUSES to price —
// `ok: false, reason: 'no_rate'` — so checkout can say "delivery is not
// available for this destination" instead of inventing a number.
//
// No DB, no clock, no env: every input is explicit and unit-tested.
// ============================================================

import type {
  DeliveryMethodType,
  DeliveryParcelSize,
  DeliveryPricingBasis,
  DeliveryServiceLevel,
} from '@prisma/client';

export interface ParcelInput {
  weightGrams?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  quantity?: number | null;
  /** Explicit size class; when absent it is derived from weight/dimensions. */
  size?: DeliveryParcelSize | null;
}

export interface PricingRuleInput {
  id: number;
  name?: string | null;
  basis: DeliveryPricingBasis;
  method?: DeliveryMethodType | null;
  serviceLevel?: DeliveryServiceLevel | null;
  parcelSize?: DeliveryParcelSize | null;
  originCountry?: string | null;
  originState?: string | null;
  destinationCountry?: string | null;
  destinationState?: string | null;
  destinationCity?: string | null;
  minWeightGrams?: number | null;
  maxWeightGrams?: number | null;
  minDistanceKm?: number | null;
  maxDistanceKm?: number | null;
  baseAmount: number;
  perKgAmount?: number | null;
  minCharge?: number | null;
  codFee?: number | null;
  subsidyAmount?: number | null;
  subsidyPercent?: number | null;
  isEstimate?: boolean | null;
  etaMinDays?: number | null;
  etaMaxDays?: number | null;
  priority?: number | null;
  zoneId?: number | null;
  vendorId?: number | null;
  providerId?: number | null;
  isActive?: boolean | null;
  effectiveFrom?: Date | string | null;
  effectiveTo?: Date | string | null;
}

export interface PricingPolicyInput {
  minDeliveryCharge?: number | null;
  freeDeliveryThreshold?: number | null;
  codEnabled?: boolean | null;
  codFeeAmount?: number | null;
  pickupPointsEnabled?: boolean | null;
}

export interface PriceRequest {
  method: DeliveryMethodType;
  serviceLevel?: DeliveryServiceLevel | null;
  origin: { country?: string | null; state?: string | null; city?: string | null };
  destination: { country?: string | null; state?: string | null; city?: string | null; postcode?: string | null };
  parcels: ParcelInput[];
  distanceKm?: number | null;
  declaredValue?: number | null;
  /** Server-resolved cart subtotal, used only for free-delivery thresholds. */
  orderSubtotal?: number | null;
  cashOnDelivery?: boolean | null;
  vendorId?: number | null;
  /** Zone ids resolved for this destination by the caller. */
  zoneIds?: number[];
}

export interface PriceLine {
  label: string;
  amount: number;
  kind: 'BASE' | 'WEIGHT' | 'COD' | 'MIN_CHARGE' | 'SUBSIDY' | 'FREE_SHIPPING';
}

export type PriceFailureReason =
  | 'no_rate'
  | 'method_unavailable'
  | 'weight_exceeds_rule'
  | 'invalid_parcels'
  | 'destination_not_served'
  | 'cod_not_supported';

export interface PriceResult {
  ok: boolean;
  reason?: PriceFailureReason;
  amount: number;
  providerAmount: number;
  subsidy: number;
  codFee: number;
  currency: 'NGN';
  breakdown: PriceLine[];
  ruleId?: number;
  ruleName?: string | null;
  isEstimate: boolean;
  etaMinDays?: number | null;
  etaMaxDays?: number | null;
  parcelSize: DeliveryParcelSize;
  chargeableWeightGrams: number;
  volumetricWeightGrams: number;
  message?: string;
}

/** Volumetric divisor used by air/road couriers: cm³ ÷ 5000 = kg. */
export const VOLUMETRIC_DIVISOR = 5000;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const norm = (v?: string | null) => (v ?? '').trim().toLowerCase();

export const PARCEL_SIZE_WEIGHT_LIMITS: Record<DeliveryParcelSize, number> = {
  SMALL: 2000,
  MEDIUM: 10000,
  LARGE: 30000,
  OVERSIZE: Number.POSITIVE_INFINITY,
};

/**
 * Classify a parcel into SMALL/MEDIUM/LARGE/OVERSIZE.
 *
 * Uses the larger of actual weight and volumetric weight, and the longest
 * dimension (a 120 cm item is OVERSIZE even at 1 kg).
 */
export function classifyParcel(parcel: ParcelInput): DeliveryParcelSize {
  if (parcel.size) return parcel.size;
  const dims = [parcel.lengthCm, parcel.widthCm, parcel.heightCm].map((d) => (d == null ? 0 : Number(d)));
  const longest = Math.max(...dims, 0);
  const grams = chargeableWeightGrams(parcel);
  if (longest > 150 || grams > PARCEL_SIZE_WEIGHT_LIMITS.LARGE) return 'OVERSIZE';
  if (grams > PARCEL_SIZE_WEIGHT_LIMITS.MEDIUM || longest > 100) return 'LARGE';
  if (grams > PARCEL_SIZE_WEIGHT_LIMITS.SMALL || longest > 60) return 'MEDIUM';
  return 'SMALL';
}

/** Volumetric weight in grams (0 when dimensions are incomplete). */
export function volumetricWeightGrams(parcel: ParcelInput): number {
  const { lengthCm, widthCm, heightCm } = parcel;
  if (!lengthCm || !widthCm || !heightCm) return 0;
  const cm3 = Number(lengthCm) * Number(widthCm) * Number(heightCm);
  return Math.round((cm3 / VOLUMETRIC_DIVISOR) * 1000);
}

/**
 * Chargeable weight = max(actual, volumetric), multiplied by quantity.
 * Missing weight is treated as 0 g — a vendor that has not declared a weight
 * gets the base rate, never a fabricated one.
 */
export function chargeableWeightGrams(parcel: ParcelInput): number {
  const qty = Math.max(1, Number(parcel.quantity ?? 1));
  const actual = Math.max(0, Number(parcel.weightGrams ?? 0));
  return Math.max(actual, volumetricWeightGrams(parcel)) * qty;
}

/** Aggregate chargeable weight and dominant size across all parcels. */
export function summariseParcels(parcels: ParcelInput[]): {
  chargeableWeightGrams: number;
  volumetricWeightGrams: number;
  size: DeliveryParcelSize;
} {
  let total = 0;
  let volumetric = 0;
  let size: DeliveryParcelSize = 'SMALL';
  const order: DeliveryParcelSize[] = ['SMALL', 'MEDIUM', 'LARGE', 'OVERSIZE'];
  for (const parcel of parcels) {
    total += chargeableWeightGrams(parcel);
    volumetric += volumetricWeightGrams(parcel) * Math.max(1, Number(parcel.quantity ?? 1));
    const parcelSize = classifyParcel(parcel);
    if (order.indexOf(parcelSize) > order.indexOf(size)) size = parcelSize;
  }
  return { chargeableWeightGrams: total, volumetricWeightGrams: volumetric, size };
}

function withinWindow(rule: PricingRuleInput, now: Date): boolean {
  if (rule.isActive === false) return false;
  if (rule.effectiveFrom) {
    const from = new Date(rule.effectiveFrom);
    if (!Number.isNaN(from.getTime()) && from > now) return false;
  }
  if (rule.effectiveTo) {
    const to = new Date(rule.effectiveTo);
    if (!Number.isNaN(to.getTime()) && to < now) return false;
  }
  return true;
}

function locationMatches(ruleValue: string | null | undefined, actual: string | null | undefined): boolean {
  // A rule with no constraint on this level matches anything.
  if (!ruleValue) return true;
  return norm(ruleValue) === norm(actual);
}

/**
 * Does a rule apply to this request? Specificity is reported so the caller can
 * pick the most specific applicable rule (vendor > zone > state > generic).
 */
export function ruleApplies(
  rule: PricingRuleInput,
  request: PriceRequest,
  summary: { chargeableWeightGrams: number; size: DeliveryParcelSize },
  now: Date = new Date(),
): { applies: boolean; specificity: number; reason?: PriceFailureReason } {
  if (!withinWindow(rule, now)) return { applies: false, specificity: 0 };
  if (rule.method && rule.method !== request.method) return { applies: false, specificity: 0, reason: 'method_unavailable' };
  if (rule.serviceLevel && rule.serviceLevel !== request.serviceLevel) return { applies: false, specificity: 0 };
  if (rule.parcelSize && rule.parcelSize !== summary.size) {
    // A size-specific rule only applies to that size; a larger parcel must not
    // silently inherit a small-parcel rate.
    return { applies: false, specificity: 0 };
  }
  if (!locationMatches(rule.originCountry, request.origin.country)) return { applies: false, specificity: 0 };
  if (!locationMatches(rule.originState, request.origin.state)) return { applies: false, specificity: 0 };
  if (!locationMatches(rule.destinationCountry, request.destination.country)) return { applies: false, specificity: 0 };
  if (!locationMatches(rule.destinationState, request.destination.state)) return { applies: false, specificity: 0 };
  if (rule.destinationCity && !locationMatches(rule.destinationCity, request.destination.city)) {
    return { applies: false, specificity: 0 };
  }
  if (rule.minWeightGrams != null && summary.chargeableWeightGrams < rule.minWeightGrams) {
    return { applies: false, specificity: 0 };
  }
  if (rule.maxWeightGrams != null && summary.chargeableWeightGrams > rule.maxWeightGrams) {
    // Weight band exceeded: report it so "no rate" can be explained as
    // "too heavy for the configured rate" rather than a silent zero.
    return { applies: false, specificity: 0, reason: 'weight_exceeds_rule' };
  }
  if (rule.minDistanceKm != null && (request.distanceKm ?? 0) < Number(rule.minDistanceKm)) {
    return { applies: false, specificity: 0 };
  }
  if (rule.maxDistanceKm != null) {
    if (request.distanceKm == null) return { applies: false, specificity: 0 };
    if (request.distanceKm > Number(rule.maxDistanceKm)) return { applies: false, specificity: 0 };
  }
  if (rule.zoneId != null) {
    const zones = request.zoneIds ?? [];
    if (!zones.includes(rule.zoneId)) return { applies: false, specificity: 0 };
  }
  if (rule.vendorId != null && rule.vendorId !== request.vendorId) return { applies: false, specificity: 0 };

  let specificity = 0;
  if (rule.vendorId != null) specificity += 100;
  if (rule.zoneId != null) specificity += 50;
  if (rule.destinationCity) specificity += 20;
  if (rule.destinationState) specificity += 10;
  if (rule.serviceLevel) specificity += 5;
  if (rule.parcelSize) specificity += 3;
  if (rule.basis !== 'FLAT') specificity += 1;
  return { applies: true, specificity };
}

export interface PriceOptions {
  rules: PricingRuleInput[];
  policy?: PricingPolicyInput | null;
  now?: Date;
}

/**
 * Price a delivery request from configured rules.
 *
 * Order of operations (each step is a line in the customer-visible breakdown):
 *   1. base amount of the most specific applicable rule
 *   2. + per-kg amount × chargeable kilograms
 *   3. + COD handling fee (only when COD is enabled and supported)
 *   4. floor at the rule's minimum charge, then at the platform minimum
 *   5. free-delivery threshold (when the server subtotal qualifies)
 *   6. − subsidy (percent + fixed), never below zero
 *
 * `providerAmount` is the rule's gross cost (what WMPC pays/charges before
 * subsidy) so reconciliation can compare it with provider invoices.
 */
export function priceDelivery(request: PriceRequest, options: PriceOptions): PriceResult {
  const now = options.now ?? new Date();
  const policy = options.policy ?? {};
  const parcels = (request.parcels ?? []).filter(Boolean);
  const empty: PriceResult = {
    ok: false,
    amount: 0,
    providerAmount: 0,
    subsidy: 0,
    codFee: 0,
    currency: 'NGN',
    breakdown: [],
    isEstimate: true,
    parcelSize: 'SMALL',
    chargeableWeightGrams: 0,
    volumetricWeightGrams: 0,
  };

  if (parcels.length === 0) {
    return { ...empty, reason: 'invalid_parcels', message: 'No parcel information was supplied for this delivery.' };
  }
  if (request.method === 'PICKUP_POINT' && policy.pickupPointsEnabled === false) {
    return { ...empty, reason: 'method_unavailable', message: 'Pickup points are not operational on WMPC yet.' };
  }
  if (request.cashOnDelivery) {
    if (policy.codEnabled === false) {
      return { ...empty, reason: 'cod_not_supported', message: 'Cash on delivery is not enabled.' };
    }
  }

  const summary = summariseParcels(parcels);
  const candidates = (options.rules ?? [])
    .map((rule) => ({ rule, ...ruleApplies(rule, request, summary, now) }))
    .filter((c) => c.applies)
    .sort((a, b) => b.specificity - a.specificity || (a.rule.priority ?? 100) - (b.rule.priority ?? 100) || a.rule.id - b.rule.id);

  if (candidates.length === 0) {
    // Distinguish "too heavy" from "not served" when a weight-banded rule
    // exists but was exceeded.
    const weightOnly = (options.rules ?? []).some(
      (rule) =>
        withinWindow(rule, now) &&
        (rule.method == null || rule.method === request.method) &&
        (rule.destinationState == null || locationMatches(rule.destinationState, request.destination.state)) &&
        rule.maxWeightGrams != null &&
        summary.chargeableWeightGrams > rule.maxWeightGrams,
    );
    return {
      ...empty,
      reason: weightOnly ? 'weight_exceeds_rule' : 'no_rate',
      parcelSize: summary.size,
      chargeableWeightGrams: summary.chargeableWeightGrams,
      volumetricWeightGrams: summary.volumetricWeightGrams,
      message: weightOnly
        ? 'This parcel is heavier than the configured rate for this route.'
        : 'No delivery rate is configured for this destination and service.',
    };
  }

  const chosen = candidates[0].rule;
  const lines: PriceLine[] = [];
  const weightKg = summary.chargeableWeightGrams / 1000;

  let gross = round2(Number(chosen.baseAmount ?? 0));
  lines.push({ label: `${chosen.name ?? 'Delivery'} base rate`, amount: gross, kind: 'BASE' });

  const perKg = Number(chosen.perKgAmount ?? 0);
  if (perKg > 0 && weightKg > 0) {
    const weightCharge = round2(perKg * weightKg);
    gross = round2(gross + weightCharge);
    lines.push({
      label: `Weight charge (${weightKg.toFixed(2)} kg × ₦${perKg.toLocaleString('en-NG')}/kg)`,
      amount: weightCharge,
      kind: 'WEIGHT',
    });
  }

  let codFee = 0;
  if (request.cashOnDelivery) {
    codFee = round2(Number(chosen.codFee ?? 0) + Number(policy.codFeeAmount ?? 0));
    if (codFee > 0) {
      gross = round2(gross + codFee);
      lines.push({ label: 'Cash-on-delivery handling', amount: codFee, kind: 'COD' });
    }
  }

  const ruleMin = Number(chosen.minCharge ?? 0);
  if (ruleMin > 0 && gross < ruleMin) {
    lines.push({ label: 'Minimum charge adjustment', amount: round2(ruleMin - gross), kind: 'MIN_CHARGE' });
    gross = round2(ruleMin);
  }
  const policyMin = Number(policy.minDeliveryCharge ?? 0);
  if (policyMin > 0 && gross < policyMin) {
    lines.push({ label: 'Platform minimum delivery charge', amount: round2(policyMin - gross), kind: 'MIN_CHARGE' });
    gross = round2(policyMin);
  }

  const threshold = policy.freeDeliveryThreshold == null ? null : Number(policy.freeDeliveryThreshold);
  const qualifiesFree =
    threshold != null &&
    threshold > 0 &&
    request.orderSubtotal != null &&
    Number(request.orderSubtotal) >= threshold &&
    request.method === 'HOME_DELIVERY';

  let subsidy = 0;
  if (qualifiesFree) {
    subsidy = gross;
    lines.push({ label: 'Free delivery promotion', amount: -gross, kind: 'FREE_SHIPPING' });
  } else {
    const pct = Number(chosen.subsidyPercent ?? 0);
    const fixed = Number(chosen.subsidyAmount ?? 0);
    subsidy = round2(Math.min(gross, (gross * pct) / 100 + fixed));
    if (subsidy > 0) lines.push({ label: 'Delivery subsidy', amount: -subsidy, kind: 'SUBSIDY' });
  }

  const amount = Math.max(0, round2(gross - subsidy));

  return {
    ok: true,
    amount,
    providerAmount: gross,
    subsidy,
    codFee,
    currency: 'NGN',
    breakdown: lines,
    ruleId: chosen.id,
    ruleName: chosen.name ?? null,
    // A rule-based price is a configured rate, not a live provider quote.
    isEstimate: chosen.isEstimate !== false,
    etaMinDays: chosen.etaMinDays ?? null,
    etaMaxDays: chosen.etaMaxDays ?? null,
    parcelSize: summary.size,
    chargeableWeightGrams: summary.chargeableWeightGrams,
    volumetricWeightGrams: summary.volumetricWeightGrams,
  };
}

/**
 * Guard for the checkout seam: the amount the customer is paying must equal the
 * amount on a SERVER-STORED quote for the same request. A client-supplied
 * shipping fee is never trusted.
 */
export function quoteMatchesOrder(input: {
  quotedAmount: number;
  orderShippingFee: number;
  quoteRequestHash: string;
  expectedRequestHash: string;
  quoteExpiresAt: Date | string;
  now?: Date;
  quoteStatus: string;
}): { ok: boolean; reason?: 'amount_mismatch' | 'request_changed' | 'quote_expired' | 'quote_not_usable' } {
  if (!['QUOTED', 'SELECTED'].includes(String(input.quoteStatus).toUpperCase())) {
    return { ok: false, reason: 'quote_not_usable' };
  }
  if (round2(Number(input.quotedAmount)) !== round2(Number(input.orderShippingFee))) {
    return { ok: false, reason: 'amount_mismatch' };
  }
  if (input.quoteRequestHash !== input.expectedRequestHash) return { ok: false, reason: 'request_changed' };
  const now = input.now ?? new Date();
  const expires = new Date(input.quoteExpiresAt);
  if (Number.isNaN(expires.getTime()) || expires.getTime() < now.getTime()) return { ok: false, reason: 'quote_expired' };
  return { ok: true };
}
