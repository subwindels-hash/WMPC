import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/maturityModel.service.js';
import { successResponse } from '../utils/response.js';

export async function upsertDimension(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ dimension: z.string(), level: z.number(), criteria: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, await svc.upsertDimension(d.dimension, d.level, d.criteria), 201);
  } catch (e) { next(e); }
}
export async function listDimensions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDimensions()); } catch (e) { next(e); }
}
export async function createAssessment(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ period: z.string(), levels: z.record(z.string(), z.number()) }).parse(req.body);
    successResponse(res, await svc.createAssessment(d.period, d.levels), 201);
  } catch (e) { next(e); }
}
export async function listAssessments(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAssessments()); } catch (e) { next(e); }
}
