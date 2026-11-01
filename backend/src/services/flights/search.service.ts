// ============================================================
// WMPC Flight Platform — search orchestration
//
// One search fans out to every eligible supplier concurrently,
// normalises each supplier's inventory to NormalizedOffer, prices
// it (markup + FX snapshot), de-duplicates and persists the offers
// so checkout can revalidate the exact quote.
//
// Truthfulness and failure properties:
//   · only enabled suppliers are queried; partial supplier failure
//     is reported, not hidden, and a search with zero successful
//     suppliers fails loudly instead of returning fake inventory;
//   · offers from a failed supplier never appear;
//   · every client-visible offer reference is opaque and maps to a
//     stored supplier snapshot — the client can never invent a fare.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import crypto from 'node:crypto';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { getAdapter } from './providers/index.js';
import {
  buildSupplierContext,
  eligibleSuppliers,
  ensureFlightCatalogue,
  flightPlatformContext,
} from './supplier.service.js';
import { priceQuote, selectMarkupRule, supportedChargeCurrencies, methodsForCurrency, type MarkupRuleInput } from './money.js';
import { roundMoney } from './http.js';
import type {
  CabinClass,
  FlightCategory,
  FlightSearchQuery,
  NormalizedOffer,
  TripType,
} from './types.js';
import { CABIN_CLASSES, TRIP_TYPES } from './types.js';

const prisma = new PrismaClient(prismaClientOptions());

const MAX_OFFERS = 150;
const OFFER_TTL_MINUTES = 30;

export interface FlightSearchInput {
  tripType: TripType;
  slices: Array<{ origin: string; destination: string; date: string }>;
  cabin?: CabinClass;
  adults?: number;
  children?: number;
  infants?: number;
  currency?: string;
  airlineCode?: string;
  directOnly?: boolean;
  /** Flexible-date window (±N days) — when set the response includes per-date cheapest fares. */
  flexibleDays?: number;
}

export interface ClientSegment {
  airlineCode: string;
  airlineName: string;
  flightNumber: string;
  operatingAirlineCode?: string;
  operatingAirlineName?: string;
  origin: string;
  destination: string;
  originName?: string;
  destinationName?: string;
  departAt: string;
  arriveAt: string;
  durationMinutes: number;
  aircraft?: string;
  cabin: CabinClass;
  bookingClass?: string;
  fareBasis?: string;
  baggage?: { checked?: string | null; cabin?: string | null };
  stops: number;
}

export interface ClientOffer {
  offerRef: string;
  supplier: { code: string; name: string; tier: 'SANDBOX' | 'LIVE' | 'SANDBOX_MODE' };
  airlineCode: string;
  airlineName: string;
  airlineLogoUrl: string | null;
  tripType: TripType;
  cabin: CabinClass;
  currency: string;
  supplierCurrency: string;
  supplierTotal: number;
  baseFare: number;
  taxes: number;
  markup: number;
  serviceFee: number;
  totalAmount: number;
  chargeCurrency: string;
  chargeAmount: number;
  fxRate: number;
  pricePerAdult: number;
  fareBrand?: string;
  baggage: Record<string, string>;
  fareRules: { refundable?: boolean | null; changeable?: boolean | null; conditions: string[] };
  slices: Array<{
    direction: string;
    origin: string;
    destination: string;
    departDate: string;
    durationMinutes: number;
    stops: number;
    segments: ClientSegment[];
  }>;
  seatsRemaining?: number | null;
  expiresAt: string;
  validatingAirlines: string[];
  deepLink?: string;
}

export interface SupplierOutcome {
  supplierCode: string;
  supplierName: string;
  ok: boolean;
  offerCount: number;
  latencyMs: number;
  error?: string;
}

export interface FlightSearchResult {
  searchRef: string;
  category: FlightCategory;
  tripType: TripType;
  cabin: CabinClass;
  query: FlightSearchQuery;
  offers: ClientOffer[];
  suppliers: SupplierOutcome[];
  currency: string;
  chargeCurrencies: string[];
  paymentMethods: string[];
  flexibleDates?: Array<{ date: string; cheapest: { totalAmount: number; currency: string; airlineCode: string } | null }>;
  expiresAt: string;
  disclaimer: string;
}

// ---- Validation -------------------------------------------------------------

function isoDate(value: string): string {
  const text = String(value ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw createError(400, 'INVALID_DATE', 'Dates must be YYYY-MM-DD');
  }
  const date = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) throw createError(400, 'INVALID_DATE', 'Invalid date');
  return text;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface ValidatedSearch {
  query: FlightSearchQuery;
  category: FlightCategory;
  chargeCurrency: string;
  flexibleDays: number;
}

