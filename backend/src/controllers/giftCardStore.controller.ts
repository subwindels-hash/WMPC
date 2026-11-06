import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';
import { resolveLocalizationContext } from '../localization/displayCurrency.service.js';
import * as store from '../services/giftCardStore.service.js';
import * as catalogue from '../services/giftCardCatalog.service.js';
import * as fx from '../services/giftCardFx.service.js';
import { giftCardPackageForCard } from '../services/giftCardDelivery.service.js';
import { generateQrReference, generateSecureGiftCardCode } from '../services/giftCardSecrets.js';
import { maskGiftCardCode, DEFAULT_TIER_THEMES } from '../services/giftCardDesign.js';
import { withTenantContext } from '../config/database.js';
import { giftCardStoreContext } from '../services/giftCardCatalog.service.js';
import { readGiftCardArtworkForViewer } from '../services/giftCardDelivery.service.js';

// ============================================================
// WMPC Gift Card store — HTTP surface.
//
// Public (no auth):  catalogue, design previews, public verification by QR
//                    reference.
// Authenticated:     quote, purchase, my cards, package, artwork, QR/barcode,
//                    secure reveal, wallet redemption, receipts, claim.
// Admin:             catalogue configuration, regions, FX policy, orders,
//                    card search, suspend/cancel, credential reveal (audited).
//
// Credentials are returned by exactly ONE endpoint (`revealCardCredentials`),
// owner/admin only, lifecycle-audited.
// ============================================================

function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

// ---------------- public ----------------

export async function getCatalogue(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    let profileCountry: string | null = null;
    if (user?.userId) {
      profileCountry = await withTenantContext(giftCardStoreContext(), async (dbtx) => {
        const found = await dbtx.user.findUnique({ where: { id: user.userId }, select: { country_code: true } });
        return found?.country_code ?? null;
      });
    }
    const country = optionalString(req.query.country);
    const currency = optionalString(req.query.currency);
    // Presentation only: the currency the buyer wants values SHOWN in. It never
    // changes the card's issuing currency or the amount charged.
    const displayCurrency = optionalString(req.query.displayCurrency ?? req.query.display_currency);
    // No explicit choice and no country on file? Price the catalogue for the
    // country this visitor is actually shopping from (IP / CDN header /
    // Accept-Language), not a hardcoded US default.
    const localeCountry = !country && !profileCountry
      ? (await resolveLocalizationContext(req)).country
      : null;
    successResponse(
      res,
      await catalogue.getStoreCatalogue({
        country: country ?? localeCountry,
        currency,
        displayCurrency,
        profileCountry,
      }),
    );
  } catch (e) { next(e); }
}

/**
 * The finish library a customer may be offered. Finishes an administrator has
 * withdrawn are not published at all — the page can only ever show a finish that
 * can actually be bought.
 */
export async function getThemeLibrary(_req: Request, res: Response, next: NextFunction) {
  try {
    const config = await catalogue.getGiftCardDesignConfig();
    successResponse(res, {
      themes: catalogue.availableThemes(config),
      customer_finish_choice: config.customerFinishChoice,
      unavailable_themes: config.unavailableThemes,
    });
  } catch (e) { next(e); }
}

/**
 * Resolve the finish a design preview should be rendered in. The requested theme
 * must be the denomination's configured default or an administrator-approved
 * alternative that is still available — so the artwork a buyer sees is always
 * artwork they can actually buy.
 */
async function resolvePreviewTheme(
  design: { theme_key: string; alternate_theme_keys: unknown; tier_index: number | null; sort_order: number },
  requested: unknown,
): Promise<string> {
  const config = await catalogue.getGiftCardDesignConfig();
  const finishes = catalogue.approvedFinishes({
    themeKey: design.theme_key,
    alternateThemeKeys: design.alternate_theme_keys,
    tierIndex: design.tier_index ?? design.sort_order,
    config,
  });
  return catalogue.assertApprovedFinish({
    requested: typeof requested === 'string' && requested.trim() ? requested.trim() : null,
    finishes,
  }).themeKey;
}

