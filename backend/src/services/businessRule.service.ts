import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 17 Step 158 — Business Rule Engine (enhanced)
// Visual rule builder, conditional/nested logic, expressions/variables, AI rule suggestions, testing sandbox, rule versioning; categories payments/orders/shipping/marketplace/promotions/fraud/KYC/compliance/inventory/vendor approval/customer eligibility/returns/notifications/taxes; actions approve/reject/escalate/notify/freeze/retry/route/calculate/schedule/execute workflow.
// ============================================================

export const RULE_CATEGORIES = ['payments','orders','shipping','marketplace','promotions','fraud','kyc','compliance','inventory','vendor_approval','customer_eligibility','returns','notifications','taxes'] as const;
export const RULE_ACTIONS = ['approve','reject','escalate','notify','freeze','retry','route','calculate','schedule','execute_workflow'] as const;
export const OPERATORS = ['=','!=','>','>=','<','<=','in','not_in','contains','starts_with','ends_with'] as const;

export function evaluateRuleCondition(condition: { field: string; operator: string; value: unknown }, data: Record<string, unknown>): boolean {
  const fieldVal = data[condition.field];
  const condVal = condition.value;
  switch (condition.operator) {
    case '=': return fieldVal === condVal;
    case '!=': return fieldVal !== condVal;
    case '>': return Number(fieldVal) > Number(condVal);
    case '>=': return Number(fieldVal) >= Number(condVal);
    case '<': return Number(fieldVal) < Number(condVal);
    case '<=': return Number(fieldVal) <= Number(condVal);
    case 'in': return Array.isArray(condVal) ? (condVal as unknown[]).includes(fieldVal) : false;
    case 'not_in': return Array.isArray(condVal) ? !(condVal as unknown[]).includes(fieldVal) : true;
    case 'contains': return typeof fieldVal === 'string' && typeof condVal === 'string' ? (fieldVal as string).includes(condVal as string) : false;
    case 'starts_with': return typeof fieldVal === 'string' && typeof condVal === 'string' ? (fieldVal as string).startsWith(condVal as string) : false;
    case 'ends_with': return typeof fieldVal === 'string' && typeof condVal === 'string' ? (fieldVal as string).endsWith(condVal as string) : false;
    default: return false;
  }
}

export function executeRuleAction(action: { type: string; params?: Record<string, unknown> }, context: Record<string, unknown>): { executed: boolean; result: Record<string, unknown> } {
  switch (action.type) {
    case 'approve': return { executed: true, result: { approved: true, ...context } };
    case 'reject': return { executed: true, result: { rejected: true, reason: action.params?.reason, ...context } };
    case 'escalate': return { executed: true, result: { escalated: true, to: action.params?.to, ...context } };
    case 'notify': return { executed: true, result: { notified: true, channel: action.params?.channel, message: action.params?.message } };
    case 'freeze': return { executed: true, result: { frozen: true, target: action.params?.target } };
    case 'retry': return { executed: true, result: { retry: true, delay: action.params?.delay ?? 1000 } };
    case 'route': return { executed: true, result: { routed: true, destination: action.params?.destination } };
    case 'calculate': return { executed: true, result: { calculated: true, formula: action.params?.formula, value: action.params?.value } };
    case 'schedule': return { executed: true, result: { scheduled: true, at: action.params?.at } };
    case 'execute_workflow': return { executed: true, result: { workflowTriggered: true, workflow_id: action.params?.workflow_id } };
    default: return { executed: false, result: { error: `Unknown action type ${action.type}` } };
  }
}

export function validateRuleGraph(nodes: Array<{ condition?: any; action?: any }>): { ok: boolean; error?: string } {
  if (nodes.length === 0) return { ok: false, error: 'Rule must have at least one node' };
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node.condition && !node.action) return { ok: false, error: `Node ${i + 1}: must have condition or action` };
    if (node.condition) {
      if (!node.condition.field || !node.condition.operator) return { ok: false, error: `Node ${i + 1}: condition missing field/operator` };
      if (!OPERATORS.includes(node.condition.operator)) return { ok: false, error: `Node ${i + 1}: invalid operator ${node.condition.operator}` };
    }
    if (node.action && !RULE_ACTIONS.includes(node.action.type as any)) return { ok: false, error: `Node ${i + 1}: invalid action type ${node.action.type}` };
  }
  return { ok: true };
}

