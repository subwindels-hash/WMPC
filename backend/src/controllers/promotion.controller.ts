import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/promotion.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({
  name: z.string().min(1),
  type: z.string().optional(),
  discountType: z.string().optional(),
  discountValue: z.number(),
  scope: z.string().optional(),
  scopeId: z.number().optional(),
  conditions: z.record(z.string(), z.unknown()).optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  usageLimit: z.number().int().optional(),
});

export async function createPromotion(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createPromotion({ ...createSchema.parse(req.body), createdBy: req.user.userId }), 201);
  } catch (e) { next(e); }
}

export async function listPromotions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPromotions(req.query.activeOnly === 'true')); } catch (e) { next(e); }
}

export async function listMyPromotions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.listMyPromotions(req.user.userId));
  } catch (e) { next(e); }
}

export async function validateAndApply(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { baseAmount, quantity } = z.object({ baseAmount: z.number(), quantity: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.validateAndApply(Number(req.params.id), req.user.userId, baseAmount, quantity ?? 1));
  } catch (e) { next(e); }
}