export async function getDesignPreviewFront(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw createError(400, 'INVALID_ID', 'Invalid denomination id');
    const design = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.giftCardDenomination.findUnique({ where: { id } }));
    if (!design) throw createError(404, 'DENOMINATION_NOT_FOUND', 'Gift card design not found');
    const { renderDesignPreview } = await import('../services/giftCardArtwork.service.js');
    const artwork = await renderDesignPreview({
      denominationId: design.id,
      faceValue: Number(design.face_value),
      currency: design.currency,
      themeKey: await resolvePreviewTheme(design, req.query.theme),
    });
    res.type('png').setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(artwork.front);
  } catch (e) { next(e); }
}

export async function getDesignPreviewBack(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw createError(400, 'INVALID_ID', 'Invalid denomination id');
    const design = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.giftCardDenomination.findUnique({ where: { id } }));
    if (!design) throw createError(404, 'DENOMINATION_NOT_FOUND', 'Gift card design not found');
    const { renderDesignPreview } = await import('../services/giftCardArtwork.service.js');
    const artwork = await renderDesignPreview({
      denominationId: design.id,
      faceValue: Number(design.face_value),
      currency: design.currency,
      themeKey: await resolvePreviewTheme(design, req.query.theme),
    });
    res.type('png').setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(artwork.back);
  } catch (e) { next(e); }
}

/** Public QR target: status only. Never a balance, never a credential. */
export async function verifyCard(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await store.verifyGiftCardReference(String(req.params.reference ?? '')));
  } catch (e) { next(e); }
}

export async function verifyCardByReferencePost(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ reference: z.string().min(3).max(200) }).parse(req.body);
    successResponse(res, await store.verifyGiftCardReference(d.reference));
  } catch (e) { next(e); }
}

// ---------------- authenticated buyer ----------------

export async function quote(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      denominationId: z.number().int().positive(),
      country: z.string().length(2).optional(),
      displayCurrency: z.string().length(3).optional(),
      /** Premium finish the buyer chose (default, or an approved alternative). */
      themeKey: z.string().min(1).max(48).optional(),
    }).parse(req.body);
    const user = req.user;
    let profileCountry: string | null = null;
    if (user?.userId) {
      profileCountry = await withTenantContext(giftCardStoreContext(), async (dbtx) => {
        const found = await dbtx.user.findUnique({ where: { id: user.userId }, select: { country_code: true } });
        return found?.country_code ?? null;
      });
    }
    successResponse(res, await store.quoteGiftCard({
      userId: user?.userId,
      denominationId: d.denominationId,
      country: d.country,
      displayCurrency: d.displayCurrency,
      themeKey: d.themeKey ?? null,
      profileCountry,
    }));
  } catch (e) { next(e); }
}

export async function purchase(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      denominationId: z.number().int().positive(),
      country: z.string().length(2).optional(),
      recipientName: z.string().max(60).optional(),
      recipientEmail: z.string().email().max(160).optional(),
      senderName: z.string().max(60).optional(),
      message: z.string().max(280).optional(),
      idempotencyKey: z.string().min(8).max(128).optional(),
      displayCurrency: z.string().length(3).optional(),
      quoteToken: z.string().max(400).optional(),
      expectedChargeAmount: z.string().max(32).optional(),
      /** Premium finish to issue the card in; validated server-side. */
      themeKey: z.string().min(1).max(48).optional(),
    }).parse(req.body);
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const key = (req.headers['idempotency-key'] as string | undefined) ?? d.idempotencyKey ?? store.generateGiftCardIdempotencyKey();
    const result = await store.purchaseGiftCard({
      userId: user.userId,
      denominationId: d.denominationId,
      country: d.country ?? null,
      recipientName: d.recipientName,
      recipientEmail: d.recipientEmail,
      senderName: d.senderName,
      message: d.message,
      idempotencyKey: key,
      displayCurrency: d.displayCurrency,
      quoteToken: d.quoteToken ?? (req.headers['x-quote-token'] as string | undefined) ?? null,
      expectedChargeAmount: d.expectedChargeAmount,
      themeKey: d.themeKey ?? null,
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function myCards(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await store.listMyGiftCards(user.userId));
  } catch (e) { next(e); }
}

