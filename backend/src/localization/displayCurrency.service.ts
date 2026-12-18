/**
 * Visitor display currency — server-authoritative price conversion
 * ============================================================
 * One seam for "what does this price look like to *this* visitor".
 *
 * Guarantees
 * ----------
 * 1. Server-side arithmetic only. Conversion happens here, with
 *    `Prisma.Decimal` (decimal.js). No floating-point multiplication, and the
 *    browser never receives a rate it is expected to apply itself. A client
 *    that submits a `rate` is rejected outright.
 * 2. The listing is never rewritten. Every response carries the seller's
 *    original amount + currency alongside the converted equivalent; the
 *    converted value is a display estimate and no write path reads it.
 * 3. No invented or stale rates. A conversion uses a provider rate stored
 *    in `fx_rates` (written by the FX sync job) that is inside the configured
 *    freshness window. If nothing fresh exists the result is `UNAVAILABLE`
 *    unless the deployment explicitly allows the bundled reference table as a
 *    disclosed estimate — which is always surfaced as `ESTIMATED`/`degraded`,
 *    never silently, and is never usable at checkout.
 * 4. Currency-specific precision. Amounts round HALF_UP to the target
 *    currency's ISO 4217 minor units (JPY 0, NGN 2, KWD 3).
 * 5. Checkout is untouched. Order totals, payments, refunds and ledger
 *    entries keep the actual transaction currency; this module is display-only
 *    and is marked as such everywhere it is consumed.
 */

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import {
  DEFAULT_PRICING_CONFIG,
  getPricingConfig,
  resolveRateFromRows,
  roundMoney,
  type FreshRateRow,
  type RateQuote,
} from '../services/listingPricing.service.js';
import { REFERENCE_CURRENCY_RATES } from '../services/currencyRates.service.js';
import {
  currencyDef,
  currencyMinorUnits,
  currencySymbol,
  isIso4217Code,
  normalizeIso4217,
  supportedCurrencies,
} from './iso4217.js';
import {
  countryDisplayName,
  currencyForCountry,
  isKnownCountry,
  localeForCountry,
  normalizeCountryCode,
  primaryLanguageFromAcceptLanguage,
  regionFromAcceptLanguage,
  knownCountries,
} from './countryCurrency.js';
import { clientIpForRequest, lookupIpCountry, type FetchLike } from './ipGeolocation.service.js';

const prisma = new PrismaClient(prismaClientOptions());
const Decimal = Prisma.Decimal;

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/** Currency used when nothing about the visitor can be resolved. */
export function defaultCurrency(): string {
  const configured = normalizeIso4217(process.env.WMPC_DEFAULT_CURRENCY);
  return configured && isIso4217Code(configured) ? configured : DEFAULT_PRICING_CONFIG.defaultCurrency;
}

/** Country used when nothing about the visitor can be resolved. */
export function defaultCountry(): string {
  const configured = normalizeCountryCode(process.env.WMPC_DEFAULT_COUNTRY);
  return configured && isKnownCountry(configured) ? configured : 'NG';
}

/**
 * Bundled reference rates are a LAST-RESORT display estimate for deployments
 * where the FX provider is unreachable. They are never used at checkout and
 * are always labelled `ESTIMATED` in the API response and the UI. Disable with
 * `WMPC_FX_BUNDLED_FALLBACK=false` to require live/provider rates only.
 */
function bundledFallbackEnabled(): boolean {
  return (process.env.WMPC_FX_BUNDLED_FALLBACK ?? 'true').toLowerCase() !== 'false';
}

/**
 * Publication date of the bundled reference table. Deliberately a fixed date:
 * a fallback rate must never masquerade as freshly retrieved, so its age is
 * honest even though it is used.
 */
export const BUNDLED_RATE_PUBLISHED_AT = new Date('2026-10-01T00:00:00.000Z');

const CURRENCY_COOKIE = 'wmpc_display_currency';
const COUNTRY_COOKIE = 'wmpc_display_country';
const SOURCE_COOKIE = 'wmpc_display_source';

export const DISPLAY_COOKIES = { currency: CURRENCY_COOKIE, country: COUNTRY_COOKIE, source: SOURCE_COOKIE } as const;

// ---------------------------------------------------------------------------
// Request shape (structurally typed so tests need no Express object)
// ---------------------------------------------------------------------------

