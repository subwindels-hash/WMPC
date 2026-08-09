import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/schedulingCalendar.service.js';
import { successResponse } from '../utils/response.js';

export async function createResource(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, resourceType, capacity, timezone } = z.object({ name: z.string(), resourceType: z.string().optional(), capacity: z.number().optional(), timezone: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createResource(name, resourceType, capacity, timezone), 201);
  } catch (e) { next(e); }
}
export async function listResources(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listResources(typeof req.query.resourceType === 'string' ? req.query.resourceType : undefined)); } catch (e) { next(e); }
}
export async function createAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const { resourceId, ownerId, dayOfWeek, startTime, endTime, timezone } = z.object({ resourceId: z.number().optional(), ownerId: z.number().optional(), dayOfWeek: z.number(), startTime: z.string(), endTime: z.string(), timezone: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.upsertAvailability(resourceId, ownerId, dayOfWeek, startTime, endTime, timezone), 201);
  } catch (e) { next(e); }
}
export async function listAvailability(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAvailability(req.query.resourceId ? Number(req.query.resourceId) : undefined)); } catch (e) { next(e); }
}
export async function addRecurring(req: Request, res: Response, next: NextFunction) {
  try {
    const { eventId, frequency, interval, count, until } = z.object({ eventId: z.number(), frequency: z.string().optional().default('WEEKLY'), interval: z.number().optional().default(1), count: z.number().optional(), until: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addRecurringRule(eventId, frequency, interval, count, until ? new Date(until) : undefined), 201);
  } catch (e) { next(e); }
}
export async function createSync(req: Request, res: Response, next: NextFunction) {
  try {
    const { provider } = z.object({ provider: z.string().optional().default('google') }).parse(req.body);
    successResponse(res, await svc.createCalendarSync((req as any).user?.userId ?? 0, provider), 201);
  } catch (e) { next(e); }
}
export async function listSyncs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCalendarSyncs((req as any).user?.userId ?? 0)); } catch (e) { next(e); }
}
