import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/affiliateGrowth.service.js';
import { successResponse } from '../utils/response.js';

// ---- Registration & Profile ----

export async function registerAffiliate(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const schema = z.object({
      referralCode: z.string().min(3).max(20).optional(),
      payoutPreference: z.string().optional(),
      bankDetails: z.record(z.unknown()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.registerAffiliate(userId, data), 201);
  } catch (e) { next(e); }
}

export async function getMyProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    successResponse(res, await svc.getMyAffiliateProfile(userId));
  } catch (e) { next(e); }
}

export async function getMyDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    successResponse(res, await svc.getAffiliateDashboard(userId));
  } catch (e) { next(e); }
}

// ---- Marketplace Programs ----

export async function createMarketplaceProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string().min(1).max(200),
      description: z.string().optional(),
      commissionRate: z.number().positive().max(100),
      commissionType: z.enum(['PERCENT', 'FIXED', 'TIERED']).optional(),
      minPayout: z.number().positive().optional(),
      validationDays: z.number().int().positive().optional(),
    });
    successResponse(res, await svc.createMarketplaceProgram(schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listMarketplacePrograms(req: Request, res: Response, next: NextFunction) {
  try {
    const activeOnly = req.query.active === 'true';
    successResponse(res, await svc.listMarketplacePrograms(activeOnly));
  } catch (e) { next(e); }
}

// ---- Commission Rules ----

export async function createCommissionRule(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string().min(1).max(200),
      commissionType: z.enum(['PERCENT', 'FIXED', 'TIERED']),
      rate: z.number().positive().max(100),
      minOrderAmount: z.number().positive().optional(),
      maxOrderAmount: z.number().positive().optional(),
      tierMinSales: z.number().int().positive().optional(),
      productId: z.number().int().optional(),
      categoryId: z.number().int().optional(),
      vendorId: z.number().int().optional(),
      priority: z.number().int().optional(),
    });
    successResponse(res, await svc.createCommissionRule(schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listCommissionRules(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.listCommissionRules());
  } catch (e) { next(e); }
}

// ---- Referral lifecycle ----

export async function getReferralLifecycle(req: Request, res: Response, next: NextFunction) {
  try {
    const referralId = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getReferralLifecycle(referralId));
  } catch (e) { next(e); }
}

// ---- Admin ----

export async function adminListAffiliates(req: Request, res: Response, next: NextFunction) {
  try {
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.adminListAffiliates({ page, limit, status }));
  } catch (e) { next(e); }
}

export async function adminApproveAffiliate(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.adminApproveAffiliate(id, req.user!.userId));
  } catch (e) { next(e); }
}

export async function adminRejectAffiliate(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const { reason } = z.object({ reason: z.string().min(1) }).parse(req.body);
    successResponse(res, await svc.adminRejectAffiliate(id, reason));
  } catch (e) { next(e); }
}

export async function processCommissionApprovals(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.processCommissionApprovals());
  } catch (e) { next(e); }
}

// ---- Fraud detection ----

export async function runFraudCheck(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      referralId: z.number().int(),
      affiliateUserId: z.number().int(),
      referredUserId: z.number().int().nullable(),
      ipAddress: z.string().optional(),
      deviceFingerprint: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.detectReferralFraud(data));
  } catch (e) { next(e); }
}