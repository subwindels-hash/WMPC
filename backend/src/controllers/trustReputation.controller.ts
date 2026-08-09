import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/trustReputation.service.js';
import { successResponse } from '../utils/response.js';

export async function upsertScore(req: Request, res: Response, next: NextFunction) {
  try {
    const { entityType, entityId, score } = z.object({ entityType: z.enum(['CUSTOMER','VENDOR']), entityId: z.number(), score: z.number() }).parse(req.body);
    successResponse(res, await svc.upsertTrustScore(entityType, entityId, score), 201);
  } catch (e) { next(e); }
}
export async function listScores(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTrustScores(typeof req.query.entityType === 'string' ? req.query.entityType : undefined)); } catch (e) { next(e); }
}
export async function addFactor(req: Request, res: Response, next: NextFunction) {
  try {
    const { trustScoreId, factor, weight, value, score } = z.object({ trustScoreId: z.number(), factor: z.string(), weight: z.number(), value: z.number(), score: z.number() }).parse(req.body);
    successResponse(res, await svc.addTrustFactor(trustScoreId, factor, weight, value, score), 201);
  } catch (e) { next(e); }
}
export async function recordAdjustment(req: Request, res: Response, next: NextFunction) {
  try {
    const { entityType, entityId, delta, reason, source } = z.object({ entityType: z.enum(['CUSTOMER','VENDOR']), entityId: z.number(), delta: z.number(), reason: z.string(), source: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.recordAdjustment(entityType, entityId, delta, reason, source, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function logAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const { entityType, entityId, beforeScore, afterScore, reason } = z.object({ entityType: z.enum(['CUSTOMER','VENDOR']), entityId: z.number(), beforeScore: z.number(), afterScore: z.number(), reason: z.string() }).parse(req.body);
    successResponse(res, await svc.logTrustAudit(entityType, entityId, beforeScore, afterScore, reason), 201);
  } catch (e) { next(e); }
}
