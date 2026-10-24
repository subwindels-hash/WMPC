import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/developerPlatform.service.js';
import * as publicApi from '../services/giftCardPublicApi.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const keySchema = z.object({
  name: z.string().min(1),
  scopes: z.array(z.string()).optional(),
  environment: z.enum(['SANDBOX', 'PRODUCTION']).optional(),
});
const hookSchema = z.object({ url: z.string().url().max(2048), events: z.array(z.string()).max(20).optional() });

export async function createKey(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required');
    const input = keySchema.parse(req.body);
    // Scoped creation lives in the public-API layer (environment separation,
    // audit logging, allowed-scope filtering). Secret is returned ONCE.
    const result = await publicApi.createScopedApiKey(req.user.userId, {
      name: input.name,
      scopes: input.scopes ?? [],
      environment: input.environment ?? 'SANDBOX',
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}
export async function listKeys(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listApiKeys(req.user.userId)); } catch (e) { next(e); } }
export async function revokeKey(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required');
    // Instant, audited revocation (shared with the super-admin kill switch).
    successResponse(res, await publicApi.revokeScopedApiKey(req.user.userId, Number(req.params.id)));
  } catch (e) { next(e); }
}
export async function rotateKey(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required');
    // Rotation issues a new secret for the same key record (shown ONCE).
    successResponse(res, await publicApi.rotateApiKey(req.user.userId, Number(req.params.id)));
  } catch (e) { next(e); }
}
export async function createHook(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.createWebhook(req.user.userId, hookSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function deleteHook(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.deleteWebhook(req.user.userId, Number(req.params.id))); } catch (e) { next(e); } }
export async function rotateHookSecret(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.rotateWebhookSecret(req.user.userId, Number(req.params.id))); } catch (e) { next(e); } }
export async function listHooks(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listWebhooks(req.user.userId)); } catch (e) { next(e); } }
export async function productionAccessRequest(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required');
    const input = z.object({ organization_name: z.string().max(200).optional() }).parse(req.body ?? {});
    successResponse(res, await publicApi.requestProductionAccess(req.user.userId, { organizationName: input.organization_name }));
  } catch (e) { next(e); }
}
export async function usage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required');
    successResponse(res, await publicApi.getDeveloperUsage(req.user.userId));
  } catch (e) { next(e); }
}
