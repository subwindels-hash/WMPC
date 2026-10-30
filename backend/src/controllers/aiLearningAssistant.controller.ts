import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiLearningAssistant.service.js';
import { successResponse } from '../utils/response.js';

export async function createAiLearningAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    // per-user Q&A interaction log: matches the authoritative ai_learning_assistants model
    const schema = z.object({
      userId: z.number(),
      query: z.string(),
      response: z.string(),
      context: z.record(z.string(), z.unknown()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAiLearningAssistant(data), 201);
  } catch (e) { next(e); }
}

export async function listAiLearningAssistants(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    successResponse(res, await svc.listAiLearningAssistants(userId, search));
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
      query: z.string().optional(),
      response: z.string().optional(),
      context: z.record(z.string(), z.unknown()).optional(),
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
