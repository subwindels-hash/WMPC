import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as brandSvc from '../services/productBrand.service.js';
import * as tagSvc from '../services/productTag.service.js';
import * as inventorySvc from '../services/productInventory.service.js';
import * as mediaSvc from '../services/productMedia.service.js';
import * as seoSvc from '../services/productSeo.service.js';
import * as pricingSvc from '../services/productPricing.service.js';
import * as approvalSvc from '../services/productApproval.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ---- Brands ----
const brandSchema = z.object({ name: z.string().min(1), description: z.string().optional(), logoUrl: z.string().url().optional(), isActive: z.boolean().optional() });

export async function createBrand(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await brandSvc.createBrand(brandSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function listBrands(req: Request, res: Response, next: NextFunction) {
  try {
    const { page, limit, search, isActive } = req.query as any;
    successResponse(res, await brandSvc.listBrands({ page: Number(page), limit: Number(limit), search, isActive: isActive !== undefined ? isActive === 'true' : undefined }));
  } catch (e) { next(e); }
}
export async function getBrand(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await brandSvc.getBrand(Number(req.params.id))); } catch (e) { next(e); }
}
export async function updateBrand(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await brandSvc.updateBrand(Number(req.params.id), brandSchema.partial().parse(req.body))); } catch (e) { next(e); }
}
export async function deleteBrand(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await brandSvc.deleteBrand(Number(req.params.id))); } catch (e) { next(e); }
}

// ---- Tags ----
export async function createTag(req: Request, res: Response, next: NextFunction) {
  try {
    const { name } = z.object({ name: z.string().min(1) }).parse(req.body);
    successResponse(res, await tagSvc.createTag(name), 201);
  } catch (e) { next(e); }
}
export async function listTags(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await tagSvc.listTags(req.query.search as string)); } catch (e) { next(e); }
}
export async function trendingTags(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await tagSvc.trendingTags(Number(req.query.limit) || 20)); } catch (e) { next(e); }
}

// ---- Inventory ----
export async function getInventory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await inventorySvc.getOrCreateInventory(Number(req.params.productId), req.user.userId));
  } catch (e) { next(e); }
}
const invSchema = z.object({ type: z.string(), quantity: z.number().int(), note: z.string().optional(), reference: z.string().optional() });
export async function adjustInventory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await inventorySvc.adjustInventory(Number(req.params.productId), req.user.userId, invSchema.parse(req.body)));
  } catch (e) { next(e); }
}

// ---- Media ----
const mediaSchema = z.object({ url: z.string().url(), type: z.string().optional(), alt: z.string().optional(), isPrimary: z.boolean().optional() });
export async function addMedia(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await mediaSvc.addMedia(req.user.userId, Number(req.params.productId), mediaSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}
export async function listMedia(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await mediaSvc.listMedia(Number(req.params.productId))); } catch (e) { next(e); }
}

// ---- SEO ----
export async function getSeo(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await seoSvc.getOrCreateSeo(Number(req.params.productId), req.user.userId));
  } catch (e) { next(e); }
}
const seoUpdateSchema = z.object({ seoTitle: z.string().optional(), seoDescription: z.string().optional(), metaKeywords: z.array(z.string()).optional(), canonicalUrl: z.string().optional(), ogImage: z.string().optional() });
export async function updateSeo(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await seoSvc.updateSeo(req.user.userId, Number(req.params.productId), seoUpdateSchema.parse(req.body)));
  } catch (e) { next(e); }
}

// ---- Pricing ----
const pricingRuleSchema = z.object({ ruleType: z.string(), minQty: z.number().int().optional(), maxQty: z.number().int().optional(), price: z.number(), currency: z.string().optional(), validFrom: z.string().optional(), validUntil: z.string().optional() });
export async function createPricingRule(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await pricingSvc.createPricingRule(req.user.userId, Number(req.params.productId), pricingRuleSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}
export async function listPricingRules(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await pricingSvc.listPricingRules(Number(req.params.productId))); } catch (e) { next(e); }
}
export async function finalPrice(req: Request, res: Response, next: NextFunction) {
  try {
    const { quantity, tier, country } = req.query as any;
    successResponse(res, { finalPrice: await pricingSvc.computeFinalPrice(Number(req.params.productId), Number(quantity) || 1, tier, country) });
  } catch (e) { next(e); }
}

// ---- Approval ----
export async function transitionStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { toStatus, note } = z.object({ toStatus: z.string(), note: z.string().optional() }).parse(req.body);
    successResponse(res, await approvalSvc.transitionProductStatus(req.user.userId, Number(req.params.productId), toStatus, req.user.userId, note));
  } catch (e) { next(e); }
}
export async function adminApprove(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { approve, note } = z.object({ approve: z.boolean(), note: z.string().optional() }).parse(req.body);
    successResponse(res, await approvalSvc.adminApprove(Number(req.params.productId), req.user.userId, approve, note));
  } catch (e) { next(e); }
}
export async function statusHistory(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await approvalSvc.statusHistory(Number(req.params.productId))); } catch (e) { next(e); }
}
export async function pendingReview(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await approvalSvc.pendingReviewList()); } catch (e) { next(e); }
}

// ---- Collections ----
export async function createCollection(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, description, isFeatured } = z.object({ name: z.string().min(1), description: z.string().optional(), isFeatured: z.boolean().optional() }).parse(req.body);
    successResponse(res, await tagSvc.createCollection({ name, description, isFeatured }), 201);
  } catch (e) { next(e); }
}
export async function listCollections(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await tagSvc.listCollections()); } catch (e) { next(e); }
}
