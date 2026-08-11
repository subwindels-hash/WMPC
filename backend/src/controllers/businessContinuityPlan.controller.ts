import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/businessContinuityPlan.service.js';
import { successResponse } from '../utils/response.js';

export async function createBusinessContinuityPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      description: z.string().optional(),
      rtoMinutes: z.number().int().min(1),
      rpoMinutes: z.number().int().min(1),
      steps: z.array(z.record(z.unknown())).optional(),
      isActive: z.boolean().optional(),
      lastTestedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createBusinessContinuityPlan(data), 201);
  } catch (e) { next(e); }
}

export async function listBusinessContinuityPlans(req: Request, res: Response, next: NextFunction) {
  try {
    const isActive = req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined;
    successResponse(res, await svc.listBusinessContinuityPlans(isActive));
  } catch (e) { next(e); }
}

export async function getBusinessContinuityPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getBusinessContinuityPlan(id));
  } catch (e) { next(e); }
}

export async function getBusinessContinuityPlanByName(req: Request, res: Response, next: NextFunction) {
  try {
    const name = z.string().parse(req.params.name);
    successResponse(res, await svc.getBusinessContinuityPlanByName(name));
  } catch (e) { next(e); }
}

export async function testBusinessContinuityPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.testBusinessContinuityPlan(id));
  } catch (e) { next(e); }
}

export async function activateBusinessContinuityPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.activateBusinessContinuityPlan(id));
  } catch (e) { next(e); }
}

export async function deactivateBusinessContinuityPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deactivateBusinessContinuityPlan(id));
  } catch (e) { next(e); }
}

export async function getPlansNeedingTesting(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getPlansNeedingTesting());
  } catch (e) { next(e); }
}

export async function updateBusinessContinuityPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      rtoMinutes: z.number().int().min(1).optional(),
      rpoMinutes: z.number().int().min(1).optional(),
      steps: z.array(z.record(z.unknown())).optional(),
      isActive: z.boolean().optional(),
      lastTestedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateBusinessContinuityPlan(id, data));
  } catch (e) { next(e); }
}

export async function deleteBusinessContinuityPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteBusinessContinuityPlan(id));
  } catch (e) { next(e); }
}
