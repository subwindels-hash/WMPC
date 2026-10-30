import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/observability.service.js';
import { resolveAdminReadContext } from '../services/admin.service.js';
import { withTenantContext } from '../config/database.js';
import { successResponse } from '../utils/response.js';

export async function createLog(req: Request, res: Response, next: NextFunction) { try { const d=z.object({ service:z.string(), level:z.string(), message:z.string(), metadata:z.record(z.string(), z.unknown()).optional(), traceId:z.string().optional(), spanId:z.string().optional() }).parse(req.body); successResponse(res, await svc.createLog(d.service,d.level,d.message,d.metadata,d.traceId,d.spanId),201); } catch (e) { next(e); } }
export async function createMetric(req: Request, res: Response, next: NextFunction) { try { const d=z.object({ service:z.string(), metricName:z.string(), value:z.number(), labels:z.record(z.string(), z.unknown()).optional() }).parse(req.body); successResponse(res, await svc.createMetric(d.service,d.metricName,d.value,d.labels),201); } catch (e) { next(e); } }
export async function health(req: Request, res: Response, next: NextFunction) { try { const d=z.object({ service:z.string(), endpoint:z.string(), latencyMs:z.number(), errorRate:z.number(), details:z.record(z.string(), z.unknown()).optional() }).parse(req.body); successResponse(res, await svc.recordHealth(d.service,d.endpoint,d.latencyMs,d.errorRate,d.details)); } catch (e) { next(e); } }
export async function summary(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, svc.observabilitySummary()); } catch (e) { next(e); } }
export async function anomalies(_req: Request, res: Response, next: NextFunction) {
  try {
    const rows = await withTenantContext(resolveAdminReadContext(), (tx) =>
      tx.anomalyDetection.findMany({ orderBy: { detected_at: 'desc' }, take: 50 }),
    );
    successResponse(res, rows);
  } catch (e) { next(e); }
}