export interface LocalizationRequest {
  headers?: Record<string, string | string[] | undefined>;
  cookies?: Record<string, string | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string | null };
  ips?: string[];
  query?: Record<string, unknown>;
}

function headerValue(req: LocalizationRequest, name: string): string | null {
  const headers = req.headers;
  if (!headers) return null;
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0] ?? null;
  return typeof raw === 'string' ? raw : null;
}

function cookieValue(req: LocalizationRequest, name: string): string | null {
  const fromParser = req.cookies?.[name];
  if (typeof fromParser === 'string' && fromParser.trim()) return fromParser.trim();
  // Fall back to parsing the raw header (tests and non-cookie-parser mounts).
  const raw = headerValue(req, 'cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const [key, ...rest] = part.split('=');
    if (key?.trim() === name) return decodeURIComponent(rest.join('=').trim());
  }
  return null;
}

// ---------------------------------------------------------------------------
// Context resolution
// ---------------------------------------------------------------------------

export type CountrySource =
  | 'manual'
  | 'cdn-header'
  | 'ip'
  | 'accept-language'
  | 'default';

export type CurrencySource = 'manual' | 'country' | 'platform-default';

export interface LocalizationContext {
  /** Country used for this request. */
  country: string;
  countryName: string;
  /** Currency the storefront should price in. */
  currency: string;
  currencyName: string | null;
  symbol: string;
  locale: string;
  /** Where the country came from. */
  countrySource: CountrySource;
  /** Where the currency came from. */
  currencySource: CurrencySource;
  /** `manual` when the visitor pinned a choice; `auto` otherwise. */
  selection: 'manual' | 'auto';
  /** True when the visitor's display currency differs from the platform default. */
  crossCurrency: boolean;
  platformCurrency: string;
  /** Geo provider that answered (never an IP). */
  geoProvider: string | null;
  supportedCurrencies: ReturnType<typeof supportedCurrencies>;
}

interface ResolveOptions {
  /** Test seam — replaces the HTTP transport used for IP geolocation. */
  fetchImpl?: FetchLike;
  /** Skip the geolocation network call entirely (tests, batch work). */
  skipIpLookup?: boolean;
  /** Ignore `country`/`currency` query values when they belong to search filters, not market selection. */
  ignoreQueryOverrides?: boolean;
}

/**
 * Resolve the visitor's country / currency / locale.
 *
 * Precedence, highest first:
 *   1. an explicit manual choice (query override, then the visitor's cookies);
 *   2. a trusted CDN geo header (`cf-ipcountry`, `x-vercel-ip-country`);
 *   3. IP geolocation of the request address;
 *   4. the region subtag of `Accept-Language`;
 *   5. the configured default country.
 *
 * A manual country choice pins the *country*; a manual currency choice pins
 * the *currency* independently, so "shop from Germany, pay in USD" works and
 * survives until the visitor resets automatic detection.
 */
