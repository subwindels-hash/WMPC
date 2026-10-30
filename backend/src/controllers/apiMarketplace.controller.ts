import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/apiMarketplace.service.js';
import { successResponse } from '../utils/response.js';

export async function createApiMarketplace(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      apiId: z.number(),
      name: z.string(),
      description: z.string().optional(),
      pricing: z.record(z.string(), z.unknown()).optional(),
      isPublic: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createApiMarketplace(data), 201);
  } catch (e) { next(e); }
}

export async function listApiMarketplaces(req: Request, res: Response, next: NextFunction) {
  try {
    const apiId = typeof req.query.apiId === 'string' ? Number(req.query.apiId) : undefined;
    const isPublic = req.query.isPublic === 'true' ? true : req.query.isPublic === 'false' ? false : undefined;
    successResponse(res, await svc.listApiMarketplaces(apiId, isPublic));
  } catch (e) { next(e); }
}

export async function getApiMarketplace(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getApiMarketplace(id));
  } catch (e) { next(e); }
}

export async function getApiMarketplaceByApiId(req: Request, res: Response, next: NextFunction) {
  try {
    const apiId = z.number().parse(Number(req.params.apiId));
    successResponse(res, await svc.getApiMarketplaceByApiId(apiId));
  } catch (e) { next(e); }
}

export async function updateApiMarketplace(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      pricing: z.record(z.string(), z.unknown()).optional(),
      isPublic: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateApiMarketplace(id, data));
  } catch (e) { next(e); }
}

export async function deleteApiMarketplace(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteApiMarketplace(id));
  } catch (e) { next(e); }
}
