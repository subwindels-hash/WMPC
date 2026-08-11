import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiCommunityAssistant.service.js';
import { successResponse } from '../utils/response.js';

export async function createAiCommunityAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      description: z.string().optional(),
      communityId: z.number().optional(),
      capabilities: z.array(z.string()),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAiCommunityAssistant(data), 201);
  } catch (e) { next(e); }
}

export async function listAiCommunityAssistants(req: Request, res: Response, next: NextFunction) {
  try {
    const communityId = typeof req.query.communityId === 'string' ? Number(req.query.communityId) : undefined;
    const isActive = typeof req.query.isActive === 'string' ? req.query.isActive === 'true' : undefined;
    successResponse(res, await svc.listAiCommunityAssistants(communityId, isActive));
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
      name: z.string().optional(),
      description: z.string().optional(),
      communityId: z.number().optional(),
      capabilities: z.array(z.string()).optional(),
      isActive: z.boolean().optional(),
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
