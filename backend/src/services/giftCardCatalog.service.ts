import { Prisma } from '@prisma/client';
import { withTenantId, withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  CURRENCY_DENOMINATIONS,
  DEFAULT_TIER_THEMES,
  GIFT_CARD_THEMES,
  SUPPORTED_GIFT_CARD_CURRENCIES,
  currencyPrecision,
  currencySymbol,
  defaultThemeForDenomination,
  formatGiftCardValue,
  isGiftCardThemeKey,
  resolveGiftCardTheme,
  themeForTier,
} from './giftCardDesign.js';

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

/** Configured denominations for a currency, preserving the tier order. */
export function denominationsForCurrency(currency: string): number[] {
  return CURRENCY_DENOMINATIONS[String(currency).toUpperCase()] ?? [];
}

export function isSupportedGiftCardCurrency(currency: string): boolean {
  return SUPPORTED_GIFT_CARD_CURRENCIES.includes(String(currency).toUpperCase());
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
export function denominationLabel(faceValue: number, currency: string, themeKey: string): string {
  return `${formatGiftCardValue(faceValue, currency)} — ${resolveGiftCardTheme(themeKey).name}`;
}

/** Currency metadata returned to the storefront (symbol/precision). */
export function currencyMeta(currency: string) {
  const code = String(currency).toUpperCase();
  return {
    code,
    symbol: currencySymbol(code),
    precision: currencyPrecision(code),
    denominations: denominationsForCurrency(code),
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
// Lazy, idempotent catalogue seed. The migration inserts the same rows so a
// freshly migrated database is usable before the first API call; this keeps
// development/test databases consistent even when they predate the migration.
// ------------------------------------------------------------------

export interface SeedResult {
  productId: number;
  regions: number;
  denominations: number;
}

export async function seedGiftCardCatalogue(): Promise<SeedResult> {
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

    let denominations = 0;
    for (const currency of SUPPORTED_GIFT_CARD_CURRENCIES) {
      const ladder = denominationsForCurrency(currency);
      for (let i = 0; i < ladder.length; i += 1) {
        const face = ladder[i];
        const themeKey = themeForTier(i);
        await prisma.giftCardDenomination.upsert({
          where: {
            product_id_currency_face_value_region_code: {
              product_id: product.id,
              currency,
              face_value: new Prisma.Decimal(face),
              region_code: 'GLOBAL',
            },
          },
          update: {},
          create: {
            product_id: product.id,
            currency,
            face_value: new Prisma.Decimal(face),
            region_code: 'GLOBAL',
            theme_key: themeKey,
            alternate_theme_keys: [],
            label: denominationLabel(face, currency, themeKey),
            is_active: true,
            sort_order: i,
          },
        });
        denominations += 1;
      }
    }

    return { productId: product.id, regions, denominations };
  });
}

// ------------------------------------------------------------------
// Public catalogue
// ------------------------------------------------------------------

export interface CatalogueOptions {
  country?: string | null;
  currency?: string | null;
  profileCountry?: string | null;
}

export async function getStoreCatalogue(options: CatalogueOptions = {}) {
  await seedGiftCardCatalogue();

  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const product = await prisma.giftCardProduct.findUnique({ where: { code: DEFAULT_PRODUCT_CODE } });
    if (!product) throw createError(503, 'GIFT_CARD_CATALOGUE_UNAVAILABLE', 'Gift card catalogue is unavailable');

    const regions = await prisma.giftCardRegion.findMany({ where: { is_active: true }, orderBy: [{ sort_order: 'asc' }, { country_name: 'asc' }] });
    const country = resolveBuyerCountry({ selected: options.country, profileCountry: options.profileCountry });
    const region = regions.find((r) => r.country_code === country) ?? null;
    const selectedCurrency = String(options.currency ?? region?.currency ?? 'USD').toUpperCase();
    const currency = isSupportedGiftCardCurrency(selectedCurrency) ? selectedCurrency : (region?.currency ?? 'USD');

    const allDenominations = await prisma.giftCardDenomination.findMany({
      where: { product_id: product.id, is_active: true },
      orderBy: [{ currency: 'asc' }, { sort_order: 'asc' }, { face_value: 'asc' }],
    });

    const regionsByCurrency = new Map<string, string[]>();
    for (const r of regions) {
      const list = regionsByCurrency.get(r.currency) ?? [];
      list.push(r.country_code);
      regionsByCurrency.set(r.currency, list);
    }

    const currencies = Array.from(new Set(allDenominations.map((d) => d.currency))).map((code) => ({
      ...currencyMeta(code),
      countries: regionsByCurrency.get(code) ?? [],
      available: allDenominations.some((d) => d.currency === code),
    }));

    const denominations = allDenominations
      .filter((d) => d.currency === currency)
      .filter((d) => d.region_code === 'GLOBAL' || d.region_code === country)
      .map((d) => {
        const theme = resolveGiftCardTheme(d.theme_key);
        const alternates = Array.isArray(d.alternate_theme_keys) ? (d.alternate_theme_keys as string[]) : [];
        return {
          id: d.id,
          product_id: d.product_id,
          currency: d.currency,
          face_value: Number(d.face_value),
          formatted_value: formatGiftCardValue(Number(d.face_value), d.currency),
          region_code: d.region_code,
          label: d.label ?? denominationLabel(Number(d.face_value), d.currency, d.theme_key),
          theme: themePayload(d.theme_key),
          default_theme_key: d.theme_key,
          alternate_themes: alternates.filter((key) => isGiftCardThemeKey(key)).map(themePayload),
          preview_url: `/api/v1/gift-cards/store/designs/${d.id}/front.png`,
          back_preview_url: `/api/v1/gift-cards/store/designs/${d.id}/back.png`,
        };
      });

    const fxPolicies = await prisma.giftCardFxPolicy.findMany({ where: { is_enabled: true } });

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
        detected_currency: region?.currency ?? 'USD',
        selected_currency: currency,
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
      themes: ALL_THEMES,
      cross_currency: {
        enabled_pairs: fxPolicies.map((p) => ({ from: p.from_currency, to: p.to_currency, markup_bps: p.markup_bps })),
        policy: fxPolicies.length
          ? 'Cross-currency redemption is available only for the explicitly enabled currency pairs, at the configured rate and markup.'
          : 'Cards can only be redeemed in their issuing currency. No automatic currency conversion is performed.',
      },
      restrictions: buildRestrictionSummary({
        countryName: region?.country_name ?? country,
        currency,
        note: region?.restriction_note ?? null,
        redemptionEnabled: region ? region.redemption_enabled : false,
      }),
      formatting: {
        sample: formatGiftCardValue(denominations[0]?.face_value ?? 0, currency),
        symbol: currencySymbol(currency),
        precision: currencyPrecision(currency),
      },
    };
  });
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
  currency: string;
  faceValue: number;
  regionCode: string;
  themeKey: string;
  label: string;
  issuer: string;
}

