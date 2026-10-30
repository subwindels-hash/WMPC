import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/knowledgeLearning.service.js';
import { successResponse } from '../utils/response.js';

export async function createTutorial(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ title: z.string(), audience: z.string(), category: z.string(), contentUrl: z.string().optional(), durationMin: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createTutorial(d.title, d.audience, d.category, d.contentUrl, d.durationMin), 201);
  } catch (e) { next(e); }
}
export async function listTutorials(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTutorials(typeof req.query.audience === 'string' ? req.query.audience : undefined, typeof req.query.category === 'string' ? req.query.category : undefined)); } catch (e) { next(e); }
}
export async function createAssessment(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ title: z.string(), skill: z.string(), questions: z.array(z.record(z.string(), z.unknown())), passingScore: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createSkillAssessment(d.title, d.skill, d.questions, d.passingScore), 201);
  } catch (e) { next(e); }
}
export async function recordAttempt(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ passed: z.boolean() }).parse(req.body);
    successResponse(res, await svc.recordAssessmentAttempt(Number(req.params.id), d.passed));
  } catch (e) { next(e); }
}
export async function listAssessments(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSkillAssessments(typeof req.query.skill === 'string' ? req.query.skill : undefined)); } catch (e) { next(e); }
}
