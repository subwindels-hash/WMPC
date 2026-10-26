// ============================================================
// WMPC Gift Card FX — authoritative rate resolution for gift cards.
//
// The gift card platform converts money in exactly one place: this module.
// It owns
//
//   • rate RESOLUTION   — `fx_rates` rows only (provider + retrieved_at
//                         provenance), never a literal in code;
//   • rate FRESHNESS    — a rate older than the configured maximum age is
//                         refused, never silently reused;
//   • rate REFRESH      — a missing/stale rate triggers ONE bounded provider
//                         sync (single-flight) before the lookup fails closed;
//   • rate CACHING      — resolved quotes are cached for a controlled TTL so a
//                         catalogue render does not hammer the provider;
//   • exact CONVERSION  — delegation to giftCardMoney (integer minor units);
//   • ladder DERIVATION — the per-currency denomination ladder is the canonical
//                         USD ladder multiplied by the resolved rate, so a $5
//                         card is ₦(5 × rate) and never a symbol swap.
//
// Failure posture: if no fresh rate exists and the provider refresh fails, the
// conversion is reported UNAVAILABLE (display) or refused with FX_RATE_*
// (charge). There is deliberately NO hardcoded fallback rate anywhere in this
// path — an outdated literal is worse than a visible "conversion unavailable".
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPricingConfig } from './listingPricing.service.js';
import { syncFxRates, type FxSyncResult } from './fxRateSync.service.js';
import {
  DEFAULT_USD_DENOMINATIONS,
} from './giftCardDesign.js';
import {
  applyBps,
  convertMinorUnits,
  divideRates,
  formatRate,
  fromMinorUnits,
  invertRate,
  minorUnitDigits,
  normalizeCurrencyCode,
  parseRate,
  roundToStepMinor,
  toMinorUnits,
  type MinorUnits,
} from './giftCardMoney.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Configuration (platform_settings-backed, admin editable)
// ------------------------------------------------------------------

export const GIFT_CARD_FX_SETTING_KEY = 'giftcard.fx';

export interface GiftCardFxConfig {
  /** Currency the canonical seven-value ladder is specified in. */
  baseCurrency: string;
  /**
   * Provider override for gift cards. Falls back to `GIFT_CARD_FX_PROVIDER`, then
   * to the platform listing-pricing provider (unless that is display-only), then
   * to {@link DEFAULT_GIFT_CARD_FX_PROVIDER}.
   */
  provider: string | null;
  /** How long a resolved quote may be served from the in-memory cache. */
  cacheTtlMinutes: number;
  /** A rate older than this is unusable (freshness policy). */
  maxRateAgeMinutes: number;
  /** Attempt a provider sync when no fresh rate exists. */
  autoRefresh: boolean;
  /** Disclosed conversion markup applied on top of the market rate. */
  conversionMarkupBps: number;
  /** Platform fee charged on top of the card's face value. */
  platformFeeBps: number;
  /** Optional retail rounding step for DERIVED ladders, in major units. */
  ladderRetailStep: Record<string, string>;
  /** Ladder values are re-derived once the rate moves by at least this much. */
  ladderRefreshThresholdBps: number;
}

/**
 * The provider gift cards use when nobody has chosen one.
 *
 * `open-er-api` publishes real market rates and needs no credentials, so a fresh
 * deployment derives its ladders from an audited feed rather than from the
 * built-in reference table. The reference table (`wmpc-reference`) is display-only
 * development data and is never inherited implicitly: an operator must select it
 * on purpose, and every quote it produces carries `source: "display-only"` so it
 * is visible in the catalogue, the quote and the admin console.
 */
export const DEFAULT_GIFT_CARD_FX_PROVIDER = 'open-er-api';

/** Providers that publish display-only reference data rather than market rates. */
const DISPLAY_ONLY_PROVIDERS = new Set(['wmpc-reference']);

