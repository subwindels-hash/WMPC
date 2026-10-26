import { Prisma } from '@prisma/client';
import { prisma, withTenantId, withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  DEFAULT_TIER_THEMES,
  DEFAULT_USD_DENOMINATIONS,
  FIXED_CURRENCY_DENOMINATIONS,
  GIFT_CARD_THEMES,
  SUPPORTED_GIFT_CARD_CURRENCIES,
  currencyPrecision,
  currencySymbol,
  defaultThemeForDenomination,
  formatGiftCardValue,
  isGiftCardThemeKey,
  resolveGiftCardTheme,
  themeForTier,
  tierIndexOfDenomination,
} from './giftCardDesign.js';
import {
  deriveDenominationLadder,
  getGiftCardFxConfig,
  getGiftCardRate,
  tryGetGiftCardRate,
  type DerivedLadder,
  type GiftCardFxQuote,
  type GiftCardRateDeps,
} from './giftCardFx.service.js';
import {
  buildGiftCardPrice,
  getGiftCardFeePolicy,
  moneyPayload,
  resolveDisplayValue,
  type DisplayValuePayload,
  type GiftCardPriceBreakdown,
  type MoneyPayload,
} from './giftCardPricing.service.js';
import { fromMinorUnits, minorUnitDigits, toMinorUnits, type MinorUnits } from './giftCardMoney.js';

// ============================================================
// WMPC Gift Card store — catalogue, regions, currencies, design themes.
//
// This module owns the CONFIGURATION surface of the consumer gift card:
// which countries are supported, which currency each country issues in,
// which denominations exist per currency, which premium finish each
// denomination owns, and the explicit cross-currency conversion policy.
//
// Reads are platform-scoped because the catalogue is global (a buyer in Ghana
// must see the same product as a buyer in Canada); every write is admin-only
// and audited by the controller. Nothing here creates or activates a card —
// see giftCardStore.service.ts (purchase/delivery) and giftCardPlatform
// (issuance after confirmed payment).
// ============================================================

export function giftCardStoreContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'giftCardStore.catalogue',
    requestId: undefined,
  };
}

export const DEFAULT_PRODUCT_CODE = 'WMPC-GIFT-CARD';

export interface RegionSeed {
  country_code: string;
  country_name: string;
  region: string;
  currency: string;
  restriction_note?: string | null;
}

/**
 * Supported countries and their issuing currency. Every entry is a real,
 * configured market — a country is never silently mapped to USD. Admins can
 * add/disable regions afterwards without a deploy.
 */
export const REGION_SEEDS: RegionSeed[] = [
  { country_code: 'NG', country_name: 'Nigeria', region: 'Africa', currency: 'NGN', restriction_note: 'Redeemable on the WMPC marketplace and at participating WMPC merchants in Nigeria.' },
  { country_code: 'US', country_name: 'United States', region: 'North America', currency: 'USD', restriction_note: 'Redeemable on the WMPC marketplace for US-region purchases.' },
  { country_code: 'GB', country_name: 'United Kingdom', region: 'Europe', currency: 'GBP', restriction_note: 'Redeemable on the WMPC marketplace for UK-region purchases.' },
  { country_code: 'CA', country_name: 'Canada', region: 'North America', currency: 'CAD', restriction_note: 'Redeemable on the WMPC marketplace for Canadian purchases.' },
  { country_code: 'AU', country_name: 'Australia', region: 'Oceania', currency: 'AUD', restriction_note: 'Redeemable on the WMPC marketplace for Australian purchases.' },
  { country_code: 'DE', country_name: 'Germany', region: 'Europe', currency: 'EUR' },
  { country_code: 'FR', country_name: 'France', region: 'Europe', currency: 'EUR' },
  { country_code: 'ES', country_name: 'Spain', region: 'Europe', currency: 'EUR' },
  { country_code: 'IT', country_name: 'Italy', region: 'Europe', currency: 'EUR' },
  { country_code: 'NL', country_name: 'Netherlands', region: 'Europe', currency: 'EUR' },
  { country_code: 'IE', country_name: 'Ireland', region: 'Europe', currency: 'EUR' },
  { country_code: 'PT', country_name: 'Portugal', region: 'Europe', currency: 'EUR' },
  { country_code: 'BE', country_name: 'Belgium', region: 'Europe', currency: 'EUR' },
  { country_code: 'AT', country_name: 'Austria', region: 'Europe', currency: 'EUR' },
  { country_code: 'FI', country_name: 'Finland', region: 'Europe', currency: 'EUR' },
  { country_code: 'GH', country_name: 'Ghana', region: 'Africa', currency: 'GHS' },
  { country_code: 'KE', country_name: 'Kenya', region: 'Africa', currency: 'KES' },
  { country_code: 'ZA', country_name: 'South Africa', region: 'Africa', currency: 'ZAR' },
  { country_code: 'AE', country_name: 'United Arab Emirates', region: 'Middle East', currency: 'AED' },
  { country_code: 'IN', country_name: 'India', region: 'Asia', currency: 'INR' },
];

export const SUPPORTED_GIFT_CARD_COUNTRIES = REGION_SEEDS.map((r) => r.country_code);

/** Card-back support copy and official redemption URL (admin-overridable). */
export const DEFAULT_REDEMPTION_URL = 'https://app.windels.com/gift-cards';
export const DEFAULT_SUPPORT_URL = 'https://app.windels.com/help';

// ------------------------------------------------------------------
// Pure formatting/lookup helpers (unit-tested, no DB).
// ------------------------------------------------------------------

/** Currency the canonical seven-value ladder is specified in. */
export const GIFT_CARD_BASE_CURRENCY = 'USD';

/** How a denomination's face value came to exist (persisted on the row). */
export type DenominationDerivation = 'FX_DERIVED' | 'ADMIN_FIXED' | 'LEGACY_SEED';

/**
 * Pinned ladder for a currency, when one exists.
 *
 * Only the canonical USD ladder and explicitly admin-pinned ladders are known
 * statically. Every other currency's ladder is DERIVED from the canonical
 * ladder at the audited exchange rate (giftCardFx.service) and persisted on the
 * denomination rows with its rate provenance — a static per-currency value list
 * in source code would be a hardcoded exchange rate, which is exactly the defect
 * that made a $5 card appear as ₦5,000.
 */
export function denominationsForCurrency(currency: string): string[] {
  const code = String(currency).toUpperCase();
  const pinned = FIXED_CURRENCY_DENOMINATIONS[code];
  if (pinned?.length) return [...pinned];
  if (code === GIFT_CARD_BASE_CURRENCY) return DEFAULT_USD_DENOMINATIONS.map((value) => String(value));
  return [];
}

export function isSupportedGiftCardCurrency(currency: string): boolean {
  return (SUPPORTED_GIFT_CARD_CURRENCIES as readonly string[]).includes(String(currency).toUpperCase());
}

/**
 * Resolve the buyer's country from an explicit selection, their profile, or
 * the platform default — in that order. Detection never invents a country:
 * an unknown profile falls back to the platform default market.
 */
export function resolveBuyerCountry(input: { selected?: string | null; profileCountry?: string | null; defaultCountry?: string | null }): string {
  const candidates = [input.selected, input.profileCountry, input.defaultCountry, 'US'];
  for (const candidate of candidates) {
    const code = typeof candidate === 'string' ? candidate.trim().toUpperCase() : '';
    if (/^[A-Z]{2}$/.test(code) && SUPPORTED_GIFT_CARD_COUNTRIES.includes(code)) return code;
  }
  return 'US';
}

/** Denomination display label, e.g. "$50 — Black & Gold". */
export function denominationLabel(faceValue: number | string, currency: string, themeKey: string): string {
  return `${formatGiftCardValue(faceValue, currency)} — ${resolveGiftCardTheme(themeKey).name}`;
}

/**
 * Currency metadata returned to the storefront (symbol/precision/ladder).
 * `denominations` is the LIVE ladder (from the catalogue rows or a fresh FX
 * derivation); the static table is only a pinned-ladder fallback.
 */
export function currencyMeta(currency: string, denominations?: string[] | null) {
  const code = String(currency).toUpperCase();
  return {
    code,
    symbol: currencySymbol(code),
    precision: currencyPrecision(code),
    denominations: denominations ?? denominationsForCurrency(code),
    supported: isSupportedGiftCardCurrency(code),
  };
}

/** Theme tokens in an API-friendly shape (the storefront renders from these). */
export function themePayload(key: string) {
  const theme = resolveGiftCardTheme(key);
  return {
    key: theme.key,
    name: theme.name,
    description: theme.description,
    tier: theme.tier,
    foil: theme.foil,
    colors: {
      base: theme.base,
      gradient: theme.gradient,
      sheen: theme.sheen,
      edge: theme.edge,
      ink: theme.ink,
      mutedInk: theme.mutedInk,
      accent: theme.accent,
      accentAlt: theme.accentAlt,
      panelInk: theme.panelInk,
      panelMutedInk: theme.panelMutedInk,
      chip: theme.chip,
    },
  };
}

export const ALL_THEMES = Object.values(GIFT_CARD_THEMES).map((theme) => themePayload(theme.key));

