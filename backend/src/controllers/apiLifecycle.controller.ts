import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/apiLifecycle.service.js';
import { successResponse } from '../utils/response.js';

export async function createApiLifecycle(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      apiId: z.number(),
      version: z.string(),
      stage: z.string(),
      status: z.string().optional(),
      publishedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createApiLifecycle(data), 201);
  } catch (e) { next(e); }
}

export async function listApiLifecycles(req: Request, res: Response, next: NextFunction) {
  try {
    const apiId = typeof req.query.apiId === 'string' ? Number(req.query.apiId) : undefined;
    const stage = typeof req.query.stage === 'string' ? req.query.stage : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listApiLifecycles(apiId, stage, status));
  } catch (e) { next(e); }
}

export async function getApiLifecycle(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getApiLifecycle(id));
  } catch (e) { next(e); }
}

export async function getApiLifecycleByVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const apiId = z.number().parse(Number(req.params.apiId));
    const version = z.string().parse(req.params.version);
    successResponse(res, await svc.getApiLifecycleByVersion(apiId, version));
  } catch (e) { next(e); }
}

export async function updateApiLifecycle(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      version: z.string().optional(),
      stage: z.string().optional(),
      status: z.string().optional(),
      publishedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateApiLifecycle(id, data));
  } catch (e) { next(e); }
}

export async function deleteApiLifecycle(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteApiLifecycle(id));
  } catch (e) { next(e); }
}
