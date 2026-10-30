import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/unifiedProduct.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function getProduct(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getWithType(Number(req.params.id))); } catch (e) { next(e); }
}

const typeSchema = z.object({ type: z.string() });
export async function setType(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { type } = typeSchema.parse(req.body);
    successResponse(res, await svc.setProductType(req.user.userId, Number(req.params.id), type));
  } catch (e) { next(e); }
}

const variationSchema = z.object({ sku: z.string().optional(), name: z.string().min(1), attributes: z.record(z.string(), z.unknown()), priceAdjustment: z.number().optional(), stock: z.number().int().optional(), weightGrams: z.number().int().optional() });
export async function createVariation(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.createVariation(req.user.userId, Number(req.params.id), variationSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

const attrSchema = z.object({ name: z.string().min(1), value: z.string().min(1), isFilterable: z.boolean().optional() });
export async function createAttribute(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.createAttribute(req.user.userId, Number(req.params.id), attrSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

// Type-specific extension endpoints
const extSchema = z.record(z.string(), z.unknown());
export async function createServiceExt(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await svc.createServiceExtension(req.user.userId, Number(req.params.id), extSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function createCourseExt(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await svc.createCourseExtension(req.user.userId, Number(req.params.id), extSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function createBookingExt(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await svc.createBookingExtension(req.user.userId, Number(req.params.id), extSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function createMembershipExt(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await svc.createMembershipExtension(req.user.userId, Number(req.params.id), extSchema.parse(req.body) as never), 201); } catch (e) { next(e); }
}
export async function createStreamExt(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await svc.createStreamExtension(req.user.userId, Number(req.params.id), extSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function createCommunityExt(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await svc.createCommunityExtension(req.user.userId, Number(req.params.id), extSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function createAnimalExt(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await svc.createAnimalExtension(req.user.userId, Number(req.params.id), extSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
