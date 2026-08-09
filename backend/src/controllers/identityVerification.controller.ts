import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/identityVerification.service.js';
import { successResponse } from '../utils/response.js';

export async function registerProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, providerType, costPerCheck, avgLatencyMs, successRate } = z.object({ name: z.string(), providerType: z.string(), costPerCheck: z.number(), avgLatencyMs: z.number().optional(), successRate: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.registerProvider(name, providerType, costPerCheck, { avgLatencyMs, successRate }), 201);
  } catch (e) { next(e); }
}
export async function listProviders(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listProviders(typeof req.query.providerType === 'string' ? req.query.providerType : undefined)); } catch (e) { next(e); }
}
export async function createAttempt(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, checkType, providerId, cost } = z.object({ userId: z.number(), checkType: z.string(), providerId: z.number().optional(), cost: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createAttempt(userId, checkType, providerId, cost), 201);
  } catch (e) { next(e); }
}
export async function listAttempts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAttempts(req.query.userId ? Number(req.query.userId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function attachDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const { attemptId, documentType, fileUrl } = z.object({ attemptId: z.number(), documentType: z.string(), fileUrl: z.string() }).parse(req.body);
    successResponse(res, await svc.attachDocument(attemptId, documentType, fileUrl), 201);
  } catch (e) { next(e); }
}