export async function validateSearchInput(input: FlightSearchInput): Promise<ValidatedSearch> {
  const tripType = String(input.tripType ?? '').toUpperCase() as TripType;
  if (!TRIP_TYPES.includes(tripType)) {
    throw createError(400, 'INVALID_TRIP_TYPE', 'tripType must be ONE_WAY, RETURN or MULTI_CITY');
  }
  const cabin = (input.cabin ?? 'ECONOMY') as CabinClass;
  if (!CABIN_CLASSES.includes(cabin)) {
    throw createError(400, 'INVALID_CABIN', 'cabin must be ECONOMY, PREMIUM_ECONOMY, BUSINESS or FIRST');
  }
  const adults = Number(input.adults ?? 1);
  const children = Number(input.children ?? 0);
  const infants = Number(input.infants ?? 0);
  if (!Number.isInteger(adults) || adults < 1 || adults > 9) {
    throw createError(400, 'INVALID_PASSENGERS', 'adults must be between 1 and 9');
  }
  if (!Number.isInteger(children) || children < 0 || children > 8) {
    throw createError(400, 'INVALID_PASSENGERS', 'children must be between 0 and 8');
  }
  if (!Number.isInteger(infants) || infants < 0 || infants > adults) {
    throw createError(400, 'INVALID_PASSENGERS', 'infants must be between 0 and the number of adults');
  }
  if (adults + children + infants > 9) {
    throw createError(400, 'INVALID_PASSENGERS', 'A maximum of 9 passengers is supported in one booking');
  }

  const slices = Array.isArray(input.slices) ? input.slices : [];
  const expectedSlices = tripType === 'MULTI_CITY' ? slices.length : tripType === 'RETURN' ? 2 : 1;
  if (tripType === 'MULTI_CITY' && (slices.length < 2 || slices.length > 5)) {
    throw createError(400, 'INVALID_SLICES', 'Multi-city requires between 2 and 5 slices');
  }
  if (slices.length !== expectedSlices) {
    throw createError(400, 'INVALID_SLICES', `${tripType} requires exactly ${expectedSlices} slice(s)`);
  }

  const normalizedSlices = slices.map((slice) => {
    const origin = String(slice.origin ?? '').trim().toUpperCase();
    const destination = String(slice.destination ?? '').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination)) {
      throw createError(400, 'INVALID_AIRPORT', 'Origin and destination must be three-letter IATA airport codes');
    }
    if (origin === destination) throw createError(400, 'INVALID_ROUTE', 'Origin and destination must differ');
    const date = isoDate(slice.date);
    if (date < todayIso()) throw createError(400, 'INVALID_DATE', 'Departure date cannot be in the past');
    return { origin, destination, date };
  });
  if (tripType === 'RETURN' && normalizedSlices[1].date < normalizedSlices[0].date) {
    throw createError(400, 'INVALID_DATE', 'Return date cannot be before the departure date');
  }
  if (tripType === 'RETURN') {
    const out = normalizedSlices[0];
    const back = normalizedSlices[1];
    if (out.destination !== back.origin || out.origin !== back.destination) {
      throw createError(400, 'INVALID_ROUTE', 'A return trip must fly back from the outbound destination');
    }
  }

  await ensureFlightCatalogue();
  const codes = [...new Set(normalizedSlices.flatMap((slice) => [slice.origin, slice.destination]))];
  const airports = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightAirport.findMany({ where: { code: { in: codes }, is_active: true } }),
  );
  if (airports.length !== codes.length) {
    const known = new Set(airports.map((airport) => airport.code));
    const unknown = codes.filter((code) => !known.has(code));
    throw createError(400, 'UNKNOWN_AIRPORT', `Unsupported airport code(s): ${unknown.join(', ')}`);
  }
  const domesticSet = new Set(airports.filter((airport) => airport.is_domestic_ng).map((airport) => airport.code));
  const category: FlightCategory = normalizedSlices.every((slice) =>
    domesticSet.has(slice.origin) && domesticSet.has(slice.destination),
  ) ? 'DOMESTIC' : 'INTERNATIONAL';

  const requestedCurrency = String(input.currency ?? 'NGN').toUpperCase();
  const supported = supportedChargeCurrencies();
  if (!supported.includes(requestedCurrency)) {
    throw createError(400, 'UNSUPPORTED_CURRENCY', `Charge currency must be one of: ${supported.join(', ')}`);
  }
  const airlineCode = input.airlineCode ? String(input.airlineCode).toUpperCase() : undefined;
  if (airlineCode && !/^[A-Z0-9]{2}$/.test(airlineCode)) {
    throw createError(400, 'INVALID_AIRLINE', 'airlineCode must be a two-character IATA code');
  }

  const flexibleDays = Math.max(0, Math.min(3, Number(input.flexibleDays ?? 0) || 0));
  return {
    category,
    chargeCurrency: requestedCurrency,
    flexibleDays,
    query: {
      tripType,
      slices: normalizedSlices,
      cabin,
      adults,
      children,
      infants,
      currency: requestedCurrency,
      airlineCode,
      directOnly: Boolean(input.directOnly),
    },
  };
}

