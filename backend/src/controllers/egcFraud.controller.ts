import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/egcFraud.service.js';
import { successResponse } from '../utils/response.js';

// ---- Balance Inquiry ----

export async function checkBalance(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const orderRef = z.string().parse(req.params.orderRef);
    successResponse(res, await svc.checkBalance(orderRef, userId));
  } catch (e) { next(e); }
}

// ---- Redemption Status ----

export async function getRedemptionStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const orderRef = z.string().parse(req.params.orderRef);
    successResponse(res, await svc.getRedemptionStatus(orderRef, userId));
  } catch (e) { next(e); }
}

// ---- Fraud Check ----

export async function runFraudCheck(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      orderId: z.number().int(),
      customerId: z.number().int(),
      amount: z.number().positive(),
      providerId: z.number().int(),
      ipAddress: z.string().optional(),
      deviceFingerprint: z.string().optional(),
    });
    successResponse(res, await svc.performFraudCheck(schema.parse(req.body)));
  } catch (e) { next(e); }
}

// ---- Reconciliation ----

export async function reconcileOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const orderRef = z.string().parse(req.params.orderRef);
    successResponse(res, await svc.reconcileWithProvider(orderRef));
  } catch (e) { next(e); }
}

export async function listReconciliation(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    successResponse(res, await svc.adminListReconciliation({ status, limit }));
  } catch (e) { next(e); }
}

// ---- Fraud Monitoring ----

export async function getFraudMonitoringSummary(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.egcFraudMonitoringSummary());
  } catch (e) { next(e); }
}