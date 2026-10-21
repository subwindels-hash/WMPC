import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as blogService from '../services/blog.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(12),
  q: z.string().trim().max(120).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  category: z.string().trim().max(120).optional(),
});

const adminListQuerySchema = listQuerySchema.extend({
  status: z.enum(['DRAFT', 'PUBLISHED', 'SCHEDULED', 'ARCHIVED', 'ALL']).optional(),
});

function parseQuery<T extends z.ZodTypeAny>(schema: T, query: unknown): z.infer<T> {
  const parsed = schema.safeParse(query);
  if (!parsed.success) throw createError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid query');
  return parsed.data;
}

export async function listCategories(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await blogService.listCategories()); } catch (e) { next(e); }
}

export async function listPosts(req: Request, res: Response, next: NextFunction) {
  try {
    const query = parseQuery(listQuerySchema, req.query);
    const result = await blogService.listPosts({
      publishedOnly: true,
      categoryId: query.categoryId,
      categorySlug: query.category,
      page: query.page,
      limit: query.limit,
      q: query.q,
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (e) { next(e); }
}

export async function adminListPosts(req: Request, res: Response, next: NextFunction) {
  try {
    const query = parseQuery(adminListQuerySchema, req.query);
    const result = await blogService.listPosts({
      publishedOnly: false,
      status: query.status === 'ALL' ? undefined : query.status,
      categoryId: query.categoryId,
      categorySlug: query.category,
      page: query.page,
      limit: query.limit,
      q: query.q,
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (e) { next(e); }
}

export async function getPost(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await blogService.getPost(req.params.slug)); } catch (e) { next(e); }
}

/** Admin editor/preview read — returns drafts, archived and scheduled posts. */
export async function adminGetPost(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await blogService.adminGetPost(req.params.slug)); } catch (e) { next(e); }
}

const postSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().min(1),
  excerpt: z.string().max(500).optional(),
  slug: z.string().trim().min(1).max(120).optional(),
  categoryId: z.number().int().positive().optional(),
  authorId: z.number().int().positive().optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  coverImageUrl: z.string().max(500).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  publishedAt: z.string().max(40).nullable().optional(),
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

const updatePostSchema = postSchema.partial().refine((v) => Object.keys(v).length > 0, {
  message: 'At least one editable field is required',
});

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
    const { name } = z.object({ name: z.string().trim().min(1).max(80) }).parse(req.body);
    successResponse(res, await blogService.createCategory(name), 201);
  } catch (e) { next(e); }
}

/**
 * Cover-image upload for the article editor. Reuses the shared upload
 * middleware (local disk in development, private S3 in staging/production +
 * malware scan) and returns the same `/uploads/<file>` URL contract that
 * product media already uses.
 */
export async function uploadCoverImage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const file = (req as { file?: { filename?: string; mimetype?: string } }).file;
    if (!file?.filename) throw createError(400, 'NO_FILE', 'Choose an image file to upload');
    if (!/^image\//.test(file.mimetype ?? '')) {
      throw createError(400, 'UNSUPPORTED_MEDIA', 'Article cover images must be image files');
    }
    successResponse(res, { url: `/uploads/${file.filename}`, kind: 'image' }, 201);
  } catch (e) { next(e); }
}
