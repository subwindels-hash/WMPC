import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/recurringCommerce.service.js';
import { successResponse } from '../utils/response.js';

// ---- Dunning & Failed Payment Recovery ----

export async function getDunningStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const subscriptionId = z.number().parse(Number(req.params.subscriptionId));
    successResponse(res, await svc.getDunningStatus(subscriptionId));
  } catch (e) { next(e); }
}

export async function runDunning(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.processDunning());
  } catch (e) { next(e); }
}

// ---- Expired Payment Methods ----

export async function detectExpiredMethods(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.detectExpiredPaymentMethods());
  } catch (e) { next(e); }
}

// ---- Subscription Refunds ----

export async function refundSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const subscriptionId = z.number().parse(Number(req.params.id));
    const schema = z.object({
      amount: z.number().positive().optional(),
      reason: z.string().min(1),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.refundSubscription(subscriptionId, {
      ...data,
      processedBy: req.user!.userId,
    }));
  } catch (e) { next(e); }
}

// ---- Analytics ----

export async function getAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const period = typeof req.query.period === 'string' ? req.query.period : undefined;
    successResponse(res, await svc.getSubscriptionAnalytics(period));
  } catch (e) { next(e); }
}

// ---- Customer Dashboard ----

export async function getMySubscriptionDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    successResponse(res, await svc.getCustomerSubscriptionDashboard(userId));
  } catch (e) { next(e); }
}

// ---- Vendor Analytics ----

export async function getVendorAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.user!.userId;
    successResponse(res, await svc.getVendorSubscriptionAnalytics(vendorId));
  } catch (e) { next(e); }
}

// ---- Admin: List All Subscriptions ----

export async function adminListSubscriptions(req: Request, res: Response, next: NextFunction) {
  try {
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.adminListAllSubscriptions({ page, limit, status }));
  } catch (e) { next(e); }
}