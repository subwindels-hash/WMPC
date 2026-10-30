import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/policyManagement.service.js';
import { successResponse } from '../utils/response.js';

export async function createVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const { policyId, version, content, effectiveFrom } = z.object({ policyId: z.number(), version: z.number(), content: z.string(), effectiveFrom: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createPolicyVersion(policyId, version, content, (req as any).user?.userId, effectiveFrom ? new Date(effectiveFrom) : undefined), 201);
  } catch (e) { next(e); }
}
export async function listVersions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPolicyVersions(Number(req.params.policyId))); } catch (e) { next(e); }
}
export async function addApproval(req: Request, res: Response, next: NextFunction) {
  try {
    const { policyId, approverId, level, comments } = z.object({ policyId: z.number(), approverId: z.number(), level: z.number().optional(), comments: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addPolicyApproval(policyId, approverId, level, comments), 201);
  } catch (e) { next(e); }
}
export async function listApprovals(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPolicyApprovals(Number(req.params.policyId))); } catch (e) { next(e); }
}
export async function recordEnforcement(req: Request, res: Response, next: NextFunction) {
  try {
    const { policyId, entityType, entityId, rule, enforced, result } = z.object({ policyId: z.number(), entityType: z.string(), entityId: z.number(), rule: z.string(), enforced: z.boolean(), result: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.recordEnforcement(policyId, entityType, entityId, rule, enforced, result), 201);
  } catch (e) { next(e); }
}
export async function listEnforcements(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listEnforcements(req.query.policyId ? Number(req.query.policyId) : undefined)); } catch (e) { next(e); }
}
export async function upsertDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const { period, policyCount, violations, openActions } = z.object({ period: z.string(), policyCount: z.number(), violations: z.number(), openActions: z.number() }).parse(req.body);
    successResponse(res, await svc.upsertComplianceDashboard(period, policyCount, violations, openActions), 201);
  } catch (e) { next(e); }
}
export async function attachEvidence(req: Request, res: Response, next: NextFunction) {
  try {
    const { policyId, evidenceType, fileUrl, description } = z.object({ policyId: z.number(), evidenceType: z.string(), fileUrl: z.string(), description: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.attachEvidence(policyId, evidenceType, fileUrl, description, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function listEvidence(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listEvidence(Number(req.params.policyId))); } catch (e) { next(e); }
}
