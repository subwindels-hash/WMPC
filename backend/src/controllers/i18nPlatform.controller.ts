import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/i18nPlatform.service.js';
import { successResponse } from '../utils/response.js';

export async function storeMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ sourceLocale: z.string(), targetLocale: z.string(), sourceText: z.string(), translatedText: z.string() }).parse(req.body);
    successResponse(res, await svc.storeTranslationMemory(d.sourceLocale, d.targetLocale, d.sourceText, d.translatedText), 201);
  } catch (e) { next(e); }
}
export async function listMemories(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTranslationMemories(typeof req.query.sourceLocale === 'string' ? req.query.sourceLocale : undefined, typeof req.query.targetLocale === 'string' ? req.query.targetLocale : undefined)); } catch (e) { next(e); }
}
export async function createJob(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ entityType: z.string(), entityIds: z.array(z.number()), sourceLocale: z.string(), targetLocales: z.array(z.string()), method: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createTranslationJob(d.entityType, d.entityIds, d.sourceLocale, d.targetLocales, d.method, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function listJobs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTranslationJobs(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
