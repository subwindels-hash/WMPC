import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/esgIntelligence.service.js';
import { successResponse } from '../utils/response.js';

export async function recordMetric(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ metricType: z.string(), value: z.number(), unit: z.string(), period: z.string(), region: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.recordSustainabilityMetric(d.metricType, d.value, d.unit, d.period, d.region), 201);
  } catch (e) { next(e); }
}
export async function recordCarbon(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ scope: z.string(), source: z.string(), co2eKg: z.number(), period: z.string() }).parse(req.body);
    successResponse(res, await svc.recordCarbonFootprint(d.scope, d.source, d.co2eKg, d.period), 201);
  } catch (e) { next(e); }
}
export async function listCarbon(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCarbonFootprints(typeof req.query.period === 'string' ? req.query.period : undefined)); } catch (e) { next(e); }
}
export async function createGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ year: z.number(), targetTons: z.number(), baselineTons: z.number() }).parse(req.body);
    successResponse(res, await svc.createCarbonGoal(d.year, d.targetTons, d.baselineTons), 201);
  } catch (e) { next(e); }
}
export async function upsertReport(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ period: z.string(), environmental: z.number(), social: z.number(), governance: z.number(), data: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.upsertEsgReport(d.period, d.environmental, d.social, d.governance, d.data), 201);
  } catch (e) { next(e); }
}
export async function listReports(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listEsgReports()); } catch (e) { next(e); }
}
