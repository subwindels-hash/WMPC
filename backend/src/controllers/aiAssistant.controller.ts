import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as assistant from '../services/aiPlatformAssistant.service.js';
import { approveAction } from '../services/aiAgent.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const contextSchema = z.object({
  screen: z.enum(['HOME', 'SEARCH', 'SERVICE_LISTING', 'VENDOR_PROFILE', 'PRODUCT', 'ORDER_DASHBOARD', 'VENDOR_DASHBOARD', 'SUPPORT', 'ACCOUNT']).optional(),
  entityId: z.number().int().positive().nullable().optional(),
  query: z.string().max(200).nullable().optional(),
  pathname: z.string().max(300).nullable().optional(),
});

const turnSchema = z.object({
  message: z.string().min(1).max(1000),
  sessionId: z.number().int().positive().nullable().optional(),
  context: contextSchema.optional(),
});

function actor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user;
}

export async function turn(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const data = turnSchema.parse(req.body);
    const context = data.context ?? (req.body?.pathname ? assistant.assistantContextFromPath(String(req.body.pathname)) : undefined);
    successResponse(res, await assistant.assistantTurn({
      userId: user.userId,
      roleName: user.roleName,
      message: data.message,
      sessionId: data.sessionId ?? null,
      context: context ? { ...context, screen: context.screen ?? assistant.screenFromPathname(context.pathname) } : undefined,
    }));
  } catch (error) { next(error); }
}

export async function publicTurn(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ message: z.string().min(1).max(1000), history: z.array(z.union([z.string().max(1000), z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1000).optional(), content: z.string().max(1000).optional(), message: z.string().max(1000).optional() })])).max(24).optional(), context: contextSchema.optional() }).parse(req.body);
    successResponse(res, await assistant.publicAssistantTurn(data.message, data.history, data.context));
  } catch (error) { next(error); }
}

export async function sessions(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    successResponse(res, await assistant.assistantSessions(user.userId));
  } catch (error) { next(error); }
}

export async function sessionHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const sessionId = z.coerce.number().int().positive().parse(req.params.id);
    successResponse(res, await assistant.assistantSessionHistory(user.userId, sessionId));
  } catch (error) { next(error); }
}

/**
 * Explicit confirmation for a prepared EXECUTE action. The plan was stored when
 * the action was prepared; approving it runs the same authorized tools with
 * `approved=true`. Nothing is executed without this call.
 */
export async function confirm(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const sessionId = z.coerce.number().int().positive().parse(req.params.id);
    const messageId = z.coerce.number().int().positive().parse(req.params.messageId);
    successResponse(res, await approveAction(sessionId, messageId, { userId: user.userId, roleName: user.roleName }));
  } catch (error) { next(error); }
}

export async function clearHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const days = z.coerce.number().int().min(1).max(365).default(90).parse(req.query.days);
    successResponse(res, await assistant.purgeAssistantHistory({ days, userId: user.userId }));
  } catch (error) { next(error); }
}

export async function retentionPurge(req: Request, res: Response, next: NextFunction) {
  try {
    const days = z.coerce.number().int().min(1).max(365).default(90).parse(req.body?.days);
    successResponse(res, await assistant.purgeAssistantHistory({ days }));
  } catch (error) { next(error); }
}

export async function health(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await assistant.assistantHealth());
  } catch (error) { next(error); }
}