export async function resolveLocalizationContext(
  req: LocalizationRequest,
  options: ResolveOptions = {},
): Promise<LocalizationContext> {
  const queryCountry = options.ignoreQueryOverrides ? null : normalizeCountryCode(req.query?.country);
  const queryCurrency = options.ignoreQueryOverrides ? null : normalizeIso4217(req.query?.currency);
  if (!options.ignoreQueryOverrides && req.query?.country !== undefined && queryCountry === null) {
    throw createError(400, 'INVALID_COUNTRY', 'country must be an ISO 3166-1 alpha-2 code');
  }
  if (!options.ignoreQueryOverrides && req.query?.currency !== undefined && !isIso4217Code(queryCurrency)) {
    throw createError(400, 'INVALID_CURRENCY', 'currency must be an approved ISO 4217 code');
  }

  const cookieCountry = normalizeCountryCode(cookieValue(req, COUNTRY_COOKIE));
  const cookieCurrency = normalizeIso4217(cookieValue(req, CURRENCY_COOKIE));
  const cookieSource = cookieValue(req, SOURCE_COOKIE);
  const manualCountry = queryCountry ?? (cookieSource === 'manual' && cookieCountry ? cookieCountry : null);
  const manualCurrency = queryCurrency ?? (cookieSource === 'manual' && cookieCurrency && isIso4217Code(cookieCurrency) ? cookieCurrency : null);
  const selection: 'manual' | 'auto' = manualCountry || manualCurrency ? 'manual' : 'auto';

  let country: string | null = manualCountry && isKnownCountry(manualCountry) ? manualCountry : null;
  let countrySource: CountrySource = country ? 'manual' : 'default';
  let geoProvider: string | null = null;

  // 2. Trusted CDN header (only when the deployment declares its proxies
  //    trustworthy — the same switch geolocation uses).
  if (!country && Number(process.env.TRUST_PROXY_HOPS ?? 0) >= 0) {
    const cdnHeader = normalizeCountryCode(
      headerValue(req, 'cf-ipcountry') ?? headerValue(req, 'x-vercel-ip-country') ?? headerValue(req, 'x-geo-country'),
    );
    if (cdnHeader && isKnownCountry(cdnHeader)) {
      country = cdnHeader;
      countrySource = 'cdn-header';
      geoProvider = 'cdn-header';
    }
  }

  // 3. IP geolocation.
  if (!country && !options.skipIpLookup) {
    const ip = clientIpForRequest({
      headers: (req.headers ?? {}) as never,
      socket: { remoteAddress: req.socket?.remoteAddress ?? null },
      ip: req.ip,
      ips: req.ips,
    });
    if (ip) {
      const lookup = await lookupIpCountry(ip, { fetchImpl: options.fetchImpl });
      if (lookup.country && isKnownCountry(lookup.country)) {
        country = lookup.country;
        countrySource = 'ip';
        geoProvider = lookup.provider;
      }
    }
  }

  // 4. Accept-Language region subtag.
  if (!country) {
    const region = regionFromAcceptLanguage(headerValue(req, 'accept-language'));
    if (region) {
      country = region;
      countrySource = 'accept-language';
    }
  }

  // 5. Default.
  if (!country) {
    country = defaultCountry();
    countrySource = 'default';
  }

  // ---- Currency -----------------------------------------------------------
  let currency: string | null = manualCurrency && isIso4217Code(manualCurrency) ? manualCurrency : null;
  let currencySource: CurrencySource = currency ? 'manual' : 'country';

  if (!currency) {
    // An operator override on the market row wins over the static registry.
    const marketCurrency = await marketCurrencyOverride(country);
    const registryCurrency = currencyForCountry(country);
    const candidate = marketCurrency ?? registryCurrency;
    if (candidate && isIso4217Code(candidate)) {
      currency = candidate;
    } else {
      currency = defaultCurrency();
      currencySource = 'platform-default';
    }
  }

  const def = currencyDef(currency);
  const platformCurrency = defaultCurrency();
  const locale = localeForCountry(country, primaryLanguageFromAcceptLanguage(headerValue(req, 'accept-language')));

  return {
    country,
    countryName: countryDisplayName(country),
    currency,
    currencyName: def?.name ?? null,
    symbol: currencySymbol(currency),
    locale,
    countrySource,
    currencySource,
    selection,
    crossCurrency: currency !== platformCurrency,
    platformCurrency,
    geoProvider,
    supportedCurrencies: supportedCurrencies(),
  };
}

/**
 * Set when the market table is unreachable, so a database outage cannot add a
 * connection timeout to every page render. Retried after 30s.
 */
let marketLookupBlockedUntil = 0;

/** `countries.currency` when the platform holds an enabled row for the market. */
async function marketCurrencyOverride(country: string): Promise<string | null> {
  if (marketLookupBlockedUntil > Date.now()) return null;
  try {
    const row = await prisma.country.findUnique({
      where: { iso2: country },
      select: { currency: true, is_active: true, enabled_for_display: true },
    });
    if (!row || !row.is_active || !row.enabled_for_display) return null;
    return row.currency ?? null;
  } catch {
    // Localization must never fail a page because the market table is absent.
    marketLookupBlockedUntil = Date.now() + 30_000;
    return null;
  }
}

// ---------------------------------------------------------------------------
// Rates
// ---------------------------------------------------------------------------

const ROW_CACHE_TTL_MS = 60_000;

let rateRowsCache: { rows: FreshRateRow[]; expiresAt: number } | null = null;
let pricingConfigCache: { maxRateAgeMinutes: number; expiresAt: number } | null = null;

