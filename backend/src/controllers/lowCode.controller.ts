import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/lowCode.service.js';
import { successResponse } from '../utils/response.js';

export async function createApp(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), slug: z.string(), description: z.string().optional(), appType: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createApp({ ...d, ownerId: (req as any).user?.userId }), 201);
  } catch (e) { next(e); }
}
export async function listApps(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listApps()); } catch (e) { next(e); }
}
export async function addObject(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ appId: z.number(), name: z.string(), fields: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.addObject(d.appId, d.name, d.fields ?? []), 201);
  } catch (e) { next(e); }
}
export async function addPage(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ appId: z.number(), route: z.string(), blocks: z.array(z.record(z.string(), z.unknown())).optional(), isHome: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.addPage(d.appId, d.route, d.blocks ?? [], d.isHome), 201);
  } catch (e) { next(e); }
}
export async function addEndpoint(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ appId: z.number(), method: z.string(), path: z.string(), logic: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.addEndpoint(d.appId, d.method, d.path, d.logic), 201);
  } catch (e) { next(e); }
}
