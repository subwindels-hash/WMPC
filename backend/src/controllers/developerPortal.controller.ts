import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/developerPortal.service.js';
import { successResponse } from '../utils/response.js';

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const company = typeof req.body.companyName === 'string' ? req.body.companyName : undefined;
    successResponse(res, await svc.registerDeveloper(userId, company));
  } catch (e) { next(e); }
}

export async function createApp(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const schema = z.object({
      name: z.string().min(1).max(200),
      description: z.string().optional(),
      redirectUris: z.array(z.string()).optional(),
      scopes: z.array(z.string()).min(1),
    });
    successResponse(res, await svc.createApplication({ userId, ...schema.parse(req.body) }), 201);
  } catch (e) { next(e); }
}

export async function listApps(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    successResponse(res, await svc.listMyApplications(userId));
  } catch (e) { next(e); }
}

export async function rotateKeys(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const applicationId = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.rotateCredentials(applicationId, userId));
  } catch (e) { next(e); }
}

export async function checkHealth(req: Request, res: Response, next: NextFunction) {
  try {
    const apiKeyId = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.checkKeyHealth(apiKeyId));
  } catch (e) { next(e); }
}

export async function adminListApps(req: Request, res: Response, next: NextFunction) {
  try {
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.adminListApplications({ page, limit, status }));
  } catch (e) { next(e); }
}

export async function adminApproveApp(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.adminApproveApplication(id));
  } catch (e) { next(e); }
}