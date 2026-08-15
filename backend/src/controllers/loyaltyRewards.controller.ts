import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as loyalty from '../services/loyalty.service.js';
import * as rewards from '../services/loyaltyRewards.service.js';
import { successResponse } from '../utils/response.js';

// ---- Existing loyalty endpoints (points balance, history, redeem) ----

export async function getAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    successResponse(res, await loyalty.getAccount(userId));
  } catch (e) { next(e); }
}

export async function listTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    successResponse(res, await loyalty.listTransactions(userId, limit));
  } catch (e) { next(e); }
}

export async function redeemPoints(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const { points } = z.object({ points: z.number().int().positive() }).parse(req.body);
    successResponse(res, await loyalty.redeem(userId, points));
  } catch (e) { next(e); }
}

// ---- Customer dashboard ----

export async function getCustomerDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    successResponse(res, await rewards.getCustomerDashboard(userId));
  } catch (e) { next(e); }
}

// ---- Rewards catalog ----

export async function listRewards(req: Request, res: Response, next: NextFunction) {
  try {
    const activeOnly = req.query.active === 'true';
    successResponse(res, await rewards.listRewards(activeOnly));
  } catch (e) { next(e); }
}

export async function createReward(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string().min(1).max(200),
      description: z.string().optional(),
      rewardType: z.enum(['DISCOUNT', 'CASHBACK', 'FREE_SHIPPING', 'FREE_GIFT', 'VOUCHER', 'POINTS_BONUS']).optional(),
      pointsCost: z.number().int().positive(),
      value: z.number().positive(),
      currency: z.string().length(3).optional(),
      stock: z.number().int().positive().optional(),
      minTier: z.enum(['BRONZE', 'SILVER', 'GOLD', 'PLATINUM']).optional(),
      validDays: z.number().int().positive().optional(),
    });
    successResponse(res, await rewards.createReward(schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function updateReward(req: Request, res: Response, next: NextFunction) {
  try {
    const rewardId = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      rewardType: z.string().optional(),
      pointsCost: z.number().int().positive().optional(),
      value: z.number().positive().optional(),
      stock: z.number().int().optional(),
      minTier: z.string().optional(),
      validDays: z.number().int().optional(),
      isActive: z.boolean().optional(),
    });
    successResponse(res, await rewards.updateReward(rewardId, schema.parse(req.body)));
  } catch (e) { next(e); }
}

// ---- Redeem a reward (customer) ----

export async function redeemReward(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const { rewardId } = z.object({ rewardId: z.number().int() }).parse(req.body);
    successResponse(res, await rewards.redeemReward(userId, rewardId));
  } catch (e) { next(e); }
}

// ---- User rewards ----

export async function listMyRewards(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    successResponse(res, await rewards.listUserRewards(userId));
  } catch (e) { next(e); }
}

export async function useReward(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const redemptionId = z.number().parse(Number(req.params.id));
    const orderId = typeof req.body.orderId === 'number' ? req.body.orderId : undefined;
    successResponse(res, await rewards.useReward(redemptionId, userId, orderId));
  } catch (e) { next(e); }
}

// ---- Expiration rules (admin) ----

export async function createExpirationRule(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      daysUntilExpiry: z.number().int().positive(),
      gracePeriodDays: z.number().int().min(0).optional(),
      appliesToTier: z.string().optional(),
    });
    const data = schema.parse(req.body);
    const { PrismaClient } = await import('@prisma/client');
    const { prismaClientOptions } = await import('../config/prismaAdapter.js');
    const p = new (PrismaClient as any)(prismaClientOptions());
    successResponse(res, await p.loyaltyExpirationRule.create({ data }), 201);
  } catch (e) { next(e); }
}

export async function runExpiration(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await rewards.expirePoints());
  } catch (e) { next(e); }
}

// ---- Analytics ----

export async function getAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const period = typeof req.query.period === 'string' ? req.query.period : undefined;
    successResponse(res, await rewards.getLoyaltyAnalytics(period));
  } catch (e) { next(e); }
}

export async function getVendorAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    successResponse(res, await rewards.getVendorAnalytics(vendorId));
  } catch (e) { next(e); }
}