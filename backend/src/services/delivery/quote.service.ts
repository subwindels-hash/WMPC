// ============================================================
// WMPC Delivery Service — delivery quotes
//
// The checkout contract:
//
//   1. the customer enters an address and the cart is known SERVER-side;
//   2. WMPC creates a quote (`createDeliveryQuote`) from configured pricing
//      rules or an AUTHORIZED provider quotation API;
//   3. the customer pays the amount stored on that quote;
//   4. order creation re-validates the quote (`validateQuoteForCheckout`) —
//      amount, request hash and expiry — so a browser cannot alter the
//      shipping fee, and a stale quote cannot be replayed at an old price.
//
// A quote is refused (`no_rate`) rather than priced at zero when nothing is
// configured for the destination. There is no fallback fee.
// ============================================================

import crypto from 'crypto';
import { PrismaClient, type DeliveryMethodType, type DeliveryServiceLevel } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withFreshTenantContext, withTenantId } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext, resolveDeliveryUserTenant } from './context.js';
import {
  priceDelivery,
  quoteMatchesOrder,
  summariseParcels,
  type ParcelInput,
  type PricingPolicyInput,
  type PricingRuleInput,
  type PriceResult,
} from './pricing.js';
import { resolveProvider, listEnabledProviders, assertCapability, type ResolvedProvider } from './registry.js';
import type { AddressPayload, ParcelPayload, QuoteResult as AdapterQuoteResult } from './adapters/types.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface DeliveryAddressInput {
  recipientName?: string | null;
  phone?: string | null;
  email?: string | null;
  line1?: string | null;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  postcode?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  deliveryNotes?: string | null;
  addressId?: number | null;
}

export interface CartItemInput {
  productId: number;
  quantity: number;
}

export interface QuoteRequestInput {
  customerId: number;
  vendorId: number;
  items?: CartItemInput[];
  parcels?: ParcelInput[];
  address: DeliveryAddressInput;
  method?: DeliveryMethodType;
  serviceLevel?: DeliveryServiceLevel | null;
  providerCode?: string | null;
  cashOnDelivery?: boolean;
  orderSubtotal?: number | null;
  distanceKm?: number | null;
  idempotencyKey?: string | null;
}

/** Deterministic JSON (sorted keys) for request hashing. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/**
 * Hash of everything that must not change between quote and checkout.
 * Exported so the order service can recompute it for validation.
 */