/** Validate an admin-supplied theme choice against the approved list. */
export function assertApprovedTheme(themeKey: string): string {
  if (!isGiftCardThemeKey(themeKey)) {
    throw createError(400, 'INVALID_THEME', `Unknown gift card theme “${themeKey}”. Approved themes: ${Object.keys(GIFT_CARD_THEMES).join(', ')}`);
  }
  return themeKey;
}

// ------------------------------------------------------------------
// Premium finishes — which design a denomination is offered in, and which
// alternatives a customer may choose. Everything here is administrator
// configuration stored in the database, so a finish can be withdrawn or
// offered without a code deployment.
//
// The denomination-to-finish mapping has one source of truth: the
// `theme_key` on the denomination row (seeded from `DEFAULT_TIER_THEMES`, the
// tier-indexed premium black / real silver / real gold ladder). A finish is
// never assigned at random and never inferred from the price.
// ------------------------------------------------------------------

export const GIFT_CARD_DESIGN_SETTING_KEY = 'giftcard.design';

export interface GiftCardDesignConfig {
  /**
   * Finishes withdrawn from the customer-facing page. Cards already issued keep
   * their finish; nothing is restyled retroactively.
   */
  unavailableThemes: string[];
  /** Whether customers may choose an approved alternative finish at all. */
  customerFinishChoice: boolean;
}

export const DEFAULT_GIFT_CARD_DESIGN_CONFIG: GiftCardDesignConfig = {
  unavailableThemes: [],
  customerFinishChoice: true,
};

function normaliseThemeList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const entry of value) {
    const key = typeof entry === 'string' ? entry.trim().toUpperCase() : '';
    if (isGiftCardThemeKey(key) && !out.includes(key)) out.push(key);
  }
  return out;
}

/** Read the finish configuration (defaults when nothing has been configured). */
export async function getGiftCardDesignConfig(): Promise<GiftCardDesignConfig> {
  const row = await prisma.platformSetting.findUnique({ where: { key: GIFT_CARD_DESIGN_SETTING_KEY } }).catch(() => null);
  const raw = (row?.value && typeof row.value === 'object' && !Array.isArray(row.value) ? row.value : {}) as Record<string, unknown>;
  return {
    unavailableThemes: normaliseThemeList(raw.unavailableThemes),
    customerFinishChoice: typeof raw.customerFinishChoice === 'boolean'
      ? raw.customerFinishChoice
      : DEFAULT_GIFT_CARD_DESIGN_CONFIG.customerFinishChoice,
  };
}

/**
 * Update the finish configuration. SUPER_ADMIN only (enforced on the route) and
 * audited by the caller; takes effect on the next catalogue read, so the
 * customer-facing page changes without a deployment.
 */
export async function updateGiftCardDesignConfig(
  input: { unavailableThemes?: unknown; customerFinishChoice?: unknown },
  actorId: number | null,
): Promise<GiftCardDesignConfig> {
  const current = await getGiftCardDesignConfig();
  const next: GiftCardDesignConfig = {
    unavailableThemes: input.unavailableThemes === undefined ? current.unavailableThemes : normaliseThemeList(input.unavailableThemes),
    customerFinishChoice: input.customerFinishChoice === undefined
      ? current.customerFinishChoice
      : Boolean(input.customerFinishChoice),
  };
  await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    await dbtx.platformSetting.upsert({
      where: { key: GIFT_CARD_DESIGN_SETTING_KEY },
      create: {
        key: GIFT_CARD_DESIGN_SETTING_KEY,
        value: { unavailableThemes: next.unavailableThemes, customerFinishChoice: next.customerFinishChoice } as Prisma.InputJsonObject,
        category: 'giftcard',
        updated_by: actorId,
      },
      update: {
        value: { unavailableThemes: next.unavailableThemes, customerFinishChoice: next.customerFinishChoice } as Prisma.InputJsonObject,
        updated_by: actorId,
      },
    });
  });
  return next;
}

/** Every finish a customer may be shown, in tier order. */
export function availableThemes(config: GiftCardDesignConfig = DEFAULT_GIFT_CARD_DESIGN_CONFIG) {
  const withdrawn = new Set(config.unavailableThemes);
  return ALL_THEMES.filter((theme) => !withdrawn.has(theme.key));
}

export type ThemePayload = ReturnType<typeof themePayload>;

export interface ApprovedFinishes {
  /** The finish this denomination is offered in by default. */
  default_key: string;
  default: ThemePayload;
  /** Administrator-approved alternatives that are also currently available. */
  alternatives: ThemePayload[];
  /** Whether the customer may pick one of those alternatives. */
  customer_selectable: boolean;
  /** Every key the customer is allowed to choose (default first). */
  selectable_keys: string[];
  /** Finishes an administrator has withdrawn from sale. */
  unavailable_keys: string[];
}

/**
 * The finish a denomination falls back to when its configured default cannot be
 * offered (withdrawn by an administrator, or corrupt/missing configuration).
 *
 * The tier ladder is walked outward from this denomination's own position — its
 * tier first, then the tiers above it, then the ones below — so the replacement
 * is deterministic, still premium, and never a withdrawn finish. A denomination
 * is never offered with no design at all.
 */
export function fallbackFinish(tierIndex: number | null | undefined, withdrawn: ReadonlySet<string>): string {
  const ladder = DEFAULT_TIER_THEMES as string[];
  const start = Math.min(Math.max(Number.isInteger(tierIndex) ? Number(tierIndex) : 0, 0), ladder.length - 1);
  const order = [...ladder.slice(start), ...ladder.slice(0, start).reverse()];
  return order.find((key) => !withdrawn.has(key)) ?? ladder[start];
}

/**
 * The finishes a denomination may be sold in: its configured default plus the
 * administrator-approved alternatives that are still available. A withdrawn
 * finish is never offered, and an unavailable default falls back along the tier
 * ladder so the denomination is never offered with no design at all.
 */
export function approvedFinishes(input: {
  themeKey: string;
  alternateThemeKeys: unknown;
  tierIndex?: number | null;
  config: GiftCardDesignConfig;
}): ApprovedFinishes {
  const withdrawn = new Set(input.config.unavailableThemes);
  const requestedDefault = isGiftCardThemeKey(input.themeKey) ? input.themeKey : null;
  const defaultKey = requestedDefault && !withdrawn.has(requestedDefault)
    ? requestedDefault
    : fallbackFinish(input.tierIndex, withdrawn);
  const alternates = normaliseThemeList(input.alternateThemeKeys).filter(
    (key) => key !== defaultKey && !withdrawn.has(key),
  );
  return {
    default_key: defaultKey,
    default: themePayload(defaultKey),
    alternatives: alternates.map((key) => themePayload(key)),
    customer_selectable: input.config.customerFinishChoice && alternates.length > 0,
    selectable_keys: [defaultKey, ...alternates],
    unavailable_keys: [...withdrawn],
  };
}

/**
 * Resolve the finish a customer asked for.
 *
 * The preview, the quote, the order summary and the issued card all use this one
 * answer, so what the customer sees is what they buy. Anything that is not the
 * configured default or an approved, available alternative is refused rather
 * than silently substituted.
 */
export function assertApprovedFinish(input: {
  requested?: string | null;
  finishes: ApprovedFinishes;
}): { themeKey: string; isDefault: boolean } {
  const requested = typeof input.requested === 'string' ? input.requested.trim().toUpperCase() : '';
  if (!requested) return { themeKey: input.finishes.default_key, isDefault: true };
  if (requested === input.finishes.default_key) return { themeKey: requested, isDefault: true };
  if (!isGiftCardThemeKey(requested)) {
    throw createError(400, 'INVALID_THEME', `Unknown gift card finish “${requested}”. Approved finishes: ${Object.keys(GIFT_CARD_THEMES).join(', ')}`);
  }
  if (input.finishes.selectable_keys.includes(requested)) {
    if (!input.finishes.customer_selectable) {
      throw createError(400, 'THEME_CHOICE_DISABLED', 'Choosing an alternative finish is not currently permitted for this denomination');
    }
    return { themeKey: requested, isDefault: false };
  }
  if (input.finishes.unavailable_keys.includes(requested)) {
    throw createError(400, 'THEME_UNAVAILABLE', `The ${resolveGiftCardTheme(requested).name} finish has been withdrawn from sale`);
  }
  throw createError(
    400,
    'THEME_NOT_APPROVED',
    `The ${resolveGiftCardTheme(requested).name} finish is not an approved alternative for this denomination. Approved: ${input.finishes.alternatives.map((t) => t.name).join(', ') || 'none'}`,
  );
}

// ------------------------------------------------------------------
// Lazy, idempotent catalogue seed. The migration inserts the same rows so a
// freshly migrated database is usable before the first API call; this keeps
// development/test databases consistent even when they predate the migration.
// ------------------------------------------------------------------

export interface SeedResult {
  productId: number;
  regions: number;
  denominations: number;
  /**
   * Currencies whose ladder could not be derived because no fresh, provenanced
   * rate exists AND which have no rows yet. Reported, never papered over with a
   * hardcoded ladder.
   */
  unavailableCurrencies: string[];
  /**
   * Ladders taken off sale by this call: pre-provenance rows whose values came
   * from the retired hardcoded multiplier, in a currency for which no audited
   * rate exists to replace them. Retiring is reversible (`is_active`) and never
   * touches a card that was already issued.
   */
  retiredLadders: Array<{ currency: string; rows: number }>;
}

