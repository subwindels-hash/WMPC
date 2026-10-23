/**
 * Multi-Currency Listing Pricing Engine (Session 37)
 * ============================================================
 * The single authoritative source of converted listing prices across WMPC.
 *
 * Sellers price listings in their own currency (Product/Variation/EventTicket/
 * SubscriptionPlan/Bundle carry the seller-entered `price` + `currency`). Every
 * listing write records a converted equivalent in the platform default
 * currency through THIS engine:
 *
 *  • Decimal-safe arithmetic only — Prisma.Decimal (decimal.js). Never floats.
 *  • The seller's original amount is never overwritten.
 *  • Every conversion snapshots the exact rate, provider, rate-retrieval
 *    timestamp, conversion timestamp, precision and rounding method
 *    (`listing_prices`, append-only versions).
 *  • If no sufficiently fresh rate exists the conversion is recorded as
 *    UNAVAILABLE — never fabricated, never silently stale. Listing writes
 *    still succeed (selling must not depend on FX availability).
 *  • Display conversions and listing conversions are pricing data ONLY.
 *    Orders, wallets, ledgers, payments, refunds and settlements never read
 *    this module — they charge the seller's original price snapshot taken at
 *    order time.
 *  • Changing the platform default currency appends new conversion versions
 *    through an audited migration job; historical rows and financial records
 *    are never rewritten.
 */

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, withTenantId, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

/**
 * Platform-scoped context for conversion-record reads and the audited
 * default-currency migration. Listing conversion records are stamped with
 * the listing's tenant, but the lookups below are keyed by an entity the
 * caller has ALREADY authorized (controller ownership checks), and the
 * migration/impact preview are platform-wide BY DESIGN. The raw module
 * client carries no runtime role and no tenant GUC, so under FORCE RLS
 * these reads silently returned nothing (empty price panels, a zero-row
 * impact preview, and a migration that "migrated" zero listings).
 */
const PLATFORM_CONTEXT = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: null,
  serviceIdentity: 'listingPricing.platform',
  requestId: undefined,
};

const Decimal = Prisma.Decimal;
type DecimalValue = Prisma.Decimal;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export const LISTING_PRICE_ENTITY_TYPES = [
  'PRODUCT',
  'VARIATION',
  'EVENT_TICKET',
  'SUBSCRIPTION_PLAN',
  'BUNDLE',
] as const;
export type ListingPriceEntityType = (typeof LISTING_PRICE_ENTITY_TYPES)[number];

export type ConversionStatus = 'CONVERTED' | 'SAME_CURRENCY' | 'UNAVAILABLE';

export interface PricingConfig {
  /** Platform default currency (Super-Admin managed). */
  defaultCurrency: string;
  /** Currencies sellers may price listings in. */
  listingCurrencies: string[];
  /** FX provider code used by the sync job. */
  provider: string;
  /** How often the background sync refreshes rates (minutes). */
  refreshMinutes: number;
  /** Rate-freshness policy: older rates are unusable for conversions. */
  maxRateAgeMinutes: number;
}

export interface RateQuote {
  from: string;
  to: string;
  /** Decimal string — units of `to` per 1 unit of `from`. */
  rate: string;
  provider: string;
  rateRetrievedAt: string;
  source: string;
}

export interface ListingConversion {
  originalAmount: string;
  originalCurrency: string;
  convertedAmount: string | null;
  convertedCurrency: string;
  conversionStatus: ConversionStatus;
  exchangeRate: string | null;
  rateProvider: string | null;
  rateRetrievedAt: string | null;
  convertedAt: string;
  precisionDigits: number;
  rounding: string;
}

export interface ListingPriceRecord extends ListingConversion {
  id: number;
  entityType: ListingPriceEntityType;
  entityId: number;
  version: number;
  isCurrent: boolean;
  reason: string | null;
  changedBy: number | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Defaults & normalization (pure)
// ---------------------------------------------------------------------------

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  defaultCurrency: 'NGN',
  listingCurrencies: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'],
  provider: 'wmpc-reference',
  refreshMinutes: 360,
  maxRateAgeMinutes: 1440, // 24h — rates older than this refuse conversion
};

const CURRENCY_CODE_RE = /^[A-Z]{3}$/;

