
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
const ticketSchema = z.object({ subject: z.string().min(1), description: z.string().min(1), priority: z.string().optional() });
export async function createTicket(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required');
    const { subject, description, priority } = ticketSchema.parse(req.body);
    successResponse(res, await svc.createSupportTicket(req.user.userId, subject, description, priority), 201);
  } catch (e) { next(e); }
}
export async function churn(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.updateChurnPrediction(Number(req.params.userId), Number(req.query.daysSince)||30, Number(req.query.avgDays)||30, Number(req.query.satisfaction)||4)); } catch (e) { next(e); }
}
