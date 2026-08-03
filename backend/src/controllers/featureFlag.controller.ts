import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as featureFlagService from '../services/featureFlag.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// Public: resolve active flags for the caller (optional auth)
export async function resolveFlags(req: Request, res: Response, next: NextFunction) {
  try {
    const flags = await featureFlagService.resolveFlagsForUser(req.user?.userId ?? null);
    successResponse(res, flags);
  } catch (e) { next(e); }
}

const upsertSchema = z.object({
  key: z.string().min(1).max(80),
  label: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  enabled: z.boolean().optional(),
  rolloutPercentage: z.number().int().min(0).max(100).optional(),
  abVariants: z.array(z.string().max(20)).max(10).optional(),
});

export async function listFlags(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await featureFlagService.listFlags());
  } catch (e) { next(e); }
}

export async function upsertFlag(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = upsertSchema.parse(req.body);
    const flag = await featureFlagService.upsertFlag(req.user.userId, data);
    successResponse(res, flag, 201);
  } catch (e) { next(e); }
}

export async function deleteFlag(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const flag = await featureFlagService.deleteFlag(req.params.key);
    successResponse(res, flag);
  } catch (e) { next(e); }
}
