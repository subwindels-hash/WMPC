import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as showLove from '../services/showLove.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { productReactionId } from './productReaction.controller.js';

const giftSchema = z.object({
  toUserId: z.number().int().positive(),
  productId: z.number().int().positive().optional(),
  amount: z.number().positive(),
  message: z.string().max(500).optional(),
  idempotencyKey: z.string().min(1).max(80).optional(),
});

export async function likeProduct(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await showLove.likeProduct(req.user.userId, productReactionId.parse(req.params.productId)), 201);
  } catch (e) { next(e); }
}
export async function unlikeProduct(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await showLove.unlikeProduct(req.user.userId, productReactionId.parse(req.params.productId)));
  } catch (e) { next(e); }
}
export async function followVendor(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await showLove.followVendor(req.user.userId, Number(req.params.vendorId)), 201);
  } catch (e) { next(e); }
}
export async function unfollowVendor(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await showLove.unfollowVendor(req.user.userId, Number(req.params.vendorId)));
  } catch (e) { next(e); }
}
export async function sendLove(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = giftSchema.parse(req.body);
    successResponse(res, await showLove.sendLove({ fromUserId: req.user.userId, ...data }), 201);
  } catch (e) { next(e); }
}
export async function loveReceived(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await showLove.listLoveReceived(req.user.userId));
  } catch (e) { next(e); }
}
