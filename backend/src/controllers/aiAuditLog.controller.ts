import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiAuditLog.service.js';
import { successResponse } from '../utils/response.js';

export async function createAiAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    // model-centric: matches the authoritative ai_audit_logs model
    const schema = z.object({
      modelId: z.number(),
      action: z.string(),
      actor: z.string().optional(),
      details: z.record(z.string(), z.unknown()).optional(),
      riskScore: z.number().optional(),
      confidence: z.number().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAiAuditLog(data), 201);
  } catch (e) { next(e); }
}

export async function listAiAuditLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const modelId = typeof req.query.modelId === 'string' ? Number(req.query.modelId) : undefined;
    const action = typeof req.query.action === 'string' ? req.query.action : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    successResponse(res, await svc.listAiAuditLogs(modelId, action, limit));
  } catch (e) { next(e); }
}

export async function getAiAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAiAuditLog(id));
  } catch (e) { next(e); }
}

export async function deleteAiAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAiAuditLog(id));
  } catch (e) { next(e); }
}

export async function getAiAuditLogsByDate(req: Request, res: Response, next: NextFunction) {
  try {
    // Both bounds are required. Calling the endpoint without them produced
    // `new Date(undefined)` → Invalid Date, which Prisma cannot serialise, so
    // the dashboard surfaced 500 INTERNAL_ERROR instead of telling the caller
    // which parameter was wrong.
    const query = z
      .object({
        startDate: z.coerce.date(),
        endDate: z.coerce.date(),
      })
      .refine((v) => v.startDate <= v.endDate, {
        message: 'startDate must be on or before endDate',
        path: ['startDate'],
      })
      .parse(req.query);
    successResponse(res, await svc.getAiAuditLogsByDate(query.startDate, query.endDate));
  } catch (e) { next(e); }
}

export async function getHighRiskAiAuditLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const threshold = typeof req.query.threshold === 'string' ? Number(req.query.threshold) : 70;
    successResponse(res, await svc.getHighRiskAiAuditLogs(threshold));
  } catch (e) { next(e); }
}
