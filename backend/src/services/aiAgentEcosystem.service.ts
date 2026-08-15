import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 276 — AI Commerce Agent Ecosystem (Part XXI)
// Framework for AI agents operating within commerce contexts.
// Agents have roles, tools, permissions, and memory.
// Strict controls on sensitive actions (DB, payments).
// ============================================================

export const AGENT_ROLES = ['CUSTOMER_SUPPORT', 'SALES_ASSISTANT', 'PRODUCT_RESEARCH', 'VENDOR_SUPPORT', 'MARKETING', 'INVENTORY_MANAGEMENT', 'FRAUD_ANALYSIS', 'ORDER_PROCESSING', 'COMMERCE_ANALYTICS'] as const;
export type AgentRole = typeof AGENT_ROLES[number];

export function listAgentRoles() { return AGENT_ROLES.map(role => ({ role, label: role.replace(/_/g, ' ').toLowerCase() })); }

// ---- Agent Registry ----

export async function createCommerceAgent(input: { name: string; role: AgentRole; description?: string; config?: Record<string, unknown> }) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    const existing = await dbtx.aiAgent.findFirst({ where: { name: input.name } });
    if (existing) throw createError(409, 'ALREADY_EXISTS', 'Agent with this name already exists');

    return dbtx.aiAgent.create({
      data: withTenantId({
        name: input.name,
        agent_type: input.role,
        description: input.description,
        config: (input.config ?? {}) as any,
        status: 'REGISTERED', // Default status
      }),
    });
  });
}

export async function listCommerceAgents(opts: { status?: string; agentType?: string }) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    const where: any = {};
    if (opts.status) where.status = opts.status;
    if (opts.agentType) where.agent_type = opts.agentType;

    return dbtx.aiAgent.findMany({ where, orderBy: { name: 'asc' } });
  });
}

export async function getAgent(agentId: number) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    return dbtx.aiAgent.findUniqueOrThrow({ where: { id: agentId } });
  });
}

export async function updateAgent(agentId: number, input: { name?: string; description?: string; config?: Record<string, unknown>; status?: string }) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    const data: any = {};
    if (input.name) data.name = input.name;
    if (input.description) data.description = input.description;
    if (input.config) data.config = input.config;
    if (input.status) data.status = input.status;
    return dbtx.aiAgent.update({ where: { id: agentId }, data });
  });
}

// ---- Agent Tools & Permissions ----

export async function addToolToAgent(agentId: number, input: { toolName: string; description?: string; permissions?: string[] }) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    const agent = await dbtx.aiAgent.findUnique({ where: { id: agentId } });
    if (!agent) throw createError(404, 'AGENT_NOT_FOUND', 'AI Agent not found');

    const existingTool = await dbtx.aiAgentTool.findFirst({ where: { agent_id: agentId, tool_name: input.toolName } });
    if (existingTool) throw createError(409, 'TOOL_ALREADY_ADDED', 'Tool already associated with this agent');

    return dbtx.aiAgentTool.create({
      data: {
        agent_id: agentId,
        tool_name: input.toolName,
        description: input.description,
        permissions: (input.permissions ?? []) as any,
      },
    });
  });
}

export async function listAgentTools(agentId: number) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    return dbtx.aiAgentTool.findMany({ where: { agent_id: agentId }, orderBy: { tool_name: 'asc' } });
  });
}

// ---- Agent Memory ----

export async function saveAgentMemory(agentId: number, key: string, value: string, memoryType = 'SHORT', expiresAt?: Date) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    const data: any = { agent_id: agentId, key, value, memory_type: memoryType, importance: 1 };
    if (expiresAt) data.expires_at = expiresAt;
    return dbtx.aiAgentMemory.upsert({
      where: { agent_id_key: { agent_id: agentId, key } },
      update: data,
      create: data,
    });
  });
}

export async function getAgentMemory(agentId: number, key: string) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    const memory = await dbtx.aiAgentMemory.findFirst({ where: { agent_id: agentId, key } });
    return memory?.value ?? null;
  });
}

// ---- Agent Sessions & Actions ----

export async function createAgentSession(input: { agentId: number; userId?: number; context?: Record<string, unknown> }) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    return dbtx.aiAgentSession.create({
      data: withTenantId({
        agent_id: input.agentId,
        session_key: crypto.randomUUID(),
        user_id: input.userId,
        context: (input.context ?? {}) as any,
        status: 'OPEN',
      }),
    });
  });
}

export async function listAgentSessions(agentId?: number) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    const where: any = {};
    if (agentId) where.agent_id = agentId;
    return dbtx.aiAgentSession.findMany({ where, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function recordAgentAction(input: { agentId: number; userId?: number; toolUsed: string; input: Record<string, unknown>; output: Record<string, unknown>; status: string; costUnits?: number }) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    return dbtx.aiAgentTask.create({
      data: withTenantId({
        agent_id: input.agentId,
        input: input.input as any,
        output: input.output as any,
        status: input.status,
        tool_used: input.toolUsed,
        cost_units: input.costUnits ?? 0,
        user_id: input.userId, // track action originator if available
      }),
    });
  });
}

// ---- Human approval for sensitive actions ----

export async function requestHumanApproval(input: { agentId: number; taskId: number; action: string; reason: string; userId?: number }) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    return dbtx.agentApprovalRequest.create({
      data: withTenantId({
        agent_id: input.agentId,
        task_id: input.taskId,
        action: input.action,
        reason: input.reason,
        requested_by_user_id: input.userId,
        status: 'PENDING',
      }),
    });
  });
}

export async function listApprovalRequests(opts: { status?: string; agentId?: number; userId?: number }) {
  const where: any = { status: 'PENDING' };
  if (opts.agentId) where.agent_id = opts.agentId;
  if (opts.userId) where.requested_by_user_id = opts.userId;
  if (opts.status) where.status = opts.status;

  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    return dbtx.agentApprovalRequest.findMany({ where, include: { agent: { select: { name: true } } }, orderBy: { created_at: 'desc' } });
  });
}

export async function approveOrRejectApproval(requestId: number, approvingUserId: number, decision: 'APPROVED' | 'REJECTED', notes?: string) {
  return withTenantContext(getServiceContext('aiAgentEcosystem.service'), async (dbtx) => {
    const request = await dbtx.agentApprovalRequest.findUnique({ where: { id: requestId }, include: { task: true } });
    if (!request) throw createError(404, 'NOT_FOUND', 'Approval request not found');
    if (request.status !== 'PENDING') throw createError(400, 'ALREADY_RESOLVED', 'Approval request already resolved');
    if (!request.task) throw createError(400, 'TASK_NOT_FOUND', 'Associated task not found');

    await dbtx.agentApprovalRequest.update({
      where: { id: requestId },
      data: { status: decision, notes, approved_by: approvingUserId, approved_at: new Date() },
    });

    // Update task status and potentially trigger continuation
    await dbtx.aiAgentTask.update({ where: { id: request.task_id }, data: { status: decision === 'APPROVED' ? 'COMPLETED' : 'FAILED' } });

    return { success: true, decision };
  });
}
