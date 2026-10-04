import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as preferenceService from '../services/customerPreference.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const updateSchema = z.object({
  currency: z.string().min(2).max(8).optional(),
  language: z.string().min(2).max(10).optional(),
  walletAutoDeduct: z.boolean().optional(),
  locationSharing: z.boolean().optional(),
  marketingOptIn: z.boolean().optional(),
});

export async function getMyPreferences(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await preferenceService.getPreferences(req.user.userId));
  } catch (e) { next(e); }
}

export async function updateMyPreferences(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = updateSchema.parse(req.body);
    // userId is taken from the session, never the body (§42).
    successResponse(res, await preferenceService.updatePreferences(req.user.userId, data));
  } catch (e) { next(e); }
}

export async function getOptions(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await preferenceService.preferenceOptions());
  } catch (e) { next(e); }
}
