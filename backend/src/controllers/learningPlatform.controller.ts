
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/learningPlatform.service.js';
import { successResponse } from '../utils/response.js';
export async function createPath(req: Request, res: Response, next: NextFunction) { try { const { name, description, courses, durationHours }=z.object({ name:z.string(), description:z.string().optional(), courses:z.array(z.object({ program_id:z.number(), order:z.number() })).optional(), durationHours:z.number().optional() }).parse(req.body); successResponse(res, await svc.createLearningPath(name,description,courses,durationHours),201); } catch (e) { next(e); } }
export async function createAssessment(req: Request, res: Response, next: NextFunction) { try { const { programId, title, questions, passingScore, durationMin }=z.object({ programId:z.number(), title:z.string(), questions:z.array(z.object({ q:z.string(), options:z.array(z.string()), answer:z.string(), points:z.number().optional() })), passingScore:z.number().optional(), durationMin:z.number().optional() }).parse(req.body); successResponse(res, await svc.createAssessment(programId,title,questions,passingScore,durationMin),201); } catch (e) { next(e); } }
