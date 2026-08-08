import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/installment.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({
  productId: z.number(),
  orderId: z.number().optional(),
  totalAmount: z.number(),
  depositAmount: z.number().optional(),
  installments: z.number().int().min(1).optional(),
  intervalDays: z.number().int().optional(),
});

export async function createPlan(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const data = createSchema.parse({ ...req.body, productId: Number(req.params.productId) });
    successResponse(res, await svc.createInstallmentPlan({ ...data, customerId: req.user.userId }), 201);
  } catch (e) { next(e); }
}

export async function listPlans(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.listCustomerPlans(req.user.userId));
  } catch (e) { next(e); }
}

export async function pay(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.payInstallment(Number(req.params.scheduleId), req.user.userId));
  } catch (e) { next(e); }
}

export async function payoff(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.earlyPayoff(Number(req.params.planId), req.user.userId));
  } catch (e) { next(e); }
}
