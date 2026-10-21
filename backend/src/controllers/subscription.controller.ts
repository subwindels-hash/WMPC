import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as subscriptionService from '../services/subscription.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';

const SUBSCRIPTION_STATUSES = ['ACTIVE', 'PAUSED', 'CANCELLED', 'EXPIRED', 'PAST_DUE'] as const;

const subscribeSchema = z.object({
  planId: z.number().int(),
  paymentMethod: z.string().optional(),
});

const createPlanSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens'),
  description: z.string().trim().max(1000).optional(),
  // Zero is a valid price: WMPC Basic is a free plan. `.positive()` made the
  // free tier impossible to recreate from the admin console.
  price: z.number().nonnegative().max(100_000_000),
  billingCycle: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL']),
  features: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
});

const updatePlanSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  price: z.number().nonnegative().max(100_000_000).optional(),
  isActive: z.boolean().optional(),
  features: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
});

const adminListSubscriptionsSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(SUBSCRIPTION_STATUSES).optional(),
  planId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(120).optional(),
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
    await recordAdminAudit(req.user?.userId, 'subscription_plan_create', 'subscription_plan', plan.id, {
      name: plan.name,
      slug: plan.slug,
      price: Number(plan.price),
      billing_cycle: plan.billing_cycle,
    });
    successResponse(res, plan, 201);
  } catch (error) {
    next(error);
  }
}

export async function updatePlan(req: Request, res: Response, next: NextFunction) {
  try {
    const planId = Number(req.params.id);
    if (!Number.isInteger(planId) || planId <= 0) {
      throw createError(400, 'INVALID_PLAN_ID', 'A valid plan id is required');
    }
    const data = updatePlanSchema.parse(req.body);
    const plan = await subscriptionService.updatePlan(planId, data);
    await recordAdminAudit(req.user?.userId, 'subscription_plan_update', 'subscription_plan', plan.id, {
      changed_fields: Object.keys(data),
      is_active: plan.is_active,
    });
    successResponse(res, plan);
  } catch (error) {
    next(error);
  }
}

/** Admin plan catalogue — includes archived plans and per-plan subscriber counts. */
export async function adminListPlans(_req: Request, res: Response, next: NextFunction) {
  try {
    const plans = await subscriptionService.adminListPlans();
    successResponse(res, plans);
  } catch (error) {
    next(error);
  }
}

/** Admin subscription console metrics (MRR, status mix, renewals, recent revenue). */
export async function adminSubscriptionStats(_req: Request, res: Response, next: NextFunction) {
  try {
    const stats = await subscriptionService.adminSubscriptionStats();
    successResponse(res, stats);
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
    const query = adminListSubscriptionsSchema.parse({
      ...req.query,
      status: req.query.status || undefined,
      planId: req.query.planId || undefined,
      search: req.query.search || undefined,
    });
    const result = await subscriptionService.adminListSubscriptions(query);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}
