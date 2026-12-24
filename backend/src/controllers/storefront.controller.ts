import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { publicLayout, publicSliders } from '../services/homepageBuilder.service.js';
import { HOME_PAGE, parsePage } from '../services/homepageLayout.schema.js';
import * as storefrontService from '../services/storefront.service.js';
import { enrichProductReactions } from '../services/productReaction.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { withPublicPromotionalCarousel } from '../services/promotionalCarousel.schema.js';
import { DEPARTMENTS } from '../services/department.service.js';
import { PUBLIC_CACHE_POLICIES, handleConditionalGet, setPublicCache, weakEtagFor } from '../middleware/httpCache.middleware.js';
import { localizePricedItems, markPerVisitor } from '../localization/displayPayload.js';

const prisma = new PrismaClient(prismaClientOptions());

/** Parse the optional ?department= query param (defaults handled in services). */
function queryDepartment(req: Request): string | undefined {
  const raw = req.query.department;
  if (typeof raw !== 'string') return undefined;
  return DEPARTMENTS.includes(raw as never) ? raw : undefined;
}

// ============================================================
// Session 4 — Storefront controller (Steps 27/29-30)
// ============================================================

export async function getActiveHomepage(req: Request, res: Response, next: NextFunction) {
  try {
    // Sliders assigned to an address, asked for on every public page.
    if (typeof req.query.sliders === 'string') {
      const sliders = await publicSliders(req.query.sliders.slice(0, 300)).catch((error: Error) => {
        console.error('[website-builder] sliders unavailable:', error.message);
        return [];
      });
      // Not kept by shared caches, so an ended campaign stops promptly.
      res.setHeader('Cache-Control', req.user ? 'private, no-store' : 'public, max-age=30');
      successResponse(res, { sliders });
      return;
    }
    // `?page=/about` returns what the website builder has published for that page.
    const page = parsePage(req.query.page);
    if (page !== HOME_PAGE) {
      const body = { success: true, data: { layout: await publicLayout(page) } };
      if (!req.user) {
        const etag = weakEtagFor(body);
        if (handleConditionalGet(req, res, etag)) return;
        setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.storefrontFeed, etag });
      } else {
        res.setHeader('Cache-Control', 'private, no-store');
      }
      successResponse(res, body.data);
      return;
    }
    const homepage = await storefrontService.getActiveHomepage();
    let publicHomepage = homepage ? withPublicPromotionalCarousel(homepage) : homepage;
    // A published Homepage Builder header and footer apply across the site; its
    // sections render on the Marketplace template. If it cannot be read, the
    // built-in layout is served instead of an error.
    const layout = publicHomepage ? await publicLayout().catch((error: Error) => {
      console.error('[homepage-builder] published layout unavailable:', error.message);
      return null;
    }) : null;
    if (publicHomepage && layout) {
      publicHomepage = {
        ...publicHomepage,
        chrome: { header: layout.header, footer: layout.footer, theme: layout.theme },
        ...(publicHomepage.template === 'MARKETPLACE' ? { layout } : {}),
      } as typeof publicHomepage;
    }
    // Public homepage config: 60s cached + ETag 304 avoids re-transfer of
    // identical JSON on every client navigation. Revalidation in background.
    if (!req.user) {
      const body = { success: true, data: publicHomepage };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.storefrontFeed, etag });
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    successResponse(res, publicHomepage);
  } catch (error) {
    next(error);
  }
}

export async function listHomepages(req: Request, res: Response, next: NextFunction) {
  try {
    const includeArchived = req.query.archived === 'true';
    const homepages = await storefrontService.listHomepages(includeArchived);
    successResponse(res, homepages);
  } catch (error) {
    next(error);
  }
}

