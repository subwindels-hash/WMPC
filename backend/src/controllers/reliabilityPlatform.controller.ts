import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/reliabilityPlatform.service.js';
import { successResponse } from '../utils/response.js';

export async function upsertBudget(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ service: z.string(), period: z.string(), sloTarget: z.number(), errorBudgetPct: z.number() }).parse(req.body);
    successResponse(res, await svc.upsertErrorBudget(d.service, d.period, d.sloTarget, d.errorBudgetPct), 201);
  } catch (e) { next(e); }
}
export async function listBudgets(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listErrorBudgets(typeof req.query.service === 'string' ? req.query.service : undefined)); } catch (e) { next(e); }
}
export async function createRca(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ incidentId: z.string(), service: z.string(), symptoms: z.array(z.string()).optional(), rootCause: z.string().optional(), fix: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createRca(d.incidentId, d.service, d.symptoms, d.rootCause, d.fix), 201);
  } catch (e) { next(e); }
}
export async function listRcas(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRcas(typeof req.query.service === 'string' ? req.query.service : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
