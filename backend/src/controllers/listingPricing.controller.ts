/**
 * Multi-currency listing pricing — admin/vendor API.
 *
 * Vendor-facing:
 *   GET  /currency/listing-currencies          enabled listing currencies + default
 *   POST /currency/quote                       price → platform default (form preview)
 *   GET  /currency/listing-price/:type/:id     original + converted + FX audit for one entity
 *   POST /currency/listing-prices              batch of the above (dashboards, cards)
 *
 * Admin / Super Admin (reads ADMIN+, writes SUPER_ADMIN):
 *   GET  /currency/config                      pricing + FX policy + provider credential status
 *   PUT  /currency/config                      SUPER_ADMIN — settings write
 *   POST /currency/config/default-currency/preview   impact report for a default-currency change
 *   POST /currency/config/default-currency/confirm   SUPER_ADMIN — apply + audited migration
 *   GET  /currency/provider-credential         SUPER_ADMIN — {configured, maskedTail} only
 *   POST /currency/provider-credential         SUPER_ADMIN — write-only API key
 *   GET  /currency/sync                        FX monitoring + recent sync attempts
 *   POST /currency/sync                        SUPER_ADMIN — run a sync now
 *   GET  /currency/audit                       FX sync audit rows (+ optional listing audit)
 *   PUT  /currency/rates/manual                SUPER_ADMIN — manual rate upsert (source 'manual')
 *   POST /currency/test-conversion             admin conversion tester (any two currencies)
 *
 * Every conversion value in responses is a STRING (decimal-safe). Converted
 * prices here are display/comparison only — checkout/payments never read them.
 */
import { Request, Response, NextFunction } from 'express';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantContext } from '../config/database.js';
import {
  getPricingConfig,
  updatePricingConfig,
  quoteListingConversion,
  testConversion,
  getListingPrice,
  getListingPrices,
  getListingPriceHistory,
  defaultCurrencyChangeImpact,
  migrateListingPricesToDefault,
  listingPricePlatformContext,
  LISTING_PRICE_ENTITY_TYPES,
  type ListingPriceEntityType,
} from '../services/listingPricing.service.js';
import {
  syncFxRates,
  getFxMonitoring,
  providerCredentialStatus,
  saveProviderApiKey,
  upsertManualRate,
  resolveProviderAdapter,
  FX_PROVIDERS,
  type ProviderRatePayload,
} from '../services/fxRateSync.service.js';

function actorId(req: Request): number | null {
  return req.user?.userId ?? null;
}

function isSuperAdmin(req: Request): boolean {
  return req.user?.roleName === 'SUPER_ADMIN';
}

function parseEntityType(raw: unknown): ListingPriceEntityType {
  const value = String(raw ?? '').toUpperCase();
  if (!(LISTING_PRICE_ENTITY_TYPES as readonly string[]).includes(value)) {
    throw createError(400, 'INVALID_ENTITY_TYPE', `Unsupported entity type: ${String(raw)}`);
  }
  return value as ListingPriceEntityType;
}

function parseId(raw: unknown): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw createError(400, 'INVALID_ID', 'Entity id must be a positive integer');
  }
  return id;
}

/**
 * Ownership boundary for vendor reads: the vendor must own the listing the
 * price row describes. Platform-scoped entities (SUBSCRIPTION_PLAN) and
 * Super Admins fall through to the admin surface.
 */
async function assertVendorOwnsEntity(
  req: Request,
  entityType: ListingPriceEntityType,
  entityId: number,
): Promise<void> {
  const userId = actorId(req);
  if (userId == null) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  if (isSuperAdmin(req)) return;
  await withTenantContext(listingPricePlatformContext(), async (tx) => {
    switch (entityType) {
      case 'PRODUCT': {
        const row = await tx.product.findUnique({ where: { id: entityId }, select: { vendor_id: true } });
        if (!row || row.vendor_id !== userId) {
          throw createError(403, 'FORBIDDEN', 'You do not own this listing');
        }
        return;
      }
      case 'VARIATION': {
        const row = await tx.productVariation.findUnique({
          where: { id: entityId },
          select: { product: { select: { vendor_id: true } } },
        });
        if (!row || row.product.vendor_id !== userId) {
          throw createError(403, 'FORBIDDEN', 'You do not own this listing');
        }
        return;
      }
      case 'EVENT_TICKET': {
        const row = await tx.eventTicket.findUnique({
          where: { id: entityId },
          select: { event: { select: { vendor_id: true } } },
        });
        if (!row || row.event.vendor_id !== userId) {
          throw createError(403, 'FORBIDDEN', 'You do not own this listing');
        }
        return;
      }
      case 'BUNDLE': {
        const row = await tx.productBundle.findUnique({ where: { id: entityId }, select: { vendor_id: true } });
        if (!row || row.vendor_id !== userId) {
          throw createError(403, 'FORBIDDEN', 'You do not own this listing');
        }
        return;
      }
      case 'SUBSCRIPTION_PLAN':
      default:
        throw createError(403, 'FORBIDDEN', 'Listing price for this entity type is admin-only');
    }
  });
}