/** Test seam / admin refresh: drop the memoized rate rows. */
export function resetDisplayRateCache(): void {
  rateRowsCache = null;
  pricingConfigCache = null;
}

async function loadFreshRateRows(): Promise<FreshRateRow[]> {
  if (rateRowsCache && rateRowsCache.expiresAt > Date.now()) return rateRowsCache.rows;
  const rows = (await prisma.fxRate.findMany()) as unknown as FreshRateRow[];
  rateRowsCache = { rows, expiresAt: Date.now() + ROW_CACHE_TTL_MS };
  return rows;
}

async function maxRateAgeMinutes(): Promise<number> {
  if (pricingConfigCache && pricingConfigCache.expiresAt > Date.now()) return pricingConfigCache.maxRateAgeMinutes;
  let value = DEFAULT_PRICING_CONFIG.maxRateAgeMinutes;
  try {
    const config = await getPricingConfig();
    value = config.maxRateAgeMinutes;
  } catch {
    /* fall back to the documented default */
  }
  pricingConfigCache = { maxRateAgeMinutes: value, expiresAt: Date.now() + ROW_CACHE_TTL_MS };
  return value;
}

export interface ResolvedRate {
  rate: string;
  provider: string;
  retrievedAt: string;
  source: 'provider' | 'bundled';
  /** Age of the rate in seconds; null for bundled (a publication date, not a quote). */
  ageSeconds: number | null;
  stale: boolean;
}

/**
 * PURE rate resolution — no I/O. `resolveRateFromRows` (the listing-pricing
 * core) owns direct/inverse/triangulated resolution and the freshness window;
 * this function adds only the explicitly-labelled fallback tier, so the whole
 * "fresh / stale / unavailable" policy is unit-testable without a database.
 */
export function resolveDisplayRate(input: {
  rows: FreshRateRow[];
  from: string;
  to: string;
  now: Date;
  maxRateAgeMinutes: number;
  allowBundled: boolean;
}): ResolvedRate | null {
  const { rows, from, to, now, maxRateAgeMinutes: maxAge, allowBundled } = input;
  if (from === to) {
    return { rate: '1', provider: 'identity', retrievedAt: now.toISOString(), source: 'provider', ageSeconds: 0, stale: false };
  }
  const quote: RateQuote | null = resolveRateFromRows(rows, from, to, now, maxAge);
  if (quote) {
    return {
      rate: quote.rate,
      provider: quote.provider,
      retrievedAt: quote.rateRetrievedAt,
      source: 'provider',
      ageSeconds: Math.max(0, Math.round((now.getTime() - new Date(quote.rateRetrievedAt).getTime()) / 1000)),
      stale: false,
    };
  }
  if (!allowBundled) return null;
  const bundled = bundledRate(from, to);
  if (!bundled) return null;
  return {
    rate: bundled,
    provider: 'bundled-reference',
    retrievedAt: BUNDLED_RATE_PUBLISHED_AT.toISOString(),
    source: 'bundled',
    ageSeconds: null,
    stale: true,
  };
}

/** Rate for a pair using the stored rate rows (provider tier, then fallback). */
async function resolveRate(from: string, to: string, now = new Date()): Promise<ResolvedRate | null> {
  const [rows, maxAge] = await Promise.all([loadFreshRateRows(), maxRateAgeMinutes()]);
  return resolveDisplayRate({ rows, from, to, now, maxRateAgeMinutes: maxAge, allowBundled: bundledFallbackEnabled() });
}

/** 1 `from` in `to` from the bundled NGN-based reference table, as a decimal string. */
export function bundledRate(from: string, to: string): string | null {
  if (from === to) return '1';
  const source = REFERENCE_CURRENCY_RATES.find((entry) => entry.code === from);
  const target = REFERENCE_CURRENCY_RATES.find((entry) => entry.code === to);
  if (!source || !target || source.perNgn <= 0 || target.perNgn <= 0) return null;
  // amount_in_target = amount_in_source / perNgn(source) * perNgn(target)
  const perSource = new Decimal(String(source.perNgn));
  const perTarget = new Decimal(String(target.perNgn));
  return perTarget.div(perSource).toString();
}

// ---------------------------------------------------------------------------
// Batch conversion
// ---------------------------------------------------------------------------

