import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiCommunityAssistant.service.js';
import { successResponse } from '../utils/response.js';

export async function createAiCommunityAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    // Q&A interaction log: matches the authoritative ai_community_assistants model
    const schema = z.object({
      query: z.string(),
      response: z.string(),
      context: z.record(z.string(), z.unknown()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAiCommunityAssistant(data), 201);
  } catch (e) { next(e); }
}

export async function listAiCommunityAssistants(req: Request, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    successResponse(res, await svc.listAiCommunityAssistants(search, limit));
  } catch (e) { next(e); }
}

export async function getAiCommunityAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAiCommunityAssistant(id));
  } catch (e) { next(e); }
}

export async function updateAiCommunityAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      query: z.string().optional(),
      response: z.string().optional(),
      context: z.record(z.string(), z.unknown()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAiCommunityAssistant(id, data));
  } catch (e) { next(e); }
}

export async function deleteAiCommunityAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAiCommunityAssistant(id));
  } catch (e) { next(e); }
}

export async function toggleAiCommunityAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const isActive = z.boolean().parse(req.body.isActive);
    successResponse(res, await svc.toggleAiCommunityAssistant(id, isActive));
  } catch (e) { next(e); }
}
