import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/finOps.service.js';
import { successResponse } from '../utils/response.js';

export async function recordCost(req: Request, res: Response, next: NextFunction) {
  try {
    const { category, service, amount, period, currency } = z.object({ category: z.string(), service: z.string(), amount: z.number(), period: z.string(), currency: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.recordCost(category, service, amount, period, currency), 201);
  } catch (e) { next(e); }
}
export async function listCosts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCosts(typeof req.query.period === 'string' ? req.query.period : undefined, typeof req.query.category === 'string' ? req.query.category : undefined)); } catch (e) { next(e); }
}
export async function upsertForecast(req: Request, res: Response, next: NextFunction) {
  try {
    const { category, period, predictedCost, confidence } = z.object({ category: z.string(), period: z.string(), predictedCost: z.number(), confidence: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.upsertForecast(category, period, predictedCost, confidence), 201);
  } catch (e) { next(e); }
}
export async function upsertAlert(req: Request, res: Response, next: NextFunction) {
  try {
    const { category, budgetAmount, spentAmount, thresholdPct } = z.object({ category: z.string(), budgetAmount: z.number(), spentAmount: z.number(), thresholdPct: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.upsertBudgetAlert(category, budgetAmount, spentAmount, thresholdPct), 201);
  } catch (e) { next(e); }
}
