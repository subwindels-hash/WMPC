import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as refundService from '../services/refund.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const requestSchema = z.object({ orderId: z.number().int().positive(), reason: z.string().min(3).max(1000) });

export async function requestRefund(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = requestSchema.parse(req.body);
    successResponse(res, await refundService.requestRefund(req.user.userId, data.orderId, data.reason), 201);
  } catch (e) { next(e); }
}
export async function listRefunds(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const isAdmin = req.user.roleName === 'ADMIN' || req.user.roleName === 'SUPER_ADMIN';
    successResponse(res, await refundService.listRefunds({ userId: isAdmin ? undefined : req.user.userId, status: typeof req.query.status === 'string' ? req.query.status : undefined }));
  } catch (e) { next(e); }
}
export async function approveRefund(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await refundService.approveRefund(Number(req.params.id), req.user.userId));
  } catch (e) { next(e); }
}
export async function rejectRefund(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await refundService.rejectRefund(Number(req.params.id), req.user.userId));
  } catch (e) { next(e); }
}
