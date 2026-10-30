import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/governanceRepository.service.js';
import { successResponse } from '../utils/response.js';

export async function createSchema(req: Request, res: Response, next: NextFunction) {
  try {
    const { entityType, name, fields } = z.object({ entityType: z.string(), name: z.string(), fields: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createMetadataSchema(entityType, name, fields ?? []), 201);
  } catch (e) { next(e); }
}
export async function listSchemas(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMetadataSchemas(typeof req.query.entityType === 'string' ? req.query.entityType : undefined)); } catch (e) { next(e); }
}
export async function createPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, category, content } = z.object({ name: z.string(), category: z.string(), content: z.string() }).parse(req.body);
    successResponse(res, await svc.createPolicy(name, category, content, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function listPolicies(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPolicies(typeof req.query.category === 'string' ? req.query.category : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function createSop(req: Request, res: Response, next: NextFunction) {
  try {
    const { title, category, steps } = z.object({ title: z.string(), category: z.string().optional(), steps: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createSop(title, category ?? 'operations', steps ?? []), 201);
  } catch (e) { next(e); }
}
export async function listSops(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSops(typeof req.query.category === 'string' ? req.query.category : undefined)); } catch (e) { next(e); }
}
export async function createChecklist(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, regulation, items } = z.object({ name: z.string(), regulation: z.string(), items: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createChecklist(name, regulation, items ?? []), 201);
  } catch (e) { next(e); }
}
export async function listChecklists(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listChecklists(typeof req.query.regulation === 'string' ? req.query.regulation : undefined)); } catch (e) { next(e); }
}
export async function createRisk(req: Request, res: Response, next: NextFunction) {
  try {
    const { title, category, likelihood, impact, mitigation, owner } = z.object({ title: z.string(), category: z.string(), likelihood: z.number(), impact: z.number(), mitigation: z.string().optional(), owner: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createRisk(title, category, likelihood, impact, mitigation, owner), 201);
  } catch (e) { next(e); }
}
export async function listRisks(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRisks(typeof req.query.category === 'string' ? req.query.category : undefined)); } catch (e) { next(e); }
}
export async function addRadar(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, quadrant, ring, description } = z.object({ name: z.string(), quadrant: z.string(), ring: z.string().optional().default('ASSESS'), description: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addRadarEntry(name, quadrant, ring, description), 201);
  } catch (e) { next(e); }
}
export async function listRadar(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRadar(typeof req.query.quadrant === 'string' ? req.query.quadrant : undefined)); } catch (e) { next(e); }
}
