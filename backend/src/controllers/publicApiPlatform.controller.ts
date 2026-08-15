import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/publicApiPlatform.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function getScopes(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, svc.getAllScopes()); } catch (e) { next(e); }
}

export async function getVersions(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getApiVersions()); } catch (e) { next(e); }
}

export async function getDocumentation(req: Request, res: Response, next: NextFunction) {
  try {
    const version = (req.query.version as 'v1' | 'v2') ?? 'v1';
    successResponse(res, svc.getApiDocumentation(version));
  } catch (e) { next(e); }
}

export async function createApiKey(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string().min(1).max(200),
      scopes: z.array(z.string()),
      rateLimit: z.number().int().positive().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createApiKeyWithScopes({
      userId: req.user!.userId,
      ...data,
    } as any), 201);
  } catch (e) { next(e); }
}

export async function authorizeOAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const schema = z.object({
      clientId: z.string(),
      redirectUri: z.string(),
      scopes: z.array(z.string()),
      state: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createOAuthAuthorization(userId, data));
  } catch (e) { next(e); }
}

export async function checkRateLimit(req: Request, res: Response, next: NextFunction) {
  try {
    const apiKeyId = z.number().parse(Number(req.params.apiKeyId));
    successResponse(res, await svc.checkRateLimit(apiKeyId));
  } catch (e) { next(e); }
}

export async function trackUsage(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      apiKeyId: z.number(),
      endpoint: z.string(),
      method: z.string(),
      statusCode: z.number(),
      durationMs: z.number(),
      ipAddress: z.string().optional(),
    });
    successResponse(res, await svc.trackApiUsage(schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function getUsageAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const days = typeof req.query.days === 'string' ? Number(req.query.days) : undefined;
    successResponse(res, await svc.getApiUsageAnalytics({ days }));
  } catch (e) { next(e); }
}