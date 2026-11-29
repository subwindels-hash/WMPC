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
      channel: z.enum(['IN_APP', 'EMAIL', 'SMS', 'PUSH']),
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

export async function getPushPublicKey(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await notificationService.getPushPublicKey());
  } catch (error) { next(error); }
}

export async function listPushSubscriptions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await notificationService.listMyPushSubscriptions(req.user.userId));
  } catch (error) { next(error); }
}

export async function registerPushSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const body = z.object({
      platform: z.enum(['WEB_PUSH', 'EXPO_IOS', 'EXPO_ANDROID']).optional(),
      endpoint: z.string().min(1).max(2048).optional(),
      expoPushToken: z.string().min(1).max(512).optional(),
      keys: z.object({
        p256dh: z.string().min(16).max(512),
        auth: z.string().min(16).max(256),
      }).optional(),
      deviceLabel: z.string().max(120).optional(),
    }).parse(req.body);

    const endpoint = body.endpoint || body.expoPushToken || '';
    const saved = await notificationService.registerPushSubscription(req.user.userId, {
      platform: body.platform ?? (body.expoPushToken ? 'EXPO_ANDROID' : 'WEB_PUSH'),
      endpoint,
      p256dhKey: body.keys?.p256dh,
      authKey: body.keys?.auth,
      deviceLabel: body.deviceLabel,
    });
    successResponse(res, saved, 201);
  } catch (error) { next(error); }
}

export async function removePushSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = z.coerce.number().int().positive().parse(req.params.id);
    successResponse(res, await notificationService.removePushSubscription(req.user.userId, id));
  } catch (error) { next(error); }
}

export async function sendTestPush(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await notificationService.sendTestPushNotification(req.user.userId));
  } catch (error) { next(error); }
}