export function normalizeCurrency(code: unknown): string {
  const normalized = String(code ?? '').trim().toUpperCase();
  if (!CURRENCY_CODE_RE.test(normalized)) {
    throw createError(400, 'INVALID_CURRENCY', `“${String(code)}” is not a valid ISO currency code`);
  }
  return normalized;
}

/** Strict amount validation — decimals arrive as string | number from JSON. */
export function normalizeAmount(amount: unknown): DecimalValue {
  let value: DecimalValue;
  try {
    value = amount instanceof Decimal ? amount : new Decimal(String(amount ?? '').trim());
  } catch {
    // Never leak decimal.js internals — the API contract is INVALID_AMOUNT.
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be a finite non-negative decimal');
  }
  if (!value.isFinite() || value.isNegative()) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be a finite non-negative decimal');
  }
  // Money amounts carry at most 2 sub-decimal digits at entry (variations/tickets
  // included). Reject absurd precision instead of silently truncating.
  if (value.decimalPlaces() > 6) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount has too many decimal places');
  }
  return value;
}

/** ROUND_HALF_UP at `digits` decimal places — the documented rounding method. */
export function roundMoney(value: DecimalValue, digits: number): DecimalValue {
  return value.toDecimalPlaces(digits, Decimal.ROUND_HALF_UP);
}

// ---------------------------------------------------------------------------
// Pure conversion core (unit-tested without a database)
// ---------------------------------------------------------------------------

export interface FreshRateRow {
  from_currency: string;
  to_currency: string;
  rate: Prisma.Decimal | number | string;
  source: string;
  provider: string | null;
  retrieved_at: Date | null;
  updated_at: Date;
}

export interface QuoteInput {
  amount: DecimalValue;
  from: string;
  to: string;
  precisionDigits: number;
  now: Date;
  maxRateAgeMinutes: number;
}

/**
 * Resolve a fresh direct/inverse/triangulated rate from stored rate rows.
 * Returns null when NO sufficiently fresh path exists — the caller records
 * UNAVAILABLE rather than inventing a number.
 */
export function resolveRateFromRows(
  rows: FreshRateRow[],
  from: string,
  to: string,
  now: Date,
  maxRateAgeMinutes: number,
): RateQuote | null {
  if (from === to) {
    return { from, to, rate: '1', provider: 'identity', rateRetrievedAt: now.toISOString(), source: 'identity' };
  }
  const maxAgeMs = maxRateAgeMinutes * 60_000;
  const fresh = rows.filter((row) => {
    const stamp = row.retrieved_at ?? row.updated_at;
    return now.getTime() - new Date(stamp).getTime() <= maxAgeMs && new Decimal(String(row.rate)).gt(0);
  });
  const pick = (a: string, b: string) =>
    fresh.find((row) => row.from_currency === a && row.to_currency === b) ?? null;

  const stampOf = (row: FreshRateRow) => (row.retrieved_at ?? row.updated_at).toISOString();

  // 1. Direct pair.
  const direct = pick(from, to);
  if (direct) {
    return {
      from, to,
      rate: new Decimal(String(direct.rate)).toString(),
      provider: direct.provider ?? direct.source,
      rateRetrievedAt: stampOf(direct),
      source: direct.source,
    };
  }
  // 2. Inverse pair.
  const inverse = pick(to, from);
  if (inverse) {
    return {
      from, to,
      rate: new Decimal(1).div(new Decimal(String(inverse.rate))).toString(),
      provider: inverse.provider ?? inverse.source,
      rateRetrievedAt: stampOf(inverse),
      source: inverse.source,
    };
  }
  // 3. Triangulate through any common currency (typically the platform default).
  const fromLegs = fresh.filter((row) => row.from_currency === from);
  for (const leg of fromLegs) {
    const mid = leg.to_currency;
    if (mid === to) {
      return {
        from, to,
        rate: new Decimal(String(leg.rate)).toString(),
        provider: leg.provider ?? leg.source,
        rateRetrievedAt: stampOf(leg),
        source: leg.source,
      };
    }
    const forward = pick(mid, to); // from → mid → to
    if (forward) {
      return {
        from, to,
        rate: new Decimal(String(leg.rate)).mul(new Decimal(String(forward.rate))).toString(),
        provider: leg.provider ?? leg.source,
        rateRetrievedAt: stampOf(leg),
        source: leg.source,
      };
    }
    const backward = pick(to, mid); // from → mid ← to (inverse second leg)
    if (backward) {
      return {
        from, to,
        rate: new Decimal(String(leg.rate)).div(new Decimal(String(backward.rate))).toString(),
        provider: leg.provider ?? leg.source,
        rateRetrievedAt: stampOf(leg),
        source: leg.source,
      };
    }
  }
  return null;
}

