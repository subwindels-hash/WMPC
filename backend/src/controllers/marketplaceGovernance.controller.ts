import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/marketplaceGovernance.service.js';
import { successResponse } from '../utils/response.js';

export async function createReviewCase(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ listingType: z.string(), listingId: z.number(), reviewType: z.string(), findings: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createReviewCase(d.listingType, d.listingId, d.reviewType, d.findings), 201);
  } catch (e) { next(e); }
}
export async function listReviewCases(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listReviewCases(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function resolveReviewCase(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ verdict: z.string() }).parse(req.body);
    successResponse(res, await svc.resolveReviewCase(Number(req.params.id), d.verdict, (req as any).user?.userId ?? 0));
  } catch (e) { next(e); }
}