export async function cardPackage(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const cardId = Number(req.params.id);
    if (!Number.isInteger(cardId) || cardId <= 0) throw createError(400, 'INVALID_ID', 'Invalid card id');
    successResponse(res, await giftCardPackageForCard(cardId, { userId: user.userId, role: user.roleName }));
  } catch (e) { next(e); }
}

export async function revealCardCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const cardId = Number(req.params.id);
    if (!Number.isInteger(cardId) || cardId <= 0) throw createError(400, 'INVALID_ID', 'Invalid card id');
    const payload = await store.revealGiftCardCredentials(cardId, user.userId, user.roleName);
    // Credentials must never be cached by a browser, proxy or CDN.
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    successResponse(res, payload);
  } catch (e) { next(e); }
}

export async function cardFrontPng(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const cardId = Number(req.params.id);
    const buf = await readGiftCardArtworkForViewer(cardId, 'front', { userId: user.userId, role: user.roleName });
    res.type('png').setHeader('Cache-Control', 'private, no-store');
    res.send(buf);
  } catch (e) { next(e); }
}

export async function cardBackPng(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const cardId = Number(req.params.id);
    const buf = await readGiftCardArtworkForViewer(cardId, 'back', { userId: user.userId, role: user.roleName });
    res.type('png').setHeader('Cache-Control', 'private, no-store');
    res.send(buf);
  } catch (e) { next(e); }
}

/** Per-card QR: encodes the card's non-guessable verification reference. */
export async function cardQrPng(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const cardId = Number(req.params.id);
    const pkg = await giftCardPackageForCard(cardId, { userId: user.userId, role: user.roleName });
    const QRCode = (await import('qrcode')).default;
    const payload = pkg.qr.payload ?? generateQrReference();
    const buf = await QRCode.toBuffer(payload, { type: 'png', width: 480, margin: 2, errorCorrectionLevel: 'M' });
    res.type('png').setHeader('Cache-Control', 'private, no-store');
    res.send(buf);
  } catch (e) { next(e); }
}

export async function cardBarcodePng(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const cardId = Number(req.params.id);
    const pkg = await giftCardPackageForCard(cardId, { userId: user.userId, role: user.roleName });
    const bwipjs = (await import('bwip-js')).default;
    const buf = await bwipjs.toBuffer({ bcid: 'code128', text: pkg.barcode.payload || `WMPC-GC-${cardId}`, scale: 3, height: 14, includetext: true, textxalign: 'center' });
    res.type('png').setHeader('Cache-Control', 'private, no-store');
    res.send(buf);
  } catch (e) { next(e); }
}

export async function redeemToWallet(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = z.object({
      amount: z.number().positive().optional(),
      pin: z.string().min(4).max(8).optional(),
      country: z.string().length(2).optional(),
      idempotencyKey: z.string().min(8).max(128).optional(),
    }).parse(req.body ?? {});
    const cardId = Number(req.params.id);
    const key = (req.headers['idempotency-key'] as string | undefined) ?? d.idempotencyKey ?? `gc-redeem-${cardId}-${Date.now()}`;
    const result = await store.redeemGiftCardToWalletSecure({
      cardId,
      userId: user.userId,
      role: user.roleName,
      amount: d.amount,
      pin: d.pin,
      country: d.country,
      idempotencyKey: key,
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function redeemCodeToWallet(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = z.object({
      code: z.string().min(4).max(80),
      amount: z.number().positive().optional(),
      pin: z.string().min(4).max(8).optional(),
      country: z.string().length(2).optional(),
      idempotencyKey: z.string().min(8).max(128).optional(),
    }).parse(req.body ?? {});
    const key = (req.headers['idempotency-key'] as string | undefined) ?? d.idempotencyKey ?? `gc-code-${Date.now()}-${user.userId}`;
    const result = await store.redeemGiftCardCodeToWallet({
      code: d.code,
      userId: user.userId,
      role: user.roleName,
      amount: d.amount,
      pin: d.pin,
      country: d.country,
      idempotencyKey: key,
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function claim(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = z.object({ token: z.string().min(8).max(200) }).parse(req.body);
    const email = user.email ?? '';
    successResponse(res, await store.claimGiftCard({ token: d.token, userId: user.userId, userEmail: email, userRole: user.roleName }));
  } catch (e) { next(e); }
}

export async function orderReceipt(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await store.getOrderReceipt(Number(req.params.orderId), user.userId, user.roleName));
  } catch (e) { next(e); }
}

export async function purchaseByOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await store.buildPurchaseResponse(Number(req.params.orderId), user.userId));
  } catch (e) { next(e); }
}

