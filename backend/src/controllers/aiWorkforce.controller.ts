import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiWorkforce.service.js';
import { successResponse, paginationMeta } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function actor(req: Request): { userId: number } {
  const userId = (req as unknown as { user?: { userId?: number } }).user?.userId;
  if (!userId) throw Object.assign(new Error('Authentication required'), { statusCode: 401, code: 'UNAUTHORIZED' });
  return { userId };
}

export async function overview(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.workforceOverview()); } catch (e) { next(e); }
}

export async function listTasks(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      status: z.string().optional(),
      agentKey: z.string().optional(),
      page: z.coerce.number().optional(),
      limit: z.coerce.number().optional(),
      pendingApproval: z.coerce.boolean().optional(),
    }).parse(req.query);
    const result = await svc.listTasks(query);
    successResponse(res, result.tasks, 200, paginationMeta(result.page, result.limit, result.total));
  } catch (e) { next(e); }
}

export async function getTask(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getTask(Number(req.params.id))); } catch (e) { next(e); }
}

export async function submitTask(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      // `agentKey` and `agentType` are both accepted: task rows and the
      // /agents/:agentType routes expose the agent as `agentType`, so clients
      // naturally send that name. Before this, an `agentType`-only request was
      // silently stripped by Zod and routed to the default profile, which made
      // "run this on the fraud agent" quietly run on commerce-assistant.
      agentKey: z.string().optional(),
      agentType: z.string().optional(),
      message: z.string().min(1),
      idempotencyKey: z.string().min(8).max(200).optional(),
      sessionKey: z.string().max(200).optional(),
      parentTaskId: z.number().int().optional(),
      maxAttempts: z.number().int().min(1).max(5).optional(),
      customerUserId: z.number().int().positive().optional(),
      goalId: z.number().int().positive().optional(),
    }).parse(req.body);
    if (body.agentKey && body.agentType && body.agentKey !== body.agentType) {
      throw createError(400, 'CONFLICTING_AGENT', 'agentKey and agentType must identify the same agent');
    }
    const agentKey = body.agentKey ?? body.agentType;
    const result = await svc.submitTask(actor(req), { ...body, agentKey });
    successResponse(res, result, result.duplicate ? 200 : 201);
  } catch (e) { next(e); }
}

export async function approveTask(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ note: z.string().max(500).optional(), run: z.boolean().optional() }).parse(req.body ?? {});
    successResponse(res, await svc.approveTask(Number(req.params.id), actor(req), body));
  } catch (e) { next(e); }
}

export async function rejectTask(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await svc.rejectTask(Number(req.params.id), actor(req), body.note));
  } catch (e) { next(e); }
}

export async function runTask(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.runTask(Number(req.params.id), actor(req))); } catch (e) { next(e); }
}

export async function cancelTask(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await svc.cancelTask(Number(req.params.id), actor(req), body.reason));
  } catch (e) { next(e); }
}

export async function summarizeTask(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.summarizeTask(Number(req.params.id), actor(req))); } catch (e) { next(e); }
}

export async function handoffTask(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().min(3).max(500) }).parse(req.body);
    successResponse(res, await svc.handoffToHuman(Number(req.params.id), actor(req), body.reason));
  } catch (e) { next(e); }
}

export async function resumeSession(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await svc.resumeFromHuman(String(req.params.sessionKey), actor(req), body.note));
  } catch (e) { next(e); }
}

export async function auditTrail(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ taskId: z.coerce.number().optional(), limit: z.coerce.number().optional() }).parse(req.query);
    successResponse(res, await svc.workforceAudit(query.taskId, query.limit));
  } catch (e) { next(e); }
}

export async function runtimeStatus(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.runtimeStatus()); } catch (e) { next(e); }
}

export async function setAgentStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ status: z.enum(svc.AGENT_STATUSES) }).parse(req.body);
    successResponse(res, await svc.setAgentStatus(String(req.params.agentType), body.status, actor(req)));
  } catch (e) { next(e); }
}

export async function setAgentTool(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ tool: z.string().min(1), enabled: z.boolean() }).parse(req.body);
    successResponse(res, await svc.setAgentToolEnabled(String(req.params.agentType), body.tool, body.enabled, actor(req)));
  } catch (e) { next(e); }
}