/**
 * Convert `amount` with a resolved rate. Pure. Never rounds the rate itself —
 * rounding is applied exactly once to the converted amount.
 */
export function applyRate(
  amount: DecimalValue,
  rate: string,
  precisionDigits: number,
): DecimalValue {
  return roundMoney(amount.mul(new Decimal(rate)), precisionDigits);
}

/** Compose the conversion record for a quote (pure). */
export function conversionFor(
  input: QuoteInput,
  quote: RateQuote | null,
  precisionLookup: (currency: string) => number,
): ListingConversion {
  const convertedAt = input.now.toISOString();
  const precisionDigits = precisionLookup(input.to);
  if (input.from === input.to) {
    return {
      originalAmount: input.amount.toString(),
      originalCurrency: input.from,
      convertedAmount: input.amount.toDecimalPlaces(precisionDigits, Decimal.ROUND_HALF_UP).toString(),
      convertedCurrency: input.to,
      conversionStatus: 'SAME_CURRENCY',
      exchangeRate: '1',
      rateProvider: 'identity',
      rateRetrievedAt: convertedAt,
      convertedAt,
      precisionDigits,
      rounding: 'HALF_UP',
    };
  }
  if (!quote) {
    // Conversion temporarily unavailable — reported, never fabricated.
    return {
      originalAmount: input.amount.toString(),
      originalCurrency: input.from,
      convertedAmount: null,
      convertedCurrency: input.to,
      conversionStatus: 'UNAVAILABLE',
      exchangeRate: null,
      rateProvider: null,
      rateRetrievedAt: null,
      convertedAt,
      precisionDigits,
      rounding: 'HALF_UP',
    };
  }
  return {
    originalAmount: input.amount.toString(),
    originalCurrency: input.from,
    convertedAmount: applyRate(input.amount, quote.rate, precisionDigits).toString(),
    convertedCurrency: input.to,
    conversionStatus: 'CONVERTED',
    exchangeRate: quote.rate,
    rateProvider: quote.provider,
    rateRetrievedAt: quote.rateRetrievedAt,
    convertedAt,
    precisionDigits,
    rounding: 'HALF_UP',
  };
}

// ---------------------------------------------------------------------------
// Configuration (platform_settings-backed)
// ---------------------------------------------------------------------------

const SETTING_DEFAULT_CURRENCY = 'pricing.default_currency';
const SETTING_LISTING_CURRENCIES = 'pricing.listing_currencies';
const SETTING_FX_POLICY = 'fx.policy';

