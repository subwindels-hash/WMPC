
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/customer360.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function getProfile(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getOrCreate360Profile(Number(req.params.userId))); } catch (e) { next(e); }
}
export async function timeline(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getTimeline(Number(req.params.userId), Number(req.query.limit)||50)); } catch (e) { next(e); }
}
const ticketSchema = z.object({ subject: z.string().trim().min(3).max(200), description: z.string().trim().min(10).max(5000), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional() });
export async function createTicket(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required');
    const { subject, description, priority } = ticketSchema.parse(req.body);
    successResponse(res, await svc.createSupportTicket(req.user.userId, subject, description, priority), 201);
  } catch (e) { next(e); }
}
export async function myTickets(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.listOwnSupportTickets(req.user.userId));
  } catch (e) { next(e); }
}

export async function supportQueue(req: Request, res: Response, next: NextFunction) {
  try {
    const filters = z.object({ status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional() }).parse(req.query);
    successResponse(res, await svc.listSupportQueue(filters));
  } catch (e) { next(e); }
}

const ticketIdSchema = z.coerce.number().int().positive();
export async function updateTicket(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const ticketId = ticketIdSchema.parse(req.params.id);
    const data = z.object({ status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(), assignedTo: z.number().int().positive().optional() }).refine((value) => value.status || value.assignedTo, 'Provide status or assignedTo').parse(req.body);
    successResponse(res, await svc.updateSupportTicket(ticketId, data, req.user.userId));
  } catch (e) { next(e); }
}

export async function escalateTicket(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const ticketId = ticketIdSchema.parse(req.params.id);
    const { reason } = z.object({ reason: z.string().trim().min(10).max(1000) }).parse(req.body);
    successResponse(res, await svc.escalateSupportTicket(ticketId, req.user.userId, reason), 201);
  } catch (e) { next(e); }
}

export async function churn(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.updateChurnPrediction(Number(req.params.userId), Number(req.query.daysSince)||30, Number(req.query.avgDays)||30, Number(req.query.satisfaction)||4)); } catch (e) { next(e); }
}