/**
 * Should a ladder that predates rate provenance be taken off sale?
 *
 * A LEGACY_SEED value in a non-base currency was produced by the old hardcoded
 * multiplier (a $5 card presented as ₦5,000), not by an exchange rate, so it is
 * wrong by construction. It is retired only when there is nothing better to put
 * in its place: if an audited rate is already stored, the ladder refresh
 * supersedes the rows with properly derived values instead — a read path never
 * re-prices anything. Derived and admin-pinned ladders are never retired for
 * lack of a rate; a provider outage must not empty a correct catalogue.
 */
export function legacyLadderDecision(input: {
  currency: string;
  baseCurrency: string;
  activeRows: ReadonlyArray<{ derivation: string | null }>;
  storedRateAvailable: boolean;
}): { retire: boolean; reason: string } {
  const code = String(input.currency).trim().toUpperCase();
  const base = String(input.baseCurrency).trim().toUpperCase();
  if (input.activeRows.length === 0) return { retire: false, reason: 'NOTHING_ON_SALE' };
  if (code === base) {
    return { retire: false, reason: 'BASE_CURRENCY' };
  }
  if (input.activeRows.some((row) => row.derivation !== 'LEGACY_SEED')) {
    return { retire: false, reason: 'ALREADY_DERIVED' };
  }
  if (input.storedRateAvailable) {
    return { retire: false, reason: 'REFRESH_WILL_SUPERSEDE' };
  }
  return { retire: true, reason: 'LEGACY_VALUE_WITHOUT_RATE' };
}

/**
 * Is a fresh rate for this pair already stored? Never calls the provider — the
 * read path must not perform network work, and a miss must not be papered over.
 */
async function isStoredRateAvailable(from: string, to: string): Promise<boolean> {
  if (from === to) return true;
  try {
    await getGiftCardRate(from, to, { config: { autoRefresh: false } });
    return true;
  } catch {
    return false;
  }
}

/**
 * Derive a currency's ladder from the canonical USD ladder at the audited rate.
 * Returns null when no fresh rate can be resolved — the caller reports the gap
 * instead of inventing values.
 */
export async function deriveLadderForCurrency(currency: string, deps: GiftCardRateDeps = {}): Promise<DerivedLadder | null> {
  const code = String(currency).trim().toUpperCase();
  const config = await getGiftCardFxConfig();
  const base = deps.config?.baseCurrency ?? config.baseCurrency;
  try {
    // The base currency resolves to the identity quote (rate exactly 1).
    const quote = await getGiftCardRate(base, code, deps);
    return deriveDenominationLadder({
      currency: code,
      quote,
      baseCurrency: base,
      retailStep: config.ladderRetailStep[code] ?? null,
      now: deps.now,
    });
  } catch {
    return null;
  }
}

export async function seedGiftCardCatalogue(): Promise<SeedResult> {
  // A currency with no denomination rows yet needs a ladder, and a ladder needs
  // a rate. Rates are resolved BEFORE the transaction opens — a provider call
  // must never hold a database transaction open — and only for currencies that
  // are actually missing. Steady state performs no FX work at all.
  // Only ACTIVE rows count: a ladder retired by a previous call must be derived
  // again as soon as a rate exists, rather than being blocked by its own history.
  const activeGroups = await withTenantContext(giftCardStoreContext(), async (dbtx) =>
    dbtx.giftCardDenomination.groupBy({
      by: ['currency', 'derivation'],
      where: { region_code: 'GLOBAL', is_active: true },
      _count: { _all: true },
    }),
  ).catch(() => [] as Array<{ currency: string; derivation: string; _count: { _all: number } }>);
  const haveRows = new Map<string, number>();
  const hasDerivedRows = new Set<string>();
  for (const row of activeGroups) {
    haveRows.set(row.currency, (haveRows.get(row.currency) ?? 0) + row._count._all);
    if (row.derivation !== 'LEGACY_SEED') hasDerivedRows.add(row.currency);
  }

  const config = await getGiftCardFxConfig();
  const ladders = new Map<string, DerivedLadder>();
  const unavailableCurrencies: string[] = [];
  const retirements: string[] = [];
  for (const currency of SUPPORTED_GIFT_CARD_CURRENCIES) {
    if (!haveRows.has(currency)) {
      const ladder = await deriveLadderForCurrency(currency);
      if (ladder) ladders.set(currency, ladder);
      else unavailableCurrencies.push(currency);
      continue;
    }
    if (hasDerivedRows.has(currency)) continue;
    // Every row on sale for this currency predates rate provenance. Retire it if
    // no audited rate exists to replace it — stored rates only, no provider call.
    const decision = legacyLadderDecision({
      currency,
      baseCurrency: config.baseCurrency,
      activeRows: [{ derivation: 'LEGACY_SEED' }],
      storedRateAvailable: await isStoredRateAvailable(config.baseCurrency, currency),
    });
    if (decision.retire) {
      retirements.push(currency);
      unavailableCurrencies.push(currency);
    }
  }

  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;

    const product = await prisma.giftCardProduct.upsert({
      where: { code: DEFAULT_PRODUCT_CODE },
      update: {},
      create: {
        code: DEFAULT_PRODUCT_CODE,
        name: 'WMPC Gift Card',
        tagline: 'One card. The whole marketplace.',
        description:
          'A premium digital gift card issued by WINDELS Marketplace Community. Spend it on eligible products, services and WMPC experiences in the currency and region shown on the card.',
        issuer: 'WINDELS Marketplace Community (WMPC)',
        is_active: true,
        sort_order: 1,
        redemption_url: DEFAULT_REDEMPTION_URL,
        support_url: DEFAULT_SUPPORT_URL,
        terms: {
          eligible: 'Eligible WMPC marketplace products, services and experiences in the card’s issuing region.',
          cash: 'Not redeemable for cash except where required by law.',
          refunds: 'Refunds are returned to the card balance where eligible.',
        },
      },
    });

    let regions = 0;
    for (const seed of REGION_SEEDS) {
      await prisma.giftCardRegion.upsert({
        where: { country_code: seed.country_code },
        update: { country_name: seed.country_name, region: seed.region, currency: seed.currency },
        create: {
          country_code: seed.country_code,
          country_name: seed.country_name,
          region: seed.region,
          currency: seed.currency,
          restriction_note: seed.restriction_note ?? null,
          purchase_enabled: true,
          redemption_enabled: true,
          is_active: true,
          sort_order: regions,
        },
      });
      regions += 1;
    }

    // ---- retire pre-provenance ladders that no audited rate can replace ----
    // Reversible (is_active) and invisible to cards already issued: a sold card
    // keeps its own stored value, only the offer to sell that value stops.
    const retiredLadders: Array<{ currency: string; rows: number }> = [];
    const retiredAt = new Date();
    for (const currency of retirements) {
      const result = await prisma.giftCardDenomination.updateMany({
        where: {
          product_id: product.id,
          currency,
          region_code: 'GLOBAL',
          is_active: true,
          derivation: 'LEGACY_SEED',
        },
        data: { is_active: false, superseded_at: retiredAt },
      });
      if (result.count > 0) retiredLadders.push({ currency, rows: result.count });
    }

    let denominations = 0;
    for (const currency of SUPPORTED_GIFT_CARD_CURRENCIES) {
      // Rows already exist: leave them exactly as they are. Re-deriving on a
      // read would churn the catalogue (and the checkout products) every time a
      // rate ticks; ladder refresh is an explicit, audited operation.
      const retiredHere = retiredLadders.find((entry) => entry.currency === currency)?.rows ?? 0;
      const existingCount = (haveRows.get(currency) ?? 0) - retiredHere;
      if (existingCount > 0) {
        denominations += existingCount;
        continue;
      }
      const ladder = ladders.get(currency);
      if (!ladder) continue;
      for (const denomination of ladder.denominations) {
        const themeKey = themeForTier(denomination.tier);
        // A retired legacy row can still hold the unique key for a value the
        // derived ladder also wants. Bring it back as a properly provenanced
        // derived row instead of leaving that tier missing from the ladder.
        await prisma.giftCardDenomination.updateMany({
          where: {
            product_id: product.id,
            currency,
            region_code: 'GLOBAL',
            face_value: new Prisma.Decimal(denomination.faceValue),
            derivation: 'LEGACY_SEED',
            is_active: false,
          },
          data: {
            is_active: true,
            superseded_by_id: null,
            superseded_at: null,
            derivation: 'FX_DERIVED',
            base_currency: denomination.baseCurrency,
            base_face_value: new Prisma.Decimal(denomination.baseValue),
            tier_index: denomination.tier,
            fx_rate: new Prisma.Decimal(ladder.rate),
            fx_provider: ladder.provider,
            fx_source: ladder.source,
            fx_retrieved_at: new Date(ladder.rateRetrievedAt),
            fx_derived_at: new Date(ladder.derivedAt),
            theme_key: themeKey,
            label: denominationLabel(denomination.faceValue, currency, themeKey),
            sort_order: denomination.tier,
          },
        });
        await prisma.giftCardDenomination.upsert({
          where: {
            product_id_currency_face_value_region_code: {
              product_id: product.id,
              currency,
              face_value: new Prisma.Decimal(denomination.faceValue),
              region_code: 'GLOBAL',
            },
          },
          update: {},
          create: {
            product_id: product.id,
            currency,
            face_value: new Prisma.Decimal(denomination.faceValue),
            region_code: 'GLOBAL',
            theme_key: themeKey,
            alternate_theme_keys: [],
            label: denominationLabel(denomination.faceValue, currency, themeKey),
            is_active: true,
            sort_order: denomination.tier,
            derivation: 'FX_DERIVED',
            base_currency: denomination.baseCurrency,
            base_face_value: new Prisma.Decimal(denomination.baseValue),
            tier_index: denomination.tier,
            fx_rate: new Prisma.Decimal(ladder.rate),
            fx_provider: ladder.provider,
            fx_source: ladder.source,
            fx_retrieved_at: new Date(ladder.rateRetrievedAt),
            fx_derived_at: new Date(ladder.derivedAt),
          },
        });
        denominations += 1;
      }
    }

    return { productId: product.id, regions, denominations, unavailableCurrencies, retiredLadders };
  });
}

