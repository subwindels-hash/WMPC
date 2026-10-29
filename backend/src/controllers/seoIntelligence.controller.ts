import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as seo from '../services/seoIntelligence.service.js';
import * as seoSettings from '../services/seoSettings.service.js';
import { catalogPlatformContext } from '../services/storefront.service.js';
import { withTenantContext } from '../config/database.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function getProductSeo(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await seo.getProductSeo(Number(req.params.productId))); }
  catch (e) { next(e); }
}

// ---- Session 13 Deep Batch 2 — Security Configuration Center + sitemap ----

export async function getSecurityConfig(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await seo.getSecurityConfig()); }
  catch (e) { next(e); }
}

export async function updateSecurityConfig(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { key, value } = z.object({ key: z.string(), value: z.unknown() }).parse(req.body);
    successResponse(res, await seo.updateSecurityConfig(req.user.userId, key, value));
  } catch (e) { next(e); }
}

export async function getSeoSettings(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await seoSettings.getSeoSettings()); } catch (e) { next(e); }
}

export async function updateSeoSetting(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { key, value } = z.object({ key: z.string(), value: z.unknown() }).parse(req.body);
    successResponse(res, await seoSettings.updateSeoSetting(req.user.userId, key, value));
  } catch (e) { next(e); }
}

export async function audit(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await seo.runSeoAudit()); } catch (e) { next(e); }
}

export async function sitemap(req: Request, res: Response, next: NextFunction) {
  try {
    const baseUrl = (req.query.baseUrl as string | undefined) || process.env.FRONTEND_URL || 'https://wmpc.local';
    const products = await withTenantContext(catalogPlatformContext(), (tx) =>
      tx.product.findMany({
        where: { status: 'ACTIVE' },
        select: { id: true, slug: true },
        take: 2000,
      }),
    );
    const urls = seo.buildSitemapUrls(baseUrl, products, ['store', 'blog', 'services', 'forum', 'search']);
    successResponse(res, { count: urls.length, urls: urls.slice(0, 5000) });
  } catch (e) { next(e); }
}