export function deliveryRequestHash(input: {
  vendorId: number;
  method: string;
  serviceLevel?: string | null;
  address: { city: string; state: string; country?: string | null; postcode?: string | null; line1?: string | null; latitude?: number | null; longitude?: number | null };
  parcels: Array<{ weightGrams?: number | null; lengthCm?: number | null; widthCm?: number | null; heightCm?: number | null; quantity?: number | null }>;
  cashOnDelivery?: boolean;
  providerCode?: string | null;
}): string {
  const canonical = stableStringify({
    vendorId: input.vendorId,
    method: input.method,
    serviceLevel: input.serviceLevel ?? null,
    address: {
      city: (input.address.city ?? '').trim().toLowerCase(),
      state: (input.address.state ?? '').trim().toLowerCase(),
      country: (input.address.country ?? 'NG').trim().toUpperCase(),
      postcode: (input.address.postcode ?? '').trim().toLowerCase(),
      line1: (input.address.line1 ?? '').trim().toLowerCase(),
      latitude: input.address.latitude ?? null,
      longitude: input.address.longitude ?? null,
    },
    parcels: input.parcels.map((p) => ({
      weightGrams: Math.round(Number(p.weightGrams ?? 0)),
      lengthCm: p.lengthCm == null ? null : Number(p.lengthCm),
      widthCm: p.widthCm == null ? null : Number(p.widthCm),
      heightCm: p.heightCm == null ? null : Number(p.heightCm),
      quantity: Math.max(1, Number(p.quantity ?? 1)),
    })),
    cod: Boolean(input.cashOnDelivery),
    provider: input.providerCode ?? null,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function quoteRef(): string {
  return `WQ-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

/** Load the platform delivery policy, creating the default row on first use. */
export async function getDeliveryPolicy() {
  return withFreshTenantContext(deliveryPlatformContext('delivery.policy'), async (dbtx) => {
    const existing = await dbtx.deliveryPolicy.findUnique({ where: { policy_key: 'PLATFORM' } });
    if (existing) return existing;
    // Platform-owned row: stamped explicitly so it is never an unstamped write
    // to a tenant-bound table (tenant_id stays NULL by design).
    return dbtx.deliveryPolicy.create({ data: withTenantId({ policy_key: 'PLATFORM' }) });
  });
}

function policyInput(policy: Awaited<ReturnType<typeof getDeliveryPolicy>>): PricingPolicyInput {
  return {
    minDeliveryCharge: Number(policy.min_delivery_charge),
    freeDeliveryThreshold: policy.free_delivery_threshold == null ? null : Number(policy.free_delivery_threshold),
    codEnabled: policy.cod_enabled,
    codFeeAmount: Number(policy.cod_fee_amount),
    pickupPointsEnabled: policy.pickup_points_enabled,
  };
}

/**
 * Build parcel inputs from the cart using each product's shipping profile.
 * Products without a declared weight are reported (`weightDeclared: false`)
 * so the quote can be labelled an estimate rather than silently under-priced.
 */
export async function buildParcelsFromCart(
  items: CartItemInput[],
): Promise<{ parcels: ParcelInput[]; weightDeclared: boolean; hazmat: boolean; requiresColdChain: boolean }> {
  if (items.length === 0) return { parcels: [], weightDeclared: false, hazmat: false, requiresColdChain: false };
  const productIds = items.map((i) => i.productId);
  const profiles = await withFreshTenantContext(deliveryPlatformContext('delivery.quote'), (dbtx) =>
    dbtx.productShippingProfile.findMany({ where: { product_id: { in: productIds } } }),
  );
  const byProduct = new Map(profiles.map((p) => [p.product_id, p]));
  let weightDeclared = true;
  let hazmat = false;
  let requiresColdChain = false;
  const parcels: ParcelInput[] = items.map((item) => {
    const profile = byProduct.get(item.productId);
    const grams = profile?.weight_grams ?? null;
    if (grams == null) weightDeclared = false;
    if (profile?.hazmat) hazmat = true;
    if (profile?.temperature_sensitive || profile?.ship_class === 'cold_chain') requiresColdChain = true;
    return {
      weightGrams: grams,
      lengthCm: profile?.length_cm == null ? null : Number(profile.length_cm),
      widthCm: profile?.width_cm == null ? null : Number(profile.width_cm),
      heightCm: profile?.height_cm == null ? null : Number(profile.height_cm),
      quantity: Math.max(1, Number(item.quantity)),
    };
  });
  return { parcels, weightDeclared, hazmat, requiresColdChain };
}

/** Active zones matching a destination (most specific first). */
export async function resolveZones(destination: DeliveryAddressInput): Promise<Array<{ id: number; provider_id: number | null }>> {
  const country = (destination.country ?? 'NG').toUpperCase();
  const state = (destination.state ?? '').trim();
  const city = (destination.city ?? '').trim();
  const zones = await withFreshTenantContext(deliveryPlatformContext('delivery.quote'), (dbtx) =>
    dbtx.deliveryZone.findMany({ where: { is_active: true, country } }),
  );
  return zones
    .filter((zone) => {
      const zoneState = (zone.state ?? '').trim();
      const zoneCity = (zone.city ?? '').trim();
      if (zoneState && zoneState.toLowerCase() !== state.toLowerCase()) return false;
      if (zoneCity && zoneCity.toLowerCase() !== city.toLowerCase()) return false;
      return true;
    })
    .map((zone) => ({ id: zone.id, provider_id: zone.provider_id }));
}

function toRuleInput(rule: {
  id: number;
  name: string;
  basis: string;
  method: string | null;
  service_level: string | null;
  parcel_size: string | null;
  origin_country: string | null;
  origin_state: string | null;
  destination_country: string | null;
  destination_state: string | null;
  destination_city: string | null;
  min_weight_grams: number | null;
  max_weight_grams: number | null;
  min_distance_km: unknown;
  max_distance_km: unknown;
  base_amount: unknown;
  per_kg_amount: unknown;
  min_charge: unknown;
  cod_fee: unknown;
  subsidy_amount: unknown;
  subsidy_percent: unknown;
  is_estimate: boolean;
  eta_min_days: number | null;
  eta_max_days: number | null;
  priority: number;
  zone_id: number | null;
  vendor_id: number | null;
  provider_id: number | null;
  is_active: boolean;
  effective_from: Date | null;
  effective_to: Date | null;
}): PricingRuleInput {
  return {
    id: rule.id,
    name: rule.name,
    basis: rule.basis as PricingRuleInput['basis'],
    method: rule.method as PricingRuleInput['method'],
    serviceLevel: rule.service_level as PricingRuleInput['serviceLevel'],
    parcelSize: rule.parcel_size as PricingRuleInput['parcelSize'],
    originCountry: rule.origin_country,
    originState: rule.origin_state,
    destinationCountry: rule.destination_country,
    destinationState: rule.destination_state,
    destinationCity: rule.destination_city,
    minWeightGrams: rule.min_weight_grams,
    maxWeightGrams: rule.max_weight_grams,
    minDistanceKm: rule.min_distance_km == null ? null : Number(rule.min_distance_km),
    maxDistanceKm: rule.max_distance_km == null ? null : Number(rule.max_distance_km),
    baseAmount: Number(rule.base_amount),
    perKgAmount: Number(rule.per_kg_amount),
    minCharge: Number(rule.min_charge),
    codFee: Number(rule.cod_fee),
    subsidyAmount: Number(rule.subsidy_amount),
    subsidyPercent: Number(rule.subsidy_percent),
    isEstimate: rule.is_estimate,
    etaMinDays: rule.eta_min_days,
    etaMaxDays: rule.eta_max_days,
    priority: rule.priority,
    zoneId: rule.zone_id,
    vendorId: rule.vendor_id,
    providerId: rule.provider_id,
    isActive: rule.is_active,
    effectiveFrom: rule.effective_from,
    effectiveTo: rule.effective_to,
  };
}

export interface DeliveryOption {
  method: DeliveryMethodType;
  serviceLevel: DeliveryServiceLevel | null;
  providerCode: string | null;
  providerName: string | null;
  quoteRef: string;
  amount: number;
  currency: string;
  isEstimate: boolean;
  source: 'PRICING_RULE' | 'PROVIDER_QUOTE';
  etaMinDays: number | null;
  etaMaxDays: number | null;
  etaLabel: string | null;
  breakdown: Array<{ label: string; amount: number }>;
  expiresAt: string;
  notes: string[];
}

function etaText(min?: number | null, max?: number | null): string | null {
  if (min == null || max == null) return null;
  return min === max ? `${min} working day(s)` : `${min}–${max} working days`;
}

function addressPayload(address: DeliveryAddressInput, fallbackName?: string | null): AddressPayload {
  return {
    name: address.recipientName ?? fallbackName ?? null,
    phone: address.phone ?? null,
    email: address.email ?? null,
    line1: address.line1 ?? address.landmark ?? '',
    line2: address.line2 ?? null,
    landmark: address.landmark ?? null,
    city: address.city,
    state: address.state,
    postcode: address.postcode ?? null,
    country: (address.country ?? 'NG').toUpperCase(),
    latitude: address.latitude ?? null,
    longitude: address.longitude ?? null,
  };
}

function parcelPayloads(parcels: ParcelInput[]): ParcelPayload[] {
  const summary = summariseParcels(parcels);
  return [
    {
      weightGrams: summary.chargeableWeightGrams,
      lengthCm: parcels.find((p) => p.lengthCm != null)?.lengthCm ?? null,
      widthCm: parcels.find((p) => p.widthCm != null)?.widthCm ?? null,
      heightCm: parcels.find((p) => p.heightCm != null)?.heightCm ?? null,
      size: summary.size,
      quantity: 1,
    },
  ];
}

/**
 * Persist a quote row and return it. All money comes from `price`/`providerQuote`.
 */
async function persistQuote(input: {
  tenantId: number | null;
  customerId: number;
  vendorId: number;
  address: DeliveryAddressInput;
  method: DeliveryMethodType;
  serviceLevel: DeliveryServiceLevel | null;
  parcels: ParcelInput[];
  cashOnDelivery: boolean;
  requestHash: string;
  orderSubtotal?: number | null;
  zoneId?: number | null;
  ruleId?: number | null;
  providerCode?: string | null;
  providerId?: number | null;
  providerQuoteRef?: string | null;
  source: 'PRICING_RULE' | 'PROVIDER_QUOTE';
  amount: number;
  providerAmount: number;
  subsidy: number;
  codFee: number;
  isEstimate: boolean;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  breakdown: Array<{ label: string; amount: number }>;
  parcelSize: string;
  expiresInMinutes: number;
  idempotencyKey?: string | null;
  notes: string[];
}) {
  const summary = summariseParcels(input.parcels);
  const expiresAt = new Date(Date.now() + input.expiresInMinutes * 60_000);
  return withTenantContext(deliveryPlatformContext('delivery.quote'), async (dbtx) => {
    if (input.idempotencyKey) {
      const existing = await dbtx.deliveryQuote.findUnique({ where: { idempotency_key: input.idempotencyKey } });
      if (existing) {
        if (existing.request_hash !== input.requestHash) {
          throw createError(409, 'QUOTE_IDEMPOTENCY_CONFLICT', 'This quote key was used for a different delivery request');
        }
        return existing;
      }
    }
    return dbtx.deliveryQuote.create({
      data: withTenantId({
        tenant_id: input.tenantId,
        quote_ref: quoteRef(),
        idempotency_key: input.idempotencyKey ?? null,
        customer_id: input.customerId,
        vendor_id: input.vendorId,
        provider_id: input.providerId ?? null,
        provider_code: input.providerCode ?? null,
        provider_quote_ref: input.providerQuoteRef ?? null,
        pricing_rule_id: input.ruleId ?? null,
        zone_id: input.zoneId ?? null,
        source: input.source,
        status: 'QUOTED',
        method: input.method,
        service_level: input.serviceLevel ?? undefined,
        parcel_size: input.parcelSize as never,
        currency: 'NGN',
        amount: input.amount,
        provider_amount: input.providerAmount,
        subsidy_amount: input.subsidy,
        cod_fee: input.codFee,
        breakdown: { lines: input.breakdown, notes: input.notes } as never,
        is_estimate: input.isEstimate,
        eta_min_days: input.etaMinDays,
        eta_max_days: input.etaMaxDays,
        origin: {},
        destination: {
          city: input.address.city,
          state: input.address.state,
          country: (input.address.country ?? 'NG').toUpperCase(),
          postcode: input.address.postcode ?? null,
        } as never,
        parcels: {
          items: input.parcels.map((p) => ({
            weightGrams: Math.round(Number(p.weightGrams ?? 0)),
            lengthCm: p.lengthCm ?? null,
            widthCm: p.widthCm ?? null,
            heightCm: p.heightCm ?? null,
          })),
          chargeableWeightGrams: summary.chargeableWeightGrams,
          volumetricWeightGrams: summary.volumetricWeightGrams,
          size: summary.size,
        } as never,
        request_hash: input.requestHash,
        expires_at: expiresAt,
      }),
    });
  });
}

export interface QuoteView {
  quoteRef: string;
  status: string;
  method: string;
  serviceLevel: string | null;
  providerCode: string | null;
  source: string;
  amount: number;
  currency: string;
  isEstimate: boolean;
  breakdown: Array<{ label: string; amount: number }>;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  etaText: string | null;
  expiresAt: string;
  notes: string[];
}

export function quoteView(quote: {
  quote_ref: string;
  status: string;
  method: string;
  service_level: string | null;
  provider_code: string | null;
  source: string;
  amount: unknown;
  currency: string;
  is_estimate: boolean;
  breakdown: unknown;
  eta_min_days: number | null;
  eta_max_days: number | null;
  expires_at: Date;
}): QuoteView {
  const breakdown = (quote.breakdown ?? {}) as { lines?: Array<{ label: string; amount: number }>; notes?: string[] };
  return {
    quoteRef: quote.quote_ref,
    status: quote.status,
    method: quote.method,
    serviceLevel: quote.service_level,
    providerCode: quote.provider_code,
    source: quote.source,
    amount: Number(quote.amount),
    currency: quote.currency,
    isEstimate: quote.is_estimate,
    breakdown: breakdown.lines ?? [],
    etaMinDays: quote.eta_min_days,
    etaMaxDays: quote.eta_max_days,
    etaText: etaText(quote.eta_min_days, quote.eta_max_days),
    expiresAt: quote.expires_at.toISOString(),
    notes: breakdown.notes ?? [],
  };
}

/** Try an authorized provider quotation. Returns null when the provider cannot quote. */
async function tryProviderQuote(
  provider: ResolvedProvider,
  input: {
    customerId: number;
    vendorId: number;
    address: DeliveryAddressInput;
    method: DeliveryMethodType;
    serviceLevel: DeliveryServiceLevel | null;
    parcels: ParcelInput[];
    cashOnDelivery: boolean;
    orderSubtotal?: number | null;
  },
  customerName?: string | null,
): Promise<AdapterQuoteResult | null> {
  if (!provider.capabilities.quotation) return null;
  try {
    assertCapability(provider, 'quotation');
  } catch {
    return null;
  }
  const result = await provider.adapter.quote!(
    {
      origin: addressPayload({ city: '', state: '', country: 'NG' } as DeliveryAddressInput),
      destination: addressPayload(input.address, customerName),
      method: input.method,
      serviceLevel: input.serviceLevel,
      parcels: parcelPayloads(input.parcels),
      declaredValue: null,
      codAmount: input.cashOnDelivery ? (input.orderSubtotal ?? null) : null,
    },
    provider.context,
  );
  return result;
}

/**
 * Create one quote for one method. Refuses (`409 DELIVERY_NOT_AVAILABLE`)
 * when no rule and no authorized provider can price the request.
 */
export async function createDeliveryQuote(input: QuoteRequestInput & { expiresInMinutes?: number }) {
  const policy = await getDeliveryPolicy();
  const method = input.method ?? 'HOME_DELIVERY';
  const serviceLevel = input.serviceLevel ?? null;
  const country = (input.address.country ?? 'NG').toUpperCase();

  if (!input.address.city?.trim() || !input.address.state?.trim()) {
    throw createError(400, 'DELIVERY_ADDRESS_INCOMPLETE', 'A delivery city and state are required for a quote');
  }
  if (method === 'PICKUP_POINT' && !policy.pickup_points_enabled) {
    throw createError(409, 'DELIVERY_METHOD_UNAVAILABLE', 'Pickup points are not operational on WMPC yet');
  }
  if (input.cashOnDelivery && !policy.cod_enabled) {
    throw createError(409, 'COD_NOT_ENABLED', 'Cash on delivery is not enabled on WMPC');
  }

  const built = input.parcels?.length
    ? { parcels: input.parcels, weightDeclared: true, hazmat: false, requiresColdChain: false }
    : await buildParcelsFromCart(input.items ?? []);
  if (built.parcels.length === 0) {
    throw createError(400, 'DELIVERY_PARCELS_MISSING', 'Add at least one item before requesting a delivery quote');
  }

  // The quote belongs to the customer's tenant: a NULL-tenant platform row
  // would be invisible to the customer's own checkout transaction under RLS.
  const customerTenantId = await resolveDeliveryUserTenant(input.customerId);

  const requestHash = deliveryRequestHash({
    vendorId: input.vendorId,
    method,
    serviceLevel,
    address: input.address,
    parcels: built.parcels,
    cashOnDelivery: Boolean(input.cashOnDelivery),
    providerCode: input.providerCode ?? null,
  });

  const notes: string[] = [];
  if (!built.weightDeclared) {
    notes.push('Some items have no declared shipping weight — the fee is an estimate based on configured rates.');
  }
  if (built.hazmat) notes.push('This order contains items requiring special handling.');
  if (built.requiresColdChain) notes.push('This order contains temperature-sensitive items; only cold-chain capable services are offered.');

  const zones = await resolveZones(input.address);
  const zoneIds = zones.map((z) => z.id);

  // ---- Path 1: an explicitly requested authorized provider ----
  if (input.providerCode) {
    const provider = await resolveProvider({ code: input.providerCode });
    const quoted = await tryProviderQuote(
      provider,
      { ...input, method, serviceLevel, parcels: built.parcels, cashOnDelivery: Boolean(input.cashOnDelivery) },
      undefined,
    );
    if (!quoted || !quoted.ok) {
      throw createError(
        409,
        'DELIVERY_PROVIDER_QUOTE_FAILED',
        `${provider.name} could not quote this delivery${quoted?.reason ? ` (${quoted.reason})` : ''}`,
      );
    }
    const quote = await persistQuote({
      tenantId: customerTenantId,
      customerId: input.customerId,
      vendorId: input.vendorId,
      address: input.address,
      method,
      serviceLevel,
      parcels: built.parcels,
      cashOnDelivery: Boolean(input.cashOnDelivery),
      requestHash,
      orderSubtotal: input.orderSubtotal,
      providerCode: provider.code,
      providerId: provider.id,
      providerQuoteRef: quoted.quoteRef ?? null,
      source: 'PROVIDER_QUOTE',
      amount: quoted.amount,
      providerAmount: quoted.providerAmount,
      subsidy: 0,
      codFee: 0,
      isEstimate: false,
      etaMinDays: quoted.etaMinDays ?? null,
      etaMaxDays: quoted.etaMaxDays ?? null,
      breakdown: quoted.breakdown ?? [{ label: `${provider.name} delivery`, amount: quoted.amount }],
      parcelSize: summariseParcels(built.parcels).size,
      expiresInMinutes: Math.min(input.expiresInMinutes ?? policy.max_quote_age_minutes, 24 * 60),
      idempotencyKey: input.idempotencyKey ?? null,
      notes,
    });
    return quote;
  }

  // ---- Path 2: configured pricing rules ----
  const rules = await withFreshTenantContext(deliveryPlatformContext('delivery.quote'), (dbtx) =>
    dbtx.deliveryPricingRule.findMany({
      where: { is_active: true, provider_id: null, OR: [{ vendor_id: null }, { vendor_id: input.vendorId }] },
      orderBy: [{ priority: 'asc' }, { id: 'asc' }],
    }),
  );

  const priced: PriceResult = priceDelivery(
    {
      method,
      serviceLevel,
      origin: { country: 'NG' },
      destination: { country, state: input.address.state, city: input.address.city, postcode: input.address.postcode ?? null },
      parcels: built.parcels,
      distanceKm: input.distanceKm ?? null,
      orderSubtotal: input.orderSubtotal ?? null,
      cashOnDelivery: Boolean(input.cashOnDelivery),
      vendorId: input.vendorId,
      zoneIds,
    },
    { rules: rules.map((r) => toRuleInput(r as never)), policy: policyInput(policy) },
  );

  if (priced.ok) {
    const quote = await persistQuote({
      tenantId: customerTenantId,
      customerId: input.customerId,
      vendorId: input.vendorId,
      address: input.address,
      method,
      serviceLevel,
      parcels: built.parcels,
      cashOnDelivery: Boolean(input.cashOnDelivery),
      requestHash,
      orderSubtotal: input.orderSubtotal,
      zoneId: priced.ruleId != null ? (rules.find((r) => r.id === priced.ruleId)?.zone_id ?? null) : null,
      ruleId: priced.ruleId ?? null,
      source: 'PRICING_RULE',
      amount: priced.amount,
      providerAmount: priced.providerAmount,
      subsidy: priced.subsidy,
      codFee: priced.codFee,
      isEstimate: priced.isEstimate || !built.weightDeclared,
      etaMinDays: priced.etaMinDays ?? null,
      etaMaxDays: priced.etaMaxDays ?? null,
      breakdown: priced.breakdown.map((b) => ({ label: b.label, amount: b.amount })),
      parcelSize: priced.parcelSize,
      expiresInMinutes: input.expiresInMinutes ?? policy.max_quote_age_minutes,
      idempotencyKey: input.idempotencyKey ?? null,
      notes,
    });
    return quote;
  }

  // ---- Path 3: live quotation from an authorized provider covering the zone ----
  const providers = await listEnabledProviders();
  const covering = providers.filter((p) => {
    if (!p.capabilities.quotation) return false;
    const providerZones = zones.filter((z) => z.provider_id === p.id);
    return providerZones.length > 0;
  });
  for (const provider of covering) {
    const quoted = await tryProviderQuote(provider, { ...input, method, serviceLevel, parcels: built.parcels, cashOnDelivery: Boolean(input.cashOnDelivery) });
    if (!quoted?.ok) continue;
    return persistQuote({
      tenantId: customerTenantId,
      customerId: input.customerId,
      vendorId: input.vendorId,
      address: input.address,
      method,
      serviceLevel,
      parcels: built.parcels,
      cashOnDelivery: Boolean(input.cashOnDelivery),
      requestHash,
      orderSubtotal: input.orderSubtotal,
      providerCode: provider.code,
      providerId: provider.id,
      providerQuoteRef: quoted.quoteRef ?? null,
      source: 'PROVIDER_QUOTE',
      amount: quoted.amount,
      providerAmount: quoted.providerAmount,
      subsidy: 0,
      codFee: 0,
      isEstimate: false,
      etaMinDays: quoted.etaMinDays ?? null,
      etaMaxDays: quoted.etaMaxDays ?? null,
      breakdown: quoted.breakdown ?? [{ label: `${provider.name} delivery`, amount: quoted.amount }],
      parcelSize: summariseParcels(built.parcels).size,
      expiresInMinutes: input.expiresInMinutes ?? policy.max_quote_age_minutes,
      idempotencyKey: input.idempotencyKey ?? null,
      notes,
    });
  }

  throw createError(
    409,
    'DELIVERY_NOT_AVAILABLE',
    priced.message ?? 'No delivery option is available for this destination',
  );
}

/**
 * All delivery options for a destination, each backed by a stored quote.
 * The checkout renders exactly this list — it cannot invent an option.
 */
export async function listDeliveryOptions(input: QuoteRequestInput): Promise<{ options: DeliveryOption[]; notes: string[] }> {
  const policy = await getDeliveryPolicy();
  const methods: Array<{ method: DeliveryMethodType; serviceLevel: DeliveryServiceLevel | null }> = [
    { method: 'HOME_DELIVERY', serviceLevel: (input.serviceLevel as DeliveryServiceLevel) ?? 'STANDARD' },
  ];
  if (policy.pickup_points_enabled) methods.push({ method: 'PICKUP_POINT', serviceLevel: 'STANDARD' });

  const options: DeliveryOption[] = [];
  const notes = new Set<string>();
  let lastError: unknown = null;

  for (const candidate of methods) {
    try {
      const quote = await createDeliveryQuote({ ...input, ...candidate, idempotencyKey: null });
      const view = quoteView(quote as never);
      for (const note of view.notes) notes.add(note);
      options.push({
        method: candidate.method,
        serviceLevel: candidate.serviceLevel,
        providerCode: view.providerCode,
        providerName: view.providerCode,
        quoteRef: view.quoteRef,
        amount: view.amount,
        currency: view.currency,
        isEstimate: view.isEstimate,
        source: view.source as 'PRICING_RULE' | 'PROVIDER_QUOTE',
        etaMinDays: view.etaMinDays,
        etaMaxDays: view.etaMaxDays,
        etaLabel: view.etaText,
        breakdown: view.breakdown,
        expiresAt: view.expiresAt,
        notes: view.notes,
      });
    } catch (error) {
      lastError = error;
    }
  }

  if (options.length === 0) {
    const message = lastError instanceof Error ? lastError.message : 'No delivery option is available for this destination';
    throw createError(409, 'DELIVERY_NOT_AVAILABLE', message);
  }
  return { options, notes: Array.from(notes) };
}

/** Fetch a quote the caller owns (customer) — 404 for anyone else's quote. */
export async function getQuoteForCustomer(quoteRef: string, customerId: number) {
  return withFreshTenantContext(deliveryPlatformContext('delivery.quote.read'), async (dbtx) => {
    const quote = await dbtx.deliveryQuote.findUnique({ where: { quote_ref: quoteRef } });
    if (!quote || quote.customer_id !== customerId) {
      throw createError(404, 'DELIVERY_QUOTE_NOT_FOUND', 'Delivery quote not found');
    }
    return quote;
  });
}

export class QuoteValidationError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = 'QuoteValidationError';
  }
}

/**
 * Checkout gate. Called by order creation INSIDE the order transaction.
 *
 * Verifies: quote ownership, usable status, expiry, the request hash of the
 * delivery actually being ordered, and that the charged amount equals the
 * stored quote amount. A tampered shipping fee is rejected, not corrected.
 */
export async function validateQuoteForCheckout(input: {
  quoteRef: string;
  customerId: number;
  vendorId: number;
  /**
   * The amount the browser displayed. Optional: when supplied it MUST equal the
   * stored quote (a tampered fee is rejected). The amount actually charged is
   * always the quote's, so omitting it is safe — sending a wrong one is not.
   */
  clientShippingFee?: number | null;
  method: string;
  serviceLevel?: string | null;
  address: { city: string; state: string; country?: string | null; postcode?: string | null; line1?: string | null; latitude?: number | null; longitude?: number | null };
  parcels: ParcelInput[];
  cashOnDelivery?: boolean;
}): Promise<{ quote: Awaited<ReturnType<typeof getQuoteForCustomer>>; amount: number }> {
  const quote = await withFreshTenantContext(deliveryPlatformContext('delivery.quote.validate'), async (dbtx) =>
    dbtx.deliveryQuote.findUnique({ where: { quote_ref: input.quoteRef } }),
  );
  if (!quote || quote.customer_id !== input.customerId) {
    throw new QuoteValidationError('DELIVERY_QUOTE_NOT_FOUND', 'Delivery quote not found');
  }
  if (quote.vendor_id !== input.vendorId) {
    throw new QuoteValidationError('DELIVERY_QUOTE_VENDOR_MISMATCH', 'This delivery quote belongs to another vendor');
  }
  const expectedHash = deliveryRequestHash({
    vendorId: input.vendorId,
    method: input.method,
    serviceLevel: input.serviceLevel ?? null,
    address: input.address,
    parcels: input.parcels,
    cashOnDelivery: Boolean(input.cashOnDelivery),
    providerCode: quote.provider_code,
  });
  const check = quoteMatchesOrder({
    quotedAmount: Number(quote.amount),
    orderShippingFee: input.clientShippingFee == null ? Number(quote.amount) : Number(input.clientShippingFee),
    quoteRequestHash: quote.request_hash,
    expectedRequestHash: expectedHash,
    quoteExpiresAt: quote.expires_at,
    quoteStatus: quote.status,
  });
  if (!check.ok) {
    const messages: Record<string, string> = {
      amount_mismatch: 'The delivery fee does not match the quoted amount',
      request_changed: 'The delivery address or parcels changed after quoting — request a new delivery quote',
      quote_expired: 'The delivery quote has expired — request a new quote',
      quote_not_usable: 'This delivery quote is no longer usable',
    };
    throw new QuoteValidationError(`DELIVERY_QUOTE_${String(check.reason).toUpperCase()}`, messages[String(check.reason)] ?? 'Delivery quote is invalid');
  }
  return { quote, amount: Number(quote.amount) };
}

/** Mark a quote consumed once the order that used it exists. */
export async function consumeQuote(tx: { deliveryQuote: { updateMany: (args: unknown) => Promise<{ count: number }> } }, quoteRef: string, orderId: number): Promise<void> {
  await tx.deliveryQuote.updateMany({
    where: { quote_ref: quoteRef, status: { in: ['QUOTED', 'SELECTED'] } },
    data: { status: 'CONSUMED', order_id: orderId, consumed_at: new Date() },
  });
}

/** Expire stale quotes (interval job). Never mutates a consumed quote. */
export async function expireStaleQuotes(now: Date = new Date()): Promise<number> {
  return withTenantContext(deliveryPlatformContext('delivery.quote.expire'), async (dbtx) => {
    const result = await dbtx.deliveryQuote.updateMany({
      where: { status: { in: ['DRAFT', 'QUOTED', 'SELECTED'] }, expires_at: { lt: now } },
      data: { status: 'EXPIRED' },
    });
    return result.count;
  });
}