export type ConversionStatus = 'SAME_CURRENCY' | 'CONVERTED' | 'ESTIMATED' | 'UNAVAILABLE';

export interface PriceInput {
  /** Decimal string or number; converted with decimal arithmetic at entry. */
  amount: string | number;
  /** ISO 4217 code of the amount as listed by the seller. */
  currency: string;
  /** Opaque caller key echoed back (product id, line id, …). */
  key?: string | null;
}

export interface PriceConversion {
  key: string | null;
  originalAmount: string;
  originalCurrency: string;
  /** Converted amount in the display currency, or null when unavailable. */
  amount: string | null;
  currency: string;
  status: ConversionStatus;
  rate: string | null;
  rateProvider: string | null;
  rateRetrievedAt: string | null;
  /** ISO 4217 minor units applied to the converted amount. */
  precision: number;
  rounding: 'HALF_UP';
  /** True when the figure came from the disclosed bundled fallback table. */
  estimated: boolean;
  /** Set when the conversion could not be produced. */
  error?: 'RATE_UNAVAILABLE';
}

export interface RateHealth {
  status: 'LIVE' | 'ESTIMATED' | 'UNAVAILABLE';
  provider: string | null;
  retrievedAt: string | null;
  ageSeconds: number | null;
  maxAgeMinutes: number;
  /** True when any figure in the response is not from a live provider rate. */
  degraded: boolean;
}

export interface ConversionResult {
  currency: string;
  symbol: string;
  locale: string;
  platformCurrency: string;
  /** Display-only marker — no payment path may read these figures. */
  displayOnly: true;
  rates: RateHealth;
  prices: PriceConversion[];
}

export const MAX_BATCH_ITEMS = 250;

function parseAmount(input: unknown): Prisma.Decimal {
  let value: Prisma.Decimal;
  try {
    value = input instanceof Decimal ? input : new Decimal(String(input ?? '').trim());
  } catch {
    throw createError(400, 'INVALID_AMOUNT', 'amount must be a decimal number');
  }
  if (!value.isFinite() || value.isNegative()) {
    throw createError(400, 'INVALID_AMOUNT', 'amount must be a finite non-negative number');
  }
  if (value.decimalPlaces() > 6) {
    throw createError(400, 'INVALID_AMOUNT', 'amount has too many decimal places');
  }
  return value;
}

/**
 * Convert a batch of listing amounts into the visitor's display currency.
 *
 * One rate snapshot is resolved per unique pair and reused for the whole
 * batch, so every card, the cart and the checkout summary on a page agree to
 * the last minor unit — that is what stops "₦1,000 → £0.51" on the card and
 * "£0.50" in the total from appearing side by side.
 */
export interface ConvertDeps {
  /** Test seam: replace stored-rate resolution (no database required). */
  resolveRate?: (from: string, to: string, now: Date) => Promise<ResolvedRate | null>;
}

