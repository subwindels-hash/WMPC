import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient();

// Session 15 — Step 139: Workflow Automation Platform.
// BPMN-inspired: triggers → nodes (condition/action/timer/approval) → runs.

export async function createWorkflow(creatorId: number, input: { name: string; trigger: string; nodes?: Array<Record<string, unknown>> }) {
  return prisma.workflow.create({ data: { name: input.name, trigger: input.trigger as never, nodes: (input.nodes ?? []) as never, created_by: creatorId } });
}
export async function listWorkflows(opts: { activeOnly?: boolean } = {}) {
  return prisma.workflow.findMany({ where: opts.activeOnly ? { is_active: true } : {}, orderBy: { created_at: 'desc' } });
}
/** Trigger a workflow run for a given entity context. */
export async function triggerWorkflow(trigger: string, context: Record<string, unknown>) {
  const wf = await prisma.workflow.findFirst({ where: { trigger: trigger as never, is_active: true }, orderBy: { version: 'desc' } });
  if (!wf) return null; // no active workflow for this trigger
  return prisma.workflowRun.create({ data: { workflow_id: wf.id, context: context as never, status: 'RUNNING' } });
}
export async function listRuns(workflowId?: number, limit = 20) {
  return prisma.workflowRun.findMany({ where: workflowId ? { workflow_id: workflowId } : {}, orderBy: { started_at: 'desc' }, take: limit });
}
/** Validate a workflow node graph (basic: must have at least one node, each node has a type). Pure (unit-tested). */
export function validateWorkflowNodes(nodes: Array<Record<string, unknown>>): { ok: boolean; error?: string } {
  if (!Array.isArray(nodes) || nodes.length === 0) return { ok: false, error: 'Workflow must have at least one node' };
  const validTypes = ['action', 'condition', 'timer', 'approval', 'ai_decision'];
  for (let i = 0; i < nodes.length; i++) {
    const type = nodes[i].type;
    if (!type || !validTypes.includes(String(type))) return { ok: false, error: `Node ${i + 1}: invalid type "${type}"` };
  }
  return { ok: true };
}