export async function getStorefrontFeed(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
    const template = typeof req.query.template === 'string' ? req.query.template : undefined;
    if (limit !== undefined && (!Number.isFinite(limit) || limit < 1)) {
      throw createError(400, 'INVALID_INPUT', 'limit must be a positive number');
    }
    // Session 10 — resolve customer location for geo-filtering (best-effort).
    let customerLocation: { countryId?: number | null; stateId?: number | null; cityId?: number | null } | undefined;
    const explicitCountry = req.query.countryId ? Number(req.query.countryId) : undefined;
    if (explicitCountry && Number.isFinite(explicitCountry)) {
      customerLocation = { countryId: explicitCountry, stateId: req.query.stateId ? Number(req.query.stateId) : undefined, cityId: req.query.cityId ? Number(req.query.cityId) : undefined };
    } else {
      try {
        const { detectCountry } = await import('../services/geoIp.service.js');
        const geo = await detectCountry(req.ip, req.headers as never);
        if (geo.countryId) customerLocation = { countryId: geo.countryId };
      } catch { /* best-effort */ }
    }
    const { items, shuffled } = await storefrontService.getStorefrontFeed({ limit, categoryId, template, department: queryDepartment(req), customerLocation });
    const enriched = await enrichProductReactions(items, req.user?.userId ?? null);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) {
      markPerVisitor(res);
      return successResponse(res, localized.items, 200, { shuffled, geoFiltered: Boolean(customerLocation) });
    }
    // Geo-filtered and per-user enriched feeds must stay private, but static
    // anonymous feeds (no location, no auth) can be edge-cached. Conditional
    // policy keeps personalization correct while still accelerating the common
    // home feed seen by anonymous visitors.
    if (!req.user && !customerLocation) {
      const body = { success: true, data: localized.items, meta: { shuffled, geoFiltered: false } };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.storefrontFeed, etag });
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    successResponse(res, localized.items, 200, { shuffled, geoFiltered: Boolean(customerLocation) });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /storefront/top-selling — real-sales best sellers for the homepage
 * "Top selling products" section and the /products/top-selling Show-all page.
 * Ranked by units sold across paid/fulfilled orders (see service doc).
 */
export async function getTopSellingProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = req.query.limit !== undefined && req.query.limit !== '' ? Number(req.query.limit) : undefined;
    const offset = req.query.offset !== undefined && req.query.offset !== '' ? Number(req.query.offset) : undefined;
    if (limit !== undefined && (!Number.isFinite(limit) || limit < 1)) {
      throw createError(400, 'INVALID_INPUT', 'limit must be a positive number');
    }
    if (offset !== undefined && (!Number.isFinite(offset) || offset < 0)) {
      throw createError(400, 'INVALID_INPUT', 'offset must be a non-negative number');
    }
    const { items, total } = await storefrontService.getTopSellingProducts({ limit, offset, department: queryDepartment(req) });
    const enriched = await enrichProductReactions(items, req.user?.userId ?? null);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) {
      markPerVisitor(res);
      return successResponse(res, localized.items, 200, { total });
    }
    if (!req.user) {
      const body = { success: true, data: localized.items, meta: { total } };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.productList, etag });
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    successResponse(res, localized.items, 200, { total });
  } catch (error) {
    next(error);
  }
}

export async function getRecommendations(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.id);
    if (!Number.isFinite(productId) || productId < 1) {
      throw createError(400, 'INVALID_INPUT', 'Invalid product ID');
    }
    const limit = req.query.limit ? Number(req.query.limit) : 6;
    const items = await storefrontService.getRecommendations(productId, limit, { department: queryDepartment(req) });
    const enriched = await enrichProductReactions(items, req.user?.userId ?? null);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) {
      markPerVisitor(res);
      return successResponse(res, localized.items);
    }
    if (!req.user) {
      const body = { success: true, data: localized.items };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.productList, etag });
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    successResponse(res, localized.items);
  } catch (error) {
    next(error);
  }
}

// Admin-only template switching
export async function activateHomepage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const homepageId = Number(req.params.id);
    if (!Number.isFinite(homepageId) || homepageId < 1) {
      throw createError(400, 'INVALID_INPUT', 'Invalid homepage ID');
    }
    const actingUserId = req.user.userId;
    const actingRole = req.user.roleName;
    const homepage = await storefrontService.activateHomepage(homepageId, actingUserId);

    // Audit trail (unified audit_logs table, per Section 16).
    // FORCE-RLS phase 5a: the write runs inside the request's tenant-scoped
    // transaction (ambient ALS context) — WITH CHECK passes after FORCE.
    await withTenantContext(getServiceContext('controller.storefront'), async (dbtx) => {
      const prisma = dbtx;
      await prisma.auditLog.create({
        data: withTenantId({
          user_id: actingUserId,
          role: actingRole,
          action_type: 'activate_homepage',
          entity_type: 'homepage',
          entity_id: homepageId,
          metadata: { template: (homepage as { template?: string }).template, name: (homepage as { name?: string }).name },
          ip_address: req.ip,
        }),
      });
    });

    successResponse(res, homepage);
  } catch (error) {
    next(error);
  }
}

