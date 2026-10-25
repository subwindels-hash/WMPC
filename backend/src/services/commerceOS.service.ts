import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient(prismaClientOptions());

// Session 20 — AI Agent OS (181), Digital Identity (182),
// Contract Lifecycle (184), Command Center (190).

// ------------------------------------------------------------------
// Module 46 (2026-08-12) — Commerce OS AI-workforce read posture.
// listAgents / listTasks are AUTH AI-agent consoles. Command-center
// dashboards / alerts are wrapped in module 48. Contract lists are
// wrapped in module 52. Identity lists are wrapped in module 54.
// ------------------------------------------------------------------
export function commerceOsAgentPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'commerceOS.admin',
    requestId: undefined,
  };
}

// ------------------------------------------------------------------
// Module 48 (2026-08-12) — Command-center dashboards / alerts are
// AUTH admin consoles. Distinct identity from the AI-agent catalog
// so module-46 pins stay at 2 commerceOsAgentPlatformContext wraps.
// ------------------------------------------------------------------
export function commerceOsCommandPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'commerceOS.command',
    requestId: undefined,
  };
}

// ------------------------------------------------------------------
// Module 52 (2026-08-12) — Contract-lifecycle list is an AUTH legal
// console. Distinct identity so module-46/48 pins stay put.
// ------------------------------------------------------------------
export function commerceOsLegalPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'commerceOS.legal',
    requestId: undefined,
  };
}

// ------------------------------------------------------------------
// Module 54 (2026-08-12) — Digital-identity catalog is an AUTH
// unscoped admin console. Distinct identity so module-46/48/52
// pins stay put.
// ------------------------------------------------------------------
export function commerceOsIdentityPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'commerceOS.identity',
    requestId: undefined,
  };
}

// ---- AI Agent OS (181) ----
export async function registerAgent(input: { name: string; agentType?: string; description?: string; config?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiAgent.create({ data: withTenantId({ name: input.name, agent_type: input.agentType ?? 'customer_support', description: input.description, config: (input.config ?? {}) as Prisma.InputJsonValue }) });
  });}
export async function listAgents(status?: string) {
  // Module 46 — AUTH admin AI-agent catalog (spans tenants).
  return withTenantContext(commerceOsAgentPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.aiAgent.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' } });
  });
}
export async function activateAgent(agentId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;
 return prisma.aiAgent.update({ where: { id: agentId }, data: { status: 'ACTIVE' } });
  });}
export async function dispatchTask(agentId: number, input: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  const agent = await prisma.aiAgent.findUnique({ where: { id: agentId } });
  if (!agent) throw createError(404, 'NOT_FOUND', 'Agent not found');
  if (agent.status !== 'ACTIVE') throw createError(400, 'NOT_ACTIVE', 'Agent is not active');
  return prisma.aiAgentTask.create({ data: withTenantId({ agent_id: agentId, input: input as Prisma.InputJsonValue }) });
  });}
export async function completeTask(taskId: number, output: Record<string, unknown>, costUnits: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  const updated = await prisma.aiAgentTask.update({ where: { id: taskId }, data: { output: output as Prisma.InputJsonValue, cost_units: costUnits, status: 'COMPLETED', completed_at: new Date() } });
  await prisma.aiAgent.update({ where: { id: updated.agent_id }, data: { tasks_completed: { increment: 1 } } }).catch(() => undefined);
  return updated;
  });}