export async function resolveDenominationForPurchase(input: { denominationId: number; country: string }) {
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
    return {
      denomination,
      region,
      resolved: {
        id: denomination.id,
        productId: denomination.product_id,
        productName: denomination.product.name,
        productCode: denomination.product.code,
        currency: denomination.currency,
        faceValue: Number(denomination.face_value),
        regionCode: denomination.region_code,
        themeKey: denomination.theme_key,
        label: denomination.label ?? denominationLabel(Number(denomination.face_value), denomination.currency, denomination.theme_key),
        issuer: denomination.product.issuer,
      } satisfies ResolvedDenomination,
    };
  });
}

// ------------------------------------------------------------------
// Admin surface
// ------------------------------------------------------------------

export async function adminGetCatalogueConfig() {
  await seedGiftCardCatalogue();
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const [products, regions, denominations, fxPolicies] = await Promise.all([
      prisma.giftCardProduct.findMany({ orderBy: { sort_order: 'asc' } }),
      prisma.giftCardRegion.findMany({ orderBy: [{ region: 'asc' }, { country_name: 'asc' }] }),
      prisma.giftCardDenomination.findMany({ orderBy: [{ currency: 'asc' }, { sort_order: 'asc' }] }),
      prisma.giftCardFxPolicy.findMany({ orderBy: [{ from_currency: 'asc' }, { to_currency: 'asc' }] }),
    ]);
    return {
      products,
      regions,
      denominations: denominations.map((d) => ({
        ...d,
        face_value: Number(d.face_value),
        theme: themePayload(d.theme_key),
      })),
      fx_policies: fxPolicies,
      themes: ALL_THEMES,
      defaults: {
        usd_denominations: CURRENCY_DENOMINATIONS.USD,
        tier_themes: DEFAULT_TIER_THEMES,
      },
    };
  });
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
  faceValue: number;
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
  if (!isSupportedGiftCardCurrency(currency)) throw createError(400, 'CURRENCY_UNSUPPORTED', `Currency ${currency} has no configured gift card ladder`);
  const faceValue = Number(input.faceValue);
  if (!Number.isFinite(faceValue) || faceValue <= 0) throw createError(400, 'INVALID_DENOMINATION', 'Face value must be a positive number');
  if (currencyPrecision(currency) === 0 && !Number.isInteger(faceValue)) {
    throw createError(400, 'INVALID_DENOMINATION', `${currency} does not use decimal denominations`);
  }
  const themeKey = assertApprovedTheme(input.themeKey ?? defaultThemeForDenomination(faceValue, currency));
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
        face_value: new Prisma.Decimal(faceValue),
        region_code: regionCode,
        theme_key: themeKey,
        alternate_theme_keys: alternates as unknown as Prisma.InputJsonValue,
        label: input.label ?? denominationLabel(faceValue, currency, themeKey),
        is_active: input.isActive ?? true,
        sort_order: input.sortOrder ?? 0,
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

export async function adminUpsertFxPolicy(input: { fromCurrency: string; toCurrency: string; isEnabled: boolean; markupBps?: number; maxRateAgeHours?: number; adminId?: number }) {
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
        updated_by: input.adminId ?? null,
      },
      create: withTenantId({
        from_currency: from,
        to_currency: to,
        is_enabled: input.isEnabled,
        markup_bps: input.markupBps ?? 0,
        max_rate_age_hours: input.maxRateAgeHours ?? 24,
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
