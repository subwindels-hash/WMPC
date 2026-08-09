import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/engineeringBlueprint.service.js';
import { successResponse } from '../utils/response.js';

export async function createStandard(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ step: z.number(), category: z.string(), title: z.string(), description: z.string().optional(), docUrl: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createStandard(d.step, d.category, d.title, d.description, d.docUrl), 201);
  } catch (e) { next(e); }
}
export async function listStandards(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listStandards(typeof req.query.category === 'string' ? req.query.category : undefined)); } catch (e) { next(e); }
}
