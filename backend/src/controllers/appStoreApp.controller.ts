import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/appStoreApp.service.js';
import { successResponse } from '../utils/response.js';

export async function createAppStoreApp(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      slug: z.string(),
      appType: z.string().optional(),
      developer: z.string(),
      version: z.string().optional(),
      description: z.string().optional(),
      config: z.record(z.string(), z.unknown()).optional(),
      permissions: z.array(z.string()).optional(),
      rating: z.number().optional(),
      installCount: z.number().int().optional(),
      isVerified: z.boolean().optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAppStoreApp(data), 201);
  } catch (e) { next(e); }
}

export async function listAppStoreApps(req: Request, res: Response, next: NextFunction) {
  try {
    const appType = typeof req.query.appType === 'string' ? req.query.appType : undefined;
    const developer = typeof req.query.developer === 'string' ? req.query.developer : undefined;
    const isActive = req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined;
    const isVerified = req.query.isVerified === 'true' ? true : req.query.isVerified === 'false' ? false : undefined;
    successResponse(res, await svc.listAppStoreApps(appType, developer, isActive, isVerified));
  } catch (e) { next(e); }
}

export async function getAppStoreApp(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAppStoreApp(id));
  } catch (e) { next(e); }
}

export async function getAppStoreAppBySlug(req: Request, res: Response, next: NextFunction) {
  try {
    const slug = z.string().parse(req.params.slug);
    successResponse(res, await svc.getAppStoreAppBySlug(slug));
  } catch (e) { next(e); }
}

export async function incrementInstallCount(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.incrementInstallCount(id));
  } catch (e) { next(e); }
}

export async function updateAppStoreApp(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      slug: z.string().optional(),
      appType: z.string().optional(),
      developer: z.string().optional(),
      version: z.string().optional(),
      description: z.string().optional(),
      config: z.record(z.string(), z.unknown()).optional(),
      permissions: z.array(z.string()).optional(),
      rating: z.number().optional(),
      installCount: z.number().int().optional(),
      isVerified: z.boolean().optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAppStoreApp(id, data));
  } catch (e) { next(e); }
}

export async function deleteAppStoreApp(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAppStoreApp(id));
  } catch (e) { next(e); }
}
