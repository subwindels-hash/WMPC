import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/appPermission.service.js';
import { successResponse } from '../utils/response.js';

export async function createAppPermission(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      appId: z.number(),
      permission: z.string(),
      description: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAppPermission(data), 201);
  } catch (e) { next(e); }
}

export async function listAppPermissions(req: Request, res: Response, next: NextFunction) {
  try {
    const appId = typeof req.query.appId === 'string' ? Number(req.query.appId) : undefined;
    successResponse(res, await svc.listAppPermissions(appId));
  } catch (e) { next(e); }
}

export async function getAppPermission(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAppPermission(id));
  } catch (e) { next(e); }
}

export async function getAppPermissionByKey(req: Request, res: Response, next: NextFunction) {
  try {
    const appId = z.number().parse(Number(req.params.appId));
    const permission = z.string().parse(req.params.permission);
    successResponse(res, await svc.getAppPermissionByKey(appId, permission));
  } catch (e) { next(e); }
}

export async function updateAppPermission(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      permission: z.string().optional(),
      description: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAppPermission(id, data));
  } catch (e) { next(e); }
}

export async function deleteAppPermission(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAppPermission(id));
  } catch (e) { next(e); }
}
