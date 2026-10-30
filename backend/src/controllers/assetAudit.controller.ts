import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/assetAudit.service.js';
import { successResponse } from '../utils/response.js';

export async function createAssetAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      assetId: z.number(),
      auditType: z.string().optional(),
      auditor: z.string().optional(),
      findings: z.record(z.string(), z.unknown()).optional(),
      status: z.string().optional(),
      conductedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAssetAudit(data), 201);
  } catch (e) { next(e); }
}

export async function listAssetAudits(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = typeof req.query.assetId === 'string' ? Number(req.query.assetId) : undefined;
    const auditType = typeof req.query.auditType === 'string' ? req.query.auditType : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const auditor = typeof req.query.auditor === 'string' ? req.query.auditor : undefined;
    successResponse(res, await svc.listAssetAudits(assetId, auditType, status, auditor));
  } catch (e) { next(e); }
}

export async function getAssetAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAssetAudit(id));
  } catch (e) { next(e); }
}

export async function getLatestAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = z.number().parse(Number(req.params.assetId));
    successResponse(res, await svc.getLatestAudit(assetId));
  } catch (e) { next(e); }
}

export async function closeAssetAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.closeAssetAudit(id));
  } catch (e) { next(e); }
}

export async function updateAssetAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      assetId: z.number().optional(),
      auditType: z.string().optional(),
      auditor: z.string().optional(),
      findings: z.record(z.string(), z.unknown()).optional(),
      status: z.string().optional(),
      conductedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAssetAudit(id, data));
  } catch (e) { next(e); }
}

export async function deleteAssetAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAssetAudit(id));
  } catch (e) { next(e); }
}
