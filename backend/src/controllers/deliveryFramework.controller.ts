import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/deliveryFramework.service.js';
import { successResponse } from '../utils/response.js';

export async function createRepository(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ step: z.number(), category: z.string(), name: z.string(), description: z.string().optional(), url: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createRepository(d.step, d.category, d.name, d.description, d.url), 201);
  } catch (e) { next(e); }
}
export async function listRepositories(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRepositories(typeof req.query.category === 'string' ? req.query.category : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function markPopulated(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ artifactCount: z.number() }).parse(req.body);
    successResponse(res, await svc.markPopulated(Number(req.params.id), d.artifactCount));
  } catch (e) { next(e); }
}
export async function addRefImpl(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ repoId: z.number(), artifact: z.string(), pattern: z.string().optional(), contentUrl: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addReferenceImplementation(d.repoId, d.artifact, d.pattern, d.contentUrl), 201);
  } catch (e) { next(e); }
}
export async function listRefImpls(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listReferenceImplementations(req.query.repoId ? Number(req.query.repoId) : undefined)); } catch (e) { next(e); }
}
export async function createPipelineStage(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), stage: z.string().optional(), gatePassed: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.createPipelineStage(d.name, d.stage, d.gatePassed), 201);
  } catch (e) { next(e); }
}
export async function listPipelines(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPipelines(typeof req.query.stage === 'string' ? req.query.stage : undefined)); } catch (e) { next(e); }
}
export async function setGatePassed(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ passed: z.boolean() }).parse(req.body);
    successResponse(res, await svc.setGatePassed(Number(req.params.id), d.passed));
  } catch (e) { next(e); }
}
export async function createEvolutionReview(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ reviewType: z.string(), period: z.string(), findings: z.array(z.record(z.string(), z.unknown())).optional(), actions: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createEvolutionReview(d.reviewType, d.period, d.findings, d.actions), 201);
  } catch (e) { next(e); }
}
export async function completeEvolutionReview(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.completeEvolutionReview(Number(req.params.id))); } catch (e) { next(e); }
}
export async function listEvolutionReviews(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listEvolutionReviews(typeof req.query.reviewType === 'string' ? req.query.reviewType : undefined)); } catch (e) { next(e); }
}
