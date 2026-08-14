import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 48 (2026-08-12) — Workflow / Governance read posture.
// listWorkflows / listRuns / listVersions / auditLogs are AUTH
// ADMIN+ consoles (GET /workflows, GET /workflows/runs). The
// catalog spans tenants — constructed directly (ambient ALS
// always wins inside getServiceContext). seedExampleWorkflows
// stays a seed writer.
// ------------------------------------------------------------------
export function workflowPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'workflow.admin',
    requestId: undefined,
  };
}

// Session 15 — Step 139: Workflow Automation Platform.
// BPMN-inspired: triggers → nodes (conditional/event/AI decision/human approval/timer/scheduled/retry/rollback) → runs + versioning + audit + example workflows.

export async function createWorkflow(creatorId: number, input: { name: string; trigger: string; nodes?: Array<Record<string, unknown>> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('workflow.service'), async (dbtx) => {
  const prisma = dbtx;

  const wf = await prisma.workflow.create({ data: withTenantId({ name: input.name, trigger: input.trigger as never, nodes: (input.nodes ?? []) as never, created_by: creatorId }) });
  // Create initial version + audit
  await prisma.workflowVersion.create({ data: withTenantId({ workflow_id: wf.id, version: 1, nodes: (input.nodes ?? []) as any, changelog: 'Initial version', created_by: creatorId }) });
  await prisma.workflowAuditLog.create({ data: withTenantId({ workflow_id: wf.id, action: 'CREATED', actor: `user:${creatorId}`, metadata: { name: input.name } as any }) });
  return wf;
  });}
export async function listWorkflows(opts: { activeOnly?: boolean } = {}) {
  // Module 48 — AUTH admin workflow catalog (spans tenants).
  return withTenantContext(workflowPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.workflow.findMany({ where: opts.activeOnly ? { is_active: true } : {}, orderBy: { created_at: 'desc' } });
  });
}
/** Trigger a workflow run for a given entity context. */
export async function triggerWorkflow(trigger: string, context: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('workflow.service'), async (dbtx) => {
  const prisma = dbtx;

  const wf = await prisma.workflow.findFirst({ where: { trigger: trigger as never, is_active: true }, orderBy: { version: 'desc' } });
  if (!wf) return null; // no active workflow for this trigger
  const run = await prisma.workflowRun.create({ data: withTenantId({ workflow_id: wf.id, context: context as never, status: 'RUNNING' }) });
  await prisma.workflowAuditLog.create({ data: withTenantId({ workflow_id: wf.id, run_id: run.id, action: 'STARTED', actor: 'system', metadata: context as any }) });
  return run;
  });}
export async function listRuns(workflowId?: number, limit = 20) {
  // Module 48 — AUTH admin workflow-run console (spans tenants).
  return withTenantContext(workflowPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.workflowRun.findMany({ where: workflowId ? { workflow_id: workflowId } : {}, orderBy: { started_at: 'desc' }, take: limit });
  });
}
/** Validate a workflow node graph (basic: must have at least one node, each node has a type). Pure (unit-tested). */
export function validateWorkflowNodes(nodes: Array<Record<string, unknown>>): { ok: boolean; error?: string } {
  if (!Array.isArray(nodes) || nodes.length === 0) return { ok: false, error: 'Workflow must have at least one node' };
  const validTypes = ['action', 'condition', 'timer', 'approval', 'ai_decision', 'event', 'human_approval', 'scheduled', 'retry', 'rollback'];
  for (let i = 0; i < nodes.length; i++) {
    const type = nodes[i].type;
    if (!type || !validTypes.includes(String(type))) return { ok: false, error: `Node ${i + 1}: invalid type "${type}"` };
  }
  return { ok: true };
}

export function retryBackoff(attempt: number, baseMs = 1000): number {
  return Math.round(baseMs * Math.pow(2, attempt));
}

export function canRollback(status: string): boolean {
  return ['FAILED', 'COMPLETED'].includes(status);
}

export async function createVersion(workflowId: number, nodes: Array<Record<string, unknown>>, changelog: string, creatorId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('workflow.service'), async (dbtx) => {
  const prisma = dbtx;

  const wf = await prisma.workflow.findUnique({ where: { id: workflowId } });
  if (!wf) throw createError(404, 'NOT_FOUND', 'Workflow not found');
  const nextVersion = wf.version + 1;
  const [version, updatedWf] = await Promise.all([
    prisma.workflowVersion.create({ data: withTenantId({ workflow_id: workflowId, version: nextVersion, nodes: nodes as any, changelog, created_by: creatorId }) }),
    prisma.workflow.update({ where: { id: workflowId }, data: { nodes: nodes as any, version: nextVersion } }),
  ]);
  await prisma.workflowAuditLog.create({ data: withTenantId({ workflow_id: workflowId, action: 'VERSION_CREATED', actor: creatorId ? `user:${creatorId}` : 'system', metadata: { version: nextVersion, changelog } as any }) });
  return version;
  });}