// ---- Helpers ----------------------------------------------------------------

function offerTier(supplierCode: string, environment: string): ClientOffer['supplier']['tier'] {
  if (supplierCode === 'SANDBOX') return 'SANDBOX';
  return environment === 'live' ? 'LIVE' : 'SANDBOX_MODE';
}

function deepLink(offer: NormalizedOffer): string {
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(
    `Flights from ${offer.slices[0]?.origin} to ${offer.slices[0]?.destination} on ${offer.slices[0]?.departDate}`,
  )}`;
}

export async function loadMarkupRules(): Promise<Array<MarkupRuleInput & { id: number }>> {
  const rows = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightMarkupRule.findMany({ where: { is_active: true }, orderBy: [{ priority: 'asc' }, { id: 'asc' }] }),
  );
  return rows.map((row) => ({
    id: row.id,
    supplierId: row.supplier_id,
    airlineCode: row.airline_code,
    origin: row.origin,
    destination: row.destination,
    cabin: row.cabin,
    category: row.category,
    commissionPercent: Number(row.commission_percent),
    markupPercent: Number(row.markup_percent),
    markupFixed: Number(row.markup_fixed),
    priority: row.priority,
  }));
}

export function toClientOffer(offer: NormalizedOffer, pricing: {
  currency: string;
  supplierCurrency: string;
  supplierTotal: number;
  totalAmount: number;
  markupAmount: number;
  commissionAmount: number;
  chargeCurrency: string;
  chargeAmount: number;
  fxRate: number;
}, meta: { supplierName: string; environment: string; airlineLogoUrl: string | null; offerRef: string; expiresAt?: string }): ClientOffer {
  const firstSlice = offer.slices[0];
  const segments = firstSlice?.segments ?? [];
  const totalPax = Math.max(1, offer.passengers.reduce((sum, p) => sum + p.count, 0));
  return {
    offerRef: meta.offerRef,
    supplier: {
      code: offer.supplierCode,
      name: meta.supplierName,
      tier: offerTier(offer.supplierCode, meta.environment),
    },
    airlineCode: offer.validatingAirlines[0] ?? segments[0]?.airlineCode ?? 'UN',
    airlineName: segments[0]?.airlineName ?? offer.validatingAirlines[0] ?? 'Airline',
    airlineLogoUrl: meta.airlineLogoUrl,
    tripType: offer.tripType,
    cabin: offer.cabin,
    currency: pricing.supplierCurrency,
    supplierCurrency: pricing.supplierCurrency,
    supplierTotal: roundMoney(pricing.supplierTotal),
    baseFare: roundMoney(offer.baseAmount ?? pricing.supplierTotal - (offer.taxAmount ?? 0)),
    taxes: roundMoney(offer.taxAmount ?? 0),
    markup: roundMoney(pricing.markupAmount),
    serviceFee: roundMoney(pricing.markupAmount),
    totalAmount: roundMoney(pricing.totalAmount),
    chargeCurrency: pricing.chargeCurrency,
    chargeAmount: roundMoney(pricing.chargeAmount),
    fxRate: pricing.fxRate,
    pricePerAdult: roundMoney(pricing.totalAmount / totalPax),
    fareBrand: offer.fareBrand,
    baggage: offer.baggage,
    fareRules: offer.fareRules,
    slices: offer.slices.map((slice) => ({
      direction: slice.direction,
      origin: slice.origin,
      destination: slice.destination,
      departDate: slice.departDate,
      durationMinutes: slice.durationMinutes,
      stops: Math.max(0, slice.segments.length - 1),
      segments: slice.segments.map((segment) => ({ ...segment })),
    })),
    seatsRemaining: offer.seatsRemaining ?? null,
    expiresAt: meta.expiresAt ?? offer.expiresAt,
    validatingAirlines: offer.validatingAirlines,
    deepLink: deepLink(offer),
  };
}

function dedupeKey(offer: NormalizedOffer): string {
  const signature = offer.slices
    .map((slice) => slice.segments.map((segment) => `${segment.airlineCode}${segment.flightNumber}${segment.departAt}`).join('|'))
    .join('/');
  return `${signature}#${offer.cabin}#${offer.currency}#${offer.supplierTotal.toFixed(2)}`;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(createError(504, 'SUPPLIER_TIMEOUT', `${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function recordSupplierTransaction(input: {
  tenantContext: ReturnType<typeof getServiceContext>;
  supplierId: number;
  operation: string;
  status: 'SUCCESS' | 'FAILED';
  latencyMs: number;
  bookingId?: number;
  requestHash?: string;
  responseHash?: string;
  errorCode?: string;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}) {
  await withTenantContext(input.tenantContext, (db) =>
    db.flightSupplierTransaction.create({
      data: withTenantId({
        booking_id: input.bookingId,
        supplier_id: input.supplierId,
        operation: input.operation,
        status: input.status,
        request_hash: input.requestHash,
        response_hash: input.responseHash,
        latency_ms: input.latencyMs,
        error_code: input.errorCode,
        error_message: input.errorMessage?.slice(0, 500),
        metadata: JSON.parse(JSON.stringify(input.metadata ?? {})) as Prisma.InputJsonValue,
      }),
    }),
  ).catch(() => undefined);
}

