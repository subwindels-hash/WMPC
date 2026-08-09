import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as monetizationService from '../services/monetization.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// Public
export async function listBanners(req: Request, res: Response, next: NextFunction) {
  try {
    const placement = typeof req.query.placement === 'string' ? req.query.placement : undefined;
    const banners = await monetizationService.listBanners({ activeOnly: true, placement });
    successResponse(res, banners);
  } catch (e) { next(e); }
}

export async function listFeatured(req: Request, res: Response, next: NextFunction) {
  try {
    const featured = await monetizationService.listFeatured({ activeOnly: true });
    successResponse(res, featured);
  } catch (e) { next(e); }
}

// Vendor: feature a product (Deep Batch 2: server-priced wallet purchase)
const createFeaturedSchema = z.object({
  productId: z.number().int().positive(),
  slot: z.string().max(40).optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime(),
  // Tolerated for backward compatibility but IGNORED — the server prices the
  // window from platform settings and charges the vendor wallet (S4 doctrine).
  paidAmount: z.number().min(0).optional(),
});

export async function createFeatured(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createFeaturedSchema.parse(req.body);
    const result = await monetizationService.createFeaturedPlacement(req.user.userId, {
      productId: data.productId,
      slot: data.slot,
      startAt: data.startAt ? new Date(data.startAt) : undefined,
      endAt: new Date(data.endAt),
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

// Vendor: price quote for a window (server-priced, no side effects)
const quoteFeaturedSchema = z.object({
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime(),
});

export async function quoteFeatured(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = quoteFeaturedSchema.parse(req.body);
    const quote = await monetizationService.quoteFeaturedPlacement({
      startAt: data.startAt ? new Date(data.startAt) : undefined,
      endAt: new Date(data.endAt),
    });
    successResponse(res, quote);
  } catch (e) { next(e); }
}

// Admin: banner management
const createBannerSchema = z.object({
  title: z.string().min(1).max(120),
  imageUrl: z.string().min(1),
  targetUrl: z.string().min(1),
  placement: z.string().max(40).optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime(),
  vendorId: z.number().int().positive().optional(),
});

export async function adminListBanners(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await monetizationService.listBanners({}));
  } catch (e) { next(e); }
}

export async function createBanner(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createBannerSchema.parse(req.body);
    const banner = await monetizationService.createBanner(req.user.userId, {
      ...data,
      startAt: data.startAt ? new Date(data.startAt) : undefined,
      endAt: new Date(data.endAt),
    });
    successResponse(res, banner, 201);
  } catch (e) { next(e); }
}

export async function deleteBanner(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    // Deep Batch 2 (Session 6): reversible deactivation instead of a hard
    // delete, with an admin audit row (Step 61: reversible where applicable).
    const banner = await monetizationService.deactivateBanner(Number(req.params.id), req.user.userId);
    successResponse(res, banner);
  } catch (e) { next(e); }
}
