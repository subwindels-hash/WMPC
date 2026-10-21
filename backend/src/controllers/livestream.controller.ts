import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as livestreamService from '../services/livestream.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const mediaUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine(
    (value) =>
      (/^https?:\/\//i.test(value) || /^\/(uploads|videos)\/[a-zA-Z0-9._/-]+$/.test(value)) &&
      !value.includes('..'),
    'Must be an http(s) URL or a /uploads/ or /videos/ media path',
  );

const createStreamSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(3000).optional(),
  scheduledAt: z.coerce.date().optional(),
  goLiveNow: z.boolean().optional(),
  streamUrl: mediaUrlSchema.optional(),
  recordingUrl: mediaUrlSchema.optional(),
  isFeatured: z.boolean().optional(),
  isRecorded: z.boolean().optional(),
  productIds: z.array(z.number().int()).max(50).optional(),
  featuredProducts: z.array(z.number().int()).max(50).optional(),
});

export async function createStream(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createStreamSchema.parse(req.body);
    const stream = await livestreamService.createStream({
      ...data,
      productIds: data.productIds ?? data.featuredProducts,
      vendorId: req.user.userId,
    });
    successResponse(res, stream, 201);
  } catch (error) {
    next(error);
  }
}

export async function getStreamIngest(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const creds = await livestreamService.getStreamIngestCredentials(Number(req.params.id), req.user.userId);
    successResponse(res, creds);
  } catch (error) {
    next(error);
  }
}

export async function updateStream(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createStreamSchema.partial().extend({ status: z.enum(['SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED']).optional(), streamUrl: mediaUrlSchema.optional() }).parse(req.body);
    const stream = await livestreamService.updateStream(Number(req.params.id), req.user.userId, data);
    successResponse(res, stream);
  } catch (error) {
    next(error);
  }
}

export async function startStream(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ streamUrl: mediaUrlSchema.optional() }).parse(req.body ?? {});
    const stream = await livestreamService.startStream(Number(req.params.id), req.user.userId, data.streamUrl);
    successResponse(res, stream);
  } catch (error) {
    next(error);
  }
}

export async function endStream(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ recordingUrl: mediaUrlSchema.optional() }).parse(req.body ?? {});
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

// ---- Stream live chat + viewer presence (Session 5 Deep Batch 2, Step 43) ----

export async function getStreamChat(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const streamId = parseInt(req.params.id);
    if (isNaN(streamId)) throw createError(400, 'INVALID_INPUT', 'Invalid stream ID');
    const chatService = await import('../services/chat.service.js');
    const result = await chatService.getStreamChat(streamId, req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function joinStreamChat(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const streamId = parseInt(req.params.id);
    if (isNaN(streamId)) throw createError(400, 'INVALID_INPUT', 'Invalid stream ID');
    const chatService = await import('../services/chat.service.js');
    const result = await chatService.joinStreamChat(streamId, req.user.userId);
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

/** Viewer presence: one increment per join (dynamic viewer count). */
export async function recordStreamView(req: Request, res: Response, next: NextFunction) {
  try {
    const streamId = parseInt(req.params.id);
    if (isNaN(streamId)) throw createError(400, 'INVALID_INPUT', 'Invalid stream ID');
    const updated = await livestreamService.incrementViewerCount(streamId);
    successResponse(res, updated);
  } catch (error) {
    next(error);
  }
}
