import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as applauseService from '../services/applause.service.js';
import { isApplauseTarget } from '../services/applause.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { emitToRoom, streamRoom } from '../socket/index.js';

// ============================================================
// Marketplace Applause — HTTP surface
//
// The client batches taps and posts a DELTA plus an idempotency ref; the
// server validates, budgets, records and returns the authoritative total.
// Nothing here accepts a total from the caller.
// ============================================================

function parseTarget(req: Request): { targetType: applauseService.ApplauseTarget; targetId: number } {
  const rawType = String(req.params.targetType ?? '').toUpperCase();
  if (!isApplauseTarget(rawType)) {
    throw createError(400, 'INVALID_TARGET_TYPE', `targetType must be one of ${applauseService.APPLAUSE_TARGET_TYPES.join(', ')}`);
  }
  const targetId = Number(req.params.targetId);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    throw createError(400, 'INVALID_TARGET_ID', 'targetId must be a positive integer');
  }
  return { targetType: rawType, targetId };
}

const applySchema = z.object({
  // A DELTA of new taps, never a total. The service clamps it to
  // APPLAUSE_MAX_PER_REQUEST; the schema bound here just keeps an absurd
  // value out of the request log.
  count: z.coerce.number().int().min(1).max(10_000),
  clientRef: z.string().min(8).max(64),
});

/** Public state a viewer needs before their first tap. */
export async function getApplauseState(req: Request, res: Response, next: NextFunction) {
  try {
    const { targetType, targetId } = parseTarget(req);
    const state = await applauseService.getApplauseState(targetType, targetId, req.user?.userId ?? null);
    successResponse(res, state);
  } catch (error) {
    next(error);
  }
}

/** Record one batched submission of claps. */
export async function applyApplause(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required to applaud');
    const { targetType, targetId } = parseTarget(req);
    const body = applySchema.parse(req.body ?? {});

    const outcome = await applauseService.applyApplause({
      targetType,
      targetId,
      userId: req.user.userId,
      count: body.count,
      clientRef: body.clientRef,
    });

    // Broadcast the CONFIRMED server total to everyone watching. Only for
    // accepted, non-duplicate submissions — a retry must not produce a
    // second event for engagement that was already announced.
    if (!outcome.duplicate && outcome.accepted > 0 && targetType === 'LIVE_STREAM') {
      emitToRoom(streamRoom(targetId), 'applause:update', {
        targetType,
        targetId,
        total: outcome.total,
        uniqueUsers: outcome.uniqueUsers,
        delta: outcome.accepted,
      });
    }

    successResponse(res, outcome);
  } catch (error) {
    next(error);
  }
}

const enabledSchema = z.object({ enabled: z.boolean() });

/** Vendor (own content) or platform moderator: turn applause on/off. */
export async function setApplauseEnabled(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { targetType, targetId } = parseTarget(req);
    const { enabled } = enabledSchema.parse(req.body ?? {});
    const result = await applauseService.setApplauseEnabled(targetType, targetId, enabled, {
      userId: req.user.userId,
      role: req.user.roleName,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

/** Vendor console: applause totals across their own content. */
export async function vendorApplauseStats(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const stats = await applauseService.vendorApplauseStats(req.user.userId);
    successResponse(res, stats);
  } catch (error) {
    next(error);
  }
}

/** Admin console: engagement that tripped the burst heuristic. */
export async function listSuspiciousApplause(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
      })
      .parse(req.query);
    const result = await applauseService.listSuspiciousApplause(query);
    successResponse(res, result.items, 200, {
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / result.limit),
      },
    });
  } catch (error) {
    next(error);
  }
}
