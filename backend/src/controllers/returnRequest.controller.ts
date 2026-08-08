import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/returnRequest.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({
  orderId: z.number(),
  type: z.string().optional(),
  reason: z.string().min(1),
  items: z.array(z.object({ productId: z.number(), quantity: z.number().int(), orderItemId: z.number().optional(), reason: z.string().optional() })),
});

export async function createReturn(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const data = createSchema.parse(req.body);
    successResponse(res, await svc.createReturnRequest({ orderId: data.orderId, userId: req.user.userId, type: data.type, reason: data.reason, items: data.items }), 201);
  } catch (e) { next(e); }
}

export async function listReturns(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const isAdmin = (req.user as any).role === 'ADMIN' || (req.user as any).role === 'SUPER_ADMIN';
    successResponse(res, await svc.listReturns(isAdmin ? undefined : req.user.userId, req.query.status as string));
  } catch (e) { next(e); }
}

export async function transition(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { toStatus, note } = z.object({ toStatus: z.string(), note: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.transitionReturn(Number(req.params.id), toStatus, `user:${req.user.userId}`, note));
  } catch (e) { next(e); }
}

export async function inspect(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { condition, notes, images } = z.object({ condition: z.string(), notes: z.string().optional(), images: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, await svc.inspectReturn(Number(req.params.id), req.user.userId, { condition, notes, images }));
  } catch (e) { next(e); }
}

export async function label(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.generateReturnLabel(Number(req.params.id))); } catch (e) { next(e); }
}