/**
 * Pick the rate provider for gift cards.
 *
 * Precedence: the administrator's gift-card setting, then `GIFT_CARD_FX_PROVIDER`,
 * then the platform listing-pricing provider — but only when that provider is a
 * real feed. A display-only provider is skipped rather than inherited, so the
 * gift-card store cannot silently start quoting from a static table.
 */
export function resolveGiftCardFxProvider(input: {
  configured?: string | null;
  env?: string | null;
  listing?: string | null;
}): string {
  const configured = input.configured?.trim();
  if (configured) return configured;
  const fromEnv = input.env?.trim();
  if (fromEnv) return fromEnv;
  const listing = input.listing?.trim();
  if (listing && !DISPLAY_ONLY_PROVIDERS.has(listing)) return listing;
  return DEFAULT_GIFT_CARD_FX_PROVIDER;
}

export const DEFAULT_GIFT_CARD_FX_CONFIG: GiftCardFxConfig = {
  baseCurrency: 'USD',
  provider: resolveGiftCardFxProvider({ env: process.env.GIFT_CARD_FX_PROVIDER }),
  cacheTtlMinutes: 15,
  maxRateAgeMinutes: 1440,
  autoRefresh: true,
  conversionMarkupBps: 0,
  platformFeeBps: 0,
  ladderRetailStep: {},
  ladderRefreshThresholdBps: 200,
};

function positiveInt(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function boundedInt(value: unknown, fallback: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.min(max, Math.floor(parsed));
}

/** Read the gift-card FX configuration (defaults are never silently wrong). */
export async function getGiftCardFxConfig(): Promise<GiftCardFxConfig> {
  const row = await prisma.platformSetting.findUnique({ where: { key: GIFT_CARD_FX_SETTING_KEY } }).catch(() => null);
  const raw = (row?.value && typeof row.value === 'object' && !Array.isArray(row.value) ? row.value : {}) as Record<string, unknown>;
  const listing = await getPricingConfig().catch(() => null);
  const provider = resolveGiftCardFxProvider({
    configured: typeof raw.provider === 'string' ? raw.provider : null,
    env: process.env.GIFT_CARD_FX_PROVIDER,
    listing: listing?.provider ?? null,
  });
  return {
    baseCurrency: normalizeCurrencyCode(raw.baseCurrency ?? DEFAULT_GIFT_CARD_FX_CONFIG.baseCurrency, 'baseCurrency'),
    provider,
    cacheTtlMinutes: positiveInt(raw.cacheTtlMinutes, DEFAULT_GIFT_CARD_FX_CONFIG.cacheTtlMinutes),
    maxRateAgeMinutes: positiveInt(
      raw.maxRateAgeMinutes,
      DEFAULT_GIFT_CARD_FX_CONFIG.maxRateAgeMinutes,
    ),
    autoRefresh: typeof raw.autoRefresh === 'boolean' ? raw.autoRefresh : DEFAULT_GIFT_CARD_FX_CONFIG.autoRefresh,
    conversionMarkupBps: boundedInt(raw.conversionMarkupBps, DEFAULT_GIFT_CARD_FX_CONFIG.conversionMarkupBps, 5000),
    platformFeeBps: boundedInt(raw.platformFeeBps, DEFAULT_GIFT_CARD_FX_CONFIG.platformFeeBps, 5000),
    ladderRetailStep: readStepTable(raw.ladderRetailStep),
    ladderRefreshThresholdBps: boundedInt(
      raw.ladderRefreshThresholdBps,
      DEFAULT_GIFT_CARD_FX_CONFIG.ladderRefreshThresholdBps,
      5000,
    ),
  };
}

function readStepTable(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, step] of Object.entries(value as Record<string, unknown>)) {
    const code = normalizeCurrencyCode(key, 'ladderRetailStep');
    out[code] = String(step);
  }
  return out;
}

