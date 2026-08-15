import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/vendorIntelligence.service.js';
import { successResponse } from '../utils/response.js';

function getDays(req: Request): number | undefined {
  const d = typeof req.query.days === 'string' ? Number(req.query.days) : undefined;
  return d && d > 0 && d <= 365 ? d : undefined;
}

export async function getCustomerInsights(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    successResponse(res, await svc.customerInsights(vendorId, { days: getDays(req) }));
  } catch (e) { next(e); }
}

export async function getInventoryInsights(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    successResponse(res, await svc.inventoryInsights(vendorId));
  } catch (e) { next(e); }
}

export async function getPromotionPerformance(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    successResponse(res, await svc.promotionPerformance(vendorId, { days: getDays(req) }));
  } catch (e) { next(e); }
}

export async function getRefundReviewInsights(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    successResponse(res, await svc.refundAndReviewInsights(vendorId, { days: getDays(req) }));
  } catch (e) { next(e); }
}

export async function getAiRecommendations(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    successResponse(res, await svc.aiRecommendations(vendorId));
  } catch (e) { next(e); }
}

export async function getIntelligenceSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    successResponse(res, await svc.getVendorIntelligenceSummary(vendorId));
  } catch (e) { next(e); }
}

// ---- Admin: view any vendor's intelligence (platform oversight) ----

export async function adminGetVendorIntelligence(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = z.number().parse(Number(req.params.vendorId));
    successResponse(res, await svc.getVendorIntelligenceSummary(vendorId));
  } catch (e) { next(e); }
}