import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/vendorSuccess.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function performance(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.getVendorPerformance(req.user.userId, req.query.period as string));
  } catch (e) { next(e); }
}

export async function healthScore(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.getHealthScore(req.user.userId));
  } catch (e) { next(e); }
}

const recordSchema = z.object({ period: z.string(), revenue: z.number(), orders: z.number().int(), rating: z.number(), fulfillmentRate: z.number(), responseTimeHours: z.number() });
export async function record(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const data = recordSchema.parse(req.body);
    successResponse(res, await svc.recordPerformance(req.user.userId, data.period, { revenue: data.revenue, orders: data.orders, rating: data.rating, fulfillmentRate: data.fulfillmentRate, responseTimeHours: data.responseTimeHours }), 201);
  } catch (e) { next(e); }
}

export async function coach(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.aiBusinessCoachSuggestion(req.user.userId));
  } catch (e) { next(e); }
}

export async function benchmark(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.getVendorBenchmark(req.user.userId, req.query.period as string | undefined));
  } catch (e) { next(e); }
}
