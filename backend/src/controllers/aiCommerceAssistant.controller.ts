import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiCommerceAssistant.service.js';
import { successResponse } from '../utils/response.js';

// ---- Session Endpoints ----

export async function createSession(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const schema = z.object({
      role: z.enum(['CUSTOMER', 'VENDOR', 'ADMIN']).optional().default('CUSTOMER'),
      contextType: z.string().optional().default('shopping_assistant'),
      metadata: z.record(z.unknown()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createSession({ userId, ...data }), 201);
  } catch (e) { next(e); }
}

export async function getSession(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getSession(id, userId));
  } catch (e) { next(e); }
}

export async function getSessionByKey(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const sessionKey = z.string().parse(req.params.sessionKey);
    successResponse(res, await svc.getSessionByKey(sessionKey, userId));
  } catch (e) { next(e); }
}

export async function listMySessions(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    successResponse(res, await svc.listUserSessions(userId, { page, limit, status }));
  } catch (e) { next(e); }
}

export async function closeSession(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.closeSession(id, userId));
  } catch (e) { next(e); }
}

// ---- Message Endpoints ----

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const sessionId = z.number().parse(Number(req.params.id));
    const schema = z.object({
      message: z.string().min(1).max(2000),
    });
    const { message } = schema.parse(req.body);
    successResponse(res, await svc.processUserMessage({ sessionId, userId, message }), 201);
  } catch (e) { next(e); }
}

export async function listMessages(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const sessionId = z.number().parse(Number(req.params.id));
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    successResponse(res, await svc.listMessages(sessionId, userId, { page, limit }));
  } catch (e) { next(e); }
}

// ---- Feedback Endpoints ----

export async function submitFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const sessionId = z.number().parse(Number(req.params.id));
    const schema = z.object({
      messageId: z.number(),
      rating: z.number().int().min(1).max(5),
      comment: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.submitFeedback({ sessionId, userId, ...data }), 201);
  } catch (e) { next(e); }
}

// ---- Admin Endpoints ----

export async function adminListSessions(req: Request, res: Response, next: NextFunction) {
  try {
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    successResponse(res, await svc.adminListSessions({ page, limit, status, userId }));
  } catch (e) { next(e); }
}

export async function adminGetSession(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.adminGetSession(id));
  } catch (e) { next(e); }
}