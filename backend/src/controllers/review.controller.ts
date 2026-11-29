import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as reviewService from '../services/review.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const reviewPhotoUrl = z.string().max(2048).refine(
  (value) => value.startsWith('/uploads/') || z.string().url().safeParse(value).success,
  'Photo must be an uploaded image or valid http(s) URL',
);

const createReviewSchema = z.object({
  productId: z.number().int(),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(150).optional(),
  body: z.string().max(3000).optional(),
  images: z.array(reviewPhotoUrl).max(5).optional(),
});

export async function uploadReviewPhoto(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const file = (req as { file?: { filename?: string } }).file;
    if (!file?.filename) throw createError(400, 'NO_FILE', 'Choose an image file to upload');
    successResponse(res, { url: `/uploads/${file.filename}` }, 201);
  } catch (error) {
    next(error);
  }
}

export async function createReview(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createReviewSchema.parse(req.body);
    const review = await reviewService.createReview({ ...data, userId: req.user.userId });
    successResponse(res, review, 201);
  } catch (error) {
    next(error);
  }
}

export async function listProductReviews(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await reviewService.listProductReviews(Number(req.params.productId), req.query as never);
    successResponse(res, result.items, 200, { pagination: result.meta, distribution: result.distribution });
  } catch (error) {
    next(error);
  }
}

export async function listMyReviews(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const reviews = await reviewService.listMyReviews(req.user.userId);
    successResponse(res, reviews);
  } catch (error) {
    next(error);
  }
}

export async function updateReview(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      rating: z.number().int().min(1).max(5).optional(),
      title: z.string().max(150).optional(),
      body: z.string().max(3000).optional(),
      images: z.array(reviewPhotoUrl).max(5).optional(),
    }).parse(req.body);
    const review = await reviewService.updateReview(Number(req.params.id), req.user.userId, data);
    successResponse(res, review);
  } catch (error) {
    next(error);
  }
}

export async function deleteReview(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await reviewService.deleteReview(Number(req.params.id), req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function replyToReview(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ reply: z.string().min(1).max(2000) }).parse(req.body);
    const review = await reviewService.replyToReview(Number(req.params.id), req.user.userId, data.reply);
    successResponse(res, review);
  } catch (error) {
    next(error);
  }
}

export async function toggleHelpful(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ isHelpful: z.boolean().optional() }).parse(req.body ?? {});
    const result = await reviewService.toggleHelpful(Number(req.params.id), req.user.userId, data.isHelpful);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function adminListReviews(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await reviewService.adminListReviews(req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function adminSetReviewStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ status: z.enum(['PENDING', 'PUBLISHED', 'REJECTED', 'HIDDEN']) }).parse(req.body);
    const review = await reviewService.adminSetReviewStatus(Number(req.params.id), data.status);
    successResponse(res, review);
  } catch (error) {
    next(error);
  }
}
