import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/announcement.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const announcementIdParam = (value: string) => z.coerce.number().int().positive().parse(value);

const announcementSchema = z.object({
  title: z.string().min(1).max(200),
  message: z.string().min(1).max(5000),
  type: z.enum(svc.ANNOUNCEMENT_TYPES).optional(),
  priority: z.enum(svc.ANNOUNCEMENT_PRIORITIES).optional(),
  imageUrl: z.string().url().optional(),
  icon: z.string().max(20).optional(),
  ctaText: z.string().max(80).optional(),
  ctaDestination: z.string().optional(),
  internalUrl: z.string().optional(),
  externalUrl: z.string().url().optional(),
  couponCode: z.string().optional(),
  campaignId: z.number().int().optional(),
  locations: z.array(z.string()).optional(),
  channels: z.array(z.string()).optional(),
  targetAudience: z.record(z.string(), z.any()).optional(),
  language: z.string().default('en'),
  style: z.record(z.string(), z.any()).optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  displayPosition: z.string().optional(),
  rotationSeconds: z.number().int().min(0).optional(),
  maxShown: z.number().int().min(1).optional(),
  dismissible: z.boolean().optional(),
  publish: z.boolean().optional(),
});

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = announcementSchema.parse(req.body);
    const isVendor = req.user.roleName === 'VENDOR';
    successResponse(res, await svc.createAnnouncement(req.user.userId, { ...data, vendorId: isVendor ? req.user.userId : (data as { vendorId?: number }).vendorId }, isVendor), 201);
  } catch (error) { next(error); }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = announcementSchema.partial().parse(req.body);
    successResponse(res, await svc.updateAnnouncement(req.user.userId, announcementIdParam(req.params.id), data as never));
  } catch (error) { next(error); }
}

export async function setStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { status } = z.object({ status: z.enum(svc.ANNOUNCEMENT_STATUSES) }).parse(req.body);
    successResponse(res, await svc.setAnnouncementStatus(req.user.userId, announcementIdParam(req.params.id), status));
  } catch (error) { next(error); }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ status: z.string().optional(), location: z.string().optional(), vendorId: z.coerce.number().optional(), type: z.string().optional(), limit: z.coerce.number().max(200).optional() }).parse(req.query);
    successResponse(res, await svc.listAnnouncements(query));
  } catch (error) { next(error); }
}

export async function bar(req: Request, res: Response, next: NextFunction) {
  try {
    const location = typeof req.query.location === 'string' ? req.query.location.toUpperCase() : 'HOMEPAGE';
    successResponse(res, await svc.getActiveBar(req.user?.userId, location));
  } catch (error) { next(error); }
}

export async function impression(req: Request, res: Response, next: NextFunction) {
  try {
    const { location, anonymousId } = z.object({ location: z.string().optional(), anonymousId: z.string().optional() }).parse(req.body);
    await svc.recordImpression(announcementIdParam(req.params.id), req.user?.userId, location, anonymousId);
    successResponse(res, { recorded: true }, 202);
  } catch (error) { next(error); }
}

/**
 * Campaign click for CONFIG-DRIVEN announcement bars (no announcement id).
 * POST /announcements/click { campaign, destination? }
 */
export async function campaignClick(req: Request, res: Response, next: NextFunction) {
  try {
    const { campaign, destination } = z.object({
      campaign: z.string().min(1).max(60),
      destination: z.string().max(500).optional(),
    }).parse(req.body);
    successResponse(res, await svc.recordCampaignClick(campaign, req.user?.userId, destination), 202);
  } catch (error) { next(error); }
}

export async function campaignAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.campaignAnalytics(String(req.params.campaign)));
  } catch (error) { next(error); }
}

export async function click(req: Request, res: Response, next: NextFunction) {
  try {
    const { destination } = z.object({ destination: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.recordClick(announcementIdParam(req.params.id), req.user?.userId, destination), 202);
  } catch (error) { next(error); }
}

export async function dismiss(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.dismissAnnouncement(announcementIdParam(req.params.id), req.user.userId));
  } catch (error) { next(error); }
}

export async function dispatch(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.dispatchAnnouncement(announcementIdParam(req.params.id), req.user.userId), 202);
  } catch (error) { next(error); }
}

export async function analytics(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.analytics(announcementIdParam(req.params.id))); } catch (error) { next(error); }
}

export async function preview(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAnnouncements({ limit: 1 }).then((rows) => rows.find((r) => r.id === announcementIdParam(req.params.id)) ?? null)); } catch (error) { next(error); }
}
