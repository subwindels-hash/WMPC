import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/anomalyDetection.service.js';
import { successResponse } from '../utils/response.js';

export async function createAnomalyDetection(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      entityType: z.string(),
      entityId: z.number(),
      detectionType: z.string(),
      anomalyScore: z.number().min(0).max(100),
      featureValues: z.record(z.number()).optional(),
      expectedValues: z.record(z.number()).optional(),
      deviations: z.record(z.number()).optional(),
      confidence: z.number().min(0).max(100),
      severity: z.string(),
      description: z.string().optional(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAnomalyDetection(data), 201);
  } catch (e) { next(e); }
}

export async function listAnomalyDetections(req: Request, res: Response, next: NextFunction) {
  try {
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : undefined;
    const entityId = typeof req.query.entityId === 'string' ? Number(req.query.entityId) : undefined;
    const severity = typeof req.query.severity === 'string' ? req.query.severity : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listAnomalyDetections(entityType, entityId, severity, status));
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
      entityType: z.string().optional(),
      entityId: z.number().optional(),
      detectionType: z.string().optional(),
      anomalyScore: z.number().min(0).max(100).optional(),
      featureValues: z.record(z.number()).optional(),
      expectedValues: z.record(z.number()).optional(),
      deviations: z.record(z.number()).optional(),
      confidence: z.number().min(0).max(100).optional(),
      severity: z.string().optional(),
      description: z.string().optional(),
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
