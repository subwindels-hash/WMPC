import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/assetMaintenance.service.js';
import { successResponse } from '../utils/response.js';

export async function createAssetMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      assetId: z.number(),
      maintenanceType: z.string().optional(),
      scheduledAt: z.date(),
      completedAt: z.date().optional(),
      status: z.string().optional(),
      cost: z.number().optional(),
      vendor: z.string().optional(),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAssetMaintenance(data), 201);
  } catch (e) { next(e); }
}

export async function listAssetMaintenances(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = typeof req.query.assetId === 'string' ? Number(req.query.assetId) : undefined;
    const maintenanceType = typeof req.query.maintenanceType === 'string' ? req.query.maintenanceType : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const vendor = typeof req.query.vendor === 'string' ? req.query.vendor : undefined;
    successResponse(res, await svc.listAssetMaintenances(assetId, maintenanceType, status, vendor));
  } catch (e) { next(e); }
}

export async function getAssetMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAssetMaintenance(id));
  } catch (e) { next(e); }
}

export async function getUpcomingMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = typeof req.query.assetId === 'string' ? Number(req.query.assetId) : undefined;
    successResponse(res, await svc.getUpcomingMaintenance(assetId || 0));
  } catch (e) { next(e); }
}

export async function getOverdueMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = typeof req.query.assetId === 'string' ? Number(req.query.assetId) : undefined;
    successResponse(res, await svc.getOverdueMaintenance(assetId));
  } catch (e) { next(e); }
}

export async function startMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.startMaintenance(id));
  } catch (e) { next(e); }
}

export async function completeMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      cost: z.number().optional(),
      vendor: z.string().optional(),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.completeMaintenance(id, data.cost, data.vendor, data.notes));
  } catch (e) { next(e); }
}

export async function updateAssetMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      assetId: z.number().optional(),
      maintenanceType: z.string().optional(),
      scheduledAt: z.date().optional(),
      completedAt: z.date().optional(),
      status: z.string().optional(),
      cost: z.number().optional(),
      vendor: z.string().optional(),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAssetMaintenance(id, data));
  } catch (e) { next(e); }
}

export async function deleteAssetMaintenance(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAssetMaintenance(id));
  } catch (e) { next(e); }
}
