import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as slaService from '../services/vendorSla.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function getMySlaScore(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await slaService.getVendorSlaScore(req.user.userId));
  } catch (e) { next(e); }
}

export async function getVendorSlaScore(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    slaService.assertAdmin(req.user.roleName);
    successResponse(res, await slaService.getVendorSlaScore(Number(req.params.vendorId)));
  } catch (e) { next(e); }
}

const configSchema = z.object({
  onTimeTargetPct: z.number().min(0).max(100).optional(),
  fulfillmentTargetPct: z.number().min(0).max(100).optional(),
  maxResponseHours: z.number().int().min(1).max(720).optional(),
});

export async function updateMySlaConfig(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = configSchema.parse(req.body);
    successResponse(res, await slaService.updateSlaConfig(req.user.userId, data));
  } catch (e) { next(e); }
}
