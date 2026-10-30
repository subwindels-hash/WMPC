import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/enterpriseAsset.service.js';
import { successResponse } from '../utils/response.js';

export async function createAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, assetType, serialNumber, location, value, depreciationRate, assignedTo, metadata } = z.object({ name: z.string(), assetType: z.string(), serialNumber: z.string().optional(), location: z.string().optional(), value: z.number().optional(), depreciationRate: z.number().optional(), assignedTo: z.number().optional(), metadata: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.createAsset(name, assetType, { serialNumber, location, value, depreciationRate, assignedTo, metadata }), 201);
  } catch (e) { next(e); }
}
export async function listAssets(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAssets(typeof req.query.assetType === 'string' ? req.query.assetType : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function assignAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const { assigneeId, condition, notes } = z.object({ assigneeId: z.number(), condition: z.string().optional(), notes: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.assignAsset(Number(req.params.id), assigneeId, condition, notes), 201);
  } catch (e) { next(e); }
}
export async function scheduleMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const { assetId, scheduledAt, maintenanceType, notes } = z.object({ assetId: z.number(), scheduledAt: z.string(), maintenanceType: z.string().optional(), notes: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.scheduleMaintenance(assetId, new Date(scheduledAt), maintenanceType, notes), 201);
  } catch (e) { next(e); }
}
export async function listMaintenance(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMaintenance(req.query.assetId ? Number(req.query.assetId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function recordDepreciation(req: Request, res: Response, next: NextFunction) {
  try {
    const { assetId, period, valueBefore, valueAfter, accumulated, method } = z.object({ assetId: z.number(), period: z.string(), valueBefore: z.number(), valueAfter: z.number(), accumulated: z.number(), method: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.recordDepreciation(assetId, period, valueBefore, valueAfter, accumulated, method), 201);
  } catch (e) { next(e); }
}
export async function conductAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const { assetId, findings, auditor } = z.object({ assetId: z.number(), findings: z.record(z.string(), z.unknown()), auditor: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.conductAudit(assetId, findings, auditor), 201);
  } catch (e) { next(e); }
}
