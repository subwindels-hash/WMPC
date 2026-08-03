import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as chatService from '../services/chat.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function listMyConversations(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await chatService.listMyConversations(req.user.userId, req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function createDirectConversation(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ userId: z.number().int() }).parse(req.body);
    const conversation = await chatService.createDirectConversation(req.user.userId, data.userId);
    successResponse(res, conversation, 201);
  } catch (error) {
    next(error);
  }
}

export async function createSupportConversation(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ title: z.string().max(150).optional() }).parse(req.body ?? {});
    const conversation = await chatService.createSupportConversation(req.user.userId, data.title);
    successResponse(res, conversation, 201);
  } catch (error) {
    next(error);
  }
}

export async function getConversation(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const conversation = await chatService.getConversationForUser(Number(req.params.id), req.user.userId);
    successResponse(res, conversation);
  } catch (error) {
    next(error);
  }
}

export async function listMessages(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await chatService.listMessages(Number(req.params.id), req.user.userId, req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      body: z.string().max(5000).optional(),
      type: z.enum(['TEXT', 'IMAGE', 'FILE']).optional(),
      attachmentUrl: z.string().url().optional(),
      attachmentName: z.string().max(255).optional(),
      attachmentSize: z.number().int().optional(),
    }).parse(req.body);
    const message = await chatService.sendMessage({ conversationId: Number(req.params.id), senderId: req.user.userId, ...data });
    successResponse(res, message, 201);
  } catch (error) {
    next(error);
  }
}

export async function markRead(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await chatService.markConversationRead(Number(req.params.id), req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function flagMessage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ reason: z.string().max(500).optional() }).parse(req.body ?? {});
    const message = await chatService.flagMessage(Number(req.params.id), req.user.userId, data.reason);
    successResponse(res, message);
  } catch (error) {
    next(error);
  }
}

export async function adminListFlagged(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await chatService.adminListFlagged(req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function adminHideMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await chatService.hideMessage(Number(req.params.id), req.user?.userId ?? 0);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function uploadAttachment(req: Request, res: Response, next: NextFunction) {
  try {
    const file = req.file as Express.Multer.File | undefined;
    if (!file) throw createError(400, 'NO_FILE', 'No file uploaded');
    successResponse(res, {
      url: `/uploads/${file.filename}`,
      name: file.originalname,
      size: file.size,
      mimeType: file.mimetype,
    }, 201);
  } catch (error) {
    next(error);
  }
}
