import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/amlTransactionMonitoring.service.js';
import { successResponse } from '../utils/response.js';

export async function createAmlTransactionMonitoring(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      transactionId: z.string(),
      userId: z.number(),
      amount: z.number(),
      currency: z.string().length(3),
      riskScore: z.number().min(0).max(100),
      riskLevel: z.string(),
      monitoringType: z.string(),
      details: z.record(z.unknown()).optional(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAmlTransactionMonitoring(data), 201);
  } catch (e) { next(e); }
}

export async function listAmlTransactionMonitoring(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const riskLevel = typeof req.query.riskLevel === 'string' ? req.query.riskLevel : undefined;
    const monitoringType = typeof req.query.monitoringType === 'string' ? req.query.monitoringType : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listAmlTransactionMonitoring(userId, riskLevel, monitoringType, status));
  } catch (e) { next(e); }
}

export async function getAmlTransactionMonitoring(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAmlTransactionMonitoring(id));
  } catch (e) { next(e); }
}

export async function updateAmlTransactionMonitoring(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      transactionId: z.string().optional(),
      userId: z.number().optional(),
      amount: z.number().optional(),
      currency: z.string().length(3).optional(),
      riskScore: z.number().min(0).max(100).optional(),
      riskLevel: z.string().optional(),
      monitoringType: z.string().optional(),
      details: z.record(z.unknown()).optional(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAmlTransactionMonitoring(id, data));
  } catch (e) { next(e); }
}

export async function deleteAmlTransactionMonitoring(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAmlTransactionMonitoring(id));
  } catch (e) { next(e); }
}

export async function getHighRiskAmlTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const threshold = typeof req.query.threshold === 'string' ? Number(req.query.threshold) : 70;
    successResponse(res, await svc.getHighRiskAmlTransactions(threshold));
  } catch (e) { next(e); }
}

export async function getAmlStatistics(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getAmlStatistics());
  } catch (e) { next(e); }
}
