import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as forumService from '../services/forum.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Session 5 — Community forum controller (Step 44)
// ============================================================

const createTopicSchema = z.object({
  categoryId: z.number().int().positive(),
  title: z.string().min(3).max(200),
  body: z.string().min(1).max(20000),
});
const createPostSchema = z.object({ body: z.string().min(1).max(20000) });
const createCategorySchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(1000).optional(),
});

export async function listCategories(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await forumService.listCategories());
  } catch (e) { next(e); }
}

export async function listTopics(req: Request, res: Response, next: NextFunction) {
  try {
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    const { items, meta } = await forumService.listTopics(categoryId, page, limit);
    successResponse(res, items, 200, meta);
  } catch (e) { next(e); }
}

export async function getTopic(req: Request, res: Response, next: NextFunction) {
  try {
    const topicId = Number(req.params.id);
    if (!Number.isFinite(topicId)) throw createError(400, 'INVALID_INPUT', 'Invalid topic id');
    const topic = await forumService.getTopic(topicId);
    void forumService.incrementTopicViews(topicId); // best-effort
    successResponse(res, topic);
  } catch (e) { next(e); }
}

export async function createTopic(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createTopicSchema.parse(req.body);
    const topic = await forumService.createTopic(req.user.userId, data);
    successResponse(res, topic, 201);
  } catch (e) { next(e); }
}

export async function listPosts(req: Request, res: Response, next: NextFunction) {
  try {
    const topicId = Number(req.params.topicId);
    if (!Number.isFinite(topicId)) throw createError(400, 'INVALID_INPUT', 'Invalid topic id');
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const { items, meta } = await forumService.listPosts(topicId, page, limit);
    successResponse(res, items, 200, meta);
  } catch (e) { next(e); }
}

export async function createPost(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const topicId = Number(req.params.topicId);
    if (!Number.isFinite(topicId)) throw createError(400, 'INVALID_INPUT', 'Invalid topic id');
    const data = createPostSchema.parse(req.body);
    const post = await forumService.createPost(req.user.userId, topicId, data.body);
    successResponse(res, post, 201);
  } catch (e) { next(e); }
}

// Admin-only category management
export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createCategorySchema.parse(req.body);
    const category = await forumService.createCategory(data.name, data.description);
    successResponse(res, category, 201);
  } catch (e) { next(e); }
}
