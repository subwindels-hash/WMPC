import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/apiGateway.service.js';
import { successResponse } from '../utils/response.js';

export async function createApiGateway(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      endpoint: z.string().url(),
      targetService: z.string(),
      config: z.record(z.string(), z.unknown()).optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createApiGateway(data), 201);
  } catch (e) { next(e); }
}

export async function listApiGateways(req: Request, res: Response, next: NextFunction) {
  try {
    const isActive = req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined;
    successResponse(res, await svc.listApiGateways(isActive));
  } catch (e) { next(e); }
}

export async function getApiGateway(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getApiGateway(id));
  } catch (e) { next(e); }
}

export async function updateApiGateway(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      endpoint: z.string().url().optional(),
      targetService: z.string().optional(),
      config: z.record(z.string(), z.unknown()).optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateApiGateway(id, data));
  } catch (e) { next(e); }
}

export async function deleteApiGateway(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteApiGateway(id));
  } catch (e) { next(e); }
}
