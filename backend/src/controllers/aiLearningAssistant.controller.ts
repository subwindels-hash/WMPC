import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiLearningAssistant.service.js';
import { successResponse } from '../utils/response.js';

export async function createAiLearningAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      description: z.string().optional(),
      specialty: z.string().optional(),
      modelId: z.string().optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAiLearningAssistant(data), 201);
  } catch (e) { next(e); }
}

export async function listAiLearningAssistants(req: Request, res: Response, next: NextFunction) {
  try {
    const specialty = typeof req.query.specialty === 'string' ? req.query.specialty : undefined;
    const isActive = typeof req.query.isActive === 'string' ? req.query.isActive === 'true' : undefined;
    successResponse(res, await svc.listAiLearningAssistants(specialty, isActive));
  } catch (e) { next(e); }
}

export async function getAiLearningAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAiLearningAssistant(id));
  } catch (e) { next(e); }
}

export async function updateAiLearningAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      specialty: z.string().optional(),
      modelId: z.string().optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAiLearningAssistant(id, data));
  } catch (e) { next(e); }
}

export async function deleteAiLearningAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAiLearningAssistant(id));
  } catch (e) { next(e); }
}
