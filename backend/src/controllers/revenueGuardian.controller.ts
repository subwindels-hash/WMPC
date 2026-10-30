import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/revenueGuardian.service.js';
import { successResponse } from '../utils/response.js';

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.dashboardSnapshot(req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}
export async function registerWorkforce(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional() }).parse(req.body ?? {});
    successResponse(res, await svc.registerRevenueWorkforce(d.tenantId), 201);
  } catch (e) { next(e); }
}
export async function listWorkforce(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRevenueWorkforce()); } catch (e) { next(e); }
}
export async function upsertProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ customerId: z.number(), tenantId: z.number().optional(), totalOrders: z.number().optional(), totalInvoices: z.number().optional(), paidInvoices: z.number().optional(), unpaidInvoices: z.number().optional(), outstandingBalance: z.number().optional(), creditLimit: z.number().optional(), creditScore: z.number().optional(), avgPaymentDelayDays: z.number().optional(), lifetimeValue: z.number().optional(), revenueAtRisk: z.number().optional(), assignedAccountManagerId: z.number().optional(), assignedAiEmployeeId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.upsertCustomerProfile(d), 201);
  } catch (e) { next(e); }
}
export async function listProfiles(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCustomerProfiles(req.query.tenantId ? Number(req.query.tenantId) : undefined, typeof req.query.riskLevel === 'string' ? req.query.riskLevel : undefined)); } catch (e) { next(e); }
}
export async function updateRisk(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ signals: z.array(z.object({ factor: z.string(), weight: z.number(), score: z.number(), detail: z.string() })) }).parse(req.body);
    successResponse(res, await svc.updateCustomerRisk(Number(req.params.customerId), d.signals));
  } catch (e) { next(e); }
}
export async function createCase(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ customerId: z.number(), tenantId: z.number().optional(), invoiceRefs: z.array(z.string()).optional(), orderRefs: z.array(z.string()).optional(), outstandingAmount: z.number(), daysOverdue: z.number(), assignedAiEmployeeId: z.number().optional(), assignedAccountManagerId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createRecoveryCase(d), 201);
  } catch (e) { next(e); }
}
export async function listCases(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCases(req.query.tenantId ? Number(req.query.tenantId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined, typeof req.query.riskLevel === 'string' ? req.query.riskLevel : undefined)); } catch (e) { next(e); }
}
export async function updateCase(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ status: z.string(), recoveryAmount: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.updateCaseStatus(Number(req.params.id), d.status, d.recoveryAmount));
  } catch (e) { next(e); }
}
export async function createPromise(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ customerId: z.number(), tenantId: z.number().optional(), caseId: z.number().optional(), promisedAmount: z.number(), promisedDate: z.string(), customerNotes: z.string().optional(), collectionNotes: z.string().optional(), createdByType: z.string().optional(), aiEmployeeId: z.number().optional(), accountManagerId: z.number().optional(), aiConfidence: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createPromise({ ...d, promisedDate: new Date(d.promisedDate), createdBy: (req as any).user?.userId }), 201);
  } catch (e) { next(e); }
}
export async function listPromises(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPromises(req.query.customerId ? Number(req.query.customerId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function monitorPromises(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.monitorPromises()); } catch (e) { next(e); }
}
export async function recordActivity(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ caseId: z.number().optional(), tenantId: z.number().optional(), actorType: z.string(), actorId: z.number().optional(), action: z.string(), detail: z.string().optional(), result: z.string().optional(), workflowId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.recordActivity(d), 201);
  } catch (e) { next(e); }
}
export async function listActivities(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listActivities(req.query.caseId ? Number(req.query.caseId) : undefined, req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}
export async function createLeakage(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), alertType: z.string(), customerId: z.number().optional(), entityRef: z.string().optional(), amount: z.number().optional(), description: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createLeakageAlert(d), 201);
  } catch (e) { next(e); }
}
export async function listLeakage(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listLeakageAlerts(req.query.tenantId ? Number(req.query.tenantId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function resolveLeakage(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.resolveLeakageAlert(Number(req.params.id))); } catch (e) { next(e); }
}
export async function upsertForecast(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), period: z.string(), granularity: z.string().optional(), expectedCollections: z.number(), revenueAtRisk: z.number().optional(), recoveryProbability: z.number().optional(), expectedBadDebt: z.number().optional(), cashFlowImpact: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.upsertForecast(d), 201);
  } catch (e) { next(e); }
}
export async function listForecasts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listForecasts(req.query.tenantId ? Number(req.query.tenantId) : undefined, typeof req.query.granularity === 'string' ? req.query.granularity : undefined)); } catch (e) { next(e); }
}
export async function recordAging(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), period: z.string(), bucket: z.string(), amount: z.number(), count: z.number() }).parse(req.body);
    successResponse(res, await svc.recordAgingSnapshot(d), 201);
  } catch (e) { next(e); }
}
export async function listAging(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAgingSnapshots(req.query.tenantId ? Number(req.query.tenantId) : undefined, typeof req.query.period === 'string' ? req.query.period : undefined)); } catch (e) { next(e); }
}
export async function upsertConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), collectionPolicies: z.record(z.string(), z.unknown()).optional(), riskThresholds: z.record(z.string(), z.unknown()).optional(), reminderSchedule: z.record(z.string(), z.unknown()).optional(), contactFrequencyLimits: z.record(z.string(), z.unknown()).optional(), escalationRules: z.record(z.string(), z.unknown()).optional(), paymentPlanRules: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.upsertConfig(d), 201);
  } catch (e) { next(e); }
}
export async function getConfig(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getConfig(req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}
export async function createRecommendation(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), customerId: z.number().optional(), caseId: z.number().optional(), title: z.string(), detail: z.string().optional(), recommendedAction: z.string().optional(), expectedRecoveryMin: z.number().optional(), expectedRecoveryMax: z.number().optional(), confidence: z.number().optional(), priority: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createRecommendation(d), 201);
  } catch (e) { next(e); }
}
export async function listRecommendations(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRecommendations(req.query.tenantId ? Number(req.query.tenantId) : undefined, typeof req.query.priority === 'string' ? req.query.priority : undefined)); } catch (e) { next(e); }
}
export async function createSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), period: z.string(), summary: z.record(z.string(), z.unknown()), reportRefs: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, await svc.createExecutiveSummary(d), 201);
  } catch (e) { next(e); }
}
export async function listSummaries(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listExecutiveSummaries(req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}
