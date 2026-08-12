import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { SecurityDomain as PrismaSecurityDomain, SecurityEventSeverity as PrismaSecurityEventSeverity } from '@prisma/client';
import * as svc from '../services/attackPrediction.service.js';
import { successResponse } from '../utils/response.js';

// Native Prisma enums keep controller output types identical to service input
// types (plain z.enum() literals are not assignable to Prisma's branded enums)
const SecurityDomain = z.nativeEnum(PrismaSecurityDomain);
const SecurityEventSeverity = z.nativeEnum(PrismaSecurityEventSeverity);

export async function createAttackPrediction(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      domain: SecurityDomain,
      targetEntityType: z.string(),
      targetEntityId: z.number().int().optional(),
      attackProbability: z.number().int().min(0).max(100),
      riskScore: z.number().int().min(0).max(100),
      confidence: z.number().int().min(0).max(100),
      severity: SecurityEventSeverity.optional(),
      businessImpact: z.string().optional(),
      recommendedResponse: z.string().optional(),
      expectedTimeline: z.string().optional(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAttackPrediction(data), 201);
  } catch (e) { next(e); }
}

export async function listAttackPredictions(req: Request, res: Response, next: NextFunction) {
  try {
    const domain = typeof req.query.domain === 'string' ? req.query.domain as any : undefined;
    const targetEntityType = typeof req.query.targetEntityType === 'string' ? req.query.targetEntityType : undefined;
    const targetEntityId = typeof req.query.targetEntityId === 'string' ? Number(req.query.targetEntityId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const minRiskScore = typeof req.query.minRiskScore === 'string' ? Number(req.query.minRiskScore) : undefined;
    successResponse(res, await svc.listAttackPredictions(domain, targetEntityType, targetEntityId, status, minRiskScore));
  } catch (e) { next(e); }
}

export async function getAttackPrediction(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAttackPrediction(id));
  } catch (e) { next(e); }
}

export async function getHighRiskPredictions(req: Request, res: Response, next: NextFunction) {
  try {
    const minRiskScore = typeof req.query.minRiskScore === 'string' ? Number(req.query.minRiskScore) : 75;
    successResponse(res, await svc.getHighRiskPredictions(minRiskScore));
  } catch (e) { next(e); }
}

export async function getPredictionsByTarget(req: Request, res: Response, next: NextFunction) {
  try {
    const targetEntityType = z.string().parse(req.params.targetEntityType);
    const targetEntityId = z.number().parse(Number(req.params.targetEntityId));
    successResponse(res, await svc.getPredictionsByTarget(targetEntityType, targetEntityId));
  } catch (e) { next(e); }
}

export async function mitigatePrediction(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.mitigatePrediction(id));
  } catch (e) { next(e); }
}

export async function dismissPrediction(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.dismissPrediction(id));
  } catch (e) { next(e); }
}

export async function updateAttackPrediction(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      domain: SecurityDomain.optional(),
      targetEntityType: z.string().optional(),
      targetEntityId: z.number().int().optional(),
      attackProbability: z.number().int().min(0).max(100).optional(),
      riskScore: z.number().int().min(0).max(100).optional(),
      confidence: z.number().int().min(0).max(100).optional(),
      severity: SecurityEventSeverity.optional(),
      businessImpact: z.string().optional(),
      recommendedResponse: z.string().optional(),
      expectedTimeline: z.string().optional(),
      status: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAttackPrediction(id, data));
  } catch (e) { next(e); }
}

export async function deleteAttackPrediction(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAttackPrediction(id));
  } catch (e) { next(e); }
}
