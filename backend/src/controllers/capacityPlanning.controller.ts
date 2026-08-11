import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/capacityPlanning.service.js';
import { successResponse } from '../utils/response.js';

export async function createCapacityPlanning(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      service: z.string(),
      currentCapacity: z.number().int().min(0),
      predictedCapacity: z.number().int().min(1),
      growthRate: z.number().optional(),
      period: z.string(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createCapacityPlanning(data), 201);
  } catch (e) { next(e); }
}

export async function listCapacityPlannings(req: Request, res: Response, next: NextFunction) {
  try {
    const service = typeof req.query.service === 'string' ? req.query.service : undefined;
    const period = typeof req.query.period === 'string' ? req.query.period : undefined;
    successResponse(res, await svc.listCapacityPlannings(service, period));
  } catch (e) { next(e); }
}

export async function getCapacityPlanning(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getCapacityPlanning(id));
  } catch (e) { next(e); }
}

export async function getCapacityPlanningByServicePeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const service = z.string().parse(req.params.service);
    const period = z.string().parse(req.params.period);
    successResponse(res, await svc.getCapacityPlanningByServicePeriod(service, period));
  } catch (e) { next(e); }
}

export async function getCapacityUtilization(req: Request, res: Response, next: NextFunction) {
  try {
    const service = z.string().parse(req.params.service);
    const period = z.string().parse(req.params.period);
    successResponse(res, await svc.getCapacityUtilization(service, period));
  } catch (e) { next(e); }
}

export async function getCapacityAlerts(req: Request, res: Response, next: NextFunction) {
  try {
    const threshold = typeof req.query.threshold === 'string' ? Number(req.query.threshold) : 80;
    successResponse(res, await svc.getCapacityAlerts(threshold));
  } catch (e) { next(e); }
}

export async function getCapacityHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const service = z.string().parse(req.params.service);
    successResponse(res, await svc.getCapacityHistory(service));
  } catch (e) { next(e); }
}

export async function updateCapacityPlanning(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      service: z.string().optional(),
      currentCapacity: z.number().int().min(0).optional(),
      predictedCapacity: z.number().int().min(1).optional(),
      growthRate: z.number().optional(),
      period: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateCapacityPlanning(id, data));
  } catch (e) { next(e); }
}

export async function deleteCapacityPlanning(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteCapacityPlanning(id));
  } catch (e) { next(e); }
}
