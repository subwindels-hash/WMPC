import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';
import { getProductReactions, setProductReaction } from '../services/productReaction.service.js';

export const productReactionId = z.coerce.number().int().positive().max(2147483647);
const reactionBody = z.object({ reaction: z.enum(['LIKE', 'UNLIKE']).nullable() }).strict();
const batchQuery = z.object({
  ids: z.string().min(1).max(1100).transform((value): unknown[] => value.split(','))
    .pipe(z.array(productReactionId).min(1).max(100)),
}).strict();

/** GET /products/reactions?ids=1,2 — literal route registered before /:id. */
export async function listReactions(req: Request, res: Response, next: NextFunction) {
  try {
    const { ids } = batchQuery.parse(req.query);
    res.setHeader('Cache-Control', 'private, no-store');
    successResponse(res, await getProductReactions(ids, req.user?.userId ?? null));
  } catch (error) { next(error); }
}

export async function getReactions(req: Request, res: Response, next: NextFunction) {
  try {
    const [summary] = await getProductReactions([productReactionId.parse(req.params.id)], req.user?.userId ?? null);
    if (!summary) throw createError(404, 'NOT_FOUND', 'Product not found');
    res.setHeader('Cache-Control', 'private, no-store');
    successResponse(res, summary);
  } catch (error) { next(error); }
}

export async function setReaction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const productId = productReactionId.parse(req.params.id);
    const { reaction } = reactionBody.parse(req.body);
    res.setHeader('Cache-Control', 'private, no-store');
    successResponse(res, await setProductReaction(req.user.userId, productId, reaction));
  } catch (error) { next(error); }
}
