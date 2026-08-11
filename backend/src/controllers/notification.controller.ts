import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as notificationService from '../services/notification.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function getMyNotifications(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const query = z.object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      unreadOnly: z.coerce.boolean().optional(),
      type: z.string().optional(),
      archived: z.coerce.boolean().optional(),
    }).parse(req.query);
    const result = await notificationService.getMyNotifications(req.user.userId, query);
    successResponse(res, result.items, 200, result.meta && { ...result.meta, unread: result.unread });
  } catch (error) {
    next(error);
  }
}

export async function markRead(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const notification = await notificationService.markNotificationRead(req.user.userId, Number(req.params.id));
    successResponse(res, notification);
  } catch (error) {
    next(error);
  }
}

export async function markAllRead(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await notificationService.markAllNotificationsRead(req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function deleteNotification(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await notificationService.deleteNotification(req.user.userId, Number(req.params.id));
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}


export async function archive(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await notificationService.archiveNotification(req.user.userId, Number(req.params.id)));
  } catch (error) { next(error); }
}

export async function archiveAll(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await notificationService.archiveAllNotifications(req.user.userId));
  } catch (error) { next(error); }
}

export async function unarchive(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await notificationService.unarchiveNotification(req.user.userId, Number(req.params.id)));
  } catch (error) { next(error); }
}

export async function history(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const query = z.object({ page: z.coerce.number().int().min(1).optional(), limit: z.coerce.number().int().min(1).max(100).optional(), type: z.string().optional() }).parse(req.query);
    const result = await notificationService.getNotificationHistory(req.user.userId, query);
    successResponse(res, result.items, 200, { ...result.meta, unread: result.unread });
  } catch (error) { next(error); }
}

export async function getPreferences(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const prefs = await notificationService.getMyPreferences(req.user.userId);
    successResponse(res, prefs);
  } catch (error) {
    next(error);
  }
}

export async function updatePreference(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      channel: z.enum(['IN_APP', 'EMAIL', 'SMS']),
      inAppEnabled: z.boolean().optional(),
      emailEnabled: z.boolean().optional(),
      smsEnabled: z.boolean().optional(),
    }).parse(req.body);
    const pref = await notificationService.updateMyPreference(req.user.userId, data.channel, data);
    successResponse(res, pref);
  } catch (error) {
    next(error);
  }
}
