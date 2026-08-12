import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/anomalyDetection.service.js';
import { successResponse } from '../utils/response.js';

export async function createAnomalyDetection(req: Request, res: Response, next: NextFunction) {
  try {
    // metric-centric: matches the authoritative anomaly_detections model
    const schema = z.object({
      metricName: z.string(),
      expectedValue: z.number(),
      actualValue: z.number(),
      severity: z.string(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAnomalyDetection(data), 201);
  } catch (e) { next(e); }
}

export async function listAnomalyDetections(req: Request, res: Response, next: NextFunction) {
  try {
    const metricName = typeof req.query.metricName === 'string' ? req.query.metricName : undefined;
    const severity = typeof req.query.severity === 'string' ? req.query.severity : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listAnomalyDetections(metricName, severity, status));
  } catch (e) { next(e); }
}

export async function getAnomalyDetection(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAnomalyDetection(id));
  } catch (e) { next(e); }
}

export async function updateAnomalyDetection(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      metricName: z.string().optional(),
      expectedValue: z.number().optional(),
      actualValue: z.number().optional(),
      severity: z.string().optional(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAnomalyDetection(id, data));
  } catch (e) { next(e); }
}

export async function deleteAnomalyDetection(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAnomalyDetection(id));
  } catch (e) { next(e); }
}

export async function getHighSeverityAnomalies(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getHighSeverityAnomalies());
  } catch (e) { next(e); }
}

export async function resolveAnomaly(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const resolutionNote = typeof req.body.resolutionNote === 'string' ? req.body.resolutionNote : undefined;
    successResponse(res, await svc.resolveAnomaly(id, resolutionNote));
  } catch (e) { next(e); }
}

export async function markAsFalsePositive(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const reason = typeof req.body.reason === 'string' ? req.body.reason : undefined;
    successResponse(res, await svc.markAsFalsePositive(id, reason));
  } catch (e) { next(e); }
}

export async function getAnomalyStatistics(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getAnomalyStatistics());
  } catch (e) { next(e); }
}
