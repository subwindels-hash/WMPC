import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as livestreamService from '../services/livestream.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createStreamSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(3000).optional(),
  scheduledAt: z.coerce.date().optional(),
  isFeatured: z.boolean().optional(),
  isRecorded: z.boolean().optional(),
  productIds: z.array(z.number().int()).max(50).optional(),
});

export async function createStream(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createStreamSchema.parse(req.body);
    const stream = await livestreamService.createStream({ ...data, vendorId: req.user.userId });
    successResponse(res, stream, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateStream(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createStreamSchema.partial().extend({ status: z.enum(['SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED']).optional(), streamUrl: z.string().url().optional() }).parse(req.body);
    const stream = await livestreamService.updateStream(Number(req.params.id), req.user.userId, data);
    successResponse(res, stream);
  } catch (error) {
    next(error);
  }
}

export async function startStream(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const stream = await livestreamService.startStream(Number(req.params.id), req.user.userId);
    successResponse(res, stream);
  } catch (error) {
    next(error);
  }
}

export async function endStream(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ recordingUrl: z.string().url().optional() }).parse(req.body ?? {});
    const stream = await livestreamService.endStream(Number(req.params.id), req.user.userId, data.recordingUrl);
    successResponse(res, stream);
  } catch (error) {
    next(error);
  }
}

export async function listStreams(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      status: z.enum(['SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED']).optional(),
      featuredOnly: z.coerce.boolean().optional(),
      vendorId: z.coerce.number().int().optional(),
    }).parse(req.query);
    const result = await livestreamService.listStreams(query);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getStream(req: Request, res: Response, next: NextFunction) {
  try {
    const stream = await livestreamService.getStream(Number(req.params.id));
    successResponse(res, stream);
  } catch (error) {
    next(error);
  }
}

export async function vendorStreams(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const streams = await livestreamService.vendorStreams(req.user.userId);
    successResponse(res, streams);
  } catch (error) {
    next(error);
  }
}
