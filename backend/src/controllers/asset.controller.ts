import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/asset.service.js';
import { successResponse } from '../utils/response.js';

export async function createAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      assetType: z.string(),
      serialNumber: z.string().optional(),
      location: z.string().optional(),
      status: z.string().optional(),
      value: z.number().optional(),
      depreciationRate: z.number().optional(),
      lifecycleStage: z.string().optional(),
      assignedTo: z.number().int().optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAsset(data), 201);
  } catch (e) { next(e); }
}

export async function listAssets(req: Request, res: Response, next: NextFunction) {
  try {
    const assetType = typeof req.query.assetType === 'string' ? req.query.assetType : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const location = typeof req.query.location === 'string' ? req.query.location : undefined;
    const assignedTo = typeof req.query.assignedTo === 'string' ? Number(req.query.assignedTo) : undefined;
    successResponse(res, await svc.listAssets(assetType, status, location, assignedTo));
  } catch (e) { next(e); }
}

export async function getAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAsset(id));
  } catch (e) { next(e); }
}

export async function updateAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      assetType: z.string().optional(),
      serialNumber: z.string().optional(),
      location: z.string().optional(),
      status: z.string().optional(),
      value: z.number().optional(),
      depreciationRate: z.number().optional(),
      lifecycleStage: z.string().optional(),
      assignedTo: z.number().int().optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAsset(id, data));
  } catch (e) { next(e); }
}

export async function deleteAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAsset(id));
  } catch (e) { next(e); }
}