/** Super-admin write for the gift-card FX configuration. */
export async function updateGiftCardFxConfig(
  input: Partial<Omit<GiftCardFxConfig, 'provider'>> & { provider?: string | null },
  actorId: number | null,
): Promise<GiftCardFxConfig> {
  const current = await getGiftCardFxConfig();
  const next: GiftCardFxConfig = {
    baseCurrency: input.baseCurrency ? normalizeCurrencyCode(input.baseCurrency, 'baseCurrency') : current.baseCurrency,
    provider: input.provider === undefined ? current.provider : (input.provider?.trim() || null),
    cacheTtlMinutes: positiveInt(input.cacheTtlMinutes, current.cacheTtlMinutes),
    maxRateAgeMinutes: positiveInt(input.maxRateAgeMinutes, current.maxRateAgeMinutes),
    autoRefresh: typeof input.autoRefresh === 'boolean' ? input.autoRefresh : current.autoRefresh,
    conversionMarkupBps: boundedInt(input.conversionMarkupBps, current.conversionMarkupBps, 5000),
    platformFeeBps: boundedInt(input.platformFeeBps, current.platformFeeBps, 5000),
    ladderRetailStep: input.ladderRetailStep ? readStepTable(input.ladderRetailStep) : current.ladderRetailStep,
    ladderRefreshThresholdBps: boundedInt(input.ladderRefreshThresholdBps, current.ladderRefreshThresholdBps, 5000),
  };
  await withTenantContext(getServiceContext('giftCardFx.service'), async (tx) => {
    await tx.platformSetting.upsert({
      where: { key: GIFT_CARD_FX_SETTING_KEY },
      create: { key: GIFT_CARD_FX_SETTING_KEY, value: serialiseConfig(next), category: 'giftcard', updated_by: actorId },
      update: { value: serialiseConfig(next), category: 'giftcard', updated_by: actorId },
    });
  });
  clearGiftCardFxCache();
  return next;
}

/** bigint-free representation for JSON storage/transport. */
function serialiseConfig(config: GiftCardFxConfig): Prisma.InputJsonObject {
  return {
    baseCurrency: config.baseCurrency,
    provider: config.provider,
    cacheTtlMinutes: config.cacheTtlMinutes,
    maxRateAgeMinutes: config.maxRateAgeMinutes,
    autoRefresh: config.autoRefresh,
    conversionMarkupBps: config.conversionMarkupBps,
    platformFeeBps: config.platformFeeBps,
    ladderRetailStep: { ...config.ladderRetailStep } as Prisma.InputJsonObject,
    ladderRefreshThresholdBps: config.ladderRefreshThresholdBps,
  };
}

// ------------------------------------------------------------------
// Quotes
// ------------------------------------------------------------------

/** A resolved, provenanced exchange rate. JSON-safe (no bigint fields). */
export interface GiftCardFxQuote {
  from: string;
  to: string;
  /** `to` units per 1 `from` unit, canonical decimal string. */
  rate: string;
  /** The same rate at the persisted 8-digit fixed-point precision. */
  rateScaled: string;
  provider: string;
  /** How the rate entered `fx_rates`: api | manual | bank | identity. */
  source: string;
  /** When the provider produced this value (drives the freshness policy). */
  retrievedAt: string;
  /** When this quote was resolved for the caller. */
  resolvedAt: string;
  ageMinutes: number;
  maxRateAgeMinutes: number;
  identity: boolean;
  /**
   * When no stored row covers the pair directly, the pivot currency the rate was
   * triangulated through (e.g. `USD` for NGN→GHS). `null` for a direct/inverse row.
   */
  via: string | null;
}

/** The 8-digit fixed-point rate to hand to the money engine. */
export function rateScaledOf(quote: GiftCardFxQuote): bigint {
  return parseRate(quote.rate, 'rate');
}

export interface RateRow {
  from_currency: string;
  to_currency: string;
  rate: string | number | { toString(): string };
  source: string;
  provider?: string | null;
  retrieved_at?: Date | string | null;
  updated_at: Date | string;
}