// ------------------------------------------------------------------
// Ladder refresh — re-derive denominations when the rate moves materially.
//
// Explicit and audited: rows are never mutated in place (a card that was sold
// keeps the denomination it was sold from), the newly derived value is created
// as a new row, and the superseded row is deactivated with a pointer to its
// replacement. Admin-pinned ladders are never touched.
// ------------------------------------------------------------------

export interface LadderCurrencyRefresh {
  currency: string;
  /**
   * RETIRED / WOULD_RETIRE: the ladder on sale predates rate provenance (its
   * values came from the retired hardcoded multiplier) and no audited rate
   * exists to re-derive it, so it is taken off sale instead of being offered at
   * a value no exchange rate supports.
   */
  status: 'UP_TO_DATE' | 'REFRESHED' | 'WOULD_REFRESH' | 'UNAVAILABLE' | 'RETIRED' | 'WOULD_RETIRE' | 'ADMIN_FIXED';
  rate: string | null;
  provider: string | null;
  source: string | null;
  retrieved_at: string | null;
  /** Values the canonical ladder converts to at the current rate. */
  expected: string[];
  /** Values currently on sale. */
  current: string[];
  /** Largest tier deviation between expected and current, in basis points. */
  max_deviation_bps: number | null;
  threshold_bps: number;
  created: Array<{ id: number | null; face_value: string; base_face_value: string; tier_index: number }>;
  superseded: Array<{ id: number; face_value: string; replaced_by: string }>;
  /** Pre-provenance rows taken off sale by this refresh. */
  retired: Array<{ id: number; face_value: string }>;
  note: string;
}

export interface LadderRefreshReport {
  base_currency: string;
  threshold_bps: number;
  dry_run: boolean;
  refreshed_at: string;
  currencies: LadderCurrencyRefresh[];
}

/** A gift_card_denominations row as read by this module. */
type DenominationRow = Prisma.$GiftCardDenominationPayload['scalars'];

/** Integer basis-point deviation between two minor-unit amounts. */
export function deviationBps(expectedMinor: MinorUnits, currentMinor: MinorUnits): number | null {
  if (currentMinor <= 0n) return null;
  const diff = expectedMinor > currentMinor ? expectedMinor - currentMinor : currentMinor - expectedMinor;
  return Number((diff * 10_000n) / currentMinor);
}

/**
 * Re-derive every (or the given) currency ladder from the audited rate.
 *
 * A ladder is only rewritten when the rate has moved by at least
 * `ladderRefreshThresholdBps` — small ticks must not churn the catalogue or the
 * checkout products. When it has moved, the correct values replace the stale
 * ones and the change is fully reported (old value → new value → rate used).
 */
export async function refreshGiftCardDenominationLadders(input: {
  dryRun?: boolean;
  actorId?: number | null;
  currencies?: string[];
} = {}): Promise<LadderRefreshReport> {
  const config = await getGiftCardFxConfig();
  const base = config.baseCurrency;
  const threshold = config.ladderRefreshThresholdBps;
  const dryRun = input.dryRun === true;
  const targets = (input.currencies?.length ? input.currencies : [...SUPPORTED_GIFT_CARD_CURRENCIES])
    .map((code) => String(code).trim().toUpperCase())
    .filter((code) => isSupportedGiftCardCurrency(code));

  // Rates and derivations happen BEFORE any transaction is opened.
  const ladders = new Map<string, DerivedLadder | null>();
  for (const code of targets) {
    ladders.set(code, await deriveLadderForCurrency(code));
  }

  const catalogue = await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const product = await dbtx.giftCardProduct.findUnique({ where: { code: DEFAULT_PRODUCT_CODE } });
    if (!product) return null;
    const rows = await dbtx.giftCardDenomination.findMany({
      where: { product_id: product.id, region_code: 'GLOBAL', currency: { in: targets } },
      orderBy: [{ currency: 'asc' }, { sort_order: 'asc' }, { face_value: 'asc' }],
    });
    return { productId: product.id, rows };
  });

  const results: LadderCurrencyRefresh[] = [];
  const plans: Array<{ currency: string; ladder: DerivedLadder; rows: DenominationRow[] }> = [];
  const retirementPlans: Array<{ currency: string; rows: DenominationRow[] }> = [];

  for (const code of targets) {
    const ladder = ladders.get(code) ?? null;
    const rows = (catalogue?.rows ?? []).filter((row) => row.currency === code);
    const active = rows.filter((row) => row.is_active);
    const current = active.map((row) => String(row.face_value));

    if (active.some((row) => row.derivation === 'ADMIN_FIXED')) {
      results.push({
        currency: code, status: 'ADMIN_FIXED', rate: null, provider: null, source: null, retrieved_at: null,
        expected: [], current, max_deviation_bps: null, threshold_bps: threshold, created: [], superseded: [], retired: [],
        note: 'An administrator pinned this ladder; automatic FX re-derivation is disabled for it.',
      });
      continue;
    }
    if (!ladder) {
      // No audited rate exists for this pair. A ladder that was already derived
      // from a rate stays exactly as it is — a provider outage must never empty
      // a correct catalogue. But a ladder whose every active row predates rate
      // provenance was produced by the retired hardcoded multiplier (a $5 card
      // offered as ₦5,000), so with nothing to re-derive it from it is taken off
      // sale rather than left on offer at a value no exchange rate supports.
      const decision = legacyLadderDecision({
        currency: code,
        baseCurrency: base,
        activeRows: active,
        storedRateAvailable: false,
      });
      if (decision.retire) retirementPlans.push({ currency: code, rows: active });
      results.push({
        currency: code,
        status: decision.retire ? (dryRun ? 'WOULD_RETIRE' : 'RETIRED') : 'UNAVAILABLE',
        rate: null, provider: null, source: null, retrieved_at: null,
        expected: [], current, max_deviation_bps: null, threshold_bps: threshold, created: [], superseded: [], retired: [],
        note: decision.retire
          ? `No fresh ${base}→${code} exchange rate is available and the ladder on sale predates rate provenance — its values came from the retired hardcoded multiplier, not from a conversion. ${dryRun ? 'It would be taken off sale.' : 'It has been taken off sale.'} Nothing was re-priced from a stale or invented rate, and the ladder is derived again automatically as soon as an audited rate exists. Cards already issued keep their value.`
          : `No fresh ${base}→${code} exchange rate is available, so the ladder was left exactly as it is. Nothing was re-priced from a stale or invented rate.`,
      });
      continue;
    }

    const maxDeviation = ladder.denominations.reduce<number | null>((worst, denomination, tier) => {
      const currentRow = active.find((row) => (row.tier_index ?? row.sort_order) === tier);
      if (!currentRow) return worst;
      const expectedMinor = toMinorUnits(denomination.faceValue, code, 'faceValue');
      const currentMinor = toMinorUnits(String(currentRow.face_value), code, 'face_value');
      const deviation = deviationBps(expectedMinor, currentMinor);
      if (deviation === null) return worst;
      return worst === null ? deviation : Math.max(worst, deviation);
    }, null);

    const needsRefresh = maxDeviation === null
      ? active.length !== ladder.denominations.length
      : maxDeviation >= threshold;

    if (!needsRefresh) {
      results.push({
        currency: code, status: 'UP_TO_DATE', rate: ladder.rate, provider: ladder.provider, source: ladder.source,
        retrieved_at: ladder.rateRetrievedAt, expected: ladder.values, current,
        max_deviation_bps: maxDeviation, threshold_bps: threshold, created: [], superseded: [], retired: [],
        note: `Within the ${threshold} bps refresh threshold — the ladder on sale still matches ${ladder.values[0] ?? ''}… at ${ladder.rate}.`,
      });
      continue;
    }

    plans.push({ currency: code, ladder, rows: active });
    results.push({
      currency: code, status: dryRun ? 'WOULD_REFRESH' : 'REFRESHED', rate: ladder.rate, provider: ladder.provider,
      source: ladder.source, retrieved_at: ladder.rateRetrievedAt, expected: ladder.values, current,
      max_deviation_bps: maxDeviation, threshold_bps: threshold,
      created: ladder.denominations.map((denomination) => ({
        id: null, face_value: denomination.faceValue, base_face_value: denomination.baseValue, tier_index: denomination.tier,
      })),
      superseded: [],
      retired: [],
      note: maxDeviation === null
        ? 'The ladder on sale does not match the derived ladder; it will be re-derived.'
        : `The rate moved ${maxDeviation} bps (threshold ${threshold}) — the ladder will be re-derived at ${ladder.rate} ${code} per ${base}.`,
    });
  }

  if (!dryRun && (plans.length || retirementPlans.length) && catalogue) {
    await withTenantContext(giftCardStoreContext(), async (dbtx) => {
      const prisma = dbtx;
      for (const retirement of retirementPlans) {
        const result = results.find((r) => r.currency === retirement.currency);
        const rows = retirement.rows.filter((row) => row.derivation === 'LEGACY_SEED');
        if (!rows.length) continue;
        await prisma.giftCardDenomination.updateMany({
          where: { id: { in: rows.map((row) => row.id) } },
          data: { is_active: false, superseded_at: new Date() },
        });
        if (result) result.retired = rows.map((row) => ({ id: row.id, face_value: String(row.face_value) }));
      }
      for (const plan of plans) {
        const result = results.find((r) => r.currency === plan.currency);
        if (!result) continue;
        result.created = [];
        result.superseded = [];
        for (const denomination of plan.ladder.denominations) {
          const themeKey = themeForTier(denomination.tier);
          const existing = plan.rows.find((row) => String(row.face_value) === denomination.faceValue);
          if (existing) {
            // The value is already on sale — keep the row, refresh provenance.
            const kept = await prisma.giftCardDenomination.update({
              where: { id: existing.id },
              data: {
                is_active: true,
                derivation: 'FX_DERIVED',
                base_currency: denomination.baseCurrency,
                base_face_value: new Prisma.Decimal(denomination.baseValue),
                tier_index: denomination.tier,
                fx_rate: new Prisma.Decimal(plan.ladder.rate),
                fx_provider: plan.ladder.provider,
                fx_source: plan.ladder.source,
                fx_retrieved_at: new Date(plan.ladder.rateRetrievedAt),
                fx_derived_at: new Date(plan.ladder.derivedAt),
                superseded_by_id: null,
                superseded_at: null,
              },
            });
            result.created.push({ id: kept.id, face_value: denomination.faceValue, base_face_value: denomination.baseValue, tier_index: denomination.tier });
            continue;
          }
          const created = await prisma.giftCardDenomination.upsert({
            where: {
              product_id_currency_face_value_region_code: {
                product_id: catalogue.productId,
                currency: plan.currency,
                face_value: new Prisma.Decimal(denomination.faceValue),
                region_code: 'GLOBAL',
              },
            },
            update: {
              is_active: true,
              derivation: 'FX_DERIVED',
              base_currency: denomination.baseCurrency,
              base_face_value: new Prisma.Decimal(denomination.baseValue),
              tier_index: denomination.tier,
              theme_key: themeKey,
              label: denominationLabel(denomination.faceValue, plan.currency, themeKey),
              sort_order: denomination.tier,
              fx_rate: new Prisma.Decimal(plan.ladder.rate),
              fx_provider: plan.ladder.provider,
              fx_source: plan.ladder.source,
              fx_retrieved_at: new Date(plan.ladder.rateRetrievedAt),
              fx_derived_at: new Date(plan.ladder.derivedAt),
              superseded_by_id: null,
              superseded_at: null,
            },
            create: {
              product_id: catalogue.productId,
              currency: plan.currency,
              face_value: new Prisma.Decimal(denomination.faceValue),
              region_code: 'GLOBAL',
              theme_key: themeKey,
              alternate_theme_keys: [],
              label: denominationLabel(denomination.faceValue, plan.currency, themeKey),
              is_active: true,
              sort_order: denomination.tier,
              derivation: 'FX_DERIVED',
              base_currency: denomination.baseCurrency,
              base_face_value: new Prisma.Decimal(denomination.baseValue),
              tier_index: denomination.tier,
              fx_rate: new Prisma.Decimal(plan.ladder.rate),
              fx_provider: plan.ladder.provider,
              fx_source: plan.ladder.source,
              fx_retrieved_at: new Date(plan.ladder.rateRetrievedAt),
              fx_derived_at: new Date(plan.ladder.derivedAt),
            },
          });
          result.created.push({ id: created.id, face_value: denomination.faceValue, base_face_value: denomination.baseValue, tier_index: denomination.tier });

          // Supersede the row that occupied this tier with a different value.
          const stale = plan.rows.find(
            (row) => (row.tier_index ?? row.sort_order) === denomination.tier && String(row.face_value) !== denomination.faceValue,
          );
          if (stale && stale.derivation !== 'ADMIN_FIXED') {
            await prisma.giftCardDenomination.update({
              where: { id: stale.id },
              data: { is_active: false, superseded_by_id: created.id, superseded_at: new Date() },
            });
            result.superseded.push({ id: stale.id, face_value: String(stale.face_value), replaced_by: denomination.faceValue });
          }
        }
      }
    });
    if (input.actorId) {
      const { recordAdminAudit } = await import('./adminAudit.service.js');
      for (const result of results.filter((r) => r.status === 'REFRESHED')) {
        await recordAdminAudit(input.actorId, 'gift_card.ladder_refreshed', 'gift_card_denomination', null, {
          currency: result.currency,
          rate: result.rate,
          provider: result.provider,
          created: result.created.map((c) => c.face_value),
          superseded: result.superseded,
        }).catch(() => undefined);
      }
    }
  }

  return {
    base_currency: base,
    threshold_bps: threshold,
    dry_run: dryRun,
    refreshed_at: new Date().toISOString(),
    currencies: results,
  };
}

