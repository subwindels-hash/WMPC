import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/innovationLab.service.js';
import { successResponse } from '../utils/response.js';

export async function createProject(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), description: z.string().optional(), aiModels: z.array(z.string()).optional(), featureFlags: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, await svc.createProject(d.name, d.description, (req as any).user?.userId, d.aiModels, d.featureFlags), 201);
  } catch (e) { next(e); }
}
export async function listProjects(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listProjects(typeof req.query.stage === 'string' ? req.query.stage : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function advanceStage(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ nextStage: z.string() }).parse(req.body);
    successResponse(res, await svc.advanceStage(Number(req.params.id), d.nextStage));
  } catch (e) { next(e); }
}
export async function createBeta(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ projectId: z.number(), name: z.string(), maxParticipants: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createBeta(d.projectId, d.name, d.maxParticipants), 201);
  } catch (e) { next(e); }
}
export async function joinBeta(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ feedback: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.joinBeta(Number(req.params.id), d.feedback), 201);
  } catch (e) { next(e); }
}
