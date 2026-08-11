import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/carbonGoal.service.js';
import { successResponse } from '../utils/response.js';

export async function createCarbonGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      year: z.number().int(),
      targetTons: z.number(),
      baselineTons: z.number(),
      currentTons: z.number().optional(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createCarbonGoal(data), 201);
  } catch (e) { next(e); }
}

export async function listCarbonGoals(req: Request, res: Response, next: NextFunction) {
  try {
    const year = typeof req.query.year === 'string' ? Number(req.query.year) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listCarbonGoals(year, status));
  } catch (e) { next(e); }
}

export async function getCarbonGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getCarbonGoal(id));
  } catch (e) { next(e); }
}

export async function getCarbonGoalByYear(req: Request, res: Response, next: NextFunction) {
  try {
    const year = z.number().parse(Number(req.params.year));
    successResponse(res, await svc.getCarbonGoalByYear(year));
  } catch (e) { next(e); }
}

export async function getLatestCarbonGoal(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getLatestCarbonGoal());
  } catch (e) { next(e); }
}

export async function getCarbonGoalProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getCarbonGoalProgress(id));
  } catch (e) { next(e); }
}

export async function getCarbonGoalsWithProgress(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getCarbonGoalsWithProgress());
  } catch (e) { next(e); }
}

export async function updateCurrentTons(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const tons = z.number().parse(req.body.tons);
    successResponse(res, await svc.updateCurrentTons(id, tons));
  } catch (e) { next(e); }
}

export async function updateCarbonGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      year: z.number().int().optional(),
      targetTons: z.number().optional(),
      baselineTons: z.number().optional(),
      currentTons: z.number().optional(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateCarbonGoal(id, data));
  } catch (e) { next(e); }
}

export async function deleteCarbonGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteCarbonGoal(id));
  } catch (e) { next(e); }
}
