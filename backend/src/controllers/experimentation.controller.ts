import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/experimentation.service.js';
import { successResponse } from '../utils/response.js';

export async function createExperiment(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, description, hypothesis, trafficPct } = z.object({ name: z.string(), description: z.string().optional(), hypothesis: z.string().optional(), trafficPct: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createExperiment(name, description, hypothesis, trafficPct, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function listExperiments(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listExperiments(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function addVariant(req: Request, res: Response, next: NextFunction) {
  try {
    const { experimentId, name, config, weight } = z.object({ experimentId: z.number(), name: z.string(), config: z.record(z.string(), z.unknown()).optional(), weight: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.addVariant(experimentId, name, config, weight), 201);
  } catch (e) { next(e); }
}
export async function recordMetric(req: Request, res: Response, next: NextFunction) {
  try {
    const { experimentId, metric, controlValue, variantValue, pValue } = z.object({ experimentId: z.number(), metric: z.string(), controlValue: z.number(), variantValue: z.number(), pValue: z.number() }).parse(req.body);
    successResponse(res, await svc.recordMetric(experimentId, metric, controlValue, variantValue, pValue), 201);
  } catch (e) { next(e); }
}
export async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { status } = z.object({ status: z.string() }).parse(req.body);
    successResponse(res, await svc.updateExperimentStatus(Number(req.params.id), status));
  } catch (e) { next(e); }
}
