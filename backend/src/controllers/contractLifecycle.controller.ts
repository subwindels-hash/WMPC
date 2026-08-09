import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/contractLifecycle.service.js';
import { successResponse } from '../utils/response.js';

export async function addClause(req: Request, res: Response, next: NextFunction) {
  try {
    const { contractId, clauseNumber, title, content, category, isStandard } = z.object({ contractId: z.number(), clauseNumber: z.number(), title: z.string(), content: z.string(), category: z.string().optional(), isStandard: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.addClause(contractId, clauseNumber, title, content, category, isStandard), 201);
  } catch (e) { next(e); }
}
export async function listClauses(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listClauses(Number(req.params.contractId))); } catch (e) { next(e); }
}
export async function versionContract(req: Request, res: Response, next: NextFunction) {
  try {
    const { contractId, version, changeSummary, contentUrl } = z.object({ contractId: z.number(), version: z.number(), changeSummary: z.string(), contentUrl: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.versionContract(contractId, version, changeSummary, (req as any).user?.userId, contentUrl), 201);
  } catch (e) { next(e); }
}
export async function addApproval(req: Request, res: Response, next: NextFunction) {
  try {
    const { contractId, approverId, level, comments } = z.object({ contractId: z.number(), approverId: z.number(), level: z.number().optional(), comments: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addApproval(contractId, approverId, level, comments), 201);
  } catch (e) { next(e); }
}
export async function listApprovals(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listApprovals(Number(req.params.contractId))); } catch (e) { next(e); }
}
export async function addObligation(req: Request, res: Response, next: NextFunction) {
  try {
    const { contractId, obligationType, description, dueDate, assigneeId } = z.object({ contractId: z.number(), obligationType: z.string(), description: z.string(), dueDate: z.string().optional(), assigneeId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.addObligation(contractId, obligationType, description, dueDate ? new Date(dueDate) : undefined, assigneeId), 201);
  } catch (e) { next(e); }
}
export async function listObligations(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listObligations(Number(req.params.contractId), typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function scheduleRenewal(req: Request, res: Response, next: NextFunction) {
  try {
    const { contractId, renewalType, noticeDays } = z.object({ contractId: z.number(), renewalType: z.string().optional(), noticeDays: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.scheduleRenewal(contractId, renewalType, noticeDays), 201);
  } catch (e) { next(e); }
}
export async function listRenewals(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRenewals(req.query.contractId ? Number(req.query.contractId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
