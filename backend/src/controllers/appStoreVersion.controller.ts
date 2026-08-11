import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/appStoreVersion.service.js';
import { successResponse } from '../utils/response.js';

export async function createAppStoreVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      appId: z.number(),
      version: z.string(),
      changelog: z.string().optional(),
      fileUrl: z.string().url().optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAppStoreVersion(data), 201);
  } catch (e) { next(e); }
}

export async function listAppStoreVersions(req: Request, res: Response, next: NextFunction) {
  try {
    const appId = typeof req.query.appId === 'string' ? Number(req.query.appId) : undefined;
    const isActive = req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined;
    successResponse(res, await svc.listAppStoreVersions(appId, isActive));
  } catch (e) { next(e); }
}

export async function getAppStoreVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAppStoreVersion(id));
  } catch (e) { next(e); }
}

export async function getAppStoreVersionByKey(req: Request, res: Response, next: NextFunction) {
  try {
    const appId = z.number().parse(Number(req.params.appId));
    const version = z.string().parse(req.params.version);
    successResponse(res, await svc.getAppStoreVersionByKey(appId, version));
  } catch (e) { next(e); }
}

export async function getLatestVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const appId = z.number().parse(Number(req.params.appId));
    successResponse(res, await svc.getLatestVersion(appId));
  } catch (e) { next(e); }
}

export async function updateAppStoreVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      version: z.string().optional(),
      changelog: z.string().optional(),
      fileUrl: z.string().url().optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAppStoreVersion(id, data));
  } catch (e) { next(e); }
}

export async function deleteAppStoreVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAppStoreVersion(id));
  } catch (e) { next(e); }
}
