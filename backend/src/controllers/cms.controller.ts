import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/cms.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const landingSchema = z.object({ slug: z.string().min(1), title: z.string().min(1), blocks: z.array(z.record(z.string(), z.unknown())).optional(), template: z.string().optional(), seo: z.record(z.string(), z.unknown()).optional(), abTestId: z.number().optional() });

export async function createLanding(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createLandingPage({ ...landingSchema.parse(req.body), createdBy: req.user.userId }), 201);
  } catch (e) { next(e); }
}

export async function listLanding(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listLandingPages(req.query.status as string)); } catch (e) { next(e); }
}

export async function publishLanding(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.publishLandingPage(Number(req.params.id))); } catch (e) { next(e); }
}

export async function listFaq(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listFaq(req.query.category as string)); } catch (e) { next(e); }
}

const faqSchema = z.object({ question: z.string().min(1), answer: z.string().min(1), category: z.string().optional(), order: z.number().optional() });
export async function createFaq(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.createFaq(faqSchema.parse(req.body)), 201); } catch (e) { next(e); }
}

const abSchema = z.object({ name: z.string().min(1), pageId: z.number().optional(), variants: z.array(z.object({ name: z.string(), blocks: z.unknown().optional(), weight: z.number() })), trafficSplit: z.record(z.string(), z.number()).optional() });
export async function createAbTest(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.createAbTest(abSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