export async function updateHomepageConfig(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const homepageId = Number(req.params.id);
    if (!Number.isFinite(homepageId) || homepageId < 1) throw createError(400, 'INVALID_INPUT', 'Invalid homepage ID');
    const config = z.record(z.string(), z.unknown()).parse(req.body?.config ?? req.body);
    const actingUserId2 = req.user.userId;
    const actingRole2 = req.user.roleName;
    const updated = await storefrontService.updateHomepageConfig(homepageId, config);
    // FORCE-RLS phase 5a: audit write under the request's tenant GUC.
    await withTenantContext(getServiceContext('controller.storefront'), async (dbtx) => {
      const prisma = dbtx;
      await prisma.auditLog.create({
        data: withTenantId({
          user_id: actingUserId2,
          role: actingRole2,
          action_type: 'update_homepage_config',
          entity_type: 'homepage',
          entity_id: homepageId,
          metadata: { template: updated.template, keys: Object.keys(config) },
          ip_address: req.ip,
        }),
      });
    });
    successResponse(res, updated);
  } catch (error) { next(error); }
}

// Session 5 — advanced recommendation endpoints

export async function getFrequentlyBought(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.id);
    if (!Number.isFinite(productId) || productId < 1) throw createError(400, 'INVALID_INPUT', 'Invalid product ID');
    const items = await storefrontService.getFrequentlyBoughtTogether(productId, req.query.limit ? Number(req.query.limit) : 4, { department: queryDepartment(req) });
    const enriched = await enrichProductReactions(items, req.user?.userId ?? null);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) {
      markPerVisitor(res);
      return successResponse(res, localized.items);
    }
    if (!req.user) {
      const body = { success: true, data: localized.items };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.productList, etag });
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    successResponse(res, localized.items);
  } catch (error) {
    next(error);
  }
}

export async function getAlsoViewed(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.id);
    if (!Number.isFinite(productId) || productId < 1) throw createError(400, 'INVALID_INPUT', 'Invalid product ID');
    const items = await storefrontService.getCustomersAlsoViewed(productId, req.query.limit ? Number(req.query.limit) : 6, { department: queryDepartment(req) });
    const enriched = await enrichProductReactions(items, req.user?.userId ?? null);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) {
      markPerVisitor(res);
      return successResponse(res, localized.items);
    }
    if (!req.user) {
      const body = { success: true, data: localized.items };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.productList, etag });
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    successResponse(res, localized.items);
  } catch (error) {
    next(error);
  }
}

export async function getPersonalized(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const items = await storefrontService.getPersonalizedRecommendations(req.user.userId, req.query.limit ? Number(req.query.limit) : 8, { department: queryDepartment(req) });
    const enriched = await enrichProductReactions(items, req.user.userId);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) markPerVisitor(res);
    else res.setHeader('Cache-Control', 'private, no-store');
    successResponse(res, localized.items);
  } catch (error) {
    next(error);
  }
}

export async function recordView(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.id);
    if (!Number.isFinite(productId) || productId < 1) throw createError(400, 'INVALID_INPUT', 'Invalid product ID');
    const sessionId = typeof req.body?.sessionId === 'string'
      ? req.body.sessionId.slice(0, 128)
      : typeof req.query.sessionId === 'string' ? req.query.sessionId.slice(0, 128) : null;
    await storefrontService.recordProductView(productId, req.user?.userId ?? null, sessionId);
    successResponse(res, { recorded: true });
  } catch (error) {
    next(error);
  }
}

const feedbackSchema = z.object({
  productId: z.number().int().positive(),
  source: z.enum(['related', 'frequently_bought', 'also_viewed', 'personalized']),
  helpful: z.boolean(),
});

export async function recordFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = feedbackSchema.parse(req.body);
    const fb = await storefrontService.recordRecommendationFeedback(req.user.userId, data.productId, data.source, data.helpful);
    successResponse(res, fb);
  } catch (error) {
    next(error);
  }
}

// Session 6 — recently viewed (customer)
export async function getRecentlyViewed(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const items = await storefrontService.getRecentlyViewed(req.user.userId, req.query.limit ? Number(req.query.limit) : 10, { department: queryDepartment(req) });
    const enriched = await enrichProductReactions(items, req.user.userId);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) markPerVisitor(res);
    else res.setHeader('Cache-Control', 'private, no-store');
    successResponse(res, localized.items);
  } catch (error) {
    next(error);
  }
}