export async function listTasks(agentId?: number, status?: string) {
  // Module 46 — AUTH admin AI-agent task console (spans tenants).
  return withTenantContext(commerceOsAgentPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.aiAgentTask.findMany({ where: { ...(agentId ? { agent_id: agentId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

// ---- Digital Identity (182) ----
export async function createIdentity(userId: number, did: string, input?: { walletAddress?: string; verificationLevel?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.digitalIdentity.create({ data: withTenantId({ user_id: userId, did, wallet_address: input?.walletAddress, verification_level: input?.verificationLevel ?? 'BASIC' }) });
  });}
export async function listIdentities(userId?: number) {
  // Module 54 — AUTH unscoped identity catalog (controller never passes userId).
  return withTenantContext(commerceOsIdentityPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.digitalIdentity.findMany({ where: userId ? { user_id: userId } : {}, orderBy: { created_at: 'desc' } });
  });
}
export async function addCredential(identityId: number, credential: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  const identity = await prisma.digitalIdentity.findUnique({ where: { id: identityId } });
  if (!identity) throw createError(404, 'NOT_FOUND', 'Identity not found');
  const creds = [...((identity.credentials as unknown[]) ?? []), credential];
  return prisma.digitalIdentity.update({ where: { id: identityId }, data: { credentials: creds as Prisma.InputJsonValue } });
  });}

// ---- Contract Lifecycle (184) ----
export async function createContract(input: { title: string; contractType?: string; counterparty: string; value?: number; fileUrl?: string; startDate?: string; endDate?: string; metadata?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.contract.create({ data: withTenantId({ title: input.title, contract_type: input.contractType ?? 'VENDOR_AGREEMENT', counterparty: input.counterparty, value: input.value, file_url: input.fileUrl, start_date: input.startDate ? new Date(input.startDate) : null, end_date: input.endDate ? new Date(input.endDate) : null, metadata: input.metadata as Prisma.InputJsonValue }) });
  });}
export async function listContracts(status?: string, contractType?: string) {
  // Module 52 — AUTH admin contract-lifecycle console (spans tenants).
  return withTenantContext(commerceOsLegalPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.contract.findMany({ where: { ...(status ? { status } : {}), ...(contractType ? { contract_type: contractType } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}
export async function executeContract(contractId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;
 return prisma.contract.update({ where: { id: contractId }, data: { status: 'EXECUTED' } });
  });}
/** Check if a contract is expired. Pure (unit-tested). */
export function isContractExpired(endDate: Date | null, now: Date = new Date()): boolean {
  return endDate !== null && endDate < now;
}

// ---- Command Center (190) ----
export async function createDashboard(input: { name: string; description?: string; widgets?: Array<Record<string, unknown>> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.commandCenterDashboard.create({ data: withTenantId({ name: input.name, description: input.description, widgets: (input.widgets ?? []) as Prisma.InputJsonValue }) });
  });}
export async function listDashboards() {
  // Module 48 — AUTH admin command-center dashboard catalog (spans tenants).
  return withTenantContext(commerceOsCommandPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.commandCenterDashboard.findMany({ where: { is_active: true }, orderBy: { name: 'asc' } });
  });
}
export async function createAlert(input: { severity?: string; source?: string; title: string; description: string; entityType?: string; entityId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.operationalAlert.create({ data: withTenantId({ severity: input.severity ?? 'MEDIUM', source: input.source ?? 'system', title: input.title, description: input.description, entity_type: input.entityType, entity_id: input.entityId }) });
  });}
export async function listAlerts(status?: string, severity?: string) {
  // Module 48 — AUTH admin operational-alert console (spans tenants).
  return withTenantContext(commerceOsCommandPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.operationalAlert.findMany({ where: { ...(status ? { status } : {}), ...(severity ? { severity } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}
export async function acknowledgeAlert(alertId: number, userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  // Only an ACTIVE alert can be acknowledged. The unconditional update this
  // replaces happily moved a RESOLVED incident back to ACKNOWLEDGED (leaving
  // `resolved_at` populated), so any caller could reopen a closed incident and
  // corrupt the operational history the readiness report reads.
  const claimed = await prisma.operationalAlert.updateMany({
    where: { id: alertId, status: 'ACTIVE' },
    data: { status: 'ACKNOWLEDGED', acknowledged_by: userId },
  });
  if (claimed.count === 0) {
    const existing = await prisma.operationalAlert.findUnique({ where: { id: alertId }, select: { status: true } });
    if (!existing) throw createError(404, 'ALERT_NOT_FOUND', 'Operational alert not found');
    throw createError(409, 'ALERT_NOT_ACKNOWLEDGEABLE', `Alert is already ${existing.status}`);
  }
  return prisma.operationalAlert.findUnique({ where: { id: alertId } });
  });}
export async function resolveAlert(alertId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commerceOS.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.operationalAlert.update({ where: { id: alertId }, data: { status: 'RESOLVED', resolved_at: new Date() } });
  });}
