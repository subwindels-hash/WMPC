import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/streamSession.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const sessionSchema = z.object({ title: z.string().optional(), scheduledAt: z.string().optional(), replayUrl: z.string().optional(), drmEnabled: z.boolean().optional() });
export async function createSession(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createStreamSession(req.user.userId, Number(req.params.productId), sessionSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listSessions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSessions(Number(req.params.productId))); } catch (e) { next(e); }
}

const playbackSchema = z.object({ sessionId: z.number().optional(), eventType: z.string(), positionSec: z.number().int(), durationSec: z.number().int().optional() });
export async function track(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.trackPlayback(Number(req.params.productId), req.user.userId, playbackSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function summary(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.playbackSummary(Number(req.params.productId), req.user.userId));
  } catch (e) { next(e); }
}