// ---- Search -----------------------------------------------------------------

export async function searchFlights(input: FlightSearchInput): Promise<FlightSearchResult> {
  const started = Date.now();
  const { query, category, chargeCurrency, flexibleDays } = await validateSearchInput(input);
  const suppliers = await eligibleSuppliers({ category, airlineCode: query.airlineCode });
  if (suppliers.length === 0) {
    throw createError(
      503,
      'NO_FLIGHT_SUPPLIER',
      'No flight supplier is enabled for this market. An administrator must add supplier credentials and enable a supplier in Admin → Flights.',
    );
  }

  const context = getServiceContext('flights.search');
  const rules = await loadMarkupRules();
  const logos = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightAirlineProfile.findMany({ select: { iata_code: true, logo_url: true } }),
  );
  const logoMap = new Map(logos.map((logo) => [logo.iata_code, logo.logo_url]));

  const outcomes: SupplierOutcome[] = [];
  const collected: Array<{ offer: NormalizedOffer; supplierId: number; supplierName: string; environment: string; configuredMarkup: { commissionPercent: number; markupPercent: number; markupFixed: number }; expiresAt: string }> = [];

  await Promise.all(suppliers.map(async (supplier) => {
    const supplierStarted = Date.now();
    try {
      const ctx = await buildSupplierContext(supplier.code);
      const adapter = getAdapter(supplier.code);
      const offers = await withTimeout(
        adapter.search(ctx, query),
        Math.max(supplier.timeoutMs + 5000, 15000),
        supplier.name,
      );
      const latencyMs = Date.now() - supplierStarted;
      outcomes.push({
        supplierCode: supplier.code,
        supplierName: supplier.name,
        ok: true,
        offerCount: offers.length,
        latencyMs,
      });
      const row = await withTenantContext(flightPlatformContext(), (db) =>
        db.flightSupplier.findUnique({ where: { id: supplier.id } }),
      );
      for (const offer of offers) {
        if (!offer.supplierOfferId || !Number.isFinite(offer.supplierTotal) || offer.supplierTotal <= 0) continue;
        collected.push({
          offer,
          supplierId: supplier.id,
          supplierName: supplier.name,
          environment: supplier.environment,
          configuredMarkup: {
            commissionPercent: Number(row?.commission_percent ?? 0),
            markupPercent: Number(row?.markup_percent ?? 0),
            markupFixed: Number(row?.markup_fixed ?? 0),
          },
          expiresAt: offer.expiresAt,
        });
      }
      await recordSupplierTransaction({
        tenantContext: context,
        supplierId: supplier.id,
        operation: 'SEARCH',
        status: 'SUCCESS',
        latencyMs,
        metadata: { category, tripType: query.tripType, offerCount: offers.length },
      });
    } catch (error) {
      const latencyMs = Date.now() - supplierStarted;
      const message = error instanceof Error ? error.message : 'search failed';
      outcomes.push({
        supplierCode: supplier.code,
        supplierName: supplier.name,
        ok: false,
        offerCount: 0,
        latencyMs,
        error: message.slice(0, 300),
      });
      await recordSupplierTransaction({
        tenantContext: context,
        supplierId: supplier.id,
        operation: 'SEARCH',
        status: 'FAILED',
        latencyMs,
        errorCode: (error as { code?: string }).code,
        errorMessage: message,
        metadata: { category, tripType: query.tripType },
      });
    }
  }));

  const succeeded = outcomes.filter((outcome) => outcome.ok);
  if (succeeded.length === 0) {
    throw createError(
      502,
      'FLIGHT_SUPPLIERS_UNAVAILABLE',
      `All enabled flight suppliers failed: ${outcomes.map((o) => `${o.supplierName}: ${o.error ?? 'unknown error'}`).join('; ')}`,
    );
  }

  // Price, de-duplicate (cheapest wins), and sort.
  const byKey = new Map<string, { offer: NormalizedOffer; client: ClientOffer; supplierId: number; commission: number }>();
  for (const item of collected) {
    if (new Date(item.offer.expiresAt).getTime() < Date.now()) continue;
    const key = dedupeKey(item.offer);
    const rule = selectMarkupRule(rules, {
      supplierId: item.supplierId,
      airlineCode: item.offer.validatingAirlines[0] ?? item.offer.slices[0]?.segments[0]?.airlineCode ?? 'UN',
      origin: item.offer.slices[0]?.origin ?? query.slices[0].origin,
      destination: item.offer.slices[0]?.destination ?? query.slices[0].destination,
      cabin: item.offer.cabin,
      category,
    });
    const pricing = await priceQuote({
      supplierTotal: item.offer.supplierTotal,
      supplierCurrency: item.offer.currency,
      chargeCurrency,
      rule,
      fallback: item.configuredMarkup,
    });
    const offerRef = `FLO-${crypto.randomBytes(12).toString('hex')}`;
    const client = toClientOffer(item.offer, {
      currency: pricing.chargeCurrency,
      supplierCurrency: pricing.supplierCurrency,
      supplierTotal: pricing.supplierTotal,
      totalAmount: pricing.customerTotalSupplierCurrency,
      markupAmount: pricing.markupAmountSupplierCurrency,
      commissionAmount: pricing.commissionAmountSupplierCurrency,
      chargeCurrency,
      chargeAmount: pricing.chargeAmount,
      fxRate: pricing.fxRate,
    }, {
      supplierName: item.supplierName,
      environment: item.environment,
      airlineLogoUrl: logoMap.get(item.offer.validatingAirlines[0] ?? '') ?? null,
      offerRef,
      expiresAt: item.expiresAt,
    });
    const existing = byKey.get(key);
    if (existing && existing.client.chargeAmount <= client.chargeAmount) continue;
    byKey.set(key, {
      offer: item.offer,
      client,
      supplierId: item.supplierId,
      commission: pricing.commissionAmountSupplierCurrency,
    });
  }
  const priced = [...byKey.values()];

  priced.sort((a, b) =>
    a.client.chargeAmount - b.client.chargeAmount
    || a.offer.slices[0]?.durationMinutes - b.offer.slices[0]?.durationMinutes,
  );
  const finalOffers = priced.slice(0, MAX_OFFERS);

  const searchRef = `FLS-${crypto.randomBytes(10).toString('hex')}`;
  const expiresAt = new Date(Date.now() + OFFER_TTL_MINUTES * 60_000);
  const search = await withTenantContext(context, (db) =>
    db.flightSearchRequest.create({
      data: withTenantId({
        search_ref: searchRef,
        user_id: context.userId ?? undefined,
        query: JSON.parse(JSON.stringify({ ...query, category, chargeCurrency })) as Prisma.InputJsonValue,
        trip_type: query.tripType,
        origin: query.slices[0].origin,
        destination: query.slices[0].destination,
        depart_date: new Date(`${query.slices[0].date}T00:00:00Z`),
        return_date: query.slices[1] ? new Date(`${query.slices[1].date}T00:00:00Z`) : undefined,
        cabin: query.cabin,
        adults: query.adults,
        children: query.children,
        infants: query.infants,
        currency: chargeCurrency,
        category,
        status: 'COMPLETED',
        suppliers_queried: JSON.parse(JSON.stringify(outcomes.map((o) => o.supplierCode))),
        suppliers_succeeded: JSON.parse(JSON.stringify(succeeded.map((o) => o.supplierCode))),
        suppliers_failed: JSON.parse(JSON.stringify(outcomes.filter((o) => !o.ok))),
        offer_count: finalOffers.length,
        duration_ms: Date.now() - started,
        expires_at: expiresAt,
      }),
    }),
  );

  if (finalOffers.length) {
    await withTenantContext(context, async (db) => {
      for (const item of finalOffers) {
        await db.flightOffer.create({
          data: withTenantId({
            search_id: search.id,
            supplier_id: item.supplierId,
            offer_ref: item.client.offerRef,
            supplier_offer_id: item.offer.supplierOfferId,
            airline_code: item.client.airlineCode,
            airline_name: item.client.airlineName,
            airline_logo_url: item.client.airlineLogoUrl,
            trip_type: query.tripType,
            cabin: item.offer.cabin,
            category,
            currency: item.offer.currency,
            base_amount: item.client.baseFare,
            tax_amount: item.client.taxes,
            supplier_total: item.client.supplierTotal,
            markup_amount: item.client.markup,
            commission_amount: item.commission,
            total_amount: item.client.totalAmount,
            charge_currency: chargeCurrency,
            charge_amount: item.client.chargeAmount,
            fx_rate: item.client.fxRate,
            fare_brand: item.offer.fareBrand,
            baggage: JSON.parse(JSON.stringify(item.offer.baggage)) as Prisma.InputJsonValue,
            fare_rules: JSON.parse(JSON.stringify(item.offer.fareRules)) as Prisma.InputJsonValue,
            itinerary: JSON.parse(JSON.stringify(item.client.slices)) as Prisma.InputJsonValue,
            segments: JSON.parse(JSON.stringify(item.client.slices.flatMap((slice) => slice.segments))) as Prisma.InputJsonValue,
            passenger_counts: JSON.parse(JSON.stringify({
              adults: query.adults, children: query.children, infants: query.infants,
            })) as Prisma.InputJsonValue,
            seats_remaining: item.offer.seatsRemaining ?? undefined,
            is_available: true,
            expires_at: new Date(item.client.expiresAt),
            raw: JSON.parse(JSON.stringify(item.offer.raw)) as Prisma.InputJsonValue,
          }),
        });
      }
    });
  }

  let flexibleDates: FlightSearchResult['flexibleDates'];
  if (flexibleDays > 0 && query.tripType !== 'MULTI_CITY') {
    flexibleDates = await flexibleDateCheapest({ ...input, flexibleDays: 0 }, flexibleDays).catch(() => undefined);
  }

  return {
    searchRef,
    category,
    tripType: query.tripType,
    cabin: query.cabin,
    query,
    offers: finalOffers.map((item) => item.client),
    suppliers: outcomes,
    currency: chargeCurrency,
    chargeCurrencies: supportedChargeCurrencies(),
    paymentMethods: methodsForCurrency(chargeCurrency),
    flexibleDates,
    expiresAt: expiresAt.toISOString(),
    disclaimer:
      'Prices are live supplier quotes, revalidated at checkout and before ticketing. '
      + (finalOffers.some((item) => item.client.supplier.tier === 'SANDBOX')
        ? 'Some results come from the WMPC contract sandbox (test mode) — not real airline inventory. '
        : '')
      + 'Baggage and fare conditions are shown per fare; airline schedules may change.',
  };
}

