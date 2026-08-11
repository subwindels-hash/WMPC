import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/appReview.service.js';
import { successResponse } from '../utils/response.js';

export async function createAppReview(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      appId: z.number(),
      userId: z.number(),
      rating: z.number().int().min(1).max(5),
      review: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAppReview(data), 201);
  } catch (e) { next(e); }
}

export async function listAppReviews(req: Request, res: Response, next: NextFunction) {
  try {
    const appId = typeof req.query.appId === 'string' ? Number(req.query.appId) : undefined;
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const rating = typeof req.query.rating === 'string' ? Number(req.query.rating) : undefined;
    successResponse(res, await svc.listAppReviews(appId, userId, rating));
  } catch (e) { next(e); }
}

export async function getAppReview(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAppReview(id));
  } catch (e) { next(e); }
}

export async function getAppReviewByUser(req: Request, res: Response, next: NextFunction) {
  try {
    const appId = z.number().parse(Number(req.params.appId));
    const userId = z.number().parse(Number(req.params.userId));
    successResponse(res, await svc.getAppReviewByUser(appId, userId));
  } catch (e) { next(e); }
}

export async function getAverageRating(req: Request, res: Response, next: NextFunction) {
  try {
    const appId = z.number().parse(Number(req.params.appId));
    successResponse(res, await svc.getAverageRating(appId));
  } catch (e) { next(e); }
}

export async function updateAppReview(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      rating: z.number().int().min(1).max(5).optional(),
      review: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAppReview(id, data));
  } catch (e) { next(e); }
}

export async function deleteAppReview(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAppReview(id));
  } catch (e) { next(e); }
}