// ---------------------------------------------------------------------------
// Vendor + public
// ---------------------------------------------------------------------------

export async function listingCurrencies(_req: Request, res: Response, next: NextFunction) {
  try {
    const config = await getPricingConfig();
    const rows = await withTenantContext(listingPricePlatformContext(), (tx) =>
      tx.currency.findMany({
        where: { code: { in: config.listingCurrencies }, is_active: true },
        select: { code: true, name: true, symbol: true, precision_digits: true },
      }),
    );
    const byCode = new Map(rows.map((r) => [r.code, r]));
    successResponse(res, {
      defaultCurrency: config.defaultCurrency,
      currencies: config.listingCurrencies.map((code) => {
        const row = byCode.get(code);
        return {
          code,
          name: row?.name ?? code,
          symbol: row?.symbol ?? code,
          precisionDigits: row?.precision_digits ?? 2,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
}

export async function quote(req: Request, res: Response, next: NextFunction) {
  try {
    const { amount, currency } = (req.body ?? {}) as { amount?: unknown; currency?: unknown };
    if (amount === undefined || amount === null || amount === '') {
      throw createError(400, 'INVALID_AMOUNT', 'amount is required');
    }
    if (!currency) throw createError(400, 'INVALID_CURRENCY', 'currency is required');
    successResponse(res, await quoteListingConversion(amount, String(currency)));
  } catch (error) {
    next(error);
  }
}

export async function listingPrice(req: Request, res: Response, next: NextFunction) {
  try {
    const entityType = parseEntityType(req.params.entityType);
    const entityId = parseId(req.params.entityId);
    await assertVendorOwnsEntity(req, entityType, entityId);
    const [current, history] = await Promise.all([
      getListingPrice(entityType, entityId),
      getListingPriceHistory(entityType, entityId),
    ]);
    successResponse(res, { entityType, entityId, current, history });
  } catch (error) {
    next(error);
  }
}

export async function listingPricesBatch(req: Request, res: Response, next: NextFunction) {
  try {
    const body = (req.body ?? {}) as { entityType?: unknown; entityIds?: unknown };
    const entityType = parseEntityType(body.entityType);
    const rawIds = Array.isArray(body.entityIds) ? body.entityIds : [];
    const ids = rawIds.map((v) => parseId(v));
    // Ownership: check every requested entity (small batches from dashboards).
    for (const id of ids) {
      await assertVendorOwnsEntity(req, entityType, id);
    }
    const map = await getListingPrices(entityType, ids);
    successResponse(res, {
      entityType,
      prices: ids.map((id) => map.get(id) ?? null),
    });
  } catch (error) {
    next(error);
  }
}

// ---------------------------------------------------------------------------
// Admin / Super Admin
// ---------------------------------------------------------------------------

export async function getConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    const config = await getPricingConfig();
    const credential = await providerCredentialStatus();
    successResponse(res, {
      ...config,
      providerCredential: credential, // {configured, maskedTail} — never the secret
      providers: Object.keys(FX_PROVIDERS),
    });
  } catch (error) {
    next(error);
  }
}

export async function putConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const config = await updatePricingConfig(
      {
        defaultCurrency: body.defaultCurrency as string | undefined,
        listingCurrencies: Array.isArray(body.listingCurrencies) ? body.listingCurrencies.map(String) : undefined,
        provider: body.provider != null ? String(body.provider) : undefined,
        refreshMinutes: body.refreshMinutes != null ? Number(body.refreshMinutes) : undefined,
        maxRateAgeMinutes: body.maxRateAgeMinutes != null ? Number(body.maxRateAgeMinutes) : undefined,
      },
      actorId(req),
    );
    successResponse(res, config);
  } catch (error) {
    next(error);
  }
}

export async function defaultCurrencyPreview(req: Request, res: Response, next: NextFunction) {
  try {
    const { currency } = (req.body ?? {}) as { currency?: unknown };
    if (!currency) throw createError(400, 'INVALID_CURRENCY', 'currency is required');
    successResponse(res, await defaultCurrencyChangeImpact(currency));
  } catch (error) {
    next(error);
  }
}

export async function defaultCurrencyConfirm(req: Request, res: Response, next: NextFunction) {
  try {
    const body = (req.body ?? {}) as { currency?: unknown; confirm?: unknown };
    if (!body.currency) throw createError(400, 'INVALID_CURRENCY', 'currency is required');
    if (body.confirm !== true) {
      throw createError(400, 'CONFIRMATION_REQUIRED', 'Pass confirm: true after reviewing the impact preview');
    }
    const config = await updatePricingConfig({ defaultCurrency: String(body.currency) }, actorId(req));
    const migration = await migrateListingPricesToDefault(String(body.currency), actorId(req));
    successResponse(res, { config, migration });
  } catch (error) {
    next(error);
  }
}

export async function getProviderCredential(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await providerCredentialStatus());
  } catch (error) {
    next(error);
  }
}

