import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/omnichannel.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const channelSchema = z.object({ name: z.string().min(1), displayName: z.string().min(1), config: z.record(z.string(), z.unknown()).optional() });

export async function createChannel(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createChannel(channelSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listChannels(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listChannels()); } catch (e) { next(e); }
}

const syncSchema = z.object({ productId: z.number(), quantity: z.number().int(), price: z.number().optional() });

export async function syncInventory(req: Request, res: Response, next: NextFunction) {
  try {
    const { productId, quantity, price } = syncSchema.parse(req.body);
    successResponse(res, await svc.syncInventory(Number(req.params.channelId), productId, quantity, price));
  } catch (e) { next(e); }
}

export async function channelOrders(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listChannelOrders(req.params.channelId ? Number(req.params.channelId) : undefined)); } catch (e) { next(e); }
}
