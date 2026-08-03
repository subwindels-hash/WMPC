import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as bundleService from '../services/bundle.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  bundlePrice: z.number().positive(),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive().optional() })).min(1),
});

export async function listBundles(req: Request, res: Response, next: NextFunction) {
  try {
    const mine = req.query.mine === 'true' && req.user;
    successResponse(res, await bundleService.listBundles({ activeOnly: req.query.active === 'true', vendorId: mine ? req.user!.userId : undefined }));
  } catch (e) { next(e); }
}
export async function createBundle(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createSchema.parse(req.body);
    successResponse(res, await bundleService.createBundle(req.user.userId, data), 201);
  } catch (e) { next(e); }
}
