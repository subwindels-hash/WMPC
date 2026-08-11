import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/apiKey.service.js';
import { successResponse } from '../utils/response.js';

export async function createApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      userId: z.number(),
      name: z.string(),
      keyHash: z.string(),
      keyPrefix: z.string().min(8).max(8),
      scopes: z.array(z.string()).optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createApiKey(data), 201);
  } catch (e) { next(e); }
}

export async function listApiKeys(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const isActive = req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined;
    successResponse(res, await svc.listApiKeys(userId, isActive));
  } catch (e) { next(e); }
}

export async function getApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getApiKey(id));
  } catch (e) { next(e); }
}

export async function getApiKeyByPrefix(req: Request, res: Response, next: NextFunction) {
  try {
    const keyPrefix = z.string().parse(req.params.keyPrefix);
    successResponse(res, await svc.getApiKeyByPrefix(keyPrefix));
  } catch (e) { next(e); }
}

export async function updateApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      scopes: z.array(z.string()).optional(),
      isActive: z.boolean().optional(),
      lastUsedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateApiKey(id, data));
  } catch (e) { next(e); }
}

export async function deleteApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteApiKey(id));
  } catch (e) { next(e); }
}