function identityQuote(from: string, to: string, now: Date, maxRateAgeMinutes: number): GiftCardFxQuote {
  const stamp = now.toISOString();
  return {
    from,
    to,
    rate: formatRate(parseRate('1')),
    rateScaled: formatRate(parseRate('1')),
    provider: 'identity',
    source: 'identity',
    retrievedAt: stamp,
    resolvedAt: stamp,
    ageMinutes: 0,
    maxRateAgeMinutes,
    identity: true,
    via: null,
  };
}

/**
 * Pure rate resolution from stored rows: direct → inverse → triangulated, each
 * candidate filtered by the freshness policy. Returns `null` when no usable
 * path exists; the caller decides whether that is an error or an UNAVAILABLE
 * display state. It NEVER invents a number.
 */
export function resolveGiftCardRateFromRows(
  rows: RateRow[],
  from: string,
  to: string,
  now: Date,
  maxRateAgeMinutes: number,
): GiftCardFxQuote | null {
  const fromCode = normalizeCurrencyCode(from, 'from');
  const toCode = normalizeCurrencyCode(to, 'to');
  if (fromCode === toCode) return identityQuote(fromCode, toCode, now, maxRateAgeMinutes);

  const maxAgeMs = maxRateAgeMinutes * 60_000;
  const stampOf = (row: RateRow) => new Date(row.retrieved_at ?? row.updated_at);
  const fresh = rows.filter((row) => {
    const stamp = stampOf(row);
    if (Number.isNaN(stamp.getTime())) return false;
    if (now.getTime() - stamp.getTime() > maxAgeMs) return false;
    try {
      return parseRate(String(row.rate)) > 0n;
    } catch {
      return false;
    }
  });
  const pick = (a: string, b: string) => fresh.find((row) => row.from_currency === a && row.to_currency === b) ?? null;

  const toQuote = (rows: RateRow[], scaled: bigint, via: string | null): GiftCardFxQuote => {
    // Provenance is taken from the OLDEST contributing row: a triangulated rate
    // is only as fresh as its least fresh leg, and the reported provider/source
    // is the one that produced the limiting value.
    const limiting = rows.reduce((oldest, row) => (stampOf(row).getTime() < stampOf(oldest).getTime() ? row : oldest), rows[0]);
    const stamp = stampOf(limiting);
    const providers = [...new Set(rows.map((row) => row.provider ?? row.source))];
    return {
      from: fromCode,
      to: toCode,
      rate: formatRate(scaled),
      rateScaled: formatRate(scaled),
      provider: providers.join('+'),
      source: limiting.source,
      retrievedAt: stamp.toISOString(),
      resolvedAt: now.toISOString(),
      ageMinutes: Math.max(0, Math.round((now.getTime() - stamp.getTime()) / 60_000)),
      maxRateAgeMinutes,
      identity: false,
      via,
    };
  };

  // 1. Direct pair — the exact stored rate, no arithmetic applied.
  const direct = pick(fromCode, toCode);
  if (direct) return toQuote([direct], parseRate(String(direct.rate)), null);

  // 2. Inverse pair (1 ÷ stored rate, exact at 8 digits, never a float divide).
  const inverse = pick(toCode, fromCode);
  if (inverse) return toQuote([inverse], invertRate(parseRate(String(inverse.rate))), null);

  // 3. Triangulate through a pivot currency (usually the platform base). For a
  //    pivot P with usable rates P→from and P→to, rate(from→to) = rate(P→to) ÷
  //    rate(P→from). Each leg may itself be the inverse of a stored row, so
  //    USD→NGN plus USD→GHS resolves NGN→GHS with no hardcoded table.
  const pivots = [...new Set(fresh.flatMap((row) => [row.from_currency, row.to_currency]))];
  for (const pivot of pivots) {
    if (pivot === fromCode || pivot === toCode) continue;
    const pivotToFrom = pick(pivot, fromCode);
    const fromToPivot = pivotToFrom ? null : pick(fromCode, pivot);
    const pivotToTo = pick(pivot, toCode);
    const toToPivot = pivotToTo ? null : pick(toCode, pivot);
    if (!(pivotToFrom || fromToPivot) || !(pivotToTo || toToPivot)) continue;

    const fromLeg = pivotToFrom ?? fromToPivot!;
    const toLeg = pivotToTo ?? toToPivot!;
    const fromRate = pivotToFrom
      ? parseRate(String(pivotToFrom.rate))
      : invertRate(parseRate(String(fromToPivot!.rate)));
    const toRate = pivotToTo
      ? parseRate(String(pivotToTo.rate))
      : invertRate(parseRate(String(toToPivot!.rate)));
    if (fromRate <= 0n || toRate <= 0n) continue;
    return toQuote([fromLeg, toLeg], divideRates(toRate, fromRate), pivot);
  }
  return null;
}

