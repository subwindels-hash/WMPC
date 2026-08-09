import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiAgentOs.service.js';
import { successResponse } from '../utils/response.js';

export async function createDepartment(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, slug, routingIntents, description } = z.object({ name: z.string(), slug: z.string(), routingIntents: z.array(z.string()), description: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createDepartment(name, slug, routingIntents, description), 201);
  } catch (e) { next(e); }
}
export async function listDepartments(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDepartments()); } catch (e) { next(e); }
}
export async function addMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, key, value, memoryType, importance, expiresAt } = z.object({ agentId: z.number(), key: z.string(), value: z.string(), memoryType: z.string().optional(), importance: z.number().optional(), expiresAt: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addMemory(agentId, key, value, memoryType, importance, expiresAt ? new Date(expiresAt) : undefined), 201);
  } catch (e) { next(e); }
}
export async function listMemories(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMemories(Number(req.params.agentId), typeof req.query.memoryType === 'string' ? req.query.memoryType : undefined)); } catch (e) { next(e); }
}
export async function addTool(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, toolName, description, permissions } = z.object({ agentId: z.number(), toolName: z.string(), description: z.string().optional(), permissions: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, await svc.addTool(agentId, toolName, description, permissions), 201);
  } catch (e) { next(e); }
}
export async function openSession(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, sessionKey, participants, context } = z.object({ agentId: z.number(), sessionKey: z.string(), participants: z.array(z.number()), context: z.record(z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.openSession(agentId, sessionKey, participants, context), 201);
  } catch (e) { next(e); }
}
export async function handoff(req: Request, res: Response, next: NextFunction) {
  try {
    const { toAgentId } = z.object({ toAgentId: z.number() }).parse(req.body);
    successResponse(res, await svc.handoffSession(Number(req.params.id), toAgentId), 201);
  } catch (e) { next(e); }
}
export async function addPromptVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, version, prompt, config } = z.object({ agentId: z.number(), version: z.number(), prompt: z.string(), config: z.record(z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.addPromptVersion(agentId, version, prompt, config, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function grantPermission(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, resource, action } = z.object({ agentId: z.number(), resource: z.string(), action: z.string() }).parse(req.body);
    successResponse(res, await svc.grantPermission(agentId, resource, action), 201);
  } catch (e) { next(e); }
}
export async function recordMetric(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, period, tasks, avgLatencyMs, successRate, costUnits } = z.object({ agentId: z.number(), period: z.string(), tasks: z.number(), avgLatencyMs: z.number(), successRate: z.number(), costUnits: z.number() }).parse(req.body);
    successResponse(res, await svc.recordMetric(agentId, period, tasks, avgLatencyMs, successRate, costUnits), 201);
  } catch (e) { next(e); }
}
export async function registerWorkforce(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.registerCustomerCareWorkforce(), 201); } catch (e) { next(e); }
}