// ---------------- admin ----------------

export async function adminCatalogue(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await catalogue.adminGetCatalogueConfig()); } catch (e) { next(e); }
}

export async function adminCreateDenomination(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      productId: z.number().int().positive().optional(),
      currency: z.string().length(3),
      // A decimal string is preferred (exact); a JSON number is accepted for
      // existing clients. Either way the value is validated in minor units.
      faceValue: z.union([z.string().regex(/^\d{1,13}(\.\d{1,6})?$/, 'Face value must be a positive decimal amount'), z.number().positive()]),
      regionCode: z.string().min(2).max(6).optional(),
      themeKey: z.string().optional(),
      label: z.string().max(120).optional(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().optional(),
      alternateThemeKeys: z.array(z.string()).optional(),
    }).parse(req.body);
    const created = await catalogue.adminCreateDenomination(d);
    await auditAdmin(req, 'gift_card.denomination_created', 'gift_card_denomination', created.id, { currency: d.currency, faceValue: d.faceValue, themeKey: d.themeKey });
    successResponse(res, created, 201);
  } catch (e) { next(e); }
}

export async function adminUpdateDenomination(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      themeKey: z.string().optional(),
      alternateThemeKeys: z.array(z.string()).optional(),
      isActive: z.boolean().optional(),
      label: z.string().max(120).optional(),
      regionCode: z.string().min(2).max(6).optional(),
      sortOrder: z.number().int().optional(),
    }).parse(req.body);
    const updated = await catalogue.adminUpdateDenomination(Number(req.params.id), d);
    await auditAdmin(req, 'gift_card.denomination_updated', 'gift_card_denomination', updated.id, d);
    successResponse(res, updated);
  } catch (e) { next(e); }
}

export async function adminUpsertRegion(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      countryCode: z.string().length(2),
      countryName: z.string().min(2).max(80),
      region: z.string().min(2).max(60),
      currency: z.string().length(3),
      purchaseEnabled: z.boolean().optional(),
      redemptionEnabled: z.boolean().optional(),
      isActive: z.boolean().optional(),
      restrictionNote: z.string().max(400).nullable().optional(),
      sortOrder: z.number().int().optional(),
    }).parse(req.body);
    const saved = await catalogue.adminUpsertRegion(d);
    await auditAdmin(req, 'gift_card.region_updated', 'gift_card_region', saved.id, { countryCode: d.countryCode });
    successResponse(res, saved, 201);
  } catch (e) { next(e); }
}

export async function adminUpsertFxPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    const d = z.object({
      fromCurrency: z.string().length(3),
      toCurrency: z.string().length(3),
      isEnabled: z.boolean(),
      markupBps: z.number().int().min(0).max(5000).optional(),
      maxRateAgeHours: z.number().int().min(1).max(720).optional(),
      allowDisplay: z.boolean().optional(),
      allowPurchase: z.boolean().optional(),
    }).parse(req.body);
    const saved = await catalogue.adminUpsertFxPolicy({ ...d, adminId: user?.userId });
    await auditAdmin(req, 'gift_card.fx_policy_updated', 'gift_card_fx_policy', saved.id, d);
    successResponse(res, saved, 201);
  } catch (e) { next(e); }
}

/**
 * Gift-card FX console: configuration, live rates with provenance, ladder
 * comparison (what is on sale vs what the current rate derives) and cache state.
 */