export async function putProviderCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const { apiKey } = (req.body ?? {}) as { apiKey?: unknown };
    const value = typeof apiKey === 'string' ? apiKey.trim() : '';
    if (!value) throw createError(400, 'INVALID_API_KEY', 'apiKey is required');
    if (value.length > 512) throw createError(400, 'INVALID_API_KEY', 'apiKey is too long');
    await saveProviderApiKey(value);
    // Write-only: respond with status shape only — never echo the secret.
    successResponse(res, await providerCredentialStatus());
  } catch (error) {
    next(error);
  }
}

export async function getSyncStatus(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await getFxMonitoring());
  } catch (error) {
    next(error);
  }
}

export async function triggerSync(req: Request, res: Response, next: NextFunction) {
  try {
    const body = (req.body ?? {}) as { provider?: unknown; testPayload?: unknown };
    let testPayload: ProviderRatePayload | undefined;
    if (body.testPayload && typeof body.testPayload === 'object') {
      testPayload = body.testPayload as ProviderRatePayload;
    }
    const providerCode = body.provider != null ? String(body.provider) : undefined;
    if (providerCode) resolveProviderAdapter(providerCode); // fail fast on unknown provider
    const result = await syncFxRates({
      triggeredBy: `admin:${actorId(req) ?? 'unknown'}`,
      providerCode,
      testPayload,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function auditLog(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit ?? 50) || 50, 1), 200);
    const syncs = await withTenantContext(listingPricePlatformContext(), (tx) =>
      tx.fxRateSync.findMany({
        orderBy: { started_at: 'desc' },
        take: limit,
      }),
    );
    let listing: unknown[] = [];
    if (req.query.entityType && req.query.entityId) {
      const entityType = parseEntityType(req.query.entityType);
      const entityId = parseId(req.query.entityId);
      listing = await getListingPriceHistory(entityType, entityId);
    }
    successResponse(res, { fxSyncs: syncs, listingPrices: listing });
  } catch (error) {
    next(error);
  }
}

export async function putManualRate(req: Request, res: Response, next: NextFunction) {
  try {
    const body = (req.body ?? {}) as { from?: unknown; to?: unknown; rate?: unknown };
    const from = String(body.from ?? '').toUpperCase();
    const to = String(body.to ?? '').toUpperCase();
    const rate = Number(body.rate);
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
      throw createError(400, 'INVALID_CURRENCY', 'from/to must be 3-letter currency codes');
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      throw createError(400, 'INVALID_RATE', 'rate must be a positive number');
    }
    const row = await upsertManualRate(from, to, rate, actorId(req));
    successResponse(res, row);
  } catch (error) {
    next(error);
  }
}

export async function adminTestConversion(req: Request, res: Response, next: NextFunction) {
  try {
    const body = (req.body ?? {}) as { amount?: unknown; from?: unknown; to?: unknown };
    if (body.amount === undefined || body.amount === null || body.amount === '') {
      throw createError(400, 'INVALID_AMOUNT', 'amount is required');
    }
    if (!body.from || !body.to) {
      throw createError(400, 'INVALID_CURRENCY', 'from and to are required');
    }
    successResponse(res, await testConversion(body.amount, String(body.from), String(body.to)));
  } catch (error) {
    next(error);
  }
}