// ============================================================
// AI Agent Ecosystem — Phase 2 (2026-11-21)
// Goals, collaboration, findings, learning, sweep and emergency
// halt. Same surface, same auth (ADMIN/SUPER_ADMIN via the router),
// same real-backend-only rule.
// ============================================================

import * as autonomy from '../services/aiAgentAutonomy.service.js';

export async function autonomyOverview(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await autonomy.autonomyOverview()); } catch (e) { next(e); }
}

export async function listGoals(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      status: z.string().optional(),
      page: z.coerce.number().optional(),
      limit: z.coerce.number().optional(),
    }).parse(req.query);
    const result = await autonomy.listGoals(query);
    successResponse(res, result.goals, 200, paginationMeta(result.page, result.limit, result.total));
  } catch (e) { next(e); }
}

export async function createGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      objective: z.string().min(4).max(4000),
      title: z.string().max(200).optional(),
      priority: z.enum(autonomy.GOAL_PRIORITIES).optional(),
      playbookKey: z.string().max(80).optional(),
      idempotencyKey: z.string().min(8).max(200).optional(),
    }).parse(req.body);
    const result = await autonomy.createGoal(actor(req), body);
    successResponse(res, result, result.duplicate ? 200 : 201);
  } catch (e) { next(e); }
}

export async function getGoal(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await autonomy.getGoal(Number(req.params.id))); } catch (e) { next(e); }
}

export async function approveGoalPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await autonomy.approveGoalPlan(Number(req.params.id), actor(req), body.note));
  } catch (e) { next(e); }
}

export async function rejectGoalPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await autonomy.rejectGoalPlan(Number(req.params.id), actor(req), body.note));
  } catch (e) { next(e); }
}

export async function runGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const goalId = Number(req.params.id);
    // Opt-in async: with AI_WORKFORCE_ASYNC=true a goal run (which executes
    // several sequential tasks) is queued instead of blocking the request.
    if (process.env.AI_WORKFORCE_ASYNC === 'true') {
      const { getAiWorkforceQueue } = await import('../queue/queueProducers.js');
      await getAiWorkforceQueue().add(`ai-goal-${goalId}`, { goalId } as never, { jobId: `ai-goal-${goalId}` });
      successResponse(res, { queued: true, goalId });
      return;
    }
    successResponse(res, await autonomy.runGoal(goalId, actor(req)));
  } catch (e) { next(e); }
}

export async function cancelGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await autonomy.cancelGoal(Number(req.params.id), actor(req), body.reason));
  } catch (e) { next(e); }
}

export async function listAgentMessages(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      goalId: z.coerce.number().optional(),
      kind: z.string().optional(),
      limit: z.coerce.number().optional(),
    }).parse(req.query);
    successResponse(res, await autonomy.listAgentMessages(query));
  } catch (e) { next(e); }
}

export async function listFindings(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      status: z.string().optional(),
      limit: z.coerce.number().optional(),
    }).parse(req.query);
    successResponse(res, await autonomy.listFindings(query));
  } catch (e) { next(e); }
}

export async function resolveFinding(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ action: z.enum(['ACKNOWLEDGE', 'DISMISS', 'ESCALATE', 'ACT']) }).parse(req.body);
    successResponse(res, await autonomy.resolveFinding(Number(req.params.id), actor(req), body.action));
  } catch (e) { next(e); }
}

export async function learningInsights(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({ limit: z.coerce.number().optional() }).parse(req.query);
    successResponse(res, await autonomy.learningInsights(query.limit));
  } catch (e) { next(e); }
}

export async function runSweep(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await autonomy.runAutonomousSweep(actor(req))); } catch (e) { next(e); }
}

export async function getHalt(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getWorkforceHaltState()); } catch (e) { next(e); }
}

export async function setHalt(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ halted: z.boolean(), reason: z.string().max(300).optional() }).parse(req.body);
    successResponse(res, await svc.setWorkforceHalt(actor(req), body.halted, body.reason));
  } catch (e) { next(e); }
}
