import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/accessibilityFramework.service.js';
import { successResponse } from '../utils/response.js';

export async function createAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ url: z.string(), violations: z.array(z.record(z.string(), z.unknown())), wcagVersion: z.string().optional(), level: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createAccessibilityAudit(d.url, d.violations, d.wcagVersion, d.level), 201);
  } catch (e) { next(e); }
}
export async function listAudits(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAccessibilityAudits(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
