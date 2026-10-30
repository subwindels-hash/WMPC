import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiModelVersion.service.js';
import { successResponse } from '../utils/response.js';

export async function createAiModelVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      modelId: z.number(),
      version: z.string(),
      description: z.string().optional(),
      config: z.record(z.string(), z.unknown()).optional(),
      performanceMetrics: z.record(z.string(), z.number()).optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAiModelVersion(data), 201);
  } catch (e) { next(e); }
}

export async function listAiModelVersions(req: Request, res: Response, next: NextFunction) {
  try {
    const modelId = typeof req.query.modelId === 'string' ? Number(req.query.modelId) : undefined;
    const isActive = typeof req.query.isActive === 'string' ? req.query.isActive === 'true' : undefined;
    successResponse(res, await svc.listAiModelVersions(modelId, isActive));
  } catch (e) { next(e); }
}

export async function getAiModelVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAiModelVersion(id));
  } catch (e) { next(e); }
}

export async function updateAiModelVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      modelId: z.number().optional(),
      version: z.string().optional(),
      description: z.string().optional(),
      config: z.record(z.string(), z.unknown()).optional(),
      performanceMetrics: z.record(z.string(), z.number()).optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAiModelVersion(id, data));
  } catch (e) { next(e); }
}

export async function deleteAiModelVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAiModelVersion(id));
  } catch (e) { next(e); }
}

export async function getLatestModelVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const modelId = z.number().parse(Number(req.params.modelId));
    successResponse(res, await svc.getLatestModelVersion(modelId));
  } catch (e) { next(e); }
}
