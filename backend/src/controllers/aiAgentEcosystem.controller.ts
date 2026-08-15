import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiAgentEcosystem.service.js';
import { successResponse } from '../utils/response.js';

// ---- Agent Registry ----

export async function listAgentRoles(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, svc.listAgentRoles()); } catch (e) { next(e); }
}

export async function registerAgent(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string().min(1).max(100),
      role: z.string(), // Should ideally be an enum from service, validated against AGENT_ROLES
      description: z.string().optional(),
      config: z.record(z.unknown()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createCommerceAgent(data), 201);
  } catch (e) { next(e); }
}

export async function listAgents(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const agentType = typeof req.query.agentType === 'string' ? req.query.agentType : undefined;
    successResponse(res, await svc.listCommerceAgents({ status, agentType }));
  } catch (e) { next(e); }
}

export async function toggleAgent(req: Request, res: Response, next: NextFunction) {
  try {
    const agentId = z.number().parse(Number(req.params.id));
    const { status } = z.object({ status: z.string() }).parse(req.body); // Status could be ACTIVE, PAUSED, REGISTERED, RETIRED
    successResponse(res, await svc.updateAgent(agentId, { status }));
  } catch (e) { next(e); }
  }

// ---- Agent Tools ----

export async function addTool(req: Request, res: Response, next: NextFunction) {
  try {
    const agentId = z.number().parse(Number(req.params.agentId));
    const schema = z.object({
      toolName: z.string().min(1),
      description: z.string().optional(),
      permissions: z.array(z.string()).optional(),
    });
    successResponse(res, await svc.addToolToAgent(agentId, schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listTools(req: Request, res: Response, next: NextFunction) {
  try {
    const agentId = z.number().parse(Number(req.params.agentId));
    successResponse(res, await svc.listAgentTools(agentId));
  } catch (e) { next(e); }
}

// ---- Agent Memory ----

export async function saveMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const agentId = z.number().parse(Number(req.params.agentId));
    const schema = z.object({
      key: z.string().min(1),
      value: z.string().min(1),
      memoryType: z.enum(['SHORT', 'LONG']).optional(),
      expiresAt: z.string().datetime().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.saveAgentMemory(agentId, data.key, data.value, data.memoryType, data.expiresAt ? new Date(data.expiresAt) : undefined), 201);
  } catch (e) { next(e); }
}

export async function getMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const agentId = z.number().parse(Number(req.params.agentId));
    const key = z.string().parse(req.params.key);
    successResponse(res, await svc.getAgentMemory(agentId, key));
  } catch (e) { next(e); }
}

// ---- Agent Sessions ----

export async function createSession(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      agentId: z.number().int(),
      userId: z.number().int().optional(),
      context: z.record(z.unknown()).optional(),
    });
    successResponse(res, await svc.createAgentSession(schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listSessions(req: Request, res: Response, next: NextFunction) {
  try {
    const agentId = typeof req.query.agentId === 'string' ? Number(req.query.agentId) : undefined;
    successResponse(res, await svc.listAgentSessions(agentId));
  } catch (e) { next(e); }
}

// ---- Agent Actions ----

export async function recordAction(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      agentId: z.number().int(),
      toolUsed: z.string(),
      input: z.record(z.unknown()),
      output: z.record(z.unknown()),
      status: z.string(),
      costUnits: z.number().int().optional(),
      userId: z.number().int().optional(),
    });
    successResponse(res, await svc.recordAgentAction(schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

// ---- Human Approval ----

export async function requestApproval(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      agentId: z.number().int(),
      taskId: z.number().int(),
      action: z.string(),
      reason: z.string(),
      userId: z.number().int().optional(),
    });
    successResponse(res, await svc.requestHumanApproval(schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listApprovalRequests(req: Request, res: Response, next: NextFunction) {
  try {
    const agentId = typeof req.query.agentId === 'string' ? Number(req.query.agentId) : undefined;
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listApprovalRequests({ agentId, userId, status }));
  } catch (e) { next(e); }
}

export async function resolveApproval(req: Request, res: Response, next: NextFunction) {
  try {
    const requestId = z.number().parse(Number(req.params.id));
    const { decision, notes } = z.object({
      decision: z.enum(['APPROVED', 'REJECTED']),
      notes: z.string().optional(),
    }).parse(req.body);
    successResponse(res, await svc.approveOrRejectApproval(requestId, req.user!.userId, decision, notes));
  } catch (e) { next(e); }
}
