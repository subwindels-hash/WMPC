import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  adminEventTicketCleanupSummary,
  adminListEventTicketCleanups,
  adminOverrideEventTicketCleanup,
} from '../services/eventTicketCleanup.service.js';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';

const listSchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  status: z.enum(['SCHEDULED', 'PROCESSING', 'DEFERRED', 'COMPLETED', 'FAILED']).optional(),
  eventId: z.coerce.number().int().positive().optional(),
  dueBefore: z.coerce.date().optional(),
});

export async function adminListCleanups(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listSchema.parse(req.query);
    const result = await adminListEventTicketCleanups(query);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function adminCleanupSummary(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await adminEventTicketCleanupSummary());
  } catch (error) {
    next(error);
  }
}

const overrideSchema = z.object({
  action: z.enum(['DEFER', 'RETRY']),
  reason: z.string().trim().min(3).max(1000),
  deferUntil: z.coerce.date().optional(),
}).superRefine((value, context) => {
  if (value.action === 'RETRY' && value.deferUntil) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['deferUntil'], message: 'deferUntil is only valid for DEFER' });
  }
});

export async function adminOverrideCleanup(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const input = overrideSchema.parse(req.body);
    const result = await adminOverrideEventTicketCleanup({
      id: z.coerce.number().int().positive().parse(req.params.id),
      actorId: req.user.userId,
      ...input,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}