export async function rollbackRun(runId: number, actor: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('workflow.service'), async (dbtx) => {
  const prisma = dbtx;

  const run = await prisma.workflowRun.findUnique({ where: { id: runId } });
  if (!run) throw createError(404, 'NOT_FOUND', 'Run not found');
  if (!canRollback(run.status)) throw createError(400, 'CANNOT_ROLLBACK', `Cannot rollback status ${run.status}`);
  const rolled = await prisma.workflowRun.update({ where: { id: runId }, data: { status: 'FAILED', error: `Rolled back by ${actor}` } });
  await prisma.workflowAuditLog.create({ data: withTenantId({ workflow_id: run.workflow_id, run_id: runId, action: 'ROLLED_BACK', actor, metadata: { previous_status: run.status } as any }) });
  return rolled;
  });}

export async function listVersions(workflowId: number) {
  // Module 48 — AUTH admin workflow-version console (spans tenants).
  return withTenantContext(workflowPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.workflowVersion.findMany({ where: { workflow_id: workflowId }, orderBy: { version: 'desc' } });
  });
}

export async function auditLogs(workflowId: number) {
  // Module 48 — AUTH admin workflow-audit console (spans tenants).
  return withTenantContext(workflowPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.workflowAuditLog.findMany({ where: { workflow_id: workflowId }, orderBy: { timestamp: 'desc' }, take: 100 });
  });
}

// ---- Example workflows (v4.7 merge documented patterns) ----

export const EXAMPLE_WORKFLOWS = {
  VENDOR_REGISTRATION: {
    name: 'Vendor Registration',
    trigger: 'USER_REGISTERED',
    nodes: [
      { type: 'action', config: { step: 'Registration' }, next: 1 },
      { type: 'action', config: { step: 'KYC' }, next: 2 },
      { type: 'ai_decision', config: { step: 'AI Verification' }, next: 3 },
      { type: 'human_approval', config: { step: 'Admin Review', role: 'ADMIN' }, next: 4 },
      { type: 'action', config: { step: 'Store Creation' }, next: 5 },
      { type: 'action', config: { step: 'Welcome Email', template: 'vendor_welcome' } },
    ],
  },
  COMMERCE: {
    name: 'Commerce Pipeline',
    trigger: 'ORDER_CREATED',
    nodes: [
      { type: 'action', config: { step: 'Order' }, next: 1 },
      { type: 'action', config: { step: 'Inventory', action: 'reserve' }, next: 2 },
      { type: 'action', config: { step: 'Escrow', action: 'hold' }, next: 3 },
      { type: 'action', config: { step: 'Shipping', action: 'create_shipment' }, next: 4 },
      { type: 'action', config: { step: 'Notifications', channels: ['in_app', 'email'] }, next: 5 },
      { type: 'action', config: { step: 'Analytics', event: 'purchase' } },
    ],
  },
  FRAUD: {
    name: 'Fraud Response',
    trigger: 'FRAUD_DETECTED',
    nodes: [
      { type: 'action', config: { step: 'Fraud Detection', action: 'score' }, next: 1 },
      { type: 'action', config: { step: 'Freeze Wallet', service: 'wallet', action: 'freeze' }, next: 2 },
      { type: 'action', config: { step: 'Lock Account', service: 'auth', action: 'lock' }, next: 3 },
      { type: 'action', config: { step: 'Notify Super Admin', channel: 'in_app' }, next: 4 },
      { type: 'action', config: { step: 'Investigation Case', action: 'open_case' }, next: 5 },
      { type: 'action', config: { step: 'Resolution', action: 'resolve' } },
    ],
  },
};

export async function seedExampleWorkflows(createdBy?: number) {
  // Intentionally NOT wrapped in withTenantContext: seed writer
  // (findMany then createWorkflow). createWorkflow is already
  // ambient-wrapped; wrapping the seed under a platform GUC
  // would nest creates and stamp the wrong tenant.
  const existing = await prisma.workflow.findMany({ where: { name: { in: Object.values(EXAMPLE_WORKFLOWS).map(w => w.name) } } });
  const existingNames = new Set(existing.map(e => e.name));
  const toCreate = Object.values(EXAMPLE_WORKFLOWS).filter(w => !existingNames.has(w.name));
  const created = [];
  for (const wf of toCreate) {
    created.push(await createWorkflow(createdBy ?? 1, { name: wf.name, trigger: wf.trigger, nodes: wf.nodes as any }));
  }
  return created;
}