// ------------------------------------------------------------------
// Public catalogue
// ------------------------------------------------------------------

export interface CatalogueOptions {
  country?: string | null;
  currency?: string | null;
  profileCountry?: string | null;
  /**
   * Currency the buyer wants VALUES SHOWN in (their storefront/locale
   * currency). Purely presentational: it never changes which currency a card is
   * issued or charged in, and it never changes the card's face value.
   */
  displayCurrency?: string | null;
}

/** A catalogue denomination with its value, display conversion and price. */
export interface CatalogueDenomination {
  id: number;
  product_id: number;
  /** Issuing currency — the currency the card holds its value in. */
  currency: string;
  /** The card's own value in its issuing currency. Never a converted figure. */
  face_value: string;
  /** @deprecated kept for existing clients; use `value.amount`. */
  face_value_number: number;
  formatted_value: string;
  value: MoneyPayload;
  display: DisplayValuePayload;
  price: GiftCardPriceBreakdown;
  derivation: DenominationProvenance;
  region_code: string;
  label: string;
  /** The finish this denomination is offered in by default (administrator-set). */
  theme: ThemePayload;
  default_theme_key: string;
  /** Administrator-approved alternatives that are also currently available. */
  alternate_themes: ThemePayload[];
  /** Whether the customer may choose one of those alternatives. */
  finish_choice: boolean;
  preview_url: string;
  back_preview_url: string;
}

/** How a denomination's face value was produced (rate + provider + timestamp). */
export interface DenominationProvenance {
  derivation: DenominationDerivation;
  base_currency: string | null;
  base_face_value: string | null;
  tier_index: number | null;
  fx_rate: string | null;
  fx_provider: string | null;
  fx_source: string | null;
  fx_retrieved_at: string | null;
  fx_derived_at: string | null;
  /** Plain-language explanation shown in the admin console. */
  note: string;
}

export function denominationProvenance(row: {
  derivation: string;
  currency: string;
  face_value: unknown;
  base_currency: string | null;
  base_face_value: unknown;
  tier_index: number | null;
  fx_rate: unknown;
  fx_provider: string | null;
  fx_source: string | null;
  fx_retrieved_at: Date | null;
  fx_derived_at: Date | null;
}): DenominationProvenance {
  const derivation = (row.derivation ?? 'LEGACY_SEED') as DenominationDerivation;
  const rate = row.fx_rate === null || row.fx_rate === undefined ? null : String(row.fx_rate);
  const base = row.base_face_value === null || row.base_face_value === undefined ? null : String(row.base_face_value);
  const note = derivation === 'FX_DERIVED'
    ? `${base ?? '—'} ${row.base_currency ?? ''} × ${rate ?? '—'} = ${String(row.face_value)} ${row.currency} (rate from ${row.fx_provider ?? 'unknown'}, retrieved ${row.fx_retrieved_at ? row.fx_retrieved_at.toISOString() : 'unknown'})`
    : derivation === 'ADMIN_FIXED'
      ? 'Pinned by an administrator — never re-derived from FX automatically.'
      : 'Seeded before rate provenance was recorded. Still sellable; the next ladder refresh re-derives it from the audited rate.';
  return {
    derivation,
    base_currency: row.base_currency,
    base_face_value: base,
    tier_index: row.tier_index,
    fx_rate: rate,
    fx_provider: row.fx_provider,
    fx_source: row.fx_source,
    fx_retrieved_at: row.fx_retrieved_at ? row.fx_retrieved_at.toISOString() : null,
    fx_derived_at: row.fx_derived_at ? row.fx_derived_at.toISOString() : null,
    note,
  };
}

