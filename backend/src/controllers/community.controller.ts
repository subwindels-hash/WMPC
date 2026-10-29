import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/communityMember.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function join(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.joinCommunity(Number(req.params.productId), req.user.userId), 201);
  } catch (e) { next(e); }
}

export async function listMembers(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMembers(Number(req.params.productId), req.user?.userId)); } catch (e) { next(e); }
}

const postSchema = z.object({ title: z.string().optional(), body: z.string().min(1) });
export async function createPost(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createPost(Number(req.params.productId), req.user.userId, postSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listPosts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPosts(Number(req.params.productId), Number(req.query.limit) || 50, req.user?.userId)); } catch (e) { next(e); }
}

const modSchema = z.object({ action: z.enum(['ban', 'unban', 'promote', 'demote']), targetUserId: z.number(), newRole: z.string().optional() });
export async function moderate(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { action, targetUserId, newRole } = modSchema.parse(req.body);
    successResponse(res, await svc.moderateMember(Number(req.params.productId), req.user.userId, targetUserId, action, newRole));
  } catch (e) { next(e); }
}