// ---- Flexible dates ---------------------------------------------------------

export async function flexibleDateCheapest(
  input: FlightSearchInput,
  windowDays = 3,
): Promise<Array<{ date: string; cheapest: { totalAmount: number; currency: string; airlineCode: string } | null }>> {
  const base = input.slices[0]?.date;
  if (!base) throw createError(400, 'INVALID_DATE', 'Flexible-date search needs a departure date');
  const center = new Date(`${base}T00:00:00Z`);
  const dates: string[] = [];
  for (let offset = -windowDays; offset <= windowDays; offset += 1) {
    const date = new Date(center.getTime() + offset * 86_400_000);
    const iso = date.toISOString().slice(0, 10);
    if (iso >= todayIso()) dates.push(iso);
  }
  const results = await Promise.all(dates.map(async (date) => {
    try {
      const search = await searchFlights({
        ...input,
        flexibleDays: 0,
        slices: input.slices.map((slice, index) => (index === 0 ? { ...slice, date } : slice)),
      });
      // Cheapest result that is not a sandbox quote when real suppliers answered.
      const real = search.offers.filter((offer) => offer.supplier.tier !== 'SANDBOX');
      const pool = real.length ? real : search.offers;
      const cheapest = pool.slice().sort((a, b) => a.chargeAmount - b.chargeAmount)[0];
      return {
        date,
        cheapest: cheapest
          ? { totalAmount: cheapest.chargeAmount, currency: cheapest.chargeCurrency, airlineCode: cheapest.airlineCode }
          : null,
      };
    } catch {
      return { date, cheapest: null };
    }
  }));
  return results;
}

