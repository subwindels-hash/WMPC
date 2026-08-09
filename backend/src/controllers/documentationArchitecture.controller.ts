import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/documentationArchitecture.service.js';
import { successResponse } from '../utils/response.js';

export async function createVolume(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ volume: z.number(), title: z.string(), description: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createVolume(d.volume, d.title, d.description), 201);
  } catch (e) { next(e); }
}
export async function listVolumes(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listVolumes()); } catch (e) { next(e); }
}
export async function addPage(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ volumeId: z.number(), title: z.string(), slug: z.string(), content: z.string() }).parse(req.body);
    successResponse(res, await svc.addDocPage(d.volumeId, d.title, d.slug, d.content), 201);
  } catch (e) { next(e); }
}
export async function listPages(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDocPages(Number(req.params.volumeId))); } catch (e) { next(e); }
}
