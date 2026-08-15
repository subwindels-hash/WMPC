import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/omnichannelExtended.service.js';
import { successResponse } from '../utils/response.js';

// ---- Cross-channel cart ----

export async function createCrossChannelSession(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const schema = z.object({
      channel: z.enum(['web', 'mobile', 'api', 'whatsapp', 'telegram']),
      items: z.array(z.any()).optional(),
      total: z.number().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createCrossChannelSession(userId, data.channel, { items: data.items, total: data.total }), 201);
  } catch (e) { next(e); }
}

export async function resumeCrossChannelCart(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const { key } = z.object({ key: z.string() }).parse(req.body);
    successResponse(res, await svc.resumeCrossChannelSession(key, userId));
  } catch (e) { next(e); }
}

// ---- Channel config ----

export async function getChannelConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const channel = z.enum(['web', 'mobile', 'api', 'whatsapp', 'telegram']).parse(req.params.channel);
    successResponse(res, await svc.getChannelConfig(channel));
  } catch (e) { next(e); }
}

export async function updateChannelConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const channel = z.enum(['web', 'mobile', 'api', 'whatsapp', 'telegram']).parse(req.params.channel);
    const schema = z.object({
      enabled: z.boolean().optional(),
      displayName: z.string().optional(),
      features: z.array(z.string()).optional(),
      settings: z.record(z.unknown()).optional(),
    });
    successResponse(res, await svc.updateChannelConfig(channel, schema.parse(req.body)));
  } catch (e) { next(e); }
}

// ---- Analytics ----

export async function getChannelAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const days = typeof req.query.days === 'string' ? Number(req.query.days) : undefined;
    successResponse(res, await svc.getChannelAnalytics({ days }));
  } catch (e) { next(e); }
}

// ---- Health ----

export async function getChannelHealth(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.checkChannelHealth());
  } catch (e) { next(e); }
}

// ---- Cross-channel order lookup ----

export async function lookupOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const orderRef = z.string().parse(req.params.orderRef);
    const channel = (req.query.channel as svc.ChannelType) ?? 'web';
    successResponse(res, await svc.lookupOrderByChannel(orderRef, channel, userId));
  } catch (e) { next(e); }
}

// ---- Unified customer profile ----

export async function getUnifiedProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    successResponse(res, await svc.getUnifiedCustomerProfile(userId));
  } catch (e) { next(e); }
}

// ---- Channel listing ----

export async function listChannels(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, svc.SUPPORTED_CHANNELS.map((c) => ({
      code: c,
      name: svc.DEFAULT_CHANNEL_CONFIGS[c].displayName,
      enabled: svc.DEFAULT_CHANNEL_CONFIGS[c].enabled,
      features: svc.DEFAULT_CHANNEL_CONFIGS[c].features,
    })));
  } catch (e) { next(e); }
}