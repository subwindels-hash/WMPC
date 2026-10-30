import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/globalReadiness.service.js';
import { successResponse } from '../utils/response.js';

export async function upsertScore(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ period: z.string(), scores: z.record(z.string(), z.number()) }).parse(req.body);
    successResponse(res, await svc.upsertReadinessScore(d.period, d.scores), 201);
  } catch (e) { next(e); }
}
export async function listScores(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listReadinessScores()); } catch (e) { next(e); }
}
