import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as wishlistService from '../services/wishlist.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function addToWishlist(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ productId: z.number().int() }).parse(req.body);
    const item = await wishlistService.addToWishlist(req.user.userId, data.productId);
    successResponse(res, item, 201);
  } catch (error) {
    next(error);
  }
}

export async function removeFromWishlist(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await wishlistService.removeFromWishlist(req.user.userId, Number(req.params.productId));
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getMyWishlist(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await wishlistService.getMyWishlist(req.user.userId, req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function isInWishlist(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await wishlistService.isInWishlist(req.user.userId, Number(req.params.productId));
    successResponse(res, { inWishlist: result });
  } catch (error) {
    next(error);
  }
}
