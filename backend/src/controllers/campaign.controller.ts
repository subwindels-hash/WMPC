import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as campaignService from '../services/campaign.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({
  name: z.string().min(1).max(120),
  segment: z.enum(['ALL_CUSTOMERS', 'ALL_VENDORS', 'ALL']).optional(),
  channel: z.enum(['IN_APP', 'EMAIL', 'SMS', 'PUSH', 'WHATSAPP']).optional(),
  subject: z.string().min(1).max(200),
  body: z.string().max(5000).optional(),
  scheduledAt: z.string().datetime().optional(),
  promotionId: z.number().int().optional(),
});

export async function listCampaigns(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await campaignService.listCampaigns()); } catch (e) { next(e); }
}

export async function createCampaign(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createSchema.parse(req.body);
    const c = await campaignService.createCampaign(req.user.userId, {
      ...data,
      scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : undefined,
    });
    successResponse(res, c, 201);
  } catch (e) { next(e); }
}

export async function sendCampaign(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw createError(400, 'INVALID_INPUT', 'Invalid id');
    const c = await campaignService.sendCampaign(id);
    successResponse(res, c);
  } catch (e) { next(e); }
}

export async function analytics(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await campaignService.campaignAnalytics(Number(req.params.id))); } catch (e) { next(e); }
}
