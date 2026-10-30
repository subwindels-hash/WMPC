import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/assessment.service.js';
import { successResponse } from '../utils/response.js';

export async function createAssessment(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      programId: z.number(),
      title: z.string(),
      questions: z.array(z.record(z.string(), z.unknown())).optional(),
      passingScore: z.number().int().min(0).max(100).optional(),
      durationMin: z.number().int().min(1).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAssessment(data), 201);
  } catch (e) { next(e); }
}

export async function listAssessments(req: Request, res: Response, next: NextFunction) {
  try {
    const programId = typeof req.query.programId === 'string' ? Number(req.query.programId) : undefined;
    successResponse(res, await svc.listAssessments(programId));
  } catch (e) { next(e); }
}

export async function getAssessment(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAssessment(id));
  } catch (e) { next(e); }
}

export async function updateAssessment(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      programId: z.number().optional(),
      title: z.string().optional(),
      questions: z.array(z.record(z.string(), z.unknown())).optional(),
      passingScore: z.number().int().min(0).max(100).optional(),
      durationMin: z.number().int().min(1).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAssessment(id, data));
  } catch (e) { next(e); }
}

export async function deleteAssessment(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAssessment(id));
  } catch (e) { next(e); }
}
