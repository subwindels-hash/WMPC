import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as analyticsService from '../services/analytics.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const daysSchema = z.coerce.number().int().min(1).max(365).optional();

export async function vendorDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const days = daysSchema.parse(req.query.days);
    const result = await analyticsService.vendorDashboard(req.user.userId, { days });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function productPerformance(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const days = daysSchema.parse(req.query.days);
    const result = await analyticsService.vendorProductPerformance(req.user.userId, Number(req.params.productId), { days });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function adminPlatformStats(req: Request, res: Response, next: NextFunction) {
  try {
    const days = daysSchema.parse(req.query.days);
    const result = await analyticsService.adminPlatformStats({ days });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function trackEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      eventType: z.enum(['VIEW', 'CLICK', 'ADD_TO_CART', 'PURCHASE', 'SEARCH', 'WISHLIST_ADD', 'STREAM_VIEW']),
      entityType: z.string().optional(),
      entityId: z.number().int().optional(),
      sessionId: z.string().optional(),
      metadata: z.record(z.unknown()).optional(),
    }).parse(req.body);

    const vendorId = data.entityType ? await analyticsService.resolveVendorForEntity(data.entityType, data.entityId ?? 0) : undefined;
    const event = await analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      vendorId,
      eventType: data.eventType,
      entityType: data.entityType,
      entityId: data.entityId,
      sessionId: data.sessionId,
      metadata: data.metadata,
      ipAddress: req.ip,
    });
    successResponse(res, event, 201);
  } catch (error) {
    next(error);
  }
}

export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      vendorId: z.coerce.number().int().optional(),
      eventType: z.enum(['VIEW', 'CLICK', 'ADD_TO_CART', 'PURCHASE', 'SEARCH', 'WISHLIST_ADD', 'STREAM_VIEW']).optional(),
    }).parse(req.query);
    const result = await analyticsService.listAnalyticsEvents(query);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}
