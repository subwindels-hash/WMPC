import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiCopilot.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const sessionSchema = z.object({ role: z.string(), contextType: z.string() });

export async function createSession(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { role, contextType } = sessionSchema.parse(req.body);
    successResponse(res, await svc.createSession(req.user.userId, role, contextType), 201);
  } catch (e) { next(e); }
}

export async function listSessions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.listUserSessions(req.user.userId));
  } catch (e) { next(e); }
}

const msgSchema = z.object({ message: z.string().min(1), sender: z.string().default('user') });

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { message, sender } = msgSchema.parse(req.body);
    successResponse(res, await svc.sendMessage(Number(req.params.sessionId), sender, message), 201);
  } catch (e) { next(e); }
}

export async function history(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getSessionHistory(Number(req.params.sessionId))); } catch (e) { next(e); }
}
