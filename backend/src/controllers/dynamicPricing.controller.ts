import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as promotionService from '../services/promotion.service.js';
import * as stackingService from '../services/promotionStacking.service.js';
import * as checkoutDiscountService from '../services/checkoutDiscount.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ---- Unified Promotions API ----

export async function listActivePromotions(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await promotionService.listPromotions(true);
    successResponse(res, items);
  } catch (e) { next(e); }
}

export async function getAllPromotions(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await promotionService.listPromotions();
    successResponse(res, items);
  } catch (e) { next(e); }
}

export async function createPromotion(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string().min(1).max(200),
      type: z.enum(['PERCENTAGE', 'FIXED', 'BOGO', 'MIX_MATCH', 'BUNDLE', 'VOLUME', 'TIERED', 'CATEGORY', 'VENDOR', 'FIRST_PURCHASE', 'FREE_SHIPPING', 'FREE_GIFT']).optional(),
      discountType: z.enum(['PERCENTAGE', 'FIXED', 'BOGO', 'FREE_SHIPPING', 'FREE_GIFT']).optional(),
      discountValue: z.number().positive(),
      scope: z.enum(['GLOBAL', 'PRODUCT', 'CATEGORY', 'VENDOR', 'CUSTOMER_GROUP']).optional(),
      scopeId: z.number().int().optional(),
      conditions: z.record(z.unknown()).optional(),
      startsAt: z.string().datetime().optional(),
      endsAt: z.string().datetime().optional(),
      usageLimit: z.number().int().positive().optional(),
    });
    const data = schema.parse(req.body);
    const result = await promotionService.createPromotion({
      ...data,
      createdBy: req.user!.userId,
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function getPromotionAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const result = await promotionService.promotionAnalytics(id);
    successResponse(res, result);
  } catch (e) { next(e); }
}

// ---- Stacking Rules ----

export async function validateStacking(req: Request, res: Response, next: NextFunction) {
  try {
    const { promotionIds } = z.object({
      promotionIds: z.array(z.number().int().positive()).min(1).max(10),
    }).parse(req.body);
    const result = await stackingService.validateStacking(promotionIds);
    successResponse(res, result);
  } catch (e) { next(e); }
}

export async function createStackingRule(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      promotionId: z.number().int(),
      ruleType: z.enum(['ALLOW_STACK', 'BLOCK_STACK', 'BLOCK_WITH']),
      blockWithPromotionId: z.number().int().optional(),
    });
    const data = schema.parse(req.body);
    const result = await stackingService.createStackingRule(data);
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

// ---- Cart Discount Calculator ----

export async function calculateCartDiscounts(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const schema = z.object({
      items: z.array(z.object({
        productId: z.number().int(),
        productName: z.string(),
        quantity: z.number().int().positive(),
        unitPrice: z.number().positive(),
        vendorId: z.number().int(),
        categoryId: z.number().int().optional(),
      })).min(1).max(100),
      couponCode: z.string().optional(),
      promotionIds: z.array(z.number().int()).optional(),
    });
    const data = schema.parse(req.body);
    const result = await checkoutDiscountService.calculateCartDiscounts(
      userId, data.items, data.couponCode, data.promotionIds
    );
    successResponse(res, result);
  } catch (e) { next(e); }
}

// ---- Vendor Promotion Management ----

export async function listVendorPromotions(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    const items = await promotionService.listPromotions();
    const filtered = items.filter((p: any) => p.scope === 'VENDOR' && p.scope_id === vendorId);
    successResponse(res, filtered);
  } catch (e) { next(e); }
}

export async function createVendorPromotion(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    const schema = z.object({
      name: z.string().min(1).max(200),
      discountType: z.enum(['PERCENTAGE', 'FIXED', 'FREE_SHIPPING']),
      discountValue: z.number().positive().max(100),
      conditions: z.record(z.unknown()).optional(),
      startsAt: z.string().datetime().optional(),
      endsAt: z.string().datetime().optional(),
    });
    const data = schema.parse(req.body);
    const result = await promotionService.createPromotion({
      name: data.name,
      type: data.discountType,
      discountType: data.discountType,
      discountValue: data.discountValue,
      scope: 'VENDOR',
      scopeId: vendorId,
      conditions: data.conditions,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      createdBy: vendorId,
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

// ---- Customer Promotion Display ----

export async function getApplicablePromotions(req: Request, res: Response, next: NextFunction) {
  try {
    const { productIds, vendorIds, categoryIds } = z.object({
      productIds: z.array(z.number().int()).optional(),
      vendorIds: z.array(z.number().int()).optional(),
      categoryIds: z.array(z.number().int()).optional(),
    }).parse(req.query);

    const items = await promotionService.listPromotions(true);
    const applicable = items.filter((promo: any) => {
      if (promo.scope === 'GLOBAL') return true;
      if (promo.scope === 'PRODUCT' && productIds?.includes(promo.scope_id)) return true;
      if (promo.scope === 'VENDOR' && vendorIds?.includes(promo.scope_id)) return true;
      if (promo.scope === 'CATEGORY' && categoryIds?.includes(promo.scope_id)) return true;
      return false;
    });

    successResponse(res, applicable);
  } catch (e) { next(e); }
}

// ---- Promotion toggle (admin) ----

export async function togglePromotion(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const { PrismaClient } = await import('@prisma/client');
    const { prismaClientOptions } = await import('../config/prismaAdapter.js');
    const p = new (PrismaClient as any)(prismaClientOptions());
    const updated = await p.promotion.update({
      where: { id },
      data: { is_active: isActive },
    });
    successResponse(res, updated);
  } catch (e) { next(e); }
}