export async function adminFxStatus(_req: Request, res: Response, next: NextFunction) {
  try {
    const [config, monitoring, cache, ladders] = await Promise.all([
      fx.getGiftCardFxConfig(),
      fxMonitoring(),
      Promise.resolve(fx.giftCardFxCacheSnapshot()),
      catalogue.refreshGiftCardDenominationLadders({ dryRun: true }),
    ]);
    successResponse(res, { config, monitoring, cache, ladders });
  } catch (e) { next(e); }
}

async function fxMonitoring() {
  const { getFxMonitoring } = await import('../services/fxRateSync.service.js');
  return getFxMonitoring();
}

export async function adminUpdateFxConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    const d = z.object({
      baseCurrency: z.string().length(3).optional(),
      provider: z.string().min(3).max(60).nullable().optional(),
      cacheTtlMinutes: z.number().int().min(1).max(1440).optional(),
      maxRateAgeMinutes: z.number().int().min(1).max(20160).optional(),
      autoRefresh: z.boolean().optional(),
      conversionMarkupBps: z.number().int().min(0).max(5000).optional(),
      platformFeeBps: z.number().int().min(0).max(5000).optional(),
      ladderRetailStep: z.record(z.string().length(3), z.string().max(20)).optional(),
      ladderRefreshThresholdBps: z.number().int().min(0).max(5000).optional(),
    }).parse(req.body);
    const saved = await fx.updateGiftCardFxConfig(d, user?.userId ?? null);
    await auditAdmin(req, 'gift_card.fx_config_updated', 'platform_setting', null, d);
    successResponse(res, saved);
  } catch (e) { next(e); }
}

/**
 * Premium-finish configuration: which finishes are withdrawn, and whether
 * customers may choose an approved alternative. Read by the admin panel.
 */
export async function adminGetDesign(_req: Request, res: Response, next: NextFunction) {
  try {
    const config = await catalogue.getGiftCardDesignConfig();
    successResponse(res, {
      config,
      available: catalogue.availableThemes(config).map((theme) => theme.key),
      unavailable: config.unavailableThemes,
      themes: catalogue.ALL_THEMES,
      tier_themes: DEFAULT_TIER_THEMES,
      note: 'A denomination\'s default finish is its own theme_key (seeded from tier_themes by ladder position); alternatives are its alternate_theme_keys. Withdrawing a finish hides it from every denomination immediately, without a deployment.',
    });
  } catch (e) { next(e); }
}

/** Withdraw/restore finishes and allow/deny customer finish choice (super admin only). */
export async function adminUpdateDesign(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    const d = z.object({
      unavailableThemes: z.array(z.string().min(1).max(48)).max(64).optional(),
      customerFinishChoice: z.boolean().optional(),
    }).parse(req.body);
    // ALL_THEMES[].key is the narrowed GiftCardThemeKey union while the request
    // value is a plain string, so the Set must be widened before .has(key).
    const known = new Set<string>(catalogue.ALL_THEMES.map((theme) => theme.key));
    for (const key of d.unavailableThemes ?? []) {
      if (!known.has(key)) throw createError(400, 'THEME_NOT_FOUND', `Unknown premium finish "${key}"`);
    }
    const saved = await catalogue.updateGiftCardDesignConfig(d, user?.userId ?? null);
    await auditAdmin(req, 'gift_card.design_config_updated', 'platform_setting', null, d);
    successResponse(res, {
      config: saved,
      available: catalogue.availableThemes(saved).map((theme) => theme.key),
      unavailable: saved.unavailableThemes,
    });
  } catch (e) { next(e); }
}

/** Force a provider rate sync now (bounded, single-flight, fully audited). */
export async function adminRefreshFxRates(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    const result = await fx.refreshGiftCardFxRates(`admin:${user?.userId ?? 'system'}`);
    await auditAdmin(req, 'gift_card.fx_rates_refreshed', 'fx_rate_sync', result.id, { status: result.status, rates_updated: result.ratesUpdated });
    successResponse(res, result);
  } catch (e) { next(e); }
}

/**
 * Re-derive the denomination ladders from the current audited rates.
 * `dryRun` (default true for GET-style inspection) reports what WOULD change.
 */