export async function getStoreCatalogue(options: CatalogueOptions = {}) {
  const seed = await seedGiftCardCatalogue();

  // ---- database reads (inside the tenant transaction) ----
  const raw = await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const product = await prisma.giftCardProduct.findUnique({ where: { code: DEFAULT_PRODUCT_CODE } });
    if (!product) throw createError(503, 'GIFT_CARD_CATALOGUE_UNAVAILABLE', 'Gift card catalogue is unavailable');

    const regions = await prisma.giftCardRegion.findMany({ where: { is_active: true }, orderBy: [{ sort_order: 'asc' }, { country_name: 'asc' }] });
    const country = resolveBuyerCountry({ selected: options.country, profileCountry: options.profileCountry });
    const region = regions.find((r) => r.country_code === country) ?? null;
    const selectedCurrency = String(options.currency ?? region?.currency ?? GIFT_CARD_BASE_CURRENCY).toUpperCase();
    const currency = isSupportedGiftCardCurrency(selectedCurrency) ? selectedCurrency : (region?.currency ?? GIFT_CARD_BASE_CURRENCY);

    const allDenominations = await prisma.giftCardDenomination.findMany({
      where: { product_id: product.id, is_active: true },
      orderBy: [{ currency: 'asc' }, { sort_order: 'asc' }, { face_value: 'asc' }],
    });
    const fxPolicies = await prisma.giftCardFxPolicy.findMany({ where: { is_enabled: true } });
    const displayPolicies = await prisma.giftCardFxPolicy.findMany({ where: { allow_display: false } });
    return { product, regions, country, region, currency, allDenominations, fxPolicies, displayPolicies };
  });

  const { product, regions, country, region, currency, allDenominations, fxPolicies, displayPolicies } = raw;

  // ---- display currency (presentation only) ----
  const requestedDisplay = String(options.displayCurrency ?? '').trim().toUpperCase();
  const displayCurrency = /^[A-Z]{3}$/.test(requestedDisplay) ? requestedDisplay : currency;
  const displayBlocked = new Set(displayPolicies.map((p) => `${p.from_currency}->${p.to_currency}`));

  const feePolicy = await getGiftCardFeePolicy();

  const regionsByCurrency = new Map<string, string[]>();
  for (const r of regions) {
    const list = regionsByCurrency.get(r.currency) ?? [];
    list.push(r.country_code);
    regionsByCurrency.set(r.currency, list);
  }

  // One rate per currency pair, reused for every denomination of that currency.
  const ladderRates = new Map<string, GiftCardFxQuote | null>();
  for (const code of Array.from(new Set(allDenominations.map((d) => d.currency)))) {
    ladderRates.set(code, code === feePolicy.baseCurrency ? null : await tryGetGiftCardRate(feePolicy.baseCurrency, code));
  }

  const currencies = Array.from(new Set(allDenominations.map((d) => d.currency))).map((code) => {
    const ladder = allDenominations
      .filter((d) => d.currency === code && d.region_code === 'GLOBAL')
      .map((d) => String(d.face_value));
    const rate = ladderRates.get(code) ?? null;
    return {
      ...currencyMeta(code, ladder),
      countries: regionsByCurrency.get(code) ?? [],
      available: ladder.length > 0,
      /** Rate this currency's ladder was derived at, when one is available. */
      fx: rate
        ? { from: rate.from, to: rate.to, rate: rate.rate, provider: rate.provider, source: rate.source, retrieved_at: rate.retrievedAt }
        : code === feePolicy.baseCurrency
          ? { from: code, to: code, rate: '1', provider: 'identity', source: 'identity', retrieved_at: null }
          : null,
    };
  });

  const rows = allDenominations
    .filter((d) => d.currency === currency)
    .filter((d) => d.region_code === 'GLOBAL' || d.region_code === country);

  // Finish availability is administrator configuration, read once per render so
  // a withdrawn finish disappears from the page without a deployment.
  const designConfig = await getGiftCardDesignConfig();

  const denominations: CatalogueDenomination[] = [];
  for (const d of rows) {
    const faceMinor = toMinorUnits(String(d.face_value), d.currency, 'face_value');
    const display = await resolveDisplayValue({
      faceValueMinor: faceMinor,
      currency: d.currency,
      displayCurrency,
      markupBps: 0, // display is never marked up: it is information, not a charge
      displayAllowed: !displayBlocked.has(`${d.currency}->${displayCurrency}`),
    });
    const price = buildGiftCardPrice({
      currency: d.currency,
      faceValueMinor: faceMinor,
      platformFeeBps: feePolicy.platformFeeBps,
      // Tax is resolved per buyer at checkout (it depends on the buyer's
      // jurisdiction and the vendor), and is disclosed as such until then.
      taxMinor: null,
      conversionChargeBps: 0,
    });
    const finishes = approvedFinishes({
      themeKey: d.theme_key,
      alternateThemeKeys: d.alternate_theme_keys,
      tierIndex: d.tier_index ?? d.sort_order,
      config: designConfig,
    });
    denominations.push({
      id: d.id,
      product_id: d.product_id,
      currency: d.currency,
      face_value: fromMinorUnits(faceMinor, d.currency),
      face_value_number: Number(fromMinorUnits(faceMinor, d.currency)),
      formatted_value: formatGiftCardValue(fromMinorUnits(faceMinor, d.currency), d.currency),
      value: moneyPayload(faceMinor, d.currency),
      display,
      price,
      derivation: denominationProvenance(d),
      region_code: d.region_code,
      label: d.label ?? denominationLabel(fromMinorUnits(faceMinor, d.currency), d.currency, d.theme_key),
      theme: finishes.default,
      default_theme_key: finishes.default_key,
      alternate_themes: finishes.alternatives,
      finish_choice: finishes.customer_selectable,
      preview_url: `/api/v1/gift-cards/store/designs/${d.id}/front.png`,
      back_preview_url: `/api/v1/gift-cards/store/designs/${d.id}/back.png`,
    });
  }

  const fxConfig = await getGiftCardFxConfig();
  const displayRate = displayCurrency === currency ? null : await tryGetGiftCardRate(currency, displayCurrency);

  return {
    product: {
      id: product.id,
      code: product.code,
      name: product.name,
      tagline: product.tagline,
      description: product.description,
      issuer: product.issuer,
      redemption_url: product.redemption_url,
      support_url: product.support_url,
      terms: product.terms,
    },
    buyer: {
      country,
      country_name: region?.country_name ?? country,
      region: region?.region ?? 'Global',
      detected_currency: region?.currency ?? GIFT_CARD_BASE_CURRENCY,
      selected_currency: currency,
      display_currency: displayCurrency,
      purchase_enabled: region ? region.purchase_enabled : false,
      redemption_enabled: region ? region.redemption_enabled : false,
    },
    regions: regions.map((r) => ({
      country_code: r.country_code,
      country_name: r.country_name,
      region: r.region,
      currency: r.currency,
      purchase_enabled: r.purchase_enabled,
      redemption_enabled: r.redemption_enabled,
      restriction_note: r.restriction_note,
    })),
    currencies,
    denominations,
    // Withdrawn finishes are not published at all: the customer only ever sees a
    // finish they are actually allowed to buy.
    themes: availableThemes(designConfig),
    design: {
      customer_finish_choice: designConfig.customerFinishChoice,
      unavailable_themes: designConfig.unavailableThemes,
      note: designConfig.customerFinishChoice
        ? 'Each denomination is offered in its configured premium finish; approved alternatives can be chosen before checkout and the preview, order summary and issued card all follow that choice.'
        : 'Each denomination is offered in its configured premium finish. Alternative finishes are not currently selectable.',
    },
    cross_currency: {
      enabled_pairs: fxPolicies.map((p) => ({ from: p.from_currency, to: p.to_currency, markup_bps: p.markup_bps })),
      policy: fxPolicies.length
        ? 'Cross-currency redemption is available only for the explicitly enabled currency pairs, at the configured rate and markup.'
        : 'Cards can only be redeemed in their issuing currency. No automatic currency conversion is performed.',
    },
    // Everything a buyer or an auditor needs to check the maths: which rate was
    // used, by whom it was produced, when, and what it is allowed to change.
    fx: {
      base_currency: feePolicy.baseCurrency,
      display_currency: displayCurrency,
      display_rate: displayRate
        ? { from: displayRate.from, to: displayRate.to, rate: displayRate.rate, provider: displayRate.provider, source: displayRate.source, retrieved_at: displayRate.retrievedAt, age_minutes: displayRate.ageMinutes }
        : null,
      provider: fxConfig.provider,
      cache_ttl_minutes: fxConfig.cacheTtlMinutes,
      max_rate_age_minutes: fxConfig.maxRateAgeMinutes,
      conversion_markup_bps: fxConfig.conversionMarkupBps,
      platform_fee_bps: fxConfig.platformFeeBps,
      unavailable_currencies: seed.unavailableCurrencies,
      notice: seed.unavailableCurrencies.length
        ? `No current exchange rate is available for ${seed.unavailableCurrencies.join(', ')}. Those ladders are not published rather than guessed — WMPC never derives a card value from a hardcoded rate.`
        : 'Every non-base ladder is the canonical USD ladder converted at the rate shown for that currency, rounded to the currency’s minor unit.',
    },
    restrictions: buildRestrictionSummary({
      countryName: region?.country_name ?? country,
      currency,
      note: region?.restriction_note ?? null,
      redemptionEnabled: region ? region.redemption_enabled : false,
    }),
    formatting: {
      sample: denominations[0]?.formatted_value ?? formatGiftCardValue('0', currency),
      symbol: currencySymbol(currency),
      precision: currencyPrecision(currency),
    },
  };
}