function readJson(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export async function getPricingConfig(): Promise<PricingConfig> {
  const [defRow, listRow, policyRow] = await Promise.all([
    prisma.platformSetting.findUnique({ where: { key: SETTING_DEFAULT_CURRENCY } }),
    prisma.platformSetting.findUnique({ where: { key: SETTING_LISTING_CURRENCIES } }),
    prisma.platformSetting.findUnique({ where: { key: SETTING_FX_POLICY } }),
  ]);
  const def = readJson(defRow?.value);
  const list = readJson(listRow?.value);
  const policy = readJson(policyRow?.value);
  const currencies = Array.isArray(list.currencies) ? list.currencies.map((c) => String(c).toUpperCase()) : [];
  return {
    defaultCurrency: def.currency ? normalizeCurrency(def.currency) : DEFAULT_PRICING_CONFIG.defaultCurrency,
    listingCurrencies: currencies.length ? currencies : DEFAULT_PRICING_CONFIG.listingCurrencies,
    provider: typeof policy.provider === 'string' && policy.provider ? policy.provider : DEFAULT_PRICING_CONFIG.provider,
    refreshMinutes: Number(policy.refreshMinutes) > 0 ? Number(policy.refreshMinutes) : DEFAULT_PRICING_CONFIG.refreshMinutes,
    maxRateAgeMinutes: Number(policy.maxRateAgeMinutes) > 0 ? Number(policy.maxRateAgeMinutes) : DEFAULT_PRICING_CONFIG.maxRateAgeMinutes,
  };
}

export async function getPrecisionLookup(): Promise<(currency: string) => number> {
  const rows = await prisma.currency.findMany({ select: { code: true, precision_digits: true } });
  const map = new Map(rows.map((row) => [row.code, row.precision_digits]));
  return (currency: string) => map.get(currency) ?? 2;
}

// ---------------------------------------------------------------------------
// Quotes & conversions (server-side authority)
// ---------------------------------------------------------------------------

interface QuoteDeps {
  now?: Date;
  /** Test seam: override the row provider. */
  rateRows?: (from: string, to: string) => Promise<FreshRateRow[]>;
}

async function loadRateRows(from: string, to: string): Promise<FreshRateRow[]> {
  // Any pair that can reach `to` — direct, inverse or triangulated.
  return prisma.fxRate.findMany({
    where: {
      OR: [
        { from_currency: from },
        { from_currency: to },
        { to_currency: from },
        { to_currency: to },
      ],
    },
  }) as Promise<FreshRateRow[]>;
}

/**
 * Quote a conversion with the strict freshness policy. Never throws for a
 * missing rate — returns UNAVAILABLE so callers can record/report it.
 * Throws only for invalid input (bad amount / currency / disabled currency).
 */
export async function quoteListingConversion(
  amount: unknown,
  fromCurrency: string,
  opts: { requireEnabled?: boolean } & QuoteDeps = {},
): Promise<ListingConversion> {
  const amountValue = normalizeAmount(amount);
  const from = normalizeCurrency(fromCurrency);
  const config = await getPricingConfig();
  if (opts.requireEnabled !== false && !config.listingCurrencies.includes(from)) {
    throw createError(400, 'CURRENCY_DISABLED', `Currency ${from} is not enabled for listings`);
  }
  const now = opts.now ?? new Date();
  const precision = await getPrecisionLookup();
  const rows = opts.rateRows ? await opts.rateRows(from, config.defaultCurrency) : await loadRateRows(from, config.defaultCurrency);
  const quote = resolveRateFromRows(rows, from, config.defaultCurrency, now, config.maxRateAgeMinutes);
  return conversionFor(
    { amount: amountValue, from, to: config.defaultCurrency, precisionDigits: precision(config.defaultCurrency), now, maxRateAgeMinutes: config.maxRateAgeMinutes },
    quote,
    precision,
  );
}

/** Admin/seller "test a conversion" between any two supported currencies. */
export async function testConversion(amount: unknown, fromCurrency: string, toCurrency: string, deps: QuoteDeps = {}): Promise<ListingConversion> {
  const amountValue = normalizeAmount(amount);
  const from = normalizeCurrency(fromCurrency);
  const to = normalizeCurrency(toCurrency);
  const config = await getPricingConfig();
  const now = deps.now ?? new Date();
  const precision = await getPrecisionLookup();
  const rows = deps.rateRows ? await deps.rateRows(from, to) : await loadRateRows(from, to);
  const quote = resolveRateFromRows(rows, from, to, now, config.maxRateAgeMinutes);
  return conversionFor(
    { amount: amountValue, from, to, precisionDigits: precision(to), now, maxRateAgeMinutes: config.maxRateAgeMinutes },
    quote,
    precision,
  );
}

// ---------------------------------------------------------------------------
// Recording listing prices (versioned, append-only)
// ---------------------------------------------------------------------------

export interface RecordListingPriceInput {
  entityType: ListingPriceEntityType;
  entityId: number;
  amount: unknown;
  currency: string;
  actorId?: number | null;
  reason?: string | null;
}

type Tx = Prisma.TransactionClient;

/**
 * Record (or version) the conversion for one listing price. MUST run inside
 * the caller's tenant transaction so the listing row and its conversion commit
 * atomically. The seller's original price stays on the listing row itself;
 * this table is the conversion/audit record.
 */
export async function recordListingPrice(tx: Tx, input: RecordListingPriceInput): Promise<ListingPriceRecord> {
  if (!LISTING_PRICE_ENTITY_TYPES.includes(input.entityType)) {
    throw createError(400, 'INVALID_ENTITY_TYPE', `Unknown listing entity type “${input.entityType}”`);
  }
  const amount = normalizeAmount(input.amount);
  const currency = normalizeCurrency(input.currency);
  const config = await getPricingConfig();
  if (!config.listingCurrencies.includes(currency)) {
    throw createError(400, 'CURRENCY_DISABLED', `Currency ${currency} is not enabled for listings`);
  }

  const now = new Date();
  const precision = await getPrecisionLookup();
  const rows = await tx.fxRate.findMany({
    where: {
      OR: [
        { from_currency: currency },
        { from_currency: config.defaultCurrency },
        { to_currency: currency },
        { to_currency: config.defaultCurrency },
      ],
    },
  }) as unknown as FreshRateRow[];
  const quote = resolveRateFromRows(rows, currency, config.defaultCurrency, now, config.maxRateAgeMinutes);
  const conversion = conversionFor(
    { amount, from: currency, to: config.defaultCurrency, precisionDigits: precision(config.defaultCurrency), now, maxRateAgeMinutes: config.maxRateAgeMinutes },
    quote,
    precision,
  );

  const current = await tx.listingPrice.findFirst({
    where: { entity_type: input.entityType, entity_id: input.entityId, is_current: true },
    orderBy: { version: 'desc' },
  });

  const unchanged =
    current &&
    new Decimal(current.original_amount.toString()).equals(amount) &&
    current.original_currency === currency &&
    current.conversion_status === conversion.conversionStatus &&
    (current.converted_amount === null
      ? conversion.convertedAmount === null
      : conversion.convertedAmount !== null &&
        new Decimal(current.converted_amount.toString()).equals(new Decimal(conversion.convertedAmount)));

  if (current && unchanged) {
    return toRecord(current);
  }

  const version = current ? current.version + 1 : 1;
  if (current) {
    await tx.listingPrice.update({ where: { id: current.id }, data: { is_current: false } });
  }
  const created = await tx.listingPrice.create({
    data: withTenantId({
      entity_type: input.entityType,
      entity_id: input.entityId,
      original_amount: amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toString(),
      original_currency: currency,
      converted_amount: conversion.convertedAmount,
      converted_currency: conversion.convertedCurrency,
      conversion_status: conversion.conversionStatus,
      exchange_rate: conversion.exchangeRate,
      rate_provider: conversion.rateProvider,
      rate_retrieved_at: conversion.rateRetrievedAt ? new Date(conversion.rateRetrievedAt) : null,
      converted_at: new Date(conversion.convertedAt),
      precision_digits: conversion.precisionDigits,
      rounding: conversion.rounding,
      version,
      is_current: true,
      reason: input.reason ?? null,
      changed_by: input.actorId ?? null,
    }),
  });
  return toRecord(created);
}

function toRecord(row: {
  id: number; entity_type: string; entity_id: number;
  original_amount: Prisma.Decimal; original_currency: string;
  converted_amount: Prisma.Decimal | null; converted_currency: string;
  conversion_status: string; exchange_rate: Prisma.Decimal | null;
  rate_provider: string | null; rate_retrieved_at: Date | null; converted_at: Date;
  precision_digits: number; rounding: string; version: number; is_current: boolean;
  reason: string | null; changed_by: number | null; created_at: Date;
}): ListingPriceRecord {
  return {
    id: row.id,
    entityType: row.entity_type as ListingPriceEntityType,
    entityId: row.entity_id,
    originalAmount: row.original_amount.toString(),
    originalCurrency: row.original_currency,
    convertedAmount: row.converted_amount ? row.converted_amount.toString() : null,
    convertedCurrency: row.converted_currency,
    conversionStatus: row.conversion_status as ConversionStatus,
    exchangeRate: row.exchange_rate ? row.exchange_rate.toString() : null,
    rateProvider: row.rate_provider,
    rateRetrievedAt: row.rate_retrieved_at ? row.rate_retrieved_at.toISOString() : null,
    convertedAt: row.converted_at.toISOString(),
    precisionDigits: row.precision_digits,
    rounding: row.rounding,
    version: row.version,
    isCurrent: row.is_current,
    reason: row.reason,
    changedBy: row.changed_by,
    createdAt: row.created_at.toISOString(),
  };
}

export async function getListingPrice(entityType: ListingPriceEntityType, entityId: number): Promise<ListingPriceRecord | null> {
  return withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const row = await tx.listingPrice.findFirst({
      where: { entity_type: entityType, entity_id: entityId, is_current: true },
      orderBy: { version: 'desc' },
    });
    return row ? toRecord(row) : null;
  });
}

