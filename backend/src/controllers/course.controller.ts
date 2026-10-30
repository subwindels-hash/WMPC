import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/courseLesson.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const chapterSchema = z.object({ title: z.string().min(1), description: z.string().optional(), position: z.number().int().optional() });
export async function createChapter(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createChapter(req.user.userId, Number(req.params.productId), chapterSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

const lessonSchema = z.object({
  chapterId: z.number().optional(),
  title: z.string().min(1),
  body: z.string().optional(),
  videoUrl: z.string().url().optional(),
  audioUrl: z.string().url().optional(),
  durationMin: z.number().int().optional(),
  position: z.number().int().optional(),
  isLocked: z.boolean().optional(),
  quiz: z.record(z.string(), z.unknown()).optional(),
  assignment: z.record(z.string(), z.unknown()).optional(),
});

export async function createLesson(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createLesson(req.user.userId, Number(req.params.productId), lessonSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listChapters(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.productId);
    // Deep Batch 2 (Session 14): gate lesson content on access. Authenticated
    // users with a purchase (or digital-access grant) get full lesson media;
    // everyone else gets a title/duration preview only.
    let includeContent = false;
    if (req.user) {
      includeContent = await svc.hasCourseAccess(req.user.userId, productId);
    }
    successResponse(res, await svc.listChapters(productId, { includeContent }));
  } catch (e) { next(e); }
}

export async function enroll(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.enrollCourse(Number(req.params.productId), req.user.userId), 201);
  } catch (e) { next(e); }
}

const progressSchema = z.object({ completedLessonIds: z.array(z.number()) });
export async function updateProgress(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { completedLessonIds } = progressSchema.parse(req.body);
    successResponse(res, await svc.updateProgress(Number(req.params.productId), req.user.userId, completedLessonIds));
  } catch (e) { next(e); }
}

export async function getEnrollment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.getEnrollment(Number(req.params.productId), req.user.userId));
  } catch (e) { next(e); }
}
