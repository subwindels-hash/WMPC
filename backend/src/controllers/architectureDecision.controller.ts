import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/architectureDecision.service.js';
import { successResponse } from '../utils/response.js';

export async function createArchitectureDecision(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      title: z.string(),
      status: z.string().optional(),
      context: z.string(),
      decision: z.string(),
      consequences: z.string().optional(),
      tags: z.array(z.string()).optional(),
      createdBy: z.number().int().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createArchitectureDecision(data), 201);
  } catch (e) { next(e); }
}

export async function listArchitectureDecisions(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
    const createdBy = typeof req.query.createdBy === 'string' ? Number(req.query.createdBy) : undefined;
    successResponse(res, await svc.listArchitectureDecisions(status, tag, createdBy));
  } catch (e) { next(e); }
}

export async function getArchitectureDecision(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getArchitectureDecision(id));
  } catch (e) { next(e); }
}

export async function updateArchitectureDecision(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      title: z.string().optional(),
      status: z.string().optional(),
      context: z.string().optional(),
      decision: z.string().optional(),
      consequences: z.string().optional(),
      tags: z.array(z.string()).optional(),
      createdBy: z.number().int().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateArchitectureDecision(id, data));
  } catch (e) { next(e); }
}

export async function deleteArchitectureDecision(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteArchitectureDecision(id));
  } catch (e) { next(e); }
}
