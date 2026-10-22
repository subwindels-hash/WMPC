import { Request, Response, NextFunction } from 'express';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';
import { listEventsForUser } from '../services/realtimeEvent.service.js';

export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const rawAfter = String(req.query.after ?? '0');
    const rawLimit = Number(req.query.limit ?? 100);
    if (!/^\d{1,24}$/.test(rawAfter)) throw createError(400, 'INVALID_CURSOR', 'after must be a non-negative event cursor');
    if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 200) throw createError(400, 'INVALID_LIMIT', 'limit must be between 1 and 200');

    const events = await listEventsForUser({
      tenantId: req.tenantId ?? null,
      userId: req.user.userId,
      roleName: req.user.roleName,
      after: BigInt(rawAfter),
      limit: rawLimit,
    });
    const nextCursor = events.length ? events[events.length - 1].cursor : rawAfter;
    successResponse(res, events, 200, { nextCursor, hasMore: events.length === rawLimit });
  } catch (error) {
    next(error);
  }
}