/** True when a (possibly stale) row exists for the pair — used for messaging. */
export function hasAnyRateRow(rows: RateRow[], from: string, to: string): boolean {
  return rows.some(
    (row) => (row.from_currency === from && row.to_currency === to) || (row.from_currency === to && row.to_currency === from),
  );
}

async function loadRateRows(from: string, to: string): Promise<RateRow[]> {
  const rows = await prisma.fxRate.findMany({
    where: {
      OR: [
        { from_currency: from },
        { from_currency: to },
        { to_currency: from },
        { to_currency: to },
      ],
    },
  });
  return rows.map((row) => ({
    from_currency: row.from_currency,
    to_currency: row.to_currency,
    rate: String(row.rate),
    source: row.source,
    provider: row.provider,
    retrieved_at: row.retrieved_at,
    updated_at: row.updated_at,
  }));
}

// ------------------------------------------------------------------
// Cache + single-flight refresh
// ------------------------------------------------------------------

interface CacheEntry {
  quote: GiftCardFxQuote;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
let refreshInFlight: Promise<FxSyncResult> | null = null;

function cacheKey(from: string, to: string): string {
  return `${from}->${to}`;
}

/** Drop every cached quote (admin rate edit, provider switch, tests). */
export function clearGiftCardFxCache(): void {
  cache.clear();
}

/** Cache observability for the admin console. */
export function giftCardFxCacheSnapshot(): Array<{ pair: string; rate: string; provider: string; retrievedAt: string; expiresAt: string }> {
  return Array.from(cache.entries()).map(([pair, entry]) => ({
    pair,
    rate: entry.quote.rate,
    provider: entry.quote.provider,
    retrievedAt: entry.quote.retrievedAt,
    expiresAt: new Date(entry.expiresAt).toISOString(),
  }));
}

/**
 * One bounded provider sync at a time. Concurrent callers share the in-flight
 * promise so a catalogue burst cannot stampede the provider (or the 429 limit).
 */
export async function refreshGiftCardFxRates(triggeredBy = 'gift-card-fx'): Promise<FxSyncResult> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const config = await getGiftCardFxConfig();
      return await syncFxRates({ triggeredBy, ...(config.provider ? { providerCode: config.provider } : {}) });
    } finally {
      refreshInFlight = null;
      clearGiftCardFxCache();
    }
  })();
  return refreshInFlight;
}

export interface GiftCardRateDeps {
  now?: Date;
  config?: Partial<GiftCardFxConfig>;
  /** Test seam: replace the `fx_rates` read. */
  rateRows?: (from: string, to: string) => Promise<RateRow[]>;
  /** Test seam: replace the provider refresh. */
  refresh?: (triggeredBy: string) => Promise<FxSyncResult>;
}

/** Stored configuration merged with a caller/test override. */
async function resolveConfig(override?: Partial<GiftCardFxConfig>): Promise<GiftCardFxConfig> {
  const stored = await getGiftCardFxConfig().catch(() => DEFAULT_GIFT_CARD_FX_CONFIG);
  return override ? { ...stored, ...override } : stored;
}

