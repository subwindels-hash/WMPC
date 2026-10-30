import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/businessSimulation.service.js';
import { successResponse } from '../utils/response.js';

export async function createScenario(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), domain: z.string(), parameters: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.createScenario(d.name, d.domain, d.parameters, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function listScenarios(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listScenarios(typeof req.query.domain === 'string' ? req.query.domain : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function runScenario(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ scenarioId: z.number(), runNumber: z.number(), outcome: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.runScenario(d.scenarioId, d.runNumber, d.outcome), 201);
  } catch (e) { next(e); }
}
export async function listRuns(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRuns(Number(req.params.scenarioId))); } catch (e) { next(e); }
}
