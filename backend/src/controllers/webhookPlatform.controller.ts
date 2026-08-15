import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/webhookPlatform.service.js';
import { successResponse } from '../utils/response.js';

export async function getEvents(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, svc.getAvailableEvents()); } catch (e) { next(e); }
}
export async function createSub(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const schema = z.object({ url: z.string(), events: z.array(z.string()).min(1), secret: z.string().optional() });
    successResponse(res, await svc.createSubscription({ userId, ...schema.parse(req.body) }), 201);
  } catch (e) { next(e); }
}
export async function listMySubs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMySubscriptions(req.user!.userId)); } catch (e) { next(e); }
}
export async function updateSub(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({ url: z.string().optional(), events: z.array(z.string()).optional(), isActive: z.boolean().optional() });
    successResponse(res, await svc.updateSubscription(id, req.user!.userId, schema.parse(req.body)));
  } catch (e) { next(e); }
}
export async function deleteSub(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteSubscription(id, req.user!.userId));
  } catch (e) { next(e); }
}
export async function publishEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({ event: z.string(), payload: z.record(z.unknown()) });
    successResponse(res, await svc.publishEvent(schema.parse(req.body).event, schema.parse(req.body).payload));
  } catch (e) { next(e); }
}
export async function adminList(req: Request, res: Response, next: NextFunction) {
  try {
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    successResponse(res, await svc.adminListSubscriptions({ page, limit }));
  } catch (e) { next(e); }
}