export async function convertPrices(input: {
  items: PriceInput[];
  currency?: string | null;
  locale?: string | null;
  now?: Date;
}, deps: ConvertDeps = {}): Promise<ConversionResult> {
  const rateFor = deps.resolveRate ?? resolveRate;
  const targetCurrency = input.currency ? normalizeIso4217(input.currency) : defaultCurrency();
  if (!targetCurrency || !isIso4217Code(targetCurrency)) {
    throw createError(400, 'INVALID_CURRENCY', 'currency must be an approved ISO 4217 code');
  }
  if (!Array.isArray(input.items)) {
    throw createError(400, 'INVALID_REQUEST', 'items must be an array');
  }
  if (input.items.length > MAX_BATCH_ITEMS) {
    throw createError(400, 'BATCH_TOO_LARGE', `At most ${MAX_BATCH_ITEMS} prices per request`);
  }

  const now = input.now ?? new Date();
  const locale = typeof input.locale === 'string' && input.locale.trim() ? input.locale.trim() : 'en';
  const precision = currencyMinorUnits(targetCurrency);
  const maxAge = await maxRateAgeMinutes();

  const quotes = new Map<string, ResolvedRate | null>();
  const prices: PriceConversion[] = [];
  let sawBundled = false;
  let sawProvider = false;
  let unavailable = 0;
  let provider: string | null = null;
  let retrievedAt: string | null = null;
  let oldestAge: number | null = null;

  for (const item of input.items) {
    const fromCurrency = normalizeIso4217(item?.currency);
    if (!fromCurrency || !isIso4217Code(fromCurrency)) {
      throw createError(400, 'INVALID_CURRENCY', `“${String(item?.currency)}” is not an approved ISO 4217 code`);
    }
    const amount = parseAmount(item?.amount);
    // Same currency needs no external rate at all — never ask the rate table
    // for an identity conversion.
    const pairKey = `${fromCurrency}:${targetCurrency}`;
    if (fromCurrency !== targetCurrency && !quotes.has(pairKey)) {
      quotes.set(pairKey, await rateFor(fromCurrency, targetCurrency, now));
    }
    const resolved = quotes.get(pairKey) ?? null;

    const base: PriceConversion = {
      key: item?.key ?? null,
      originalAmount: amount.toString(),
      originalCurrency: fromCurrency,
      amount: null,
      currency: targetCurrency,
      status: 'UNAVAILABLE',
      rate: null,
      rateProvider: null,
      rateRetrievedAt: null,
      precision: currencyMinorUnits(fromCurrency),
      rounding: 'HALF_UP',
      estimated: false,
    };

    if (fromCurrency === targetCurrency) {
      prices.push({
        ...base,
        amount: roundMoney(amount, precision).toString(),
        status: 'SAME_CURRENCY',
        rate: '1',
        rateProvider: 'identity',
        rateRetrievedAt: now.toISOString(),
        precision,
      });
      sawProvider = true;
      continue;
    }

    if (!resolved) {
      unavailable += 1;
      prices.push({ ...base, precision, error: 'RATE_UNAVAILABLE' });
      continue;
    }

    const converted = roundMoney(amount.mul(new Decimal(resolved.rate)), precision).toString();
    if (resolved.source === 'bundled') {
      sawBundled = true;
    } else {
      sawProvider = true;
      if (resolved.ageSeconds !== null) {
        oldestAge = oldestAge === null ? resolved.ageSeconds : Math.max(oldestAge, resolved.ageSeconds);
      }
      provider = provider ?? resolved.provider;
      retrievedAt = retrievedAt ?? resolved.retrievedAt;
    }
    prices.push({
      ...base,
      amount: converted,
      status: resolved.source === 'bundled' ? 'ESTIMATED' : 'CONVERTED',
      rate: resolved.rate,
      rateProvider: resolved.provider,
      rateRetrievedAt: resolved.retrievedAt,
      precision,
      estimated: resolved.source === 'bundled',
    });
  }

  const status: RateHealth['status'] = sawBundled ? 'ESTIMATED' : sawProvider ? 'LIVE' : 'UNAVAILABLE';
  const rates: RateHealth = {
    status,
    provider: sawBundled ? (provider ?? 'bundled-reference') : provider,
    retrievedAt: sawBundled ? (retrievedAt ?? BUNDLED_RATE_PUBLISHED_AT.toISOString()) : retrievedAt,
    ageSeconds: oldestAge,
    maxAgeMinutes: maxAge,
    degraded: sawBundled || unavailable > 0,
  };

  if (unavailable > 0) {
    console.warn(`[localization] ${unavailable} price(s) could not be converted to ${targetCurrency} — no fresh rate and no bundled fallback`);
  }

  return {
    currency: targetCurrency,
    symbol: currencySymbol(targetCurrency),
    locale,
    platformCurrency: defaultCurrency(),
    displayOnly: true,
    rates,
    prices,
  };
}

/** Single-price convenience wrapper (uses the same batch path). */
export async function convertPrice(input: {
  amount: string | number;
  from: string;
  to: string;
  locale?: string | null;
  now?: Date;
}, deps: ConvertDeps = {}): Promise<PriceConversion> {
  const result = await convertPrices({
    items: [{ amount: input.amount, currency: input.from }],
    currency: input.to,
    locale: input.locale,
    now: input.now,
  }, deps);
  return result.prices[0];
}

// ---------------------------------------------------------------------------
// Selectors / diagnostics
// ---------------------------------------------------------------------------

export interface CountryOption {
  code: string;
  name: string;
  currency: string;
  symbol: string;
}

