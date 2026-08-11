import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/assetDepreciation.service.js';
import { successResponse } from '../utils/response.js';

export async function createAssetDepreciation(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      assetId: z.number(),
      method: z.string().optional(),
      period: z.string(),
      valueBefore: z.number(),
      valueAfter: z.number(),
      accumulated: z.number().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAssetDepreciation(data), 201);
  } catch (e) { next(e); }
}

export async function listAssetDepreciations(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = typeof req.query.assetId === 'string' ? Number(req.query.assetId) : undefined;
    const method = typeof req.query.method === 'string' ? req.query.method : undefined;
    const period = typeof req.query.period === 'string' ? req.query.period : undefined;
    successResponse(res, await svc.listAssetDepreciations(assetId, method, period));
  } catch (e) { next(e); }
}

export async function getAssetDepreciation(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAssetDepreciation(id));
  } catch (e) { next(e); }
}

export async function getAssetDepreciationByPeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = z.number().parse(Number(req.params.assetId));
    const period = z.string().parse(req.params.period);
    successResponse(res, await svc.getAssetDepreciationByPeriod(assetId, period));
  } catch (e) { next(e); }
}

export async function getTotalAccumulatedDepreciation(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = z.number().parse(Number(req.params.assetId));
    successResponse(res, await svc.getTotalAccumulatedDepreciation(assetId));
  } catch (e) { next(e); }
}

export async function getDepreciationHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = z.number().parse(Number(req.params.assetId));
    successResponse(res, await svc.getDepreciationHistory(assetId));
  } catch (e) { next(e); }
}

export async function updateAssetDepreciation(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      assetId: z.number().optional(),
      method: z.string().optional(),
      period: z.string().optional(),
      valueBefore: z.number().optional(),
      valueAfter: z.number().optional(),
      accumulated: z.number().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAssetDepreciation(id, data));
  } catch (e) { next(e); }
}

export async function deleteAssetDepreciation(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAssetDepreciation(id));
  } catch (e) { next(e); }
}