/** Batch read for API serialization (product cards, detail, dashboards). */
export async function getListingPrices(
  entityType: ListingPriceEntityType,
  entityIds: number[],
): Promise<Map<number, ListingPriceRecord>> {
  const out = new Map<number, ListingPriceRecord>();
  if (!entityIds.length) return out;
  const rows = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.listingPrice.findMany({
      where: { entity_type: entityType, entity_id: { in: entityIds }, is_current: true },
      orderBy: [{ entity_id: 'asc' }, { version: 'desc' }],
    }),
  );
  for (const row of rows) {
    if (!out.has(row.entity_id)) out.set(row.entity_id, toRecord(row));
  }
  return out;
}

export async function getListingPriceHistory(entityType: ListingPriceEntityType, entityId: number): Promise<ListingPriceRecord[]> {
  const rows = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.listingPrice.findMany({
      where: { entity_type: entityType, entity_id: entityId },
      orderBy: { version: 'desc' },
    }),
  );
  return rows.map(toRecord);
}

// ---------------------------------------------------------------------------
// Platform default currency — impact preview + audited migration
// ---------------------------------------------------------------------------

export interface DefaultCurrencyChangeImpact {
  currentDefault: string;
  requestedDefault: string;
  currentListings: number;
  /** How many current conversions would get a new version. */
  conversionsToAppend: number;
  /** Records that are NEVER touched by the change (kept for the admin UI). */
  protectedRecords: string[];
  sample: Array<{ entityType: string; entityId: number; originalAmount: string; originalCurrency: string }>;
}