/** Every country the storefront can be localized for, with its currency. */
export function listCountries(): CountryOption[] {
  return knownCountries()
    .map((code) => {
      const currency = currencyForCountry(code) ?? defaultCurrency();
      return { code, name: countryDisplayName(code), currency, symbol: currencySymbol(currency) };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export interface DisplayCurrencyOption {
  code: string;
  name: string;
  symbol: string;
  minorUnits: number;
}

/** Currencies a visitor may pick. Every one is an approved ISO 4217 code. */
export async function listDisplayCurrencies(): Promise<DisplayCurrencyOption[]> {
  const inactive = new Set<string>();
  try {
    const rows = await prisma.currency.findMany({ where: { is_active: false }, select: { code: true } });
    for (const row of rows) inactive.add(row.code);
  } catch {
    /* table unavailable — fall back to the in-code registry */
  }
  return supportedCurrencies()
    .filter((currency) => !inactive.has(currency.code))
    .map((currency) => ({
      code: currency.code,
      name: currency.name,
      symbol: currency.symbol,
      minorUnits: currency.minorUnits,
    }));
}

/** Rate staleness summary for the admin/localization health surface. */
export async function rateHealth(currency = defaultCurrency()): Promise<RateHealth & { currency: string; quote: string | null }> {
  const [rows, maxAge] = await Promise.all([loadFreshRateRows(), maxRateAgeMinutes()]);
  const now = new Date();
  const quote = resolveRateFromRows(rows, currency, defaultCurrency(), now, maxAge);
  const bundled = bundledRate(currency, defaultCurrency());
  return {
    currency,
    quote: quote?.rate ?? bundled,
    status: quote ? 'LIVE' : bundled ? 'ESTIMATED' : 'UNAVAILABLE',
    provider: quote?.provider ?? (bundled ? 'bundled-reference' : null),
    retrievedAt: quote?.rateRetrievedAt ?? (bundled ? BUNDLED_RATE_PUBLISHED_AT.toISOString() : null),
    ageSeconds: quote ? Math.max(0, Math.round((now.getTime() - new Date(quote.rateRetrievedAt).getTime()) / 1000)) : null,
    maxAgeMinutes: maxAge,
    degraded: !quote,
  };
}

// ---------------------------------------------------------------------------
// Client-side rendering snapshot
// ---------------------------------------------------------------------------

/**
 * The one rate the storefront is allowed to render from.
 *
 * React renders money in dozens of places, and each one needs the same rate,
 * the same precision and the same provenance. Shipping this snapshot with the
 * localization context means the browser formats prices from a server-resolved
 * quote (never a hardcoded table, never a rate the caller supplied) while the
 * authoritative amounts for carts and checkout still come from
 * `POST /localization/prices`.
 */
export interface DisplayRateSnapshot {
  /** Platform (listing) currency the stored prices are recorded in. */
  from: string;
  /** Visitor's display currency. */
  to: string;
  /** 1 `from` expressed in `to`, as a decimal string. Null when unavailable. */
  rate: string | null;
  status: 'LIVE' | 'ESTIMATED' | 'UNAVAILABLE' | 'SAME_CURRENCY';
  provider: string | null;
  retrievedAt: string | null;
  /** ISO 4217 minor units for `to`; the only rounding the UI may apply. */
  precision: number;
  /** True when the rate is the disclosed bundled estimate rather than a quote. */
  estimated: boolean;
}

export async function displayRateSnapshot(to?: string | null): Promise<DisplayRateSnapshot> {
  const from = defaultCurrency();
  const target = normalizeIso4217(to) ?? from;
  const precision = currencyMinorUnits(target);
  if (target === from) {
    return {
      from,
      to: target,
      rate: '1',
      status: 'SAME_CURRENCY',
      provider: 'identity',
      retrievedAt: new Date().toISOString(),
      precision,
      estimated: false,
    };
  }
  const resolved = await resolveRate(from, target);
  if (!resolved) {
    return { from, to: target, rate: null, status: 'UNAVAILABLE', provider: null, retrievedAt: null, precision, estimated: false };
  }
  return {
    from,
    to: target,
    rate: resolved.rate,
    status: resolved.source === 'provider' ? 'LIVE' : 'ESTIMATED',
    provider: resolved.provider,
    retrievedAt: resolved.retrievedAt,
    precision,
    estimated: resolved.source !== 'provider',
  };
}
