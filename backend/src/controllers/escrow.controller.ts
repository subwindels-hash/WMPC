import { Request, Response, NextFunction } from 'express';
import * as escrowService from '../services/escrow.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function listEscrow(req: Request, res: Response, next: NextFunction) {
  try {
    const page = parseInt(String(req.query.page)) || 1;
    const limit = parseInt(String(req.query.limit)) || 20;
    const status = req.query.status as string | undefined;
    const result = await escrowService.listEscrow(page, limit, status);
    successResponse(res, result.records, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getEscrowStats(req: Request, res: Response, next: NextFunction) {
  try {
    const stats = await escrowService.getEscrowStats();
    successResponse(res, stats);
  } catch (error) {
    next(error);
  }
}

export async function releaseEscrow(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const escrowId = parseInt(req.params.id);
    if (isNaN(escrowId)) throw createError(400, 'INVALID_INPUT', 'Invalid escrow ID');

    const { reason } = req.body;
    const result = await escrowService.releaseEscrow(escrowId, req.user.userId, reason);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function refundEscrow(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const escrowId = parseInt(req.params.id);
    if (isNaN(escrowId)) throw createError(400, 'INVALID_INPUT', 'Invalid escrow ID');

    const { reason } = req.body;
    const result = await escrowService.refundEscrow(escrowId, req.user.userId, reason);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function freezeEscrow(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const escrowId = parseInt(req.params.id);
    if (isNaN(escrowId)) throw createError(400, 'INVALID_INPUT', 'Invalid escrow ID');

    const { reason } = req.body;
    if (!reason) throw createError(400, 'MISSING_REASON', 'A reason is required to freeze escrow');

    const result = await escrowService.freezeEscrow(escrowId, req.user.userId, reason);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Unfreeze escrow (admin recovery — Deep Batch 2) ----

export async function unfreezeEscrow(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const escrowId = parseInt(req.params.id);
    if (isNaN(escrowId)) throw createError(400, 'INVALID_INPUT', 'Invalid escrow ID');

    const { reason } = req.body;
    if (!reason) throw createError(400, 'MISSING_REASON', 'A reason is required to unfreeze escrow');

    const result = await escrowService.unfreezeEscrow(escrowId, req.user.userId, reason);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}
