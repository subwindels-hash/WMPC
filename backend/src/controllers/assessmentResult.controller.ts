import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/assessmentResult.service.js';
import { successResponse } from '../utils/response.js';

export async function createAssessmentResult(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      assessmentId: z.number(),
      userId: z.number(),
      score: z.number().min(0).max(100),
      answers: z.record(z.string(), z.unknown()).optional(),
      passed: z.boolean().optional(),
      completedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAssessmentResult(data), 201);
  } catch (e) { next(e); }
}

export async function listAssessmentResults(req: Request, res: Response, next: NextFunction) {
  try {
    const assessmentId = typeof req.query.assessmentId === 'string' ? Number(req.query.assessmentId) : undefined;
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const passed = req.query.passed === 'true' ? true : req.query.passed === 'false' ? false : undefined;
    successResponse(res, await svc.listAssessmentResults(assessmentId, userId, passed));
  } catch (e) { next(e); }
}

export async function getAssessmentResult(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAssessmentResult(id));
  } catch (e) { next(e); }
}

export async function getAssessmentResultByUser(req: Request, res: Response, next: NextFunction) {
  try {
    const assessmentId = z.number().parse(Number(req.params.assessmentId));
    const userId = z.number().parse(Number(req.params.userId));
    successResponse(res, await svc.getAssessmentResultByUser(assessmentId, userId));
  } catch (e) { next(e); }
}

export async function updateAssessmentResult(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      score: z.number().min(0).max(100).optional(),
      answers: z.record(z.string(), z.unknown()).optional(),
      passed: z.boolean().optional(),
      completedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAssessmentResult(id, data));
  } catch (e) { next(e); }
}

export async function deleteAssessmentResult(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAssessmentResult(id));
  } catch (e) { next(e); }
}
