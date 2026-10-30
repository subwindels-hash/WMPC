import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiSOC.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { numberParam } from '../utils/queryParams.js';

const eventSchema = z.object({
  domain: z.string(), severity: z.string(), entityType: z.string(), entityId: z.number().int().optional(),
  title: z.string(), description: z.string(), source: z.string().optional(), fraudAlertId: z.number().int().optional(),
});

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.socDashboard()); }
  catch (e) { next(e); }
}
export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.listSecurityEvents({ domain: typeof req.query.domain === 'string' ? req.query.domain : undefined, severity: typeof req.query.severity === 'string' ? req.query.severity : undefined, limit: numberParam(req.query.limit, 100, 1, 500) })); }
  catch (e) { next(e); }
}
export async function createEvent(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const data = eventSchema.parse(req.body); successResponse(res, await svc.createSecurityEvent(data), 201); }
  catch (e) { next(e); }
}
export async function createIncident(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const data = z.object({ title: z.string(), severity: z.string().optional(), eventIds: z.array(z.number().int()).optional() }).parse(req.body); successResponse(res, await svc.createIncident(data), 201); }
  catch (e) { next(e); }
}
export async function resolveIncident(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const { resolution } = z.object({ resolution: z.string() }).parse(req.body); successResponse(res, await svc.resolveIncident(Number(req.params.id), resolution)); }
  catch (e) { next(e); }
}
export async function userRisk(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.computeUserRisk(Number(req.params.userId))); }
  catch (e) { next(e); }
}

// ---- Session 13 Deep Batch 2 — agents, feeds, predictions, responses, profiles, reports ----

const agentSchema = z.object({ name: z.string().min(1).max(80), domain: z.string(), metadata: z.record(z.string(), z.unknown()).optional() });

export async function listAgents(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.listAgents({ domain: typeof req.query.domain === 'string' ? req.query.domain : undefined, status: typeof req.query.status === 'string' ? req.query.status : undefined })); }
  catch (e) { next(e); }
}
export async function spawnAgent(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const data = agentSchema.parse(req.body); successResponse(res, await svc.spawnAgent(data), 201); }
  catch (e) { next(e); }
}
export async function heartbeatAgent(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const { action } = z.object({ action: z.string().optional() }).parse(req.body); successResponse(res, await svc.agentHeartbeat(Number(req.params.id), action)); }
  catch (e) { next(e); }
}
export async function retireAgent(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.retireAgent(Number(req.params.id))); }
  catch (e) { next(e); }
}

export async function listFeeds(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.listThreatFeeds()); }
  catch (e) { next(e); }
}
export async function registerFeed(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const data = z.object({ name: z.string().min(1), sourceType: z.string() }).parse(req.body); successResponse(res, await svc.registerThreatFeed(data), 201); }
  catch (e) { next(e); }
}
export async function updateFeed(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const data = z.object({ summary: z.record(z.string(), z.unknown()).optional(), status: z.string().optional() }).parse(req.body); successResponse(res, await svc.updateThreatFeed(Number(req.params.id), data)); }
  catch (e) { next(e); }
}

const predictionSchema = z.object({
  domain: z.string(), targetEntityType: z.string(), targetEntityId: z.number().int().optional(),
  signals: z.object({ failedLogins: z.number().min(0).optional().default(0), fraudAlerts: z.number().min(0).optional().default(0), anomalousBehavior: z.number().min(0).max(1).optional().default(0), deviceRisk: z.number().min(0).max(100).optional().default(0), priorAttacks: z.number().min(0).optional().default(0) }),
  businessImpact: z.string().optional(), recommendedResponse: z.string().optional(), expectedTimeline: z.string().optional(),
});

export async function listPredictions(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.listAttackPredictions({ status: typeof req.query.status === 'string' ? req.query.status : undefined, domain: typeof req.query.domain === 'string' ? req.query.domain : undefined })); }
  catch (e) { next(e); }
}
export async function createPrediction(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); const data = predictionSchema.parse(req.body); successResponse(res, await svc.createAttackPrediction(data), 201); }
  catch (e) { next(e); }
}

const responseSchema = z.object({
  domain: z.string(),
  action: z.discriminatedUnion('type', [
    z.object({ type: z.literal('FREEZE_WALLET'), userId: z.number().int() }),
    z.object({ type: z.literal('FREEZE_ESCROW'), escrowId: z.number().int() }),
    z.object({ type: z.literal('SUSPEND_USER'), userId: z.number().int() }),
    z.object({ type: z.literal('DISABLE_API_KEY'), apiKeyId: z.number().int().optional() }),
  ]),
  reason: z.string().min(1),
  triggeredBy: z.string().min(1),
});

export async function executeResponse(req: Request, res: Response, next: NextFunction) {
  try {
    svc.assertAdmin(req.user?.roleName || '');
    const data = responseSchema.parse(req.body);
    const result = await svc.executeAutomatedResponse(data);
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function upsertBehavior(req: Request, res: Response, next: NextFunction) {
  try {
    svc.assertAdmin(req.user?.roleName || '');
    const data = z.object({ userId: z.number().int(), profileType: z.string(), baseline: z.record(z.string(), z.unknown()), anomalyCount: z.number().int().min(0).optional().default(0) }).parse(req.body);
    successResponse(res, await svc.upsertBehaviorProfile(data.userId, data.profileType, data.baseline, data.anomalyCount));
  } catch (e) { next(e); }
}

export async function upsertDevice(req: Request, res: Response, next: NextFunction) {
  try {
    svc.assertAdmin(req.user?.roleName || '');
    const data = z.object({ userId: z.number().int(), fingerprint: z.string().min(1), riskScore: z.number().int().min(0).max(100).optional(), trusted: z.boolean().optional(), blocked: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.upsertDeviceProfile(data));
  } catch (e) { next(e); }
}

export async function listReports(req: Request, res: Response, next: NextFunction) {
  try { svc.assertAdmin(req.user?.roleName || ''); successResponse(res, await svc.listSecurityReports(typeof req.query.reportType === 'string' ? req.query.reportType : undefined)); }
  catch (e) { next(e); }
}
export async function generateReport(req: Request, res: Response, next: NextFunction) {
  try {
    svc.assertAdmin(req.user?.roleName || '');
    const data = z.object({ reportType: z.string(), periodStart: z.string().datetime(), periodEnd: z.string().datetime() }).parse(req.body);
    successResponse(res, await svc.generateSecurityReport({ reportType: data.reportType, periodStart: new Date(data.periodStart), periodEnd: new Date(data.periodEnd), generatedBy: req.user?.userId }), 201);
  } catch (e) { next(e); }
}
