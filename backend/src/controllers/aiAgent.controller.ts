import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';
import * as service from '../services/aiAgent.service.js';
import { runtimeHealth, toolMetadata } from '../services/aiAgentRuntime.service.js';
import { answerPublicVisitor } from '../services/publicAiAgent.service.js';

function actor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return { userId: req.user.userId, roleName: req.user.roleName };
}

const sessionSchema = z.object({ contextType: z.enum(['marketplace_assistant', 'product_discovery', 'order_support', 'content_studio', 'business_analytics', 'operations']).default('marketplace_assistant') });
const pageContextSchema = z.object({
  entityType: z.enum(['product', 'service', 'order', 'vendor']).optional(),
  entityId: z.number().int().positive().optional(),
  route: z.string().max(160).optional(),
}).strict().optional();
const messageSchema = z.object({ message: z.string().trim().min(1).max(8000), context: pageContextSchema });
const publicMessageSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(1200),
  }).strict()).max(8).optional().default([]),
}).strict();

export async function publicMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const input = publicMessageSchema.parse(req.body);
    successResponse(res, await answerPublicVisitor(input.message, undefined, input.history));
  } catch (e) { next(e); }
}
export async function createSession(req: Request, res: Response, next: NextFunction) { try { const input = sessionSchema.parse(req.body); successResponse(res, await service.createSession(actor(req), input.contextType), 201); } catch (e) { next(e); } }
export async function listSessions(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await service.listSessions(actor(req).userId)); } catch (e) { next(e); } }
export async function sendMessage(req: Request, res: Response, next: NextFunction) { try { const input = messageSchema.parse(req.body); successResponse(res, await service.sendMessage(Number(req.params.sessionId), input.message, actor(req), input.context), 201); } catch (e) { next(e); } }
export async function history(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await service.history(Number(req.params.sessionId), actor(req).userId)); } catch (e) { next(e); } }
export async function approve(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await service.approveAction(Number(req.params.sessionId), Number(req.params.messageId), actor(req))); } catch (e) { next(e); } }
export async function tools(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, toolMetadata()); } catch (e) { next(e); } }
export async function health(_req: Request, res: Response, next: NextFunction) { try { const status = await runtimeHealth(); successResponse(res, status, status.available ? 200 : 503); } catch (e) { next(e); } }
