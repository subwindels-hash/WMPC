import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiAuditLog.service.js';
import { successResponse } from '../utils/response.js';

export async function createAiAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      agentId: z.number().optional(),
      action: z.string(),
      details: z.record(z.unknown()).optional(),
      riskScore: z.number().optional(),
      confidence: z.number().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAiAuditLog(data), 201);
  } catch (e) { next(e); }
}

export async function listAiAuditLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const agentId = typeof req.query.agentId === 'string' ? Number(req.query.agentId) : undefined;
    const action = typeof req.query.action === 'string' ? req.query.action : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    successResponse(res, await svc.listAiAuditLogs(agentId, action, limit));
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
    const startDate = new Date(req.query.startDate as string);
    const endDate = new Date(req.query.endDate as string);
    successResponse(res, await svc.getAiAuditLogsByDate(startDate, endDate));
  } catch (e) { next(e); }
}

export async function getHighRiskAiAuditLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const threshold = typeof req.query.threshold === 'string' ? Number(req.query.threshold) : 70;
    successResponse(res, await svc.getHighRiskAiAuditLogs(threshold));
  } catch (e) { next(e); }
}