export async function defaultCurrencyChangeImpact(requestedCurrency: unknown): Promise<DefaultCurrencyChangeImpact> {
  const requested = normalizeCurrency(requestedCurrency);
  const config = await getPricingConfig();
  const [count, sampleRows] = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    Promise.all([
      tx.listingPrice.count({ where: { is_current: true } }),
      tx.listingPrice.findMany({ where: { is_current: true }, take: 5, orderBy: { id: 'asc' } }),
    ]),
  );
  return {
    currentDefault: config.defaultCurrency,
    requestedDefault: requested,
    currentListings: count,
    conversionsToAppend: count,
    protectedRecords: ['orders', 'order_items', 'payment_transactions', 'wallets', 'ledger_entries', 'payouts', 'refunds', 'settlements'],
    sample: sampleRows.map((row) => ({
      entityType: row.entity_type,
      entityId: row.entity_id,
      originalAmount: row.original_amount.toString(),
      originalCurrency: row.original_currency,
    })),
  };
}

/**
 * Controlled, auditable migration of listing conversions to a NEW platform
 * default currency. Appends fresh conversion versions for current listing
 * prices; never rewrites historical versions and never touches financial rows.
 */
export async function migrateListingPricesToDefault(
  newCurrency: unknown,
  actorId: number | null,
): Promise<{ migrated: number; unavailable: number; skipped: number }> {
  const requested = normalizeCurrency(newCurrency);
  // Platform-wide BY DESIGN: the migration must walk every tenant's current
  // conversion rows. A request-ambient tenant context (or none at all, for
  // jobs/scripts) would silently migrate only a slice — or nothing.
  return withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const currentRows = await tx.listingPrice.findMany({ where: { is_current: true }, orderBy: { id: 'asc' } });
    const precision = await getPrecisionLookup();
    const config = await getPricingConfig();
    const now = new Date();
    let migrated = 0;
    let unavailable = 0;
    for (const row of currentRows) {
      const rows = await tx.fxRate.findMany({
        where: {
          OR: [
            { from_currency: row.original_currency },
            { from_currency: requested },
            { to_currency: row.original_currency },
            { to_currency: requested },
          ],
        },
      }) as unknown as FreshRateRow[];
      const quote = resolveRateFromRows(rows, row.original_currency, requested, now, config.maxRateAgeMinutes);
      const conversion = conversionFor(
        {
          amount: new Decimal(row.original_amount.toString()),
          from: row.original_currency,
          to: requested,
          precisionDigits: precision(requested),
          now,
          maxRateAgeMinutes: config.maxRateAgeMinutes,
        },
        quote,
        precision,
      );
      if (conversion.conversionStatus === 'UNAVAILABLE') unavailable += 1;
      else migrated += 1;
      await tx.listingPrice.update({ where: { id: row.id }, data: { is_current: false } });
      await tx.listingPrice.create({
        // Tenant attribution is copied from the superseded row — under the
        // platform context `withTenantId` would stamp nothing (NULL tenant),
        // detaching the new version from the listing's tenant.
        data: {
          tenant_id: row.tenant_id,
          entity_type: row.entity_type,
          entity_id: row.entity_id,
          original_amount: row.original_amount,
          original_currency: row.original_currency,
          converted_amount: conversion.convertedAmount,
          converted_currency: conversion.convertedCurrency,
          conversion_status: conversion.conversionStatus,
          exchange_rate: conversion.exchangeRate,
          rate_provider: conversion.rateProvider,
          rate_retrieved_at: conversion.rateRetrievedAt ? new Date(conversion.rateRetrievedAt) : null,
          converted_at: new Date(conversion.convertedAt),
          precision_digits: conversion.precisionDigits,
          rounding: conversion.rounding,
          version: row.version + 1,
          is_current: true,
          reason: `default-currency-change:${row.converted_currency}→${requested}`,
          changed_by: actorId,
        },
      });
    }
    return { migrated, unavailable, skipped: 0 };
  });
}

