import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as wishlistService from '../services/wishlist.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function addToWishlist(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      productId: z.number().int(),
      // Seasonal wishlists (§47): optional occasion key (e.g. "christmas")
      // or an explicit list id. Omitting both keeps the default wishlist.
      list: z.string().max(40).optional(),
      listId: z.number().int().positive().optional(),
    }).parse(req.body);
    const item = await wishlistService.addToWishlist(req.user.userId, data.productId, { list: data.list, listId: data.listId });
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

// ---- Seasonal / named wishlists (§47) ----

export async function createList(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      name: z.string().min(1).max(80),
      occasion: z.string().max(40).optional(),
      isPublic: z.boolean().optional(),
    }).parse(req.body);
    successResponse(res, await wishlistService.createList(req.user.userId, data), 201);
  } catch (error) { next(error); }
}

export async function myLists(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const occasion = typeof req.query.occasion === 'string' ? req.query.occasion : undefined;
    successResponse(res, await wishlistService.myLists(req.user.userId, occasion));
  } catch (error) { next(error); }
}

export async function renameList(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ name: z.string().min(1).max(80), occasion: z.string().max(40).optional() }).parse(req.body);
    successResponse(res, await wishlistService.renameList(req.user.userId, Number(req.params.listId), data.name, data.occasion));
  } catch (error) { next(error); }
}

export async function deleteList(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await wishlistService.deleteList(req.user.userId, Number(req.params.listId)));
  } catch (error) { next(error); }
}

export async function shareList(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ isPublic: z.boolean() }).parse(req.body);
    successResponse(res, await wishlistService.setListSharing(req.user.userId, Number(req.params.listId), data.isPublic));
  } catch (error) { next(error); }
}

/** Public: read a shared wishlist by its share token (token is the credential). */
export async function getSharedList(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await wishlistService.getSharedList(String(req.params.token)));
  } catch (error) { next(error); }
}

export async function moveItem(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ productId: z.number().int(), listId: z.number().int().positive().nullable() }).parse(req.body);
    successResponse(res, await wishlistService.moveItemToList(req.user.userId, data.productId, data.listId));
  } catch (error) { next(error); }
}

export async function priceDrops(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await wishlistService.checkPriceDrops(req.user.userId));
  } catch (error) { next(error); }
}

export async function getAlertStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const productId = z.coerce.number().int().positive().parse(req.params.productId);
    successResponse(res, await wishlistService.getProductAlertStatus(req.user.userId, productId));
  } catch (error) { next(error); }
}

export async function upsertAlert(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      productId: z.number().int().positive(),
      notifyOnRestock: z.boolean().optional(),
      notifyOnPriceDrop: z.boolean().optional(),
      targetPrice: z.number().positive().nullable().optional(),
    }).parse(req.body);
    successResponse(res, await wishlistService.upsertProductAlert(req.user.userId, data));
  } catch (error) { next(error); }
}

export async function disableAlert(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const productId = z.coerce.number().int().positive().parse(req.params.productId);
    successResponse(res, await wishlistService.disableProductAlert(req.user.userId, productId));
  } catch (error) { next(error); }
}

