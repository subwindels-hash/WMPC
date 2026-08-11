import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/carbonFootprint.service.js';
import { successResponse } from '../utils/response.js';

export async function createCarbonFootprint(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      scope: z.string(),
      source: z.string(),
      co2eKg: z.number(),
      period: z.string(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createCarbonFootprint(data), 201);
  } catch (e) { next(e); }
}

export async function listCarbonFootprints(req: Request, res: Response, next: NextFunction) {
  try {
    const scope = typeof req.query.scope === 'string' ? req.query.scope : undefined;
    const source = typeof req.query.source === 'string' ? req.query.source : undefined;
    const period = typeof req.query.period === 'string' ? req.query.period : undefined;
    successResponse(res, await svc.listCarbonFootprints(scope, source, period));
  } catch (e) { next(e); }
}

export async function getCarbonFootprint(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getCarbonFootprint(id));
  } catch (e) { next(e); }
}

export async function getCarbonFootprintByKey(req: Request, res: Response, next: NextFunction) {
  try {
    const scope = z.string().parse(req.params.scope);
    const source = z.string().parse(req.params.source);
    const period = z.string().parse(req.params.period);
    successResponse(res, await svc.getCarbonFootprintByKey(scope, source, period));
  } catch (e) { next(e); }
}

export async function getTotalEmissions(req: Request, res: Response, next: NextFunction) {
  try {
    const period = z.string().parse(req.params.period);
    successResponse(res, await svc.getTotalEmissions(period));
  } catch (e) { next(e); }
}

export async function getEmissionsByScope(req: Request, res: Response, next: NextFunction) {
  try {
    const period = z.string().parse(req.params.period);
    successResponse(res, await svc.getEmissionsByScope(period));
  } catch (e) { next(e); }
}

export async function getEmissionsBySource(req: Request, res: Response, next: NextFunction) {
  try {
    const period = z.string().parse(req.params.period);
    successResponse(res, await svc.getEmissionsBySource(period));
  } catch (e) { next(e); }
}

export async function getEmissionsTrend(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getEmissionsTrend());
  } catch (e) { next(e); }
}

export async function getScopeEmissions(req: Request, res: Response, next: NextFunction) {
  try {
    const period = z.string().parse(req.params.period);
    successResponse(res, await svc.getScopeEmissions(period));
  } catch (e) { next(e); }
}

export async function updateCarbonFootprint(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      scope: z.string().optional(),
      source: z.string().optional(),
      co2eKg: z.number().optional(),
      period: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateCarbonFootprint(id, data));
  } catch (e) { next(e); }
}

export async function deleteCarbonFootprint(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteCarbonFootprint(id));
  } catch (e) { next(e); }
}