export function buildRestrictionSummary(input: { countryName: string; currency: string; note?: string | null; redemptionEnabled: boolean }): string[] {
  const lines = [
    `Issued and redeemable in ${input.currency}.`,
    input.redemptionEnabled
      ? `Redeemable on the WMPC marketplace in ${input.countryName}.`
      : `Redemption is currently unavailable in ${input.countryName}.`,
    'This card cannot be exchanged for cash and is not automatically converted into another currency.',
  ];
  if (input.note) lines.push(input.note);
  return lines;
}

// ------------------------------------------------------------------
// Purchase-time resolution (server-authoritative).
// ------------------------------------------------------------------

export interface ResolvedDenomination {
  id: number;
  productId: number;
  productName: string;
  productCode: string;
  /** Issuing currency — the currency the card holds its value in. */
  currency: string;
  /**
   * The card's own value. Kept as a `number` for existing callers, but every
   * financial decision uses `faceValueMinor` / `faceValueExact` (exact decimal),
   * never this float.
   */
  faceValue: number;
  /** Canonical decimal string of the face value ("5.00"). */
  faceValueExact: string;
  /** Integer minor units of the face value ("500"). */
  faceValueMinor: MinorUnits;
  regionCode: string;
  /** The finish the card will be issued in (default, or an approved choice). */
  themeKey: string;
  /** Whether that finish is the denomination's configured default. */
  themeIsDefault: boolean;
  label: string;
  issuer: string;
  /** How this face value was derived (rate, provider, timestamp). */
  provenance: DenominationProvenance;
}

export async function resolveDenominationForPurchase(input: { denominationId: number; country: string; themeKey?: string | null }) {
  await seedGiftCardCatalogue();
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const denomination = await prisma.giftCardDenomination.findUnique({
      where: { id: input.denominationId },
      include: { product: true },
    });
    if (!denomination) throw createError(404, 'DENOMINATION_NOT_FOUND', 'Gift card denomination not found');
    if (!denomination.is_active || !denomination.product.is_active) {
      throw createError(400, 'DENOMINATION_UNAVAILABLE', 'This gift card denomination is not currently available');
    }
    const country = String(input.country || '').toUpperCase();
    const region = await prisma.giftCardRegion.findUnique({ where: { country_code: country } });
    if (!region || !region.is_active) {
      throw createError(400, 'REGION_UNSUPPORTED', 'WMPC Gift Cards are not available in this country yet');
    }
    if (!region.purchase_enabled) {
      throw createError(400, 'REGION_PURCHASE_DISABLED', `Gift card purchases are currently disabled for ${region.country_name}`);
    }
    if (denomination.region_code !== 'GLOBAL' && denomination.region_code !== country) {
      throw createError(400, 'DENOMINATION_REGION_RESTRICTED', `This denomination is restricted to ${denomination.region_code}`);
    }
    if (denomination.currency !== region.currency && !isSupportedGiftCardCurrency(denomination.currency)) {
      throw createError(400, 'CURRENCY_UNSUPPORTED', `Currency ${denomination.currency} is not supported for gift cards`);
    }
    const faceValueMinor = toMinorUnits(String(denomination.face_value), denomination.currency, 'face_value');
    const faceValueExact = fromMinorUnits(faceValueMinor, denomination.currency);
    // The finish the customer chose is validated against this denomination's
    // approved, available finishes — the same list the storefront was shown, so
    // the preview, the order and the issued card cannot disagree.
    const designConfig = await getGiftCardDesignConfig();
    const finishes = approvedFinishes({
      themeKey: denomination.theme_key,
      alternateThemeKeys: denomination.alternate_theme_keys,
      tierIndex: denomination.tier_index ?? denomination.sort_order,
      config: designConfig,
    });
    const finish = assertApprovedFinish({ requested: input.themeKey ?? null, finishes });
    return {
      denomination,
      region,
      finishes,
      finish,
      resolved: {
        id: denomination.id,
        productId: denomination.product_id,
        productName: denomination.product.name,
        productCode: denomination.product.code,
        currency: denomination.currency,
        faceValue: Number(faceValueExact),
        faceValueExact,
        faceValueMinor,
        regionCode: denomination.region_code,
        themeKey: finish.themeKey,
        /** True when the customer kept the denomination's configured finish. */
        themeIsDefault: finish.isDefault,
        // The stored label names the denomination's default finish, so a chosen
        // alternative gets a label that describes the card actually being bought.
        label: finish.isDefault && denomination.label
          ? denomination.label
          : denominationLabel(faceValueExact, denomination.currency, finish.themeKey),
        issuer: denomination.product.issuer,
        provenance: denominationProvenance(denomination),
      } satisfies ResolvedDenomination,
    };
  });
}

// ------------------------------------------------------------------
// Admin surface
// ------------------------------------------------------------------

export async function adminGetCatalogueConfig() {
  const seed = await seedGiftCardCatalogue();
  const raw = await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const [products, regions, denominations, fxPolicies] = await Promise.all([
      prisma.giftCardProduct.findMany({ orderBy: { sort_order: 'asc' } }),
      prisma.giftCardRegion.findMany({ orderBy: [{ region: 'asc' }, { country_name: 'asc' }] }),
      prisma.giftCardDenomination.findMany({ orderBy: [{ currency: 'asc' }, { sort_order: 'asc' }] }),
      prisma.giftCardFxPolicy.findMany({ orderBy: [{ from_currency: 'asc' }, { to_currency: 'asc' }] }),
    ]);
    return { products, regions, denominations, fxPolicies };
  });

  const fxConfig = await getGiftCardFxConfig();
  const designConfig = await getGiftCardDesignConfig();
  const feePolicy = await getGiftCardFeePolicy();
  // Live rate per currency so an administrator can compare what is on sale with
  // what the current rate says it should be.
  const rates = new Map<string, GiftCardFxQuote | null>();
  for (const code of Array.from(new Set(raw.denominations.map((d) => d.currency)))) {
    rates.set(code, code === fxConfig.baseCurrency ? null : await tryGetGiftCardRate(fxConfig.baseCurrency, code));
  }

  return {
    products: raw.products,
    regions: raw.regions,
    denominations: raw.denominations.map((d) => ({
      ...d,
      face_value: Number(d.face_value),
      face_value_exact: String(d.face_value),
      theme: themePayload(d.theme_key),
      finishes: approvedFinishes({
        themeKey: d.theme_key,
        alternateThemeKeys: d.alternate_theme_keys,
        tierIndex: d.tier_index ?? d.sort_order,
        config: designConfig,
      }),
      provenance: denominationProvenance(d),
    })),
    fx_policies: raw.fxPolicies,
    // Administrators see every finish, including withdrawn ones, so they can
    // bring one back.
    themes: ALL_THEMES,
    design: {
      config: designConfig,
      available: availableThemes(designConfig).map((theme) => theme.key),
      unavailable: designConfig.unavailableThemes,
      tier_themes: DEFAULT_TIER_THEMES,
      note: 'The default finish for a denomination is its own theme_key (seeded from tier_themes by ladder position). Alternatives are the denomination\'s alternate_theme_keys; withdrawn finishes are hidden from customers immediately, without a deployment.',
    },
    defaults: {
      base_currency: fxConfig.baseCurrency,
      usd_denominations: DEFAULT_USD_DENOMINATIONS.map((value) => String(value)),
      tier_themes: DEFAULT_TIER_THEMES,
    },
    fx: {
      config: fxConfig,
      fees: feePolicy,
      unavailable_currencies: seed.unavailableCurrencies,
      rates: Array.from(rates.entries()).map(([currency, quote]) => ({
        currency,
        base_currency: fxConfig.baseCurrency,
        rate: quote?.rate ?? (currency === fxConfig.baseCurrency ? '1' : null),
        provider: quote?.provider ?? (currency === fxConfig.baseCurrency ? 'identity' : null),
        source: quote?.source ?? null,
        retrieved_at: quote?.retrievedAt ?? null,
        age_minutes: quote?.ageMinutes ?? null,
        status: quote || currency === fxConfig.baseCurrency ? 'AVAILABLE' : 'UNAVAILABLE',
        /** What the canonical ladder converts to right now (for comparison). */
        derived_ladder: quote
          ? deriveDenominationLadder({ currency, quote, baseCurrency: fxConfig.baseCurrency, retailStep: fxConfig.ladderRetailStep[currency] ?? null }).values
          : currency === fxConfig.baseCurrency
            ? DEFAULT_USD_DENOMINATIONS.map((value) => String(value))
            : [],
      })),
    },
  };
}

export async function adminSetProductActive(productId: number, isActive: boolean) {
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const product = await dbtx.giftCardProduct.update({ where: { id: productId }, data: { is_active: isActive } });
    return product;
  });
}

export interface DenominationInput {
  productId?: number;
  currency: string;
  /** Exact decimal string preferred; a number is accepted for legacy callers. */
  faceValue: number | string;
  regionCode?: string;
  themeKey?: string;
  label?: string;
  isActive?: boolean;
  sortOrder?: number;
  alternateThemeKeys?: string[];
}

