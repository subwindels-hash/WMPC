import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as disputeService from '../services/dispute.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const openSchema = z.object({ orderId: z.number().int().positive(), reason: z.string().min(3).max(300), details: z.string().max(5000).optional() });
const resolveSchema = z.object({ status: z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'ESCALATED', 'CLOSED']), resolution: z.string().max(5000).optional() });

export async function openDispute(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = openSchema.parse(req.body);
    successResponse(res, await disputeService.openDispute(req.user.userId, data.orderId, data.reason, data.details), 201);
  } catch (e) { next(e); }
}

export async function listDisputes(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    // CONTROL_ADMIN (read-only operational role) may view the full queue;
    // resolving a dispute stays ADMIN/SUPER_ADMIN-only (route + service).
    const isAdmin =
      req.user.roleName === 'ADMIN' || req.user.roleName === 'SUPER_ADMIN' || req.user.roleName === 'CONTROL_ADMIN';
    successResponse(res, await disputeService.listDisputes({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      userId: isAdmin ? undefined : req.user.userId,
    }));
  } catch (e) { next(e); }
}

export async function resolveDispute(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw createError(400, 'INVALID_INPUT', 'Invalid id');
    const data = resolveSchema.parse(req.body);
    successResponse(res, await disputeService.resolveDispute(id, req.user.userId, req.user.roleName, data.status, data.resolution));
  } catch (e) { next(e); }
}
