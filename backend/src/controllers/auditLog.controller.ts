import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/auditLog.service.js';
import { successResponse } from '../utils/response.js';

export async function createAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      userId: z.number().int().optional(),
      role: z.string().optional(),
      actionType: z.string(),
      entityType: z.string(),
      entityId: z.number().int().optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
      ipAddress: z.string().optional(),
      deviceInfo: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAuditLog(data), 201);
  } catch (e) { next(e); }
}

export async function listAuditLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const actionType = typeof req.query.actionType === 'string' ? req.query.actionType : undefined;
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : undefined;
    const entityId = typeof req.query.entityId === 'string' ? Number(req.query.entityId) : undefined;
    const startDate = typeof req.query.startDate === 'string' ? new Date(req.query.startDate) : undefined;
    const endDate = typeof req.query.endDate === 'string' ? new Date(req.query.endDate) : undefined;
    successResponse(res, await svc.listAuditLogs(userId, actionType, entityType, entityId, startDate, endDate));
  } catch (e) { next(e); }
}

export async function getAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAuditLog(id));
  } catch (e) { next(e); }
}

export async function getAuditLogsByEntity(req: Request, res: Response, next: NextFunction) {
  try {
    const entityType = z.string().parse(req.params.entityType);
    const entityId = z.number().parse(Number(req.params.entityId));
    successResponse(res, await svc.getAuditLogsByEntity(entityType, entityId));
  } catch (e) { next(e); }
}

export async function getAuditLogsByUser(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = z.number().parse(Number(req.params.userId));
    successResponse(res, await svc.getAuditLogsByUser(userId));
  } catch (e) { next(e); }
}

export async function getRecentAuditLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    successResponse(res, await svc.getRecentAuditLogs(limit));
  } catch (e) { next(e); }
}

export async function getAuditSummaryByAction(req: Request, res: Response, next: NextFunction) {
  try {
    const startDate = typeof req.query.startDate === 'string' ? new Date(req.query.startDate) : undefined;
    const endDate = typeof req.query.endDate === 'string' ? new Date(req.query.endDate) : undefined;
    successResponse(res, await svc.getAuditSummaryByAction(startDate, endDate));
  } catch (e) { next(e); }
}

export async function getAuditSummaryByEntity(req: Request, res: Response, next: NextFunction) {
  try {
    const startDate = typeof req.query.startDate === 'string' ? new Date(req.query.startDate) : undefined;
    const endDate = typeof req.query.endDate === 'string' ? new Date(req.query.endDate) : undefined;
    successResponse(res, await svc.getAuditSummaryByEntity(startDate, endDate));
  } catch (e) { next(e); }
}

export async function deleteAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAuditLog(id));
  } catch (e) { next(e); }
}