export async function adminRefreshDenominationLadders(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    const d = z.object({
      dryRun: z.boolean().optional(),
      currencies: z.array(z.string().length(3)).max(40).optional(),
    }).parse(req.body ?? {});
    const report = await catalogue.refreshGiftCardDenominationLadders({
      dryRun: d.dryRun ?? false,
      currencies: d.currencies,
      actorId: user?.userId ?? null,
    });
    await auditAdmin(req, 'gift_card.ladder_refresh_requested', 'gift_card_denomination', null, {
      dryRun: report.dry_run,
      refreshed: report.currencies.filter((c) => c.status === 'REFRESHED').map((c) => c.currency),
    });
    successResponse(res, report);
  } catch (e) { next(e); }
}

export async function adminOrders(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await store.adminListGiftCardOrders({
      status: optionalString(req.query.status) ?? undefined,
      currency: optionalString(req.query.currency) ?? undefined,
      region: optionalString(req.query.region) ?? undefined,
      search: optionalString(req.query.search) ?? undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (e) { next(e); }
}

export async function adminCards(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await catalogue.adminListGiftCards({
      search: optionalString(req.query.search) ?? undefined,
      status: optionalString(req.query.status) ?? undefined,
      region: optionalString(req.query.region) ?? undefined,
      currency: optionalString(req.query.currency) ?? undefined,
      minValue: req.query.minValue ? Number(req.query.minValue) : undefined,
      maxValue: req.query.maxValue ? Number(req.query.maxValue) : undefined,
      orderNumber: optionalString(req.query.orderNumber) ?? undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (e) { next(e); }
}

export async function adminCardDetail(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await store.adminGiftCardDetail(Number(req.params.id))); } catch (e) { next(e); }
}

export async function adminSuspend(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = z.object({ reason: z.string().max(280).optional() }).parse(req.body ?? {});
    successResponse(res, await store.adminSuspendGiftCard(Number(req.params.id), user.userId, d.reason));
  } catch (e) { next(e); }
}

export async function adminUnsuspend(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await store.adminUnsuspendGiftCard(Number(req.params.id), user.userId));
  } catch (e) { next(e); }
}

export async function adminCancel(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as Request & { userId?: number }).user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = z.object({ reason: z.string().max(280).optional() }).parse(req.body ?? {});
    successResponse(res, await store.adminCancelGiftCard(Number(req.params.id), user.userId, d.reason));
  } catch (e) { next(e); }
}

export async function adminReveal(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user;
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const payload = await store.revealGiftCardCredentials(Number(req.params.id), user.userId, user.roleName, 'admin_support');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    successResponse(res, payload);
  } catch (e) { next(e); }
}

export async function adminSeedCatalogue(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await catalogue.seedGiftCardCatalogue()); } catch (e) { next(e); }
}

/** Signed payment/refund webhook (HMAC over the exact raw body). */
export async function webhook(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ event: z.string(), orderId: z.number().int().positive().optional(), cardId: z.number().int().positive().optional() }).parse(req.body ?? {});
    const raw = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    successResponse(res, await store.processGiftCardStoreWebhook({
      rawBody: raw,
      signature: (req.headers['x-wmpc-signature'] as string | undefined) ?? null,
      event: d.event,
      orderId: d.orderId,
      cardId: d.cardId,
    }));
  } catch (e) { next(e); }
}

// ---------------- helpers ----------------

async function auditAdmin(req: Request, action: string, entityType: string, entityId: number | null, metadata: Record<string, unknown>) {
  try {
    const user = req.user;
    const { recordAdminAudit } = await import('../services/adminAudit.service.js');
    await recordAdminAudit(user?.userId ?? null, action, entityType, entityId, metadata);
  } catch {
    // Auditing must not break an otherwise successful admin write.
  }
}

/** Masked preview for admin lists (never the full credential). */
export function maskedPreview(code: string): string {
  return maskGiftCardCode(code);
}

/** Utility retained for tests: generated codes are always masked in previews. */
export function previewCodeMask(sample?: string): string {
  return maskGiftCardCode(sample ?? generateSecureGiftCardCode());
}
