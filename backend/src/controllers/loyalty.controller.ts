import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as loyaltyService from '../services/loyalty.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function getAccount(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const account = await loyaltyService.getAccount(req.user.userId);
    successResponse(res, account);
  } catch (e) { next(e); }
}

export async function listTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    const items = await loyaltyService.listTransactions(req.user.userId, limit);
    successResponse(res, items);
  } catch (e) { next(e); }
}

const redeemSchema = z.object({ points: z.number().int().positive(), reason: z.string().max(40).optional() });

export async function redeem(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = redeemSchema.parse(req.body);
    const result = await loyaltyService.redeem(req.user.userId, data.points, data.reason);
    successResponse(res, result);
  } catch (e) { next(e); }
}