/**
 * Resolve a fresh rate for `from`→`to`, or throw.
 *
 * Order of operations: identity → cache → stored rows (freshness-checked) →
 * ONE provider refresh → stored rows again → fail closed. A failure is a
 * typed FX_RATE_* error; it is never a literal number.
 */
export async function getGiftCardRate(from: string, to: string, deps: GiftCardRateDeps = {}): Promise<GiftCardFxQuote> {
  const fromCode = normalizeCurrencyCode(from, 'from');
  const toCode = normalizeCurrencyCode(to, 'to');
  const config = await resolveConfig(deps.config);
  const now = deps.now ?? new Date();
  if (fromCode === toCode) return identityQuote(fromCode, toCode, now, config.maxRateAgeMinutes);

  const key = cacheKey(fromCode, toCode);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now.getTime()) return cached.quote;

  const readRows = deps.rateRows ?? loadRateRows;
  const rows = await readRows(fromCode, toCode);
  let quote = resolveGiftCardRateFromRows(rows, fromCode, toCode, now, config.maxRateAgeMinutes);

  if (!quote && config.autoRefresh) {
    const refresh = deps.refresh ?? refreshGiftCardFxRates;
    await refresh(`gift-card-fx:${fromCode}->${toCode}`).catch(() => null);
    const refreshedRows = await readRows(fromCode, toCode);
    quote = resolveGiftCardRateFromRows(refreshedRows, fromCode, toCode, now, config.maxRateAgeMinutes);
    if (!quote && hasAnyRateRow(refreshedRows, fromCode, toCode)) {
      throw createError(
        422,
        'FX_RATE_STALE',
        `The ${fromCode}→${toCode} exchange rate is older than the ${config.maxRateAgeMinutes}-minute freshness limit and the provider could not refresh it. No amount is quoted from an outdated rate.`,
      );
    }
  }

  if (!quote) {
    throw createError(
      422,
      'FX_RATE_UNAVAILABLE',
      `No ${fromCode}→${toCode} exchange rate is available from the configured provider. WMPC never quotes a gift card amount from a hardcoded rate — retry once rates refresh.`,
    );
  }

  cache.set(key, { quote, expiresAt: now.getTime() + config.cacheTtlMinutes * 60_000 });
  return quote;
}

/**
 * Non-throwing variant for DISPLAY surfaces: a catalogue must still render the
 * card's own face value when the live conversion is unavailable.
 */
