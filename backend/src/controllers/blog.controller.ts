import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as blogService from '../services/blog.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function listCategories(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await blogService.listCategories()); } catch (e) { next(e); }
}

export async function listPosts(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await blogService.listPosts({
      publishedOnly: true,
      categoryId: req.query.categoryId ? Number(req.query.categoryId) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 12,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (e) { next(e); }
}

export async function adminListPosts(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await blogService.listPosts({
      publishedOnly: false,
      categoryId: req.query.categoryId ? Number(req.query.categoryId) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 50,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (e) { next(e); }
}

export async function getPost(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await blogService.getPost(req.params.slug)); } catch (e) { next(e); }
}

const postSchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().min(1),
  excerpt: z.string().max(500).optional(),
  categoryId: z.number().int().positive().optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  coverImageUrl: z.string().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  isFeatured: z.boolean().optional(),
  seoTitle: z.string().max(200).optional(),
  seoDescription: z.string().max(300).optional(),
});

export async function createPost(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = postSchema.parse(req.body);
    successResponse(res, await blogService.createPost(req.user.userId, data), 201);
  } catch (e) { next(e); }
}

const updatePostSchema = z
  .object({
    title: z.string().min(1).max(200).optional(),
    body: z.string().min(1).optional(),
    excerpt: z.string().max(500).optional(),
    categoryId: z.number().int().positive().optional(),
    tags: z.array(z.string().max(40)).max(20).optional(),
    coverImageUrl: z.string().optional(),
    status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
    isFeatured: z.boolean().optional(),
    seoTitle: z.string().max(200).optional(),
    seoDescription: z.string().max(300).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one editable field is required' });

export async function updatePost(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = updatePostSchema.parse(req.body);
    successResponse(res, await blogService.updatePost(req.params.slug, req.user.userId, req.user.roleName, data));
  } catch (e) { next(e); }
}

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { name } = z.object({ name: z.string().min(1).max(80) }).parse(req.body);
    successResponse(res, await blogService.createCategory(name), 201);
  } catch (e) { next(e); }
}
