import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/apiMonetization.service.js';
import { successResponse } from '../utils/response.js';

export async function createApiMonetization(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      apiId: z.number(),
      pricingModel: z.string().optional(),
      price: z.number().optional(),
      currency: z.string().length(3).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createApiMonetization(data), 201);
  } catch (e) { next(e); }
}

export async function listApiMonetizations(req: Request, res: Response, next: NextFunction) {
  try {
    const apiId = typeof req.query.apiId === 'string' ? Number(req.query.apiId) : undefined;
    const pricingModel = typeof req.query.pricingModel === 'string' ? req.query.pricingModel : undefined;
    successResponse(res, await svc.listApiMonetizations(apiId, pricingModel));
  } catch (e) { next(e); }
}

export async function getApiMonetization(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getApiMonetization(id));
  } catch (e) { next(e); }
}

export async function getApiMonetizationByApiId(req: Request, res: Response, next: NextFunction) {
  try {
    const apiId = z.number().parse(Number(req.params.apiId));
    successResponse(res, await svc.getApiMonetizationByApiId(apiId));
  } catch (e) { next(e); }
}

export async function updateApiMonetization(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      pricingModel: z.string().optional(),
      price: z.number().optional(),
      currency: z.string().length(3).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateApiMonetization(id, data));
  } catch (e) { next(e); }
}

export async function deleteApiMonetization(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteApiMonetization(id));
  } catch (e) { next(e); }
}