/** Super-Admin writes (default currency, enabled currencies, FX policy). */
export async function updatePricingConfig(
  input: { defaultCurrency?: string; listingCurrencies?: string[]; provider?: string; refreshMinutes?: number; maxRateAgeMinutes?: number },
  actorId: number | null,
): Promise<PricingConfig> {
  return withTenantContext(getServiceContext('listingPricing.service'), async (tx) => {
    const current = await getPricingConfig();
    const next: PricingConfig = {
      defaultCurrency: input.defaultCurrency ? normalizeCurrency(input.defaultCurrency) : current.defaultCurrency,
      listingCurrencies: input.listingCurrencies?.length ? input.listingCurrencies.map(normalizeCurrency) : current.listingCurrencies,
      provider: input.provider ?? current.provider,
      refreshMinutes: input.refreshMinutes && input.refreshMinutes > 0 ? Math.floor(input.refreshMinutes) : current.refreshMinutes,
      maxRateAgeMinutes: input.maxRateAgeMinutes && input.maxRateAgeMinutes > 0 ? Math.floor(input.maxRateAgeMinutes) : current.maxRateAgeMinutes,
    };
    if (!next.listingCurrencies.includes(next.defaultCurrency)) {
      throw createError(400, 'DEFAULT_CURRENCY_DISABLED', 'The platform default currency must be an enabled listing currency');
    }
    await tx.platformSetting.upsert({
      where: { key: SETTING_DEFAULT_CURRENCY },
      create: { key: SETTING_DEFAULT_CURRENCY, value: { currency: next.defaultCurrency }, category: 'pricing', updated_by: actorId },
      update: { value: { currency: next.defaultCurrency }, updated_by: actorId },
    });
    await tx.platformSetting.upsert({
      where: { key: SETTING_LISTING_CURRENCIES },
      create: { key: SETTING_LISTING_CURRENCIES, value: { currencies: next.listingCurrencies }, category: 'pricing', updated_by: actorId },
      update: { value: { currencies: next.listingCurrencies }, updated_by: actorId },
    });
    await tx.platformSetting.upsert({
      where: { key: SETTING_FX_POLICY },
      create: { key: SETTING_FX_POLICY, value: { provider: next.provider, refreshMinutes: next.refreshMinutes, maxRateAgeMinutes: next.maxRateAgeMinutes }, category: 'pricing', updated_by: actorId },
      update: { value: { provider: next.provider, refreshMinutes: next.refreshMinutes, maxRateAgeMinutes: next.maxRateAgeMinutes }, updated_by: actorId },
    });
    return next;
  });
}