export async function tryGetGiftCardRate(from: string, to: string, deps: GiftCardRateDeps = {}): Promise<GiftCardFxQuote | null> {
  try {
    return await getGiftCardRate(from, to, deps);
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------
// Exact conversions
// ------------------------------------------------------------------

export type GiftCardConversionStatus = 'IDENTITY' | 'CONVERTED' | 'UNAVAILABLE';

/**
 * A converted amount with the full audit trail of HOW it was produced. This is
 * the single shape every gift-card surface (catalogue, quote, order, receipt,
 * wallet credit, refund, admin) reports a conversion in.
 */
export interface GiftCardConversion {
  status: GiftCardConversionStatus;
  from: string;
  to: string;
  /** Input amount in the source currency, canonical decimal string. */
  inputAmount: string;
  inputMinorUnits: string;
  /** Converted amount in the target currency, canonical decimal string. */
  outputAmount: string | null;
  outputMinorUnits: string | null;
  /** Rate actually applied, including any disclosed markup. */
  rate: string | null;
  /** Market rate before markup (null when no conversion happened). */
  marketRate: string | null;
  markupBps: number;
  provider: string | null;
  source: string | null;
  rateRetrievedAt: string | null;
  convertedAt: string;
  precisionDigits: number;
  rounding: 'HALF_UP';
  /** Age of the rate that was applied, and the limit it was checked against. */
  rateAgeMinutes: number | null;
  maxRateAgeMinutes: number | null;
  /** Pivot currency when the rate was triangulated (null for a direct row). */
  via: string | null;
  /** Present only when status is UNAVAILABLE — never a fabricated number. */
  reason?: string;
}

/**
 * Convert an amount between two currencies with an audited rate.
 *
 * `markupBps` is the DISCLOSED conversion charge: it is applied to the rate
 * and reported separately (`marketRate` vs `rate`) so a customer and an auditor
 * can both see exactly what was added and why.
 */
export async function convertGiftCardAmount(input: {
  /** Major units in `from` (string | number | Decimal). */
  amount: string | number | { toString(): string };
  from: string;
  to: string;
  markupBps?: number;
  deps?: GiftCardRateDeps;
}): Promise<GiftCardConversion> {
  const from = normalizeCurrencyCode(input.from, 'from');
  const to = normalizeCurrencyCode(input.to, 'to');
  const now = input.deps?.now ?? new Date();
  const convertedAt = now.toISOString();
  const precisionDigits = minorUnitDigits(to);
  const inputMinor = toMinorUnits(input.amount, from, 'amount');
  const base: GiftCardConversion = {
    status: 'UNAVAILABLE',
    from,
    to,
    inputAmount: fromMinorUnits(inputMinor, from),
    inputMinorUnits: inputMinor.toString(),
    outputAmount: null,
    outputMinorUnits: null,
    rate: null,
    marketRate: null,
    markupBps: Math.max(0, Math.trunc(input.markupBps ?? 0)),
    provider: null,
    source: null,
    rateRetrievedAt: null,
    convertedAt,
    precisionDigits,
    rounding: 'HALF_UP',
    rateAgeMinutes: null,
    maxRateAgeMinutes: null,
    via: null,
  };

  if (from === to) {
    return {
      ...base,
      status: 'IDENTITY',
      outputAmount: base.inputAmount,
      outputMinorUnits: base.inputMinorUnits,
      rate: formatRate(parseRate('1')),
      marketRate: formatRate(parseRate('1')),
      markupBps: 0,
      provider: 'identity',
      source: 'identity',
      rateRetrievedAt: convertedAt,
      rateAgeMinutes: 0,
      maxRateAgeMinutes: 0,
      via: null,
    };
  }

  const quote = await tryGetGiftCardRate(from, to, { ...input.deps, now });
  if (!quote) {
    return { ...base, reason: `No fresh ${from}→${to} exchange rate is available` };
  }

  const marketRate = parseRate(quote.rate);
  const markupBps = base.markupBps;
  // The disclosed conversion charge is a basis-point uplift on the MARKET rate,
  // applied exactly once, in integer arithmetic.
  const appliedRate = markupBps > 0 ? applyBps(marketRate, markupBps, 'markupBps') : marketRate;
  const outputMinor = convertMinorUnits(inputMinor, from, to, appliedRate);
  return {
    ...base,
    status: 'CONVERTED',
    outputAmount: fromMinorUnits(outputMinor, to),
    outputMinorUnits: outputMinor.toString(),
    rate: formatRate(appliedRate),
    marketRate: formatRate(marketRate),
    markupBps,
    provider: quote.provider,
    source: quote.source,
    rateRetrievedAt: quote.retrievedAt,
    rateAgeMinutes: quote.ageMinutes,
    maxRateAgeMinutes: quote.maxRateAgeMinutes,
    via: quote.via,
  };
}

// ------------------------------------------------------------------
// Denomination ladder derivation (the fix for the "$5 → ₦5,000" defect)
// ------------------------------------------------------------------

export interface DerivedDenomination {
  /** Index in the canonical ladder — also the design tier. */
  tier: number;
  /** Canonical face value in the base (USD) ladder. */
  baseValue: string;
  baseCurrency: string;
  /** The same card expressed in the target currency at the audited rate. */
  faceValue: string;
  faceValueMinorUnits: string;
  currency: string;
  formattedValue: string;
}

export interface DerivedLadder {
  currency: string;
  baseCurrency: string;
  rate: string;
  provider: string;
  source: string;
  rateRetrievedAt: string;
  derivedAt: string;
  retailStep: string | null;
  denominations: DerivedDenomination[];
  /** Plain major-unit values, tier-ordered (what the catalogue seeds). */
  values: string[];
}

/**
 * Derive a currency's denomination ladder from the canonical USD ladder and an
 * audited rate. Each value is `base × rate` rounded HALF_UP to the target
 * currency's minor unit, then (only if an admin configured it) to a retail
 * step. The result is a real conversion — never a symbol swap and never a
 * fixed multiplier baked into source.
 */
export function deriveDenominationLadder(input: {
  currency: string;
  quote: GiftCardFxQuote;
  baseCurrency?: string;
  baseValues?: ReadonlyArray<number | string>;
  retailStep?: string | null;
  now?: Date;
}): DerivedLadder {
  const currency = normalizeCurrencyCode(input.currency);
  const baseCurrency = normalizeCurrencyCode(input.baseCurrency ?? 'USD');
  const baseValues = input.baseValues ?? DEFAULT_USD_DENOMINATIONS;
  if (input.quote.from !== baseCurrency || input.quote.to !== currency) {
    throw createError(400, 'FX_QUOTE_MISMATCH', `Rate quote is ${input.quote.from}→${input.quote.to}, expected ${baseCurrency}→${currency}`);
  }
  const rate = parseRate(input.quote.rate);
  const stepMinor = input.retailStep
    ? toMinorUnits(input.retailStep, currency, 'retailStep')
    : 0n;
  const derivedAt = (input.now ?? new Date()).toISOString();

  const denominations: DerivedDenomination[] = baseValues.map((baseValue, tier) => {
    const baseMinor = toMinorUnits(baseValue, baseCurrency, 'baseValue');
    // Convert at full precision from the base currency's minor units.
    const exactMinor = convertMinorUnits(baseMinor, baseCurrency, currency, rate);
    const minor = stepMinor > 1n ? roundToStepMinor(exactMinor, stepMinor) : exactMinor;
    if (minor <= 0n) {
      throw createError(422, 'DERIVED_DENOMINATION_TOO_SMALL', `The ${baseCurrency} ${fromMinorUnits(baseMinor, baseCurrency)} denomination converts to zero ${currency} at the current rate`);
    }
    return {
      tier,
      baseValue: fromMinorUnits(baseMinor, baseCurrency),
      baseCurrency,
      faceValue: fromMinorUnits(minor, currency),
      faceValueMinorUnits: minor.toString(),
      currency,
      formattedValue: formatDerivedValue(minor, currency),
    };
  });

  return {
    currency,
    baseCurrency,
    rate: input.quote.rate,
    provider: input.quote.provider,
    source: input.quote.source,
    rateRetrievedAt: input.quote.retrievedAt,
    derivedAt,
    retailStep: input.retailStep ?? null,
    denominations,
    values: denominations.map((d) => d.faceValue),
  };
}

/** Grouped-thousands label for a derived ladder value (no symbol needed). */
function formatDerivedValue(minor: MinorUnits, currency: string): string {
  const value = fromMinorUnits(minor, currency);
  const [whole, fraction] = value.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return fraction && /[1-9]/.test(fraction) ? `${grouped}.${fraction}` : grouped;
}

/**
 * Resolve the live ladder for a currency (rate lookup + derivation). Used by
 * the catalogue seeder/refresh and the admin console.
 */
export async function resolveDenominationLadder(currency: string, deps: GiftCardRateDeps & { baseCurrency?: string; baseValues?: ReadonlyArray<number | string> } = {}): Promise<DerivedLadder> {
  const config = await resolveConfig(deps.config);
  const baseCurrency = normalizeCurrencyCode(deps.baseCurrency ?? config.baseCurrency);
  const target = normalizeCurrencyCode(currency);
  const quote = await getGiftCardRate(baseCurrency, target, deps);
  return deriveDenominationLadder({
    currency: target,
    quote,
    baseCurrency,
    baseValues: deps.baseValues,
    retailStep: config.ladderRetailStep[target] ?? null,
    now: deps.now,
  });
}