export async function adminCreateDenomination(input: DenominationInput) {
  await seedGiftCardCatalogue();
  const currency = String(input.currency).toUpperCase();
  if (!isSupportedGiftCardCurrency(currency)) throw createError(400, 'CURRENCY_UNSUPPORTED', `Currency ${currency} is not supported for WMPC Gift Cards`);
  // Validated in exact minor units: the stored value is the value the admin
  // typed, never a float that drifted on the way in.
  let faceValueMinor: MinorUnits;
  try {
    faceValueMinor = toMinorUnits(String(input.faceValue), currency, 'faceValue');
  } catch (error) {
    throw createError(400, 'INVALID_DENOMINATION', (error as Error).message);
  }
  if (faceValueMinor <= 0n) throw createError(400, 'INVALID_DENOMINATION', 'Face value must be a positive amount');
  const faceValueExact = fromMinorUnits(faceValueMinor, currency);
  if (minorUnitDigits(currency) === 0 && /\./.test(String(input.faceValue).trim())) {
    throw createError(400, 'INVALID_DENOMINATION', `${currency} has no minor unit — denominations must be whole numbers`);
  }
  const ladder = denominationsForCurrency(currency);
  const themeKey = assertApprovedTheme(input.themeKey ?? defaultThemeForDenomination(faceValueExact, currency, ladder));
  const alternates = (input.alternateThemeKeys ?? []).map(assertApprovedTheme).filter((k) => k !== themeKey);
  const regionCode = String(input.regionCode ?? 'GLOBAL').toUpperCase();

  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const productId = input.productId ?? (await prisma.giftCardProduct.findUnique({ where: { code: DEFAULT_PRODUCT_CODE } }))?.id;
    if (!productId) throw createError(503, 'PRODUCT_UNAVAILABLE', 'Gift card product is not configured');
    return prisma.giftCardDenomination.create({
      data: withTenantId({
        product_id: productId,
        currency,
        face_value: new Prisma.Decimal(faceValueExact),
        region_code: regionCode,
        theme_key: themeKey,
        alternate_theme_keys: alternates as unknown as Prisma.InputJsonValue,
        label: input.label ?? denominationLabel(faceValueExact, currency, themeKey),
        is_active: input.isActive ?? true,
        sort_order: input.sortOrder ?? 0,
        // An administrator-entered value is a deliberate commercial decision:
        // pinned, so the FX ladder refresh never re-prices it underneath them.
        derivation: 'ADMIN_FIXED',
        tier_index: ladder.length ? Math.max(0, tierIndexOfDenomination(faceValueExact, currency, ladder)) : null,
      }),
    });
  });
}

export async function adminUpdateDenomination(denominationId: number, input: Partial<DenominationInput> & { themeKey?: string }) {
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const existing = await prisma.giftCardDenomination.findUnique({ where: { id: denominationId } });
    if (!existing) throw createError(404, 'DENOMINATION_NOT_FOUND', 'Gift card denomination not found');
    const data: Prisma.GiftCardDenominationUpdateInput = {};
    if (input.themeKey !== undefined) {
      data.theme_key = assertApprovedTheme(input.themeKey);
      data.label = input.label ?? denominationLabel(Number(existing.face_value), existing.currency, data.theme_key as string);
    }
    if (input.alternateThemeKeys !== undefined) {
      data.alternate_theme_keys = input.alternateThemeKeys.map(assertApprovedTheme) as unknown as Prisma.InputJsonValue;
    }
    if (input.isActive !== undefined) data.is_active = input.isActive;
    if (input.label !== undefined) data.label = input.label;
    if (input.sortOrder !== undefined) data.sort_order = input.sortOrder;
    if (input.regionCode !== undefined) data.region_code = String(input.regionCode).toUpperCase();
    return prisma.giftCardDenomination.update({ where: { id: denominationId }, data });
  });
}

export interface RegionInput {
  countryCode: string;
  countryName: string;
  region: string;
  currency: string;
  purchaseEnabled?: boolean;
  redemptionEnabled?: boolean;
  isActive?: boolean;
  restrictionNote?: string | null;
  sortOrder?: number;
}

export async function adminUpsertRegion(input: RegionInput) {
  const countryCode = String(input.countryCode).toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) throw createError(400, 'INVALID_COUNTRY', 'countryCode must be an ISO-3166 alpha-2 code');
  const currency = String(input.currency).toUpperCase();
  if (!isSupportedGiftCardCurrency(currency)) throw createError(400, 'CURRENCY_UNSUPPORTED', `Currency ${currency} is not supported for gift cards`);
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    return dbtx.giftCardRegion.upsert({
      where: { country_code: countryCode },
      update: {
        country_name: input.countryName,
        region: input.region,
        currency,
        ...(input.purchaseEnabled !== undefined ? { purchase_enabled: input.purchaseEnabled } : {}),
        ...(input.redemptionEnabled !== undefined ? { redemption_enabled: input.redemptionEnabled } : {}),
        ...(input.isActive !== undefined ? { is_active: input.isActive } : {}),
        ...(input.restrictionNote !== undefined ? { restriction_note: input.restrictionNote } : {}),
        ...(input.sortOrder !== undefined ? { sort_order: input.sortOrder } : {}),
      },
      create: withTenantId({
        country_code: countryCode,
        country_name: input.countryName,
        region: input.region,
        currency,
        purchase_enabled: input.purchaseEnabled ?? true,
        redemption_enabled: input.redemptionEnabled ?? true,
        is_active: input.isActive ?? true,
        restriction_note: input.restrictionNote ?? null,
        sort_order: input.sortOrder ?? 0,
      }),
    });
  });
}

export async function adminUpsertFxPolicy(input: {
  fromCurrency: string;
  toCurrency: string;
  isEnabled: boolean;
  markupBps?: number;
  maxRateAgeHours?: number;
  allowDisplay?: boolean;
  allowPurchase?: boolean;
  adminId?: number;
}) {
  const from = String(input.fromCurrency).toUpperCase();
  const to = String(input.toCurrency).toUpperCase();
  if (from === to) throw createError(400, 'INVALID_FX_POLICY', 'A conversion policy needs two different currencies');
  if (!isSupportedGiftCardCurrency(from) || !isSupportedGiftCardCurrency(to)) {
    throw createError(400, 'CURRENCY_UNSUPPORTED', 'Both currencies must support WMPC Gift Cards');
  }
  if (input.markupBps !== undefined && (!Number.isInteger(input.markupBps) || input.markupBps < 0 || input.markupBps > 5000)) {
    throw createError(400, 'INVALID_FX_POLICY', 'markupBps must be an integer between 0 and 5000');
  }
  if (input.maxRateAgeHours !== undefined && (!Number.isInteger(input.maxRateAgeHours) || input.maxRateAgeHours < 1 || input.maxRateAgeHours > 720)) {
    throw createError(400, 'INVALID_FX_POLICY', 'maxRateAgeHours must be between 1 and 720');
  }
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    return dbtx.giftCardFxPolicy.upsert({
      where: { from_currency_to_currency: { from_currency: from, to_currency: to } },
      update: {
        is_enabled: input.isEnabled,
        ...(input.markupBps !== undefined ? { markup_bps: input.markupBps } : {}),
        ...(input.maxRateAgeHours !== undefined ? { max_rate_age_hours: input.maxRateAgeHours } : {}),
        ...(input.allowDisplay !== undefined ? { allow_display: input.allowDisplay } : {}),
        ...(input.allowPurchase !== undefined ? { allow_purchase: input.allowPurchase } : {}),
        updated_by: input.adminId ?? null,
      },
      create: withTenantId({
        from_currency: from,
        to_currency: to,
        is_enabled: input.isEnabled,
        markup_bps: input.markupBps ?? 0,
        max_rate_age_hours: input.maxRateAgeHours ?? 24,
        // Display of a converted value is informational; CHARGING a converted
        // amount is a separate permission and stays off until granted.
        allow_display: input.allowDisplay ?? true,
        allow_purchase: input.allowPurchase ?? false,
        updated_by: input.adminId ?? null,
      }),
    });
  });
}

/** Admin search across issued cards (serial, order, region, currency, value, status). */
export async function adminListGiftCards(filters: {
  search?: string;
  status?: string;
  region?: string;
  currency?: string;
  minValue?: number;
  maxValue?: number;
  orderNumber?: string;
  limit?: number;
}) {
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const where: Prisma.GiftCardWhereInput = {};
    if (filters.status) where.status = filters.status.toUpperCase();
    if (filters.region) where.region_code = filters.region.toUpperCase();
    if (filters.currency) where.currency = filters.currency.toUpperCase();
    if (filters.minValue !== undefined || filters.maxValue !== undefined) {
      where.amount = {
        ...(filters.minValue !== undefined ? { gte: new Prisma.Decimal(filters.minValue) } : {}),
        ...(filters.maxValue !== undefined ? { lte: new Prisma.Decimal(filters.maxValue) } : {}),
      };
    }
    if (filters.search) {
      const term = filters.search.trim();
      where.OR = [
        { card_number: { contains: term, mode: 'insensitive' } },
        { code: { contains: term, mode: 'insensitive' } },
      ];
    }
    if (filters.orderNumber) {
      const order = await prisma.order.findUnique({ where: { order_number: filters.orderNumber } });
      if (!order) return [];
      where.order_id = order.id;
    }
    return prisma.giftCard.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: Math.min(200, Math.max(1, filters.limit ?? 50)),
      // Credential hashes stay server-side (see listCards in giftCardPlatform).
      omit: { code_hash: true, pin_hash: true },
    });
  });
}
