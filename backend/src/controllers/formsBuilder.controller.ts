import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/formsBuilder.service.js';
import { successResponse } from '../utils/response.js';

export async function createTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, slug, category, fields } = z.object({ name: z.string(), slug: z.string(), category: z.string().optional(), fields: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createTemplate(name, slug, category ?? 'general', fields ?? [], (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function listTemplates(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTemplates(typeof req.query.category === 'string' ? req.query.category : undefined)); } catch (e) { next(e); }
}
export async function createFromTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const { templateId, name, slug } = z.object({ templateId: z.number(), name: z.string(), slug: z.string() }).parse(req.body);
    successResponse(res, await svc.createFormFromTemplate(templateId, name, slug), 201);
  } catch (e) { next(e); }
}
