import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/adminProduct.service.js';
import { getPostingLimits, getCategoryAttributes } from '../services/vendorProduct.service.js';
import { getVendorProductDetail } from '../services/vendorProduct.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function adminId(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}
const idParam = (req: Request, name = 'id') => z.coerce.number().int().positive().parse(req.params[name]);

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z.object({
      page: z.coerce.number().int().optional(), limit: z.coerce.number().int().optional(),
      search: z.string().max(200).optional(), status: z.string().max(30).optional(),
      vendorId: z.coerce.number().int().positive().optional(), categoryId: z.coerce.number().int().positive().optional(),
      productType: z.string().max(30).optional(),
    }).parse(req.query);
    const result = await svc.listAdminProducts(q);
    successResponse(res, result.items, 200, { pagination: result.meta });
  } catch (e) { next(e); }
}
export async function stats(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.moderationStats()); } catch (e) { next(e); }
}
export async function detail(req: Request, res: Response, next: NextFunction) {
  try {
    // Admin review reads the same aggregate the vendor editor uses. That
    // service enforces ownership against the *product's* vendor, so resolve
    // the owning vendor first in the platform context (route RBAC gates this).
    const id = idParam(req);
    const { withFreshTenantContext } = await import('../config/database.js');
    const { catalogPlatformContext } = await import('../services/storefront.service.js');
    const vendorIdValue = await withFreshTenantContext(catalogPlatformContext(), async (tx) => {
      const p = await tx.product.findUnique({ where: { id }, select: { vendor_id: true } });
      return p?.vendor_id ?? null;
    });
    if (!vendorIdValue) throw createError(404, 'NOT_FOUND', 'Product not found');
    successResponse(res, await getVendorProductDetail(vendorIdValue, id));
  } catch (e) { next(e); }
}
const moderateSchema = z.object({
  action: z.enum(['approve', 'publish', 'reject', 'request_corrections', 'suspend', 'restore', 'feature', 'unfeature', 'remove']),
  note: z.string().max(1000).optional(),
});
export async function moderate(req: Request, res: Response, next: NextFunction) {
  try {
    const body = moderateSchema.parse(req.body);
    successResponse(res, await svc.moderateProduct(adminId(req), idParam(req), body.action, body.note));
  } catch (e) { next(e); }
}
export async function vendorHistory(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.vendorListingHistory(adminId(req), idParam(req, 'vendorId'))); } catch (e) { next(e); }
}

const attrSchema = z.object({
  id: z.number().int().positive().optional(), categoryId: z.number().int().positive(),
  name: z.string().min(1).max(80), fieldType: z.enum(['text', 'number', 'select', 'boolean', 'textarea']).optional(),
  unit: z.string().max(30).optional(), options: z.array(z.string().max(120)).max(100).optional(),
  isRequired: z.boolean().optional(), isSearchable: z.boolean().optional(), isFilterable: z.boolean().optional(),
  sortOrder: z.number().int().optional(), helpText: z.string().max(300).optional(),
});
export async function upsertAttribute(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.upsertCategoryAttribute(adminId(req), attrSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function listAttributes(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await getCategoryAttributes(idParam(req, 'categoryId'))); } catch (e) { next(e); }
}
export async function deleteAttribute(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.deleteCategoryAttribute(adminId(req), idParam(req))); } catch (e) { next(e); }
}

export async function getLimits(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await getPostingLimits()); } catch (e) { next(e); }
}
const limitsSchema = z.object({
  maxImages: z.number().int().min(1).max(60).optional(), maxVideos: z.number().int().min(0).max(20).optional(),
  maxDocuments: z.number().int().min(0).max(30).optional(),
  maxImageMb: z.number().min(1).max(50).optional(), maxVideoMb: z.number().min(1).max(200).optional(),
  maxDocumentMb: z.number().min(1).max(100).optional(),
  maxProductsPerVendor: z.number().int().min(1).nullable().optional(),
  requireApproval: z.boolean().optional(),
  allowedProductTypes: z.array(z.string().max(30)).nullable().optional(),
});
export async function updateLimits(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.updatePostingLimits(adminId(req), limitsSchema.parse(req.body))); } catch (e) { next(e); }
}

export async function listPromotions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAdminPromotionRequests(req.query.status as string | undefined)); } catch (e) { next(e); }
}
export async function decidePromotion(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ approve: z.boolean(), note: z.string().max(1000).optional() }).parse(req.body);
    successResponse(res, await svc.decidePromotionRequest(adminId(req), idParam(req, 'requestId'), body.approve, body.note));
  } catch (e) { next(e); }
}

export async function replaceDemoVendor(req: Request, res: Response, next: NextFunction) {
  try {
    const { z } = await import('zod');
    const input = z.object({ vendorId: z.number().int().positive(), note: z.string().trim().min(5).max(2000) }).strict().parse(req.body);
    const { replaceDemoVendor } = await import('../services/adminProduct.service.js');
    const result = await replaceDemoVendor(req.user!.userId, Number(req.params.id), input.vendorId, input.note);
    const { successResponse } = await import('../utils/response.js');
    successResponse(res, result);
  } catch (error) { next(error); }
}

/** Super Admin edits use the same validated wizard and owning-vendor tenant scope. */
export async function saveProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const id = idParam(req);
    const { wizardSchema } = await import('./vendorProduct.controller.js');
    const input = wizardSchema.parse({ ...req.body, productId: id });
    const { withFreshTenantContext } = await import('../config/database.js');
    const { catalogPlatformContext } = await import('../services/storefront.service.js');
    const { saveVendorProduct } = await import('../services/vendorProduct.service.js');
    const vendorIdValue = await withFreshTenantContext(catalogPlatformContext(), async (tx) => (await tx.product.findUnique({ where: { id }, select: { vendor_id: true } }))?.vendor_id);
    if (!vendorIdValue) throw createError(404, 'NOT_FOUND', 'Product not found');
    successResponse(res, await saveVendorProduct(vendorIdValue, input as never));
  } catch (e) { next(e); }
}
