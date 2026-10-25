import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/giftCardApiAdmin.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { numberParam } from '../utils/queryParams.js';

const approveSchema = z.object({ approved: z.boolean(), reason: z.string().max(500).optional() });
const configureSchema = z.object({
  is_active: z.boolean().optional(),
  scopes: z.array(z.string()).optional(),
  rate_limit_per_min: z.number().int().nullable().optional(),
  quota_per_day: z.number().int().nullable().optional(),
});

const accountSchema = z.object({
  api_access_enabled: z.boolean().optional(),
  sandbox_access_enabled: z.boolean().optional(),
  production_issuance_enabled: z.boolean().optional(),
  max_issue_amount: z.number().positive().nullable().optional(),
  daily_issue_limit: z.number().positive().nullable().optional(),
  allowed_currencies: z.array(z.string().length(3)).max(10).optional(),
  reason: z.string().max(500).optional(),
}).strict();

function adminId(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
  return req.user.userId;
}

export async function listApps(req: Request, res: Response, next: NextFunction) {
  try {
    const environment = req.query.environment === 'SANDBOX' || req.query.environment === 'PRODUCTION' ? req.query.environment : undefined;
    const approved = req.query.approved === 'true' ? true : req.query.approved === 'false' ? false : undefined;
    successResponse(res, await svc.listDeveloperApps({ environment, approved }));
  } catch (e) { next(e); }
}

export async function approveApp(req: Request, res: Response, next: NextFunction) {
  try {
    const input = approveSchema.parse(req.body);
    successResponse(res, await svc.setDeveloperApproval(adminId(req), Number(req.params.userId), input.approved, input.reason));
  } catch (e) { next(e); }
}

export async function configureApp(req: Request, res: Response, next: NextFunction) {
  try {
    const id = adminId(req);
    successResponse(res, await svc.configureDeveloperAccount(id, req.user?.roleName ?? 'SUPER_ADMIN', Number(req.params.userId), accountSchema.parse(req.body)));
  } catch (e) { next(e); }
}

export async function configureKey(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.configureApiKey(adminId(req), Number(req.params.keyId), configureSchema.parse(req.body)));
  } catch (e) { next(e); }
}

export async function revokeKey(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.revokeKeyAsAdmin(adminId(req), Number(req.params.keyId)));
  } catch (e) { next(e); }
}

export async function usageStats(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.apiUsageStats());
  } catch (e) { next(e); }
}

export async function auditLog(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.listApiAudit(numberParam(req.query.limit, 100, 1, 500)));
  } catch (e) { next(e); }
}