// ---- Offer lookup / revalidation -------------------------------------------

export async function getStoredOffer(offerRef: string) {
  await ensureFlightCatalogue();
  const offer = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightOffer.findUnique({
      where: { offer_ref: String(offerRef) },
      include: { supplier: true },
    }),
  );
  if (!offer) throw createError(404, 'OFFER_NOT_FOUND', 'Flight offer not found — search again');
  return offer;
}

export interface RepriceResult {
  offer: Awaited<ReturnType<typeof getStoredOffer>>;
  changed: boolean;
  previousSupplierTotal: number;
  previousChargeAmount: number;
  currentSupplierTotal: number;
  currentChargeAmount: number;
  available: boolean;
  reason?: string;
}

/**
 * Revalidate a stored offer with the supplier immediately before checkout.
 * The client-visible price is never trusted: the supplier's current price is
 * fetched, the stored snapshot is updated, and a changed price is reported so
 * checkout can require explicit customer re-confirmation.
 */
export async function repriceOffer(offerRef: string): Promise<RepriceResult> {
  const stored = await getStoredOffer(offerRef);
  const context = getServiceContext('flights.search.reprice');
  const adapter = getAdapter(stored.supplier.code);
  const ctx = await buildSupplierContext(stored.supplier.code);
  const normalized: NormalizedOffer = {
    supplierCode: stored.supplier.code,
    supplierOfferId: stored.supplier_offer_id,
    tripType: stored.trip_type as TripType,
    cabin: stored.cabin as CabinClass,
    currency: stored.currency,
    supplierTotal: Number(stored.supplier_total),
    baseAmount: Number(stored.base_amount),
    taxAmount: Number(stored.tax_amount),
    slices: (stored.itinerary as unknown as NormalizedOffer['slices']) ?? [],
    passengers: [],
    baggage: (stored.baggage ?? {}) as Record<string, string>,
    fareRules: (stored.fare_rules ?? { cabin: null, conditions: [] }) as unknown as NormalizedOffer['fareRules'],
    expiresAt: stored.expires_at.toISOString(),
    seatsRemaining: stored.seats_remaining,
    validatingAirlines: [stored.airline_code],
    raw: stored.raw,
  };
  const started = Date.now();
  try {
    const repriced = await adapter.price(ctx, normalized);
    const rules = await loadMarkupRules();
    const category = stored.category === 'INTERNATIONAL' ? 'INTERNATIONAL' : 'DOMESTIC';
    const rule = selectMarkupRule(rules, {
      supplierId: stored.supplier_id,
      airlineCode: repriced.validatingAirlines[0] ?? stored.airline_code,
      origin: repriced.slices[0]?.origin ?? '',
      destination: repriced.slices[0]?.destination ?? '',
      cabin: repriced.cabin,
      category,
    });
    const pricing = await priceQuote({
      supplierTotal: repriced.supplierTotal,
      supplierCurrency: repriced.currency,
      chargeCurrency: stored.charge_currency,
      rule,
      fallback: {
        commissionPercent: Number(stored.supplier.commission_percent),
        markupPercent: Number(stored.supplier.markup_percent),
        markupFixed: Number(stored.supplier.markup_fixed),
      },
    });
    const changed = Math.abs(pricing.chargeAmount - Number(stored.charge_amount)) > 0.009;
    const updated = await withTenantContext(context, (db) =>
      db.flightOffer.update({
        where: { id: stored.id },
        data: {
          supplier_total: pricing.supplierTotal,
          base_amount: repriced.baseAmount ?? Number(stored.base_amount),
          tax_amount: repriced.taxAmount ?? Number(stored.tax_amount),
          markup_amount: pricing.markupAmountSupplierCurrency,
          commission_amount: pricing.commissionAmountSupplierCurrency,
          total_amount: pricing.customerTotalSupplierCurrency,
          charge_amount: pricing.chargeAmount,
          fx_rate: pricing.fxRate,
          currency: pricing.supplierCurrency,
          baggage: JSON.parse(JSON.stringify(repriced.baggage)) as Prisma.InputJsonValue,
          fare_rules: JSON.parse(JSON.stringify(repriced.fareRules)) as Prisma.InputJsonValue,
          raw: JSON.parse(JSON.stringify(repriced.raw)) as Prisma.InputJsonValue,
          expires_at: new Date(repriced.expiresAt),
          is_available: true,
        },
      }),
    );
    await recordSupplierTransaction({
      tenantContext: context,
      supplierId: stored.supplier_id,
      operation: 'PRICE',
      status: 'SUCCESS',
      latencyMs: Date.now() - started,
      metadata: { offerRef, changed },
    });
    return {
      offer: { ...updated, supplier: stored.supplier },
      changed,
      previousSupplierTotal: Number(stored.supplier_total),
      previousChargeAmount: Number(stored.charge_amount),
      currentSupplierTotal: pricing.supplierTotal,
      currentChargeAmount: pricing.chargeAmount,
      available: true,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'reprice failed';
    const unavailable = (error as { code?: string }).code === 'OFFER_UNAVAILABLE';
    if (unavailable) {
      await withTenantContext(context, (db) =>
        db.flightOffer.update({ where: { id: stored.id }, data: { is_available: false } }).catch(() => undefined),
      );
    }
    await recordSupplierTransaction({
      tenantContext: context,
      supplierId: stored.supplier_id,
      operation: 'PRICE',
      status: 'FAILED',
      latencyMs: Date.now() - started,
      errorCode: (error as { code?: string }).code,
      errorMessage: message,
      metadata: { offerRef },
    });
    return {
      offer: stored,
      changed: false,
      previousSupplierTotal: Number(stored.supplier_total),
      previousChargeAmount: Number(stored.charge_amount),
      currentSupplierTotal: Number(stored.supplier_total),
      currentChargeAmount: Number(stored.charge_amount),
      available: false,
      reason: message,
    };
  }
}

// ---- Catalogue --------------------------------------------------------------

export async function listAirports(query?: string, category?: 'DOMESTIC' | 'INTERNATIONAL') {
  await ensureFlightCatalogue();
  const where: Prisma.FlightAirportWhereInput = { is_active: true };
  if (category === 'DOMESTIC') where.is_domestic_ng = true;
  if (category === 'INTERNATIONAL') where.is_domestic_ng = false;
  if (query?.trim()) {
    const term = query.trim();
    where.OR = [
      { code: { contains: term.toUpperCase() } },
      { city: { contains: term, mode: 'insensitive' } },
      { name: { contains: term, mode: 'insensitive' } },
      { country_code: { equals: term.toUpperCase() } },
    ];
  }
  return withTenantContext(flightPlatformContext(), (db) =>
    db.flightAirport.findMany({
      where,
      orderBy: [{ is_domestic_ng: 'desc' }, { city: 'asc' }],
      take: 60,
    }),
  );
}

export async function listAirlineCatalogue(category?: 'DOMESTIC' | 'INTERNATIONAL') {
  await ensureFlightCatalogue();
  return withTenantContext(flightPlatformContext(), (db) =>
    db.flightAirlineProfile.findMany({
      where: {
        is_active: true,
        ...(category === 'DOMESTIC' ? { is_domestic_ng: true } : {}),
        ...(category === 'INTERNATIONAL' ? { is_domestic_ng: false } : {}),
      },
      orderBy: { name: 'asc' },
    }),
  );
}

/** Public coverage matrix: which suppliers claim/proved which airline. */
export async function airlineCoverage(airlineCode?: string) {
  await ensureFlightCatalogue();
  const rows = await withTenantContext(flightPlatformContext(), (db) =>
    db.flightSupplierAirline.findMany({
      where: {
        ...(airlineCode ? { airline_code: airlineCode.toUpperCase() } : {}),
        supplier: { is_enabled: true },
      },
      include: { supplier: { select: { code: true, name: true, environment: true } } },
      orderBy: [{ airline_code: 'asc' }, { supplier_id: 'asc' }],
    }),
  );
  return rows.map((row) => ({
    airlineCode: row.airline_code,
    airlineName: row.airline_name,
    supplierCode: row.supplier.code,
    supplierName: row.supplier.name,
    environment: row.supplier.environment,
    status: row.coverage_status,
    verifiedAt: row.verified_at?.toISOString() ?? null,
  }));
}