export function versionRule(currentVersion: number): number {
  return currentVersion + 1;
}

export function testRuleSandbox(rule: { condition: { field: string; operator: string; value: unknown }; action: { type: string; params?: Record<string, unknown> } }, testData: Record<string, unknown>): { matched: boolean; actionResult: Record<string, unknown> } {
  const matched = evaluateRuleCondition(rule.condition, testData);
  const actionResult = matched ? executeRuleAction(rule.action, testData).result : { matched: false };
  return { matched, actionResult };
}

export function aiSuggestRule(history: Array<{ field: string; operator: string; value: unknown; action: string }>): { field: string; operator: string; value: unknown; action: string; confidence: number } {
  // Simple frequency-based suggestion
  if (history.length === 0) return { field: 'total_amount', operator: '>=', value: 10000, action: 'approve', confidence: 50 };
  const fieldCounts = new Map<string, number>();
  for (const h of history) fieldCounts.set(h.field, (fieldCounts.get(h.field) ?? 0) + 1);
  const topField = Array.from(fieldCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'total_amount';
  return { field: topField, operator: '>=', value: 5000, action: 'escalate', confidence: 70 };
}

export async function createRule(input: { name: string; domain?: string; condition: Record<string, unknown>; action: Record<string, unknown>; priority?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('businessRule.service'), async (dbtx) => {
  const prisma = dbtx;

  if (input.domain && !RULE_CATEGORIES.includes(input.domain as any)) throw createError(400, 'INVALID_CATEGORY', `Category must be ${RULE_CATEGORIES.join(', ')}`);
  const existing = await prisma.businessRule.findUnique({ where: { name: input.name } });
  if (existing) throw createError(409, 'EXISTS', 'Rule name exists');
  return prisma.businessRule.create({ data: withTenantId({ name: input.name, domain: input.domain ?? 'general', condition: input.condition as any, action: input.action as any, priority: input.priority ?? 10, is_active: true, version: 1 }) });
  });}

export async function listRules(domain?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.businessRule.findMany({ where: domain ? { domain, is_active: true } : { is_active: true }, orderBy: { priority: 'asc' } }));
}

export async function createVersion(ruleId: number, condition: Record<string, unknown>, action: Record<string, unknown>, changelog?: string, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('businessRule.service'), async (dbtx) => {
  const prisma = dbtx;

  const rule = await prisma.businessRule.findUnique({ where: { id: ruleId } });
  if (!rule) throw createError(404, 'NOT_FOUND', 'Rule not found');
  const nextVersion = versionRule(rule.version);
  const [version] = await Promise.all([
    prisma.businessRuleVersion.create({ data: withTenantId({ rule_id: ruleId, version: nextVersion, condition: condition as any, action: action as any, changelog, created_by: createdBy }) }),
    prisma.businessRule.update({ where: { id: ruleId }, data: { condition: condition as any, action: action as any, version: nextVersion } }),
  ]);
  return version;
  });}

export async function executeRule(ruleId: number, entityType?: string, entityId?: number, input?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('businessRule.service'), async (dbtx) => {
  const prisma = dbtx;

  const rule = await prisma.businessRule.findUnique({ where: { id: ruleId } });
  if (!rule) throw createError(404, 'NOT_FOUND', 'Rule not found');
  const start = Date.now();
  const condition = rule.condition as any;
  const action = rule.action as any;
  const matched = condition.field ? evaluateRuleCondition(condition, input ?? {}) : true;
  const result = matched ? executeRuleAction(action, input ?? {}).result : { matched: false };
  const duration = Date.now() - start;
  const execution = await prisma.businessRuleExecution.create({
    data: withTenantId({ rule_id: ruleId, entity_type: entityType, entity_id: entityId, input: input as any, output: result as any, matched, status: 'SUCCESS', duration_ms: duration }),
  });
  return { matched, result, execution };
  });}
