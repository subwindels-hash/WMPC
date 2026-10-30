import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/biReporting.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function listReports(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listBiReports(req.query.type as string)); } catch (e) { next(e); }
}

const reportSchema = z.object({ name: z.string().min(1), type: z.string().min(1), data: z.record(z.string(), z.unknown()) });

export async function createReport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { name, type, data } = reportSchema.parse(req.body);
    successResponse(res, await svc.createBiReport(name, type, data, req.user.userId), 201);
  } catch (e) { next(e); }
}

export async function revenueForecast(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.generateRevenueForecast(req.query.period as string || '2026-08', Number(req.query.predicted) || 0, Number(req.query.confidence) || 75)); } catch (e) { next(e); }
}

export async function marketplaceHealth(req: Request, res: Response, next: NextFunction) {
  try {
    const h = await svc.recordMarketplaceHealth(new Date(), {
      overallScore: Number(req.query.overall) || 75,
      vendorHealthAvg: Number(req.query.vendorAvg) || 80,
      inventoryHealth: Number(req.query.inventory) || 85,
      orderFulfillmentRate: Number(req.query.fulfillment) || 90,
      fraudRate: Number(req.query.fraud) || 2,
      operationalKpi: { uptime: 99.9, api_latency: 120, error_rate: 0.5 },
    });
    successResponse(res, h);
  } catch (e) { next(e); }
}

export async function scheduledReports(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listScheduledReports()); } catch (e) { next(e); }
}

export const scheduledReportSchema = z.object({
  name: z.string().trim().min(1).max(200),
  reportType: z.string().trim().min(1).max(100),
  // The dispatcher recognises exactly these three cadences; anything else used
  // to be accepted and silently fell back to "tomorrow", so a report labelled
  // QUARTERLY ran daily.
  schedule: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']),
  // A scheduled report with no recipients could never be delivered, yet it was
  // accepted, stored as active, and marked dispatched on every run.
  recipients: z.array(z.string().trim().email()).min(1, 'At least one recipient email is required').max(50),
});

export async function createScheduled(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createScheduledReport(scheduledReportSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function executiveSummary(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.executiveSummary()); } catch (e) { next(e); }
}
