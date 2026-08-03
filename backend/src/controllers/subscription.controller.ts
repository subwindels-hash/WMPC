import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as subscriptionService from '../services/subscription.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const subscribeSchema = z.object({
  planId: z.number().int(),
  paymentMethod: z.string().optional(),
});

const createPlanSchema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2),
  description: z.string().optional(),
  price: z.number().positive(),
  billingCycle: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL']),
  features: z.array(z.string()).optional(),
  trialDays: z.number().int().min(0).optional(),
});

export async function listPlans(_req: Request, res: Response, next: NextFunction) {
  try {
    const plans = await subscriptionService.listPlans();
    successResponse(res, plans);
  } catch (error) {
    next(error);
  }
}

export async function createPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const data = createPlanSchema.parse(req.body);
    const plan = await subscriptionService.createPlan(data);
    successResponse(res, plan, 201);
  } catch (error) {
    next(error);
  }
}

export async function updatePlan(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      price: z.number().positive().optional(),
      isActive: z.boolean().optional(),
      features: z.array(z.string()).optional(),
    }).parse(req.body);
    const plan = await subscriptionService.updatePlan(Number(req.params.id), data);
    successResponse(res, plan);
  } catch (error) {
    next(error);
  }
}

export async function subscribe(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = subscribeSchema.parse(req.body);
    const subscription = await subscriptionService.subscribe(req.user.userId, data.planId, { paymentMethod: data.paymentMethod });
    successResponse(res, subscription, 201);
  } catch (error) {
    next(error);
  }
}

export async function getMySubscription(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const subscription = await subscriptionService.getMySubscription(req.user.userId);
    successResponse(res, subscription);
  } catch (error) {
    next(error);
  }
}

export async function cancelSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ atPeriodEnd: z.boolean().optional() }).parse(req.body ?? {});
    const subscription = await subscriptionService.cancelSubscription(req.user.userId, { atPeriodEnd: data.atPeriodEnd });
    successResponse(res, subscription);
  } catch (error) {
    next(error);
  }
}

export async function pauseSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const subscription = await subscriptionService.pauseSubscription(req.user.userId);
    successResponse(res, subscription);
  } catch (error) {
    next(error);
  }
}

export async function resumeSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const subscription = await subscriptionService.resumeSubscription(req.user.userId);
    successResponse(res, subscription);
  } catch (error) {
    next(error);
  }
}

export async function upgradeDowngrade(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ planId: z.number().int() }).parse(req.body);
    const subscription = await subscriptionService.upgradeDowngrade(req.user.userId, data.planId);
    successResponse(res, subscription);
  } catch (error) {
    next(error);
  }
}

export async function myInvoices(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await subscriptionService.listMyInvoices(req.user.userId, req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function adminListSubscriptions(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await subscriptionService.adminListSubscriptions(req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}
