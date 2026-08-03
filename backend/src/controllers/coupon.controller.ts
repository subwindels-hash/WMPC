import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as couponService from '../services/coupon.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({
  code: z.string().min(2).max(40),
  type: z.enum(['PERCENT', 'FIXED']),
  value: z.number().positive(),
  minSpend: z.number().min(0).optional(),
  maxDiscount: z.number().min(0).optional(),
  scope: z.enum(['GLOBAL', 'CATEGORY', 'VENDOR']).optional(),
  scopeId: z.number().int().positive().optional(),
  usageLimit: z.number().int().positive().optional(),
  perUserLimit: z.number().int().positive().optional(),
  validUntil: z.string().datetime().optional(),
});

export async function listCoupons(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const admin = req.user.roleName === 'ADMIN' || req.user.roleName === 'SUPER_ADMIN';
    const coupons = await couponService.listCoupons({ vendorId: req.user.userId, admin });
    successResponse(res, coupons);
  } catch (e) { next(e); }
}

export async function createCoupon(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createSchema.parse(req.body);
    // Vendors scope coupons to themselves; admins can scope globally.
    if (req.user.roleName === 'VENDOR') {
      data.scope = 'VENDOR';
      data.scopeId = req.user.userId;
    }
    const coupon = await couponService.createCoupon(req.user.userId, {
      ...data,
      validUntil: data.validUntil ? new Date(data.validUntil) : undefined,
    });
    successResponse(res, coupon, 201);
  } catch (e) { next(e); }
}

const validateSchema = z.object({ code: z.string().min(1), subtotal: z.number().min(0) });

export async function validateCoupon(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = validateSchema.parse(req.body);
    const { coupon, result } = await couponService.validateCouponForUser(data.code, data.subtotal, req.user.userId);
    successResponse(res, { coupon: { code: coupon.code, type: coupon.type, value: coupon.value }, ...result });
  } catch (e) { next(e); }
}
