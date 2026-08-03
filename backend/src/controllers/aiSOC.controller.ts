import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiSOC.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const eventSchema = z.object({
  domain: z.string(), severity: z.string(), entityType: z.string(), entityId: z.number().int().optional(),
  title: z.string(), description: z.string(), source: z.string().optional(), fraudAlertId: z.number().int().optional(),
});

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.socDashboard()); }
  catch (e) { next(e); }
}
export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.listSecurityEvents({ domain: typeof req.query.domain === 'string' ? req.query.domain : undefined, severity: typeof req.query.severity === 'string' ? req.query.severity : undefined, limit: req.query.limit ? Number(req.query.limit) : 100 })); }
  catch (e) { next(e); }
}
export async function createEvent(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const data = eventSchema.parse(req.body); successResponse(res, await svc.createSecurityEvent(data), 201); }
  catch (e) { next(e); }
}
export async function createIncident(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const data = z.object({ title: z.string(), severity: z.string().optional(), eventIds: z.array(z.number().int()).optional() }).parse(req.body); successResponse(res, await svc.createIncident(data), 201); }
  catch (e) { next(e); }
}
export async function resolveIncident(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const { resolution } = z.object({ resolution: z.string() }).parse(req.body); successResponse(res, await svc.resolveIncident(Number(req.params.id), resolution)); }
  catch (e) { next(e); }
}
export async function userRisk(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.computeUserRisk(Number(req.params.userId))); }
  catch (e) { next(e); }
}
