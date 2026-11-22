import { Prisma } from '@prisma/client';
import crypto from 'crypto';
import {
  getServiceContext,
  getTenantContext,
  runWithTenantContext,
  withTenantContext,
  withTenantId,
} from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  AI_FORBIDDEN_ACTIONS,
  redactAuditPayload,
  routeWorkforceTask,
  runTask,
  sanitizeUntrusted,
  submitTask,
  verifiedActor,
  WORKFORCE_PROFILES,
  assertWorkforceNotHalted,
  getWorkforceHaltState,
  type WorkforceHaltState,
} from './aiWorkforce.service.js';
import { WMPC_AGENT_TOOLS } from './aiAgentRuntime.service.js';
import type { AgentActor } from './aiAgentRuntime.service.js';

// ============================================================
// WMPC AI Agent Ecosystem — Phase 2 (2026-11-21)
//
// The autonomous layer ON TOP of the governed workforce:
//   • Goals     — business objectives decomposed into profile-bound,
//                 allowlisted sub-tasks that run through the EXISTING
//                 submitTask/runTask machinery (policy gate, approvals,
//                 idempotency, retries are inherited, not reimplemented)
//   • Playbooks — deterministic multi-agent collaboration flows
//                 (BI detects → specialists investigate → operations
//                 coordinates), persisted as agent-to-agent messages
//   • Monitors  — self-monitoring evaluators that raise deduped findings
//                 and can auto-raise playbook goals (plan approval still
//                 required before anything runs)
//   • Learning  — verified outcomes written to the existing agent memory
//                 plus deterministic per-agent improvement insights
//
// Hard rules (unchanged from the workforce layer):
//   1. No financial writer is registered anywhere in this file.
//   2. Every executed step passes the existing policy gate.
//   3. Autonomous goals never run without an attributed human plan approval.
//   4. The kill switch stops every entry point in this file.
//   5. Message payloads are redacted with the same allowlist as audit logs.
// ============================================================

export type GoalStatus = 'DRAFT' | 'AWAITING_APPROVAL' | 'EXECUTING' | 'MONITORING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type GoalPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type GoalSource = 'ADMIN' | 'AUTONOMOUS_MONITOR' | 'SYSTEM_EVENT';

export const GOAL_STATUSES: GoalStatus[] = ['DRAFT', 'AWAITING_APPROVAL', 'EXECUTING', 'MONITORING', 'COMPLETED', 'FAILED', 'CANCELLED'];
export const GOAL_PRIORITIES: GoalPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const GOAL_TERMINAL: GoalStatus[] = ['COMPLETED', 'FAILED', 'CANCELLED'];

/** One decomposed, profile-bound step of a goal. Deterministic — no model. */
export interface GoalStep {
  key: string;
  profileKey: string;
  tool: string;
  description: string;
  /** Message that goes to submitTask; grounded in the objective, not free-form model output. */
  taskMessage: string;
  dependsOn: string[];
  args?: Record<string, unknown>;
}

export interface Playbook {
  key: string;
  name: string;
  description: string;
  intents: string[];
  steps: GoalStep[];
}

// ------------------------------------------------------------------
// Playbooks — collaboration chains for the recurring business
// situations in the brief. Every step is a READ tool owned by the
// assigned governed profile (verified by validatePlaybook at startup
// and by tests), so a playbook can analyze and recommend autonomously
// but can never mutate anything without the human approval path.
// ------------------------------------------------------------------

export const PLAYBOOKS: Playbook[] = [
  {
    key: 'declining-sales-recovery',
    name: 'Declining Sales Recovery',
    description: 'BI detects the decline, Sales and Vendor Management investigate, Inventory rules stock in or out, Marketing prepares (never sends) a recovery campaign, Business Operations coordinates the recovery plan.',
    intents: ['declining sales', 'sales decline', 'sales dropped', 'revenue decline', 'falling sales', 'sales are down', 'recover sales'],
    steps: [
      {
        key: 'bi-detect', profileKey: 'business-intelligence', tool: 'marketplace.summary',
        description: 'Quantify the decline and where it is concentrated',
        taskMessage: 'Analyze marketplace-wide sales performance and identify where the decline is concentrated.',
        dependsOn: [],
      },
      {
        key: 'sales-investigate', profileKey: 'pipeline', tool: 'orders.find',
        description: 'Investigate affected products and conversion',
        taskMessage: 'Investigate affected products, order conversion and the sales pipeline for the declining period.',
        dependsOn: ['bi-detect'],
      },
      {
        key: 'vendor-check', profileKey: 'vendor-success', tool: 'marketplace.summary',
        description: 'Identify vendor-related problems',
        taskMessage: 'Identify vendor-related problems — availability, fulfilment quality or catalog gaps — behind the sales decline.',
        dependsOn: ['bi-detect'],
      },
      {
        key: 'stock-check', profileKey: 'inventory-ops', tool: 'inventory.low_stock',
        description: 'Rule stockouts in or out as a cause',
        taskMessage: 'Check whether stockouts or low inventory explain the sales decline.',
        dependsOn: ['bi-detect'],
      },
      {
        key: 'marketing-prepare', profileKey: 'campaigner', tool: 'campaign.consent_status',
        description: 'Prepare a consent-checked recovery campaign draft (never sends)',
        taskMessage: 'Prepare a recovery campaign brief with verified marketing consent coverage. Drafts only — sends stay human-owned.',
        dependsOn: ['sales-investigate', 'vendor-check', 'stock-check'],
      },
      {
        key: 'ops-coordinate', profileKey: 'business-operations', tool: 'marketplace.summary',
        description: 'Coordinate findings into a recovery plan',
        taskMessage: 'Coordinate the specialist findings into a recovery plan and recommended actions for the administrator.',
        dependsOn: ['marketing-prepare'],
      },
    ],
  },
  {
    key: 'stockout-replenishment',
    name: 'Stockout Replenishment',
    description: 'Inventory identifies stockouts and vendor impact, Business Operations recommends a restocking plan.',
    intents: ['stockout', 'out of stock', 'replenish', 'restock', 'shortage', 'inventory shortage'],
    steps: [
      {
        key: 'inventory-scan', profileKey: 'inventory-ops', tool: 'inventory.low_stock',
        description: 'Identify stockouts and shortage depth',
        taskMessage: 'Identify current stockouts and the most urgent replenishment needs.',
        dependsOn: [],
      },
      {
        key: 'vendor-impact', profileKey: 'vendor-success', tool: 'marketplace.summary',
        description: 'Assess vendor-side availability impact',
        taskMessage: 'Assess which vendors are affected by the stockouts and what availability impact looks like.',
        dependsOn: ['inventory-scan'],
      },
      {
        key: 'ops-recommend', profileKey: 'business-operations', tool: 'marketplace.summary',
        description: 'Recommend a restocking plan',
        taskMessage: 'Recommend a prioritised restocking plan for the administrator.',
        dependsOn: ['vendor-impact'],
      },
    ],
  },
  {
    key: 'fraud-response',
    name: 'Fraud Response Triage',
    description: 'Fraud Sentinel surfaces alerts, the Security & Abuse Guardian correlates signals, Business Operations recommends containment for human decision. No enforcement action is autonomous.',
    intents: ['fraud spike', 'fraud wave', 'suspicious transactions', 'fraud response', 'fraud alerts'],
    steps: [
      {
        key: 'fraud-surface', profileKey: 'fraud-sentinel', tool: 'fraud.alerts',
        description: 'Surface open fraud alerts and risk context',
        taskMessage: 'Surface the open fraud alerts and the risk context around them.',
        dependsOn: [],
      },
      {
        key: 'security-correlate', profileKey: 'security-abuse-guardian', tool: 'fraud.alerts',
        description: 'Correlate security signals across alerts',
        taskMessage: 'Correlate the security signals across the open fraud alerts and describe the suspected pattern.',
        dependsOn: ['fraud-surface'],
      },
      {
        key: 'ops-containment', profileKey: 'business-operations', tool: 'marketplace.summary',
        description: 'Recommend containment for human decision',
        taskMessage: 'Recommend containment options for the administrator. Account restrictions and financial actions stay human-owned.',
        dependsOn: ['security-correlate'],
      },
    ],
  },
  {
    key: 'delivery-delay-triage',
    name: 'Delivery Delay Triage',
    description: 'Fulfilment identifies delayed shipments, Customer Success prepares the communication posture, Business Operations recommends remediation.',
    intents: ['delivery delays', 'late deliveries', 'shipments delayed', 'delivery problems', 'logistics delays'],
    steps: [
      {
        key: 'fulfilment-scan', profileKey: 'fulfillment-ops', tool: 'orders.find',
        description: 'Identify delayed shipments and hotspots',
        taskMessage: 'Identify delayed shipments and the logistics hotspots behind them.',
        dependsOn: [],
      },
      {
        key: 'customer-impact', profileKey: 'customer-success', tool: 'orders.find',
        description: 'Assess customer impact and communication posture',
        taskMessage: 'Assess the customer impact of the delays and the right communication posture. No message is sent autonomously.',
        dependsOn: ['fulfilment-scan'],
      },
      {
        key: 'ops-remediate', profileKey: 'business-operations', tool: 'marketplace.summary',
        description: 'Recommend remediation and escalation',
        taskMessage: 'Recommend remediation and escalation options for the delayed shipments.',
        dependsOn: ['customer-impact'],
      },
    ],
  },
  {
    key: 'marketplace-health-review',
    name: 'Marketplace Health Review',
    description: 'BI produces a marketplace-wide health review, Business Operations turns it into an optimization agenda.',
    intents: ['marketplace health', 'health check', 'business review', 'performance review', 'optimization review', 'continuous improvement'],
    steps: [
      {
        key: 'bi-review', profileKey: 'business-intelligence', tool: 'marketplace.summary',
        description: 'Marketplace-wide health analysis',
        taskMessage: 'Produce a marketplace-wide health analysis: performance, risk exposure and emerging problems.',
        dependsOn: [],
      },
      {
        key: 'ops-agenda', profileKey: 'business-operations', tool: 'marketplace.summary',
        description: 'Turn findings into an optimization agenda',
        taskMessage: 'Turn the health findings into a prioritised optimization agenda for the administrator.',
        dependsOn: ['bi-review'],
      },
    ],
  },
];

function playbookByKey(key: string): Playbook | undefined {
  return PLAYBOOKS.find((playbook) => playbook.key === key);
}

/**
 * Startup-shape validation: every playbook step must name a real profile,
 * a tool that exists AND is owned by that profile, and must never touch a
 * forbidden action. Exported for tests; a violation throws so a bad playbook
 * cannot silently ship.
 */
export function validatePlaybook(playbook: Playbook, profiles = WORKFORCE_PROFILES): { ok: true; steps: number } {
  const seen = new Set<string>();
  for (const step of playbook.steps) {
    if (seen.has(step.key)) throw new Error(`playbook ${playbook.key}: duplicate step key ${step.key}`);
    seen.add(step.key);
    const profile = profiles.find((candidate) => candidate.key === step.profileKey);
    if (!profile) throw new Error(`playbook ${playbook.key}: unknown profile ${step.profileKey}`);
    if (!profile.tools.includes(step.tool)) throw new Error(`playbook ${playbook.key}: ${step.profileKey} does not own ${step.tool}`);
    if ((AI_FORBIDDEN_ACTIONS as readonly string[]).includes(step.tool)) {
      throw new Error(`playbook ${playbook.key}: step ${step.key} uses forbidden action ${step.tool}`);
    }
    for (const dependency of step.dependsOn) {
      if (!seen.has(dependency) && !playbook.steps.some((candidate) => candidate.key === dependency)) {
        throw new Error(`playbook ${playbook.key}: step ${step.key} depends on unknown step ${dependency}`);
      }
    }
  }
  return { ok: true, steps: playbook.steps.length };
}

/**
 * Deterministic decomposition. Matches the objective to a playbook by intent
 * scoring (stable tie-break on registry order); without a match it builds a
 * generic investigate→analyze→coordinate plan routed through the governed
 * router. The SAME objective text always yields the SAME plan.
 */
export function decomposeObjective(objective: string, profiles = WORKFORCE_PROFILES): { playbookKey: string | null; steps: GoalStep[] } {
  const text = objective.toLowerCase();
  let best: { playbook: Playbook; hits: string[] } | null = null;
  for (const playbook of PLAYBOOKS) {
    const hits = playbook.intents.filter((intent) => text.includes(intent));
    if (hits.length && (!best || hits.length > best.hits.length)) best = { playbook, hits };
  }
  if (best) {
    return { playbookKey: best.playbook.key, steps: best.playbook.steps.map((step) => ({ ...step })) };
  }
  const routed = routeWorkforceTask({ message: objective });
  const specialist = routed.profile;
  const specialistTool = specialist.tools.includes(specialist.defaultTool) ? specialist.defaultTool : specialist.tools[0] ?? 'knowledge.search';
  return {
    playbookKey: null,
    steps: [
      {
        key: 'bi-analysis', profileKey: 'business-intelligence', tool: 'marketplace.summary',
        description: 'Marketplace-wide context for the objective',
        taskMessage: `Analyze marketplace-wide context relevant to this objective: ${objective.slice(0, 300)}`,
        dependsOn: [],
      },
      {
        key: 'specialist-investigation', profileKey: specialist.key, tool: specialistTool,
        description: `${specialist.name} investigates the domain specifics`,
        taskMessage: objective.slice(0, 2000),
        dependsOn: ['bi-analysis'],
      },
      {
        key: 'ops-coordinate', profileKey: 'business-operations', tool: 'marketplace.summary',
        description: 'Coordinate findings into recommendations',
        taskMessage: `Coordinate the investigation findings into recommended actions for: ${objective.slice(0, 300)}`,
        dependsOn: ['specialist-investigation'],
      },
    ],
  };
}

/** Kahn topological order (generic so extended step records keep their fields). Throws on a cycle instead of executing a partial plan. */
export function orderGoalSteps<T extends GoalStep>(steps: T[]): T[] {
  const byKey = new Map(steps.map((step) => [step.key, step]));
  for (const step of steps) {
    for (const dependency of step.dependsOn) {
      if (!byKey.has(dependency)) throw createError(400, 'INVALID_PLAN', `Step ${step.key} depends on unknown step ${dependency}`);
    }
  }
  const remaining = new Set(steps.map((step) => step.key));
  const completed = new Set<string>();
  const ordered: T[] = [];
  while (remaining.size) {
    const ready = steps.filter((step) => remaining.has(step.key) && step.dependsOn.every((dependency) => completed.has(dependency)));
    if (!ready.length) throw createError(400, 'INVALID_PLAN', 'Goal plan contains a dependency cycle');
    for (const step of ready) {
      ordered.push(step);
      completed.add(step.key);
      remaining.delete(step.key);
    }
  }
  return ordered;
}

// ------------------------------------------------------------------
// Goal lifecycle
// ------------------------------------------------------------------

export type DecompositionJson = Array<GoalStep & { taskId?: number; outcome?: string; note?: string }>;

function parseDecomposition(value: Prisma.JsonValue): DecompositionJson {
  if (!Array.isArray(value)) return [];
  const out: DecompositionJson = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
    const record = entry as Record<string, unknown>;
    out.push({
      key: String(record.key ?? ''),
      profileKey: String(record.profileKey ?? ''),
      tool: String(record.tool ?? ''),
      description: String(record.description ?? ''),
      taskMessage: String(record.taskMessage ?? ''),
      args: typeof record.args === 'object' && record.args !== null && !Array.isArray(record.args)
        ? record.args as Record<string, unknown> : undefined,
      dependsOn: Array.isArray(record.dependsOn) ? record.dependsOn.filter((d): d is string => typeof d === 'string') : [],
      taskId: typeof record.taskId === 'number' ? record.taskId : undefined,
      outcome: typeof record.outcome === 'string' ? record.outcome : undefined,
      note: typeof record.note === 'string' ? record.note : undefined,
    });
  }
  return out.filter((step) => step.key && step.profileKey && step.tool);
}

async function audit(db: Prisma.TransactionClient, actor: AgentActor | null, action: string, entityId: number, payload: Record<string, unknown>) {
  await db.auditLog.create({
    data: withTenantId({
      user_id: actor?.userId ?? null,
      role: actor?.role ?? null,
      action_type: action,
      entity_type: 'ai_agent_goal',
      entity_id: entityId,
      metadata: redactAuditPayload({ ...payload, actorRole: actor?.role }) as Prisma.InputJsonValue,
    }),
  });
}

/**
 * Persist an agent-to-agent message. Payloads go through the SAME redaction
 * allowlist as audit records: a collaboration message can never become a
 * side channel for customer text, tool arguments or payment data.
 */
export async function postAgentMessage(
  db: Prisma.TransactionClient,
  input: { goalId?: number; taskId?: number; fromAgentType: string; toAgentType?: string; kind: 'FINDING' | 'REQUEST' | 'REPORT' | 'COORDINATION' | 'HANDOFF'; subject: string; body: string; payload?: Record<string, unknown> },
) {
  return db.aiAgentMessage.create({
    data: withTenantId({
      goal_id: input.goalId ?? null,
      task_id: input.taskId ?? null,
      from_agent_type: input.fromAgentType.slice(0, 60),
      to_agent_type: input.toAgentType?.slice(0, 60) ?? null,
      kind: input.kind,
      subject: sanitizeUntrusted(input.subject, 200),
      body: sanitizeUntrusted(input.body, 4000),
      payload: (input.payload ? redactAuditPayload(input.payload) : {}) as Prisma.InputJsonValue,
      correlation_id: crypto.randomUUID(),
    }),
  });
}

function summarizeResults(results: Array<{ tool: string; status: string; data?: unknown }>): string {
  if (!results.length) return 'no tool results';
  return results.map((result) => `${result.tool}: ${result.status.toLowerCase()}`).join(', ');
}

/**
 * Verification (brief §2.8): a step is verified only when every tool call in
 * the finished task completed AND returned something. An empty success or a
 * partial run is NOT verified — it is escalated instead of celebrated.
 */
export function verifyStepOutcome(results: Array<{ tool: string; status: string }>): { verified: boolean; reason: string } {
  if (!results.length) return { verified: false, reason: 'task produced no tool results' };
  const failed = results.filter((result) => result.status !== 'COMPLETED');
  if (failed.length) return { verified: false, reason: `${failed.length} tool call(s) did not complete` };
  return { verified: true, reason: 'all tool calls completed' };
}

export interface GoalReport {
  goalId: number;
  title: string;
  status: GoalStatus;
  playbookKey: string | null;
  steps: Array<{ key: string; profileKey: string; tool: string; outcome: string; note: string | null }>;
  counts: { total: number; completed: number; failed: number; awaiting: number };
  summary: string;
}

export function buildGoalReport(
  goal: { id: number; title: string; status: string; playbook_key: string | null; steps_total: number; steps_completed: number; steps_failed: number; steps_awaiting: number },
  decomposition: DecompositionJson,
): GoalReport {
  const steps = decomposition.map((step) => ({
    key: step.key,
    profileKey: step.profileKey,
    tool: step.tool,
    outcome: step.outcome ?? (step.taskId ? 'PENDING' : 'NOT_STARTED'),
    note: step.note ?? null,
  }));
  const parts: string[] = [];
  parts.push(`${goal.steps_completed}/${goal.steps_total} steps verified complete`);
  if (goal.steps_failed) parts.push(`${goal.steps_failed} failed (escalated)`);
  if (goal.steps_awaiting) parts.push(`${goal.steps_awaiting} awaiting human approval`);
  if (!goal.steps_failed && !goal.steps_awaiting && goal.steps_completed === goal.steps_total && goal.steps_total > 0) {
    parts.push('objective handled end-to-end; recommendations are in the collaboration log');
  }
  return {
    goalId: goal.id,
    title: goal.title,
    status: goal.status as GoalStatus,
    playbookKey: goal.playbook_key,
    steps,
    counts: { total: goal.steps_total, completed: goal.steps_completed, failed: goal.steps_failed, awaiting: goal.steps_awaiting },
    summary: parts.join('; '),
  };
}

function assertAdmin(actor: AgentActor, action: string) {
  if (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', `Only an administrator can ${action}`);
  }
}

export type CreateGoalInput = {
  title?: string;
  objective: string;
  priority?: GoalPriority;
  playbookKey?: string;
  source?: GoalSource;
  idempotencyKey?: string;
  maxAttempts?: number;
};

/**
 * Create a goal. Admin goals with an all-read plan may run without plan
 * approval; goals raised AUTONOMOUSLY always require plan approval, whatever
 * the plan contains — that is the brief's "authorized system events" boundary.
 */
export async function createGoal(actorInput: { userId: number }, input: CreateGoalInput) {
  if (typeof input.objective !== 'string' || !input.objective.trim()) {
    throw createError(400, 'EMPTY_OBJECTIVE', 'A business objective is required');
  }
  const actor = await verifiedActor(actorInput.userId);
  assertAdmin(actor, 'create an AI goal');
  if (input.priority && !GOAL_PRIORITIES.includes(input.priority)) {
    throw createError(400, 'INVALID_PRIORITY', `priority must be one of: ${GOAL_PRIORITIES.join(', ')}`);
  }
  const source: GoalSource = input.source ?? 'ADMIN';
  if (source !== 'ADMIN' && source !== 'AUTONOMOUS_MONITOR' && source !== 'SYSTEM_EVENT') {
    throw createError(400, 'INVALID_SOURCE', 'Invalid goal source');
  }

  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    if (input.idempotencyKey) {
      const hash = crypto.createHash('sha256').update(`${getTenantContext()?.tenantId ?? 'platform'}|${actor.userId}|goal|${input.idempotencyKey.trim()}`).digest('hex');
      const existing = await db.aiAgentGoal.findFirst({ where: { correlation_id: hash } });
      if (existing) return { goal: existing, duplicate: true };
    }

    let decomposition: GoalStep[];
    let playbookKey: string | null;
    if (input.playbookKey) {
      const playbook = playbookByKey(input.playbookKey);
      if (!playbook) throw createError(400, 'UNKNOWN_PLAYBOOK', `Unknown playbook: ${input.playbookKey}`);
      decomposition = playbook.steps.map((step) => ({ ...step }));
      playbookKey = playbook.key;
    } else {
      const decomposed = decomposeObjective(input.objective);
      decomposition = decomposed.steps;
      playbookKey = decomposed.playbookKey;
    }

    // Defence in depth: even though decomposeObjective only emits allowlisted
    // steps, re-check every step against the CURRENT profile allowlist here —
    // a registry change between playbook definition and goal creation must win.
    const profileByKey = new Map(WORKFORCE_PROFILES.map((profile) => [profile.key, profile]));
    const safeSteps: GoalStep[] = [];
    for (const step of decomposition) {
      const profile = profileByKey.get(step.profileKey);
      if (!profile || !profile.tools.includes(step.tool)) {
        const fallback = profile?.tools[0] ?? 'knowledge.search';
        safeSteps.push({ ...step, tool: fallback, description: `${step.description} (fallback tool after registry change)` });
        continue;
      }
      safeSteps.push(step);
    }
    const ordered = orderGoalSteps(safeSteps);

    const approvalRequired = source !== 'ADMIN' || ordered.some(
      (step) => WMPC_AGENT_TOOLS.find((tool) => tool.name === step.tool)?.approvalRequired === true,
    );
    const status: GoalStatus = approvalRequired ? 'AWAITING_APPROVAL' : 'DRAFT';
    const correlationId = input.idempotencyKey
      ? crypto.createHash('sha256').update(`${getTenantContext()?.tenantId ?? 'platform'}|${actor.userId}|goal|${input.idempotencyKey.trim()}`).digest('hex')
      : crypto.randomUUID();

    const goal = await db.aiAgentGoal.create({
      data: withTenantId({
        title: (input.title?.trim() || input.objective.slice(0, 120)).slice(0, 200),
        objective: input.objective.slice(0, 4000),
        status,
        priority: input.priority ?? 'MEDIUM',
        source,
        playbook_key: playbookKey,
        decomposition: ordered as unknown as Prisma.InputJsonValue,
        plan_approval_status: approvalRequired ? 'PENDING' : 'NOT_REQUIRED',
        steps_total: ordered.length,
        correlation_id: correlationId,
        requested_by: actor.userId,
      }),
    });

    await postAgentMessage(db, {
      goalId: goal.id,
      fromAgentType: 'business-operations',
      kind: 'COORDINATION',
      subject: `Objective assigned: ${goal.title.slice(0, 100)}`,
      body: `A goal was raised (${source}). ${ordered.length} steps were planned across: ${[...new Set(ordered.map((step) => step.profileKey))].join(', ')}.`,
      payload: { taskId: goal.id, decision: status, agentKey: playbookKey ?? 'generic' },
    });
    await audit(db, actor, 'ai_agent_ecosystem.goal_created', goal.id, {
      correlationId, status, decision: approvalRequired ? 'AWAITING_APPROVAL' : 'ALLOW',
      agentKey: playbookKey ?? 'generic', approvalStatus: goal.plan_approval_status,
    });

    return { goal, duplicate: false };
  });
}

async function loadGoal(db: Prisma.TransactionClient, goalId: number) {
  const tenantId = getTenantContext()?.tenantId;
  const goal = await db.aiAgentGoal.findFirst({
    where: { id: goalId, ...(tenantId != null ? { tenant_id: tenantId } : {}) },
  });
  if (!goal) throw createError(404, 'GOAL_NOT_FOUND', 'AI goal not found');
  return goal;
}

export async function approveGoalPlan(goalId: number, actorInput: { userId: number }, note?: string) {
  const actor = await verifiedActor(actorInput.userId);
  assertAdmin(actor, 'approve an AI goal plan');
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const goal = await loadGoal(db, goalId);
    if (goal.plan_approval_status !== 'PENDING') {
      throw createError(409, 'APPROVAL_NOT_PENDING', `Goal ${goalId} plan is not awaiting approval (${goal.plan_approval_status})`);
    }
    if (goal.status !== 'AWAITING_APPROVAL') {
      throw createError(409, 'GOAL_NOT_RUNNABLE', `Goal ${goalId} is ${goal.status}`);
    }
    const updated = await db.aiAgentGoal.update({
      where: { id: goal.id },
      data: {
        plan_approval_status: 'APPROVED',
        approved_by: actor.userId,
        approved_at: new Date(),
        approval_note: note?.slice(0, 500) ?? null,
        status: 'DRAFT',
      },
    });
    await audit(db, actor, 'ai_agent_ecosystem.goal_plan_approved', goal.id, { correlationId: goal.correlation_id, approvalStatus: 'APPROVED' });
    return updated;
  });
}

export async function rejectGoalPlan(goalId: number, actorInput: { userId: number }, note?: string) {
  const actor = await verifiedActor(actorInput.userId);
  assertAdmin(actor, 'reject an AI goal plan');
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const goal = await loadGoal(db, goalId);
    if (goal.plan_approval_status !== 'PENDING') {
      throw createError(409, 'APPROVAL_NOT_PENDING', `Goal ${goalId} plan is not awaiting approval`);
    }
    const updated = await db.aiAgentGoal.update({
      where: { id: goal.id },
      data: {
        plan_approval_status: 'REJECTED',
        approved_by: actor.userId,
        approved_at: new Date(),
        approval_note: note?.slice(0, 500) ?? null,
        status: 'CANCELLED',
        cancelled_at: new Date(),
        completed_at: new Date(),
      },
    });
    await postAgentMessage(db, {
      goalId: goal.id,
      fromAgentType: 'business-operations',
      kind: 'HANDOFF',
      subject: `Goal plan rejected: ${goal.title.slice(0, 100)}`,
      body: 'An administrator rejected the plan. The goal is cancelled and no step will run.',
      payload: { taskId: goal.id, reason: note?.slice(0, 120) ?? 'rejected' },
    });
    await audit(db, actor, 'ai_agent_ecosystem.goal_plan_rejected', goal.id, { correlationId: goal.correlation_id, approvalStatus: 'REJECTED' });
    return updated;
  });
}

export async function cancelGoal(goalId: number, actorInput: { userId: number }, reason?: string) {
  const actor = await verifiedActor(actorInput.userId);
  assertAdmin(actor, 'cancel an AI goal');
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const goal = await loadGoal(db, goalId);
    if (GOAL_TERMINAL.includes(goal.status as GoalStatus)) {
      throw createError(409, 'GOAL_NOT_RUNNABLE', `Goal ${goalId} is already ${goal.status}`);
    }
    const updated = await db.aiAgentGoal.update({
      where: { id: goal.id },
      data: {
        status: 'CANCELLED',
        cancelled_at: new Date(),
        completed_at: new Date(),
        error_code: 'CANCELLED',
        error_message: reason?.slice(0, 500) ?? 'Cancelled by operator',
      },
    });
    await postAgentMessage(db, {
      goalId: goal.id,
      fromAgentType: 'business-operations',
      kind: 'HANDOFF',
      subject: `Goal cancelled: ${goal.title.slice(0, 100)}`,
      body: reason?.slice(0, 400) ?? 'The goal was cancelled by an operator. No further steps will run.',
      payload: { taskId: goal.id, reason: reason?.slice(0, 120) ?? 'cancelled' },
    });
    await audit(db, actor, 'ai_agent_ecosystem.goal_cancelled', goal.id, { correlationId: goal.correlation_id, reason: reason?.slice(0, 120) });
    return updated;
  });
}

/**
 * Execute (or resume) a goal. Every step runs as a REAL workforce task via
 * submitTask + runTask, so policy, approvals, idempotency and retry semantics
 * are the platform's — this function only sequences, records progress,
 * exchanges agent messages and escalates failure.
 */
export async function runGoal(goalId: number, actorInput: { userId: number }) {
  const actor = await verifiedActor(actorInput.userId);
  return runGoalInternal(goalId, actor);
}

/** Queue entry: re-verify the requesting identity from the goal row, like runQueuedTask. */
export async function runQueuedGoal(goalId: number) {
  const header = await withTenantContext(
    { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'aiAgentAutonomy.worker', requestId: undefined },
    (db) => db.aiAgentGoal.findUnique({ where: { id: goalId }, select: { id: true, status: true, tenant_id: true, requested_by: true } }),
  );
  if (!header) return { skipped: true, reason: 'GOAL_NOT_FOUND' };
  if (header.status !== 'DRAFT' && header.status !== 'EXECUTING') return { skipped: true, reason: `GOAL_${header.status}` };
  const requestedBy = header.requested_by;
  if (!requestedBy) return { skipped: true, reason: 'NO_REQUESTING_IDENTITY' };
  return withTenantContext(
    { tenantId: header.tenant_id, userId: requestedBy, platformRole: null, tenantRole: null, serviceIdentity: 'aiAgentAutonomy.worker', requestId: undefined },
    async () => {
      const actor = await verifiedActor(requestedBy);
      return runGoalInternal(goalId, actor);
    },
  );
}

async function runGoalInternal(goalId: number, actor: AgentActor) {
  assertAdmin(actor, 'run an AI goal');
  const halt = await getWorkforceHaltState();
  assertWorkforceNotHalted(halt);

  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    // Serialize duplicate manual/queue deliveries before reading progress.
    // RLS still filters the lock query; after waiting, re-read the committed
    // status so a second delivery cannot overwrite a finished goal.
    await db.$queryRaw(Prisma.sql`SELECT id FROM ai_agent_goals WHERE id = ${goalId} FOR UPDATE`);
    const goal = await loadGoal(db, goalId);
    if (GOAL_TERMINAL.includes(goal.status as GoalStatus)) {
      throw createError(409, 'GOAL_NOT_RUNNABLE', `Goal ${goalId} is ${goal.status}`);
    }
    if (goal.plan_approval_status === 'PENDING') {
      throw createError(409, 'PLAN_APPROVAL_REQUIRED', 'This goal needs a human plan approval before it can run');
    }
    if (goal.plan_approval_status === 'REJECTED') {
      throw createError(409, 'GOAL_NOT_RUNNABLE', 'This goal plan was rejected');
    }

    const decomposition = parseDecomposition(goal.decomposition);
    if (!decomposition.length) throw createError(409, 'GOAL_NOT_RUNNABLE', 'Goal has no executable plan');

    if (goal.status === 'DRAFT') {
      await db.aiAgentGoal.update({ where: { id: goal.id }, data: { status: 'EXECUTING', started_at: new Date() } });
    }

    const ordered = orderGoalSteps(decomposition);
    const completedKeys = new Set(decomposition.filter((step) => step.outcome === 'COMPLETED').map((step) => step.key));
    let completed = decomposition.filter((step) => step.outcome === 'COMPLETED').length;
    let failed = decomposition.filter((step) => step.outcome === 'FAILED').length;
    let awaiting = decomposition.filter((step) => step.outcome === 'AWAITING_APPROVAL').length;

    for (const step of ordered) {
      if (completedKeys.has(step.key)) continue;
      // Recompute parked-step accounting on resume instead of carrying an
      // already-approved task forever in the awaiting counter.
      if (step.outcome === 'AWAITING_APPROVAL') awaiting = Math.max(0, awaiting - 1);
      if (!step.dependsOn.every((dependency) => completedKeys.has(dependency))) {
        // A dependency did not verify this pass. If it is waiting for a human
        // approval the goal stays EXECUTING (resume after approval); a failed
        // dependency is a real failure and is escalated, never swallowed.
        const incomplete = step.dependsOn.filter((dependency) => !completedKeys.has(dependency));
        const blockedStep = decomposition.find((candidate) => candidate.key === incomplete[0]);
        if (blockedStep?.outcome === 'AWAITING_APPROVAL') {
          step.note = `waiting on approval of dependency: ${incomplete.join(', ')}`;
          awaiting += 1;
          await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
          return finishGoal(db, goal.id, 'EXECUTING', null, null);
        }
        step.outcome = 'FAILED';
        step.note = `dependency not completed: ${incomplete.join(', ')}`;
        failed += 1;
        await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
        await escalateGoalFailure(db, goal, actor, step, step.note);
        return finishGoal(db, goal.id, 'FAILED', 'GOAL_STEP_FAILED', `Step ${step.key}: ${step.note}`);
      }

      const profile = WORKFORCE_PROFILES.find((candidate) => candidate.key === step.profileKey);
      if (!profile) {
        step.outcome = 'FAILED';
        step.note = 'profile no longer registered';
        failed += 1;
        await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
        await escalateGoalFailure(db, goal, actor, step, 'profile missing');
        return finishGoal(db, goal.id, 'FAILED', 'GOAL_STEP_FAILED', `Step ${step.key}: profile missing`);
      }

      // 1. Ensure the step's task exists (idempotent per goal+step+resume pass
      //    so a crash between submit and run cannot duplicate side effects).
      let taskId = step.taskId;
      if (!taskId) {
        const submitted = await submitTask(
          { userId: actor.userId },
          {
            agentKey: profile.key,
            message: step.taskMessage,
            goalId: goal.id,
            steps: [{ tool: step.tool, args: step.args ?? {} }],
            idempotencyKey: `goal-${goal.id}-${step.key}-${completed + failed + awaiting}`,
            maxAttempts: 3,
          },
        );
        taskId = submitted.task.id;
        step.taskId = taskId;
        await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
      }

      // 2. Run it through the governed runtime.
      const run = await runTaskSafe(taskId, actor.userId);
      const taskStatus = run.task.status;

      if (taskStatus === 'COMPLETED') {
        const verification = verifyStepOutcome(run.results);
        if (verification.verified) {
          step.outcome = 'COMPLETED';
          step.note = summarizeResults(run.results);
          completedKeys.add(step.key);
          completed += 1;
          await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
          await postAgentMessage(db, {
            goalId: goal.id, taskId,
            fromAgentType: profile.agentType,
            toAgentType: 'business_operations',
            kind: 'FINDING',
            subject: `${profile.name} completed: ${step.description.slice(0, 100)}`,
            body: `${step.description}. Results: ${summarizeResults(run.results)}.`,
            payload: { taskId, agentKey: profile.key, tool: step.tool, status: 'COMPLETED', resultCount: run.results.length },
          });
          await writeStepMemory(db, goal, profile, step, 'COMPLETED', summarizeResults(run.results));
        } else {
          step.outcome = 'FAILED';
          step.note = verification.reason;
          failed += 1;
          await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
          await escalateGoalFailure(db, goal, actor, step, verification.reason);
          return finishGoal(db, goal.id, 'FAILED', 'GOAL_STEP_UNVERIFIED', `Step ${step.key}: ${verification.reason}`);
        }
      } else if (taskStatus === 'AWAITING_APPROVAL' || run.task.approval_status === 'PENDING') {
        step.outcome = 'AWAITING_APPROVAL';
        step.note = 'task requires human approval';
        awaiting += 1;
        await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
        await postAgentMessage(db, {
          goalId: goal.id, taskId,
          fromAgentType: profile.agentType,
          toAgentType: 'business_operations',
          kind: 'REQUEST',
          subject: `Human approval needed for: ${step.description.slice(0, 100)}`,
          body: 'The step was prepared but its action is approval-gated. It will resume after an administrator approves the task.',
          payload: { taskId, agentKey: profile.key, tool: step.tool, approvalStatus: 'PENDING' },
        });
        // Stop the pass: the goal stays EXECUTING and resumes after approval.
        return finishGoal(db, goal.id, 'EXECUTING', null, null);
      } else if (taskStatus === 'PENDING' || taskStatus === 'RUNNING') {
        // Retry budget still open; leave for the next pass without failing the goal.
        step.note = `task ${taskStatus.toLowerCase()} — will resume`;
        await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
        return finishGoal(db, goal.id, 'EXECUTING', null, null);
      } else {
        step.outcome = 'FAILED';
        step.note = run.task.error_message?.slice(0, 300) ?? `task ${taskStatus.toLowerCase()}`;
        failed += 1;
        await persistStep(db, goal.id, ordered, { completed, failed, awaiting });
        await escalateGoalFailure(db, goal, actor, step, step.note);
        return finishGoal(db, goal.id, 'FAILED', 'GOAL_STEP_FAILED', `Step ${step.key}: ${step.note}`);
      }
    }

    // All steps accounted for.
    const finalStatus: GoalStatus = failed > 0 ? 'FAILED' : awaiting > 0 ? 'EXECUTING' : 'COMPLETED';
    const report = buildGoalReport({ ...goal, status: finalStatus, steps_completed: completed, steps_failed: failed, steps_awaiting: awaiting }, ordered);
    await persistStep(db, goal.id, ordered, { completed, failed, awaiting, report });
    if (finalStatus === 'COMPLETED') {
      await writeGoalMemory(db, goal, report);
      await postAgentMessage(db, {
        goalId: goal.id,
        fromAgentType: 'business_operations',
        kind: 'REPORT',
        subject: `Goal report: ${goal.title.slice(0, 100)}`,
        body: report.summary,
        payload: { taskId: goal.id, status: 'COMPLETED', agentKey: goal.playbook_key ?? 'generic' },
      });
    }
    await audit(db, actor, finalStatus === 'COMPLETED' ? 'ai_agent_ecosystem.goal_completed' : 'ai_agent_ecosystem.goal_progress', goal.id, {
      correlationId: goal.correlation_id, status: finalStatus, agentKey: goal.playbook_key ?? 'generic',
    });
    return finishGoal(db, goal.id, finalStatus, null, null);
  });
}

async function runTaskSafe(taskId: number, userId: number): Promise<{
  task: { id: number; status: string; approval_status: string; error_message: string | null };
  results: Array<{ tool: string; status: string }>;
}> {
  try {
    const run = await runTask(taskId, { userId });
    return {
      task: { id: run.task.id, status: run.task.status, approval_status: run.task.approval_status, error_message: run.task.error_message ?? null },
      results: (run.results ?? []) as Array<{ tool: string; status: string }>,
    };
  } catch (error) {
    const code = (error as { code?: string }).code ?? 'GOAL_RUN_ERROR';
    return { task: { id: taskId, status: 'FAILED', approval_status: 'UNKNOWN', error_message: `${code}: ${(error as Error).message.slice(0, 250)}` }, results: [] };
  }
}

async function persistStep(
  db: Prisma.TransactionClient,
  goalId: number,
  steps: DecompositionJson,
  counters: { completed: number; failed: number; awaiting: number; report?: GoalReport },
) {
  await db.aiAgentGoal.update({
    where: { id: goalId },
    data: {
      decomposition: steps as unknown as Prisma.InputJsonValue,
      steps_completed: counters.completed,
      steps_failed: counters.failed,
      steps_awaiting: counters.awaiting,
      ...(counters.report ? { report: counters.report as unknown as Prisma.InputJsonValue } : {}),
    },
  });
}

async function escalateGoalFailure(
  db: Prisma.TransactionClient,
  goal: { id: number; title: string; correlation_id: string | null },
  actor: AgentActor,
  step: { key: string; description: string },
  reason: string,
) {
  await postAgentMessage(db, {
    goalId: goal.id,
    fromAgentType: 'business_operations',
    kind: 'HANDOFF',
    subject: `Step failed — escalated: ${step.description.slice(0, 90)}`,
    body: `Step ${step.key} of goal ${goal.id} failed and the goal was halted: ${reason}. A human decision is required before anything else runs.`,
    payload: { taskId: goal.id, agentKey: step.key, status: 'ESCALATED', reason: reason.slice(0, 120) },
  });
  await audit(db, actor, 'ai_agent_ecosystem.goal_step_escalated', goal.id, {
    correlationId: goal.correlation_id, reason: reason.slice(0, 120), agentKey: step.key,
  });
}

async function finishGoal(db: Prisma.TransactionClient, goalId: number, status: GoalStatus, errorCode: string | null, errorMessage: string | null) {
  const goal = await db.aiAgentGoal.findUnique({ where: { id: goalId } });
  if (!goal) throw createError(404, 'GOAL_NOT_FOUND', 'AI goal not found');
  const report = buildGoalReport({ ...goal, status }, parseDecomposition(goal.decomposition));
  const updated = await db.aiAgentGoal.update({
    where: { id: goalId },
    data: {
      status,
      error_code: errorCode,
      error_message: errorMessage,
      ...(status === 'COMPLETED' || status === 'FAILED' ? { completed_at: new Date() } : {}),
      report: report as unknown as Prisma.InputJsonValue,
    },
  });
  return { goal: updated, report, halted: false };
}

// ---- Memory & learning (brief §5) ----

const MEMORY_RETENTION_DAYS = 90;

/** The subset of a WorkforceProfile the memory writer needs. */
type WorkforceProfileLite = { key: string; agentType: string };

async function writeStepMemory(
  db: Prisma.TransactionClient,
  goal: { id: number; title: string; playbook_key: string | null },
  profile: WorkforceProfileLite,
  step: { key: string; tool: string },
  outcome: string,
  detail: string,
) {
  // The memory row binds to the EXISTING AiAgent registry row for this profile.
  const agent = await db.aiAgent.findFirst({ where: { agent_type: profile.agentType }, orderBy: { id: 'asc' }, select: { id: true } });
  if (!agent) return;
  await db.aiAgentMemory.create({
    data: withTenantId({
      agent_id: agent.id,
      memory_type: 'SHORT',
      key: `goal:${goal.id}:${step.key}`.slice(0, 120),
      value: sanitizeUntrusted(`outcome=${outcome}; playbook=${goal.playbook_key ?? 'generic'}; tool=${step.tool}; detail=${detail}`, 1500),
      importance: 4,
      expires_at: new Date(Date.now() + MEMORY_RETENTION_DAYS * 24 * 60 * 60 * 1000),
    }),
  });
}

async function writeGoalMemory(
  db: Prisma.TransactionClient,
  goal: { id: number; title: string; playbook_key: string | null },
  report: GoalReport,
) {
  const agent = await db.aiAgent.findFirst({ where: { agent_type: 'business_operations' }, orderBy: { id: 'asc' }, select: { id: true } });
  if (!agent) return;
  await db.aiAgentMemory.create({
    data: withTenantId({
      agent_id: agent.id,
      memory_type: 'LONG',
      key: `goal-outcome:${goal.id}`.slice(0, 120),
      value: sanitizeUntrusted(`title=${goal.title}; playbook=${goal.playbook_key ?? 'generic'}; summary=${report.summary}`, 1800),
      importance: 7,
      expires_at: null,
    }),
  });
}

export interface LearningInsight {
  agentKey: string;
  tasks: number;
  completed: number;
  failed: number;
  successRate: number;
  topFailureCodes: Array<{ code: string; count: number }>;
  recommendations: string[];
}

/**
 * Deterministic improvement recommendations from the retained task window.
 * Pure — the arithmetic and thresholds are unit-tested; the recommendations
 * are ADVISORY and only an administrator can apply them through the existing
 * agent-config endpoints.
 */
export function buildLearningInsights(
  rows: Array<{ agentKey: string; status: string; errorCode: string | null; durationMs: number | null }>,
): LearningInsight[] {
  const byAgent = new Map<string, { tasks: number; completed: number; failed: number; codes: Map<string, number>; durations: number[] }>();
  for (const row of rows) {
    const entry = byAgent.get(row.agentKey) ?? { tasks: 0, completed: 0, failed: 0, codes: new Map<string, number>(), durations: [] };
    entry.tasks += 1;
    if (row.status === 'COMPLETED') entry.completed += 1;
    if (row.status === 'FAILED') {
      entry.failed += 1;
      const code = row.errorCode ?? 'UNKNOWN';
      entry.codes.set(code, (entry.codes.get(code) ?? 0) + 1);
    }
    if (typeof row.durationMs === 'number' && Number.isFinite(row.durationMs)) entry.durations.push(row.durationMs);
    byAgent.set(row.agentKey, entry);
  }
  const insights: LearningInsight[] = [];
  for (const [agentKey, entry] of byAgent) {
    const successRate = entry.tasks ? Math.round((entry.completed / entry.tasks) * 1000) / 10 : 100;
    const topFailureCodes = [...entry.codes.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([code, count]) => ({ code, count }));
    const recommendations: string[] = [];
    if (entry.tasks >= 5 && successRate < 70) {
      recommendations.push(`Success rate ${successRate}% is below the 70% bar — review recent failures before raising more ${agentKey} objectives.`);
    }
    if (topFailureCodes.some((failure) => failure.code === 'TOOL_TIMEOUT')) {
      recommendations.push('Timeout failures dominate — consider a shorter plan for this agent or a higher AI_WORKFORCE_STEP_TIMEOUT_MS.');
    }
    if (topFailureCodes.some((failure) => failure.code === 'POLICY_BLOCKED')) {
      recommendations.push('Policy blocks present — the agent is being asked for work outside its allowlist; narrow the objective or widen the allowlist deliberately.');
    }
    if (entry.tasks >= 5 && entry.failed === 0) {
      recommendations.push('Clean record over the retained window — a good candidate for more autonomous objectives.');
    }
    insights.push({ agentKey, tasks: entry.tasks, completed: entry.completed, failed: entry.failed, successRate, topFailureCodes, recommendations });
  }
  return insights.sort((a, b) => a.successRate - b.successRate);
}

export async function learningInsights(limit = 200) {
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const rows = await db.aiAgentTask.findMany({
      orderBy: { created_at: 'desc' },
      take: Math.min(500, Math.max(1, limit)),
      select: { input: true, status: true, error_code: true, output: true },
    });
    return buildLearningInsights(rows.map((row) => ({
      agentKey: (row.input as { agentKey?: string } | null)?.agentKey ?? 'unknown',
      status: row.status,
      errorCode: row.error_code,
      durationMs: (row.output as { durationMs?: unknown } | null)?.durationMs != null && typeof (row.output as { durationMs?: unknown }).durationMs === 'number'
        ? (row.output as { durationMs: number }).durationMs
        : null,
    })));
  });
}

// ------------------------------------------------------------------
// Playbook-level learning (Phase 10 of the ecosystem roadmap, brief §8
// "identify operational inefficiencies ... recommend improvements").
// Where buildLearningInsights is per-AGENT, this is per-PLAYBOOK: it
// answers "which collaboration flows actually finish, and which keep
// stalling in approval or failing a step". Pure so the thresholds and
// arithmetic are unit-tested; the recommendations are ADVISORY.
// ------------------------------------------------------------------

export type GoalInsightRow = {
  playbookKey: string | null;
  status: string;
  errorCode: string | null;
  stepsTotal: number;
  stepsCompleted: number;
  stepsFailed: number;
  stepsAwaiting: number;
  source: string;
};

export interface PlaybookInsight {
  playbookKey: string;
  goals: number;
  completed: number;
  failed: number;
  executing: number;
  awaitingApproval: number;
  successRate: number;
  /** Mean share of steps completed across goals that finished (COMPLETED or FAILED). */
  avgStepCompletion: number | null;
  topErrorCodes: Array<{ code: string; count: number }>;
  recommendations: string[];
}

export function buildPlaybookInsights(rows: GoalInsightRow[]): PlaybookInsight[] {
  const groups = new Map<string, {
    goals: number; completed: number; failed: number; executing: number; awaiting: number;
    finishedGoals: number; stepsCompletedSum: number; stepsTotalSum: number;
    codes: Map<string, number>; autonomous: number; autonomousCompleted: number;
  }>();
  for (const row of rows) {
    const key = row.playbookKey ?? 'generic';
    const entry = groups.get(key) ?? {
      goals: 0, completed: 0, failed: 0, executing: 0, awaiting: 0,
      finishedGoals: 0, stepsCompletedSum: 0, stepsTotalSum: 0, codes: new Map<string, number>(),
      autonomous: 0, autonomousCompleted: 0,
    };
    entry.goals += 1;
    if (row.status === 'COMPLETED') entry.completed += 1;
    if (row.status === 'FAILED') entry.failed += 1;
    if (row.status === 'EXECUTING' || row.status === 'MONITORING') entry.executing += 1;
    if (row.status === 'AWAITING_APPROVAL') entry.awaiting += 1;
    if (row.source === 'AUTONOMOUS_MONITOR') {
      entry.autonomous += 1;
      if (row.status === 'COMPLETED') entry.autonomousCompleted += 1;
    }
    if (row.status === 'COMPLETED' || row.status === 'FAILED') {
      entry.finishedGoals += 1;
      entry.stepsCompletedSum += row.stepsCompleted;
      entry.stepsTotalSum += row.stepsTotal;
    }
    if (row.errorCode) entry.codes.set(row.errorCode, (entry.codes.get(row.errorCode) ?? 0) + 1);
    groups.set(key, entry);
  }

  const insights: PlaybookInsight[] = [];
  for (const [playbookKey, entry] of groups) {
    const successRate = entry.goals ? Math.round((entry.completed / entry.goals) * 1000) / 10 : 100;
    const avgStepCompletion = entry.finishedGoals && entry.stepsTotalSum > 0
      ? Math.round((entry.stepsCompletedSum / entry.stepsTotalSum) * 1000) / 10
      : null;
    const topErrorCodes = [...entry.codes.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([code, count]) => ({ code, count }));
    const recommendations: string[] = [];
    if (entry.goals >= 3 && successRate >= 80) {
      recommendations.push(`${successRate}% of goals finish — a candidate for AI_AUTONOMY_AUTO_GOALS enablement on its linked monitor.`);
    }
    if (entry.goals >= 2 && successRate < 50) {
      recommendations.push(`Success rate ${successRate}% — review the playbook's step allowlists and failure notes before raising more ${playbookKey} goals.`);
    }
    if (entry.awaiting > 0) {
      recommendations.push(`${entry.awaiting} goal(s) parked awaiting plan or task approval — assign an approval owner in the Goals tab.`);
    }
    if (topErrorCodes.some((failure) => failure.code === 'GOAL_STEP_FAILED' || failure.code === 'GOAL_STEP_UNVERIFIED')) {
      recommendations.push('Step failures dominate — open the goal detail and read the failing step notes before re-running.');
    }
    if (entry.autonomous > 0 && entry.autonomousCompleted === 0) {
      recommendations.push('Autonomously raised goals have not completed yet — keep AI_AUTONOMY_AUTO_GOALS on only if the plan approvals are being reviewed.');
    }
    insights.push({
      playbookKey, goals: entry.goals, completed: entry.completed, failed: entry.failed,
      executing: entry.executing, awaitingApproval: entry.awaiting, successRate,
      avgStepCompletion, topErrorCodes, recommendations,
    });
  }
  return insights.sort((a, b) => a.successRate - b.successRate);
}

export async function playbookInsights(limit = 300) {
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const tenantId = getTenantContext()?.tenantId;
    const rows = await db.aiAgentGoal.findMany({
      where: tenantId != null ? { tenant_id: tenantId } : {},
      orderBy: { created_at: 'desc' },
      take: Math.min(500, Math.max(1, limit)),
      select: {
        playbook_key: true, status: true, error_code: true, source: true,
        steps_total: true, steps_completed: true, steps_failed: true, steps_awaiting: true,
      },
    });
    return buildPlaybookInsights(rows.map((row) => ({
      playbookKey: row.playbook_key,
      status: row.status,
      errorCode: row.error_code,
      stepsTotal: row.steps_total,
      stepsCompleted: row.steps_completed,
      stepsFailed: row.steps_failed,
      stepsAwaiting: row.steps_awaiting,
      source: row.source,
    })));
  });
}

// ------------------------------------------------------------------
// Retention policy (Phase 11 of the ecosystem roadmap, brief §5:
// "Memory must have appropriate ... retention policies and auditability").
// The agent-memory purge already existed (expires_at per row). This adds
// explicit, env-tunable retention for the goal ledger, the collaboration
// log and resolved findings, computed as pure cutoff helpers so the
// arithmetic and the operator contract are unit-tested.
//
// Purge ORDER inside a sweep is deliberate: resolved findings and old
// messages first, terminal goals last. References are plain integer
// columns (no FK); independently retained rows may outlive their goal,
// so a retained goal_id is historical context, not a referential guarantee.
// 0 = keep forever.
// ------------------------------------------------------------------

export const DEFAULT_GOAL_RETENTION_DAYS = 365;
export const DEFAULT_MESSAGE_RETENTION_DAYS = 180;
export const DEFAULT_FINDING_RETENTION_DAYS = 180;
export const MAX_RETENTION_DAYS = 3650;

export function resolveRetentionDays(value: string | undefined, fallback: number): number | null {
  if (value == null || String(value).trim() === '') return fallback;
  const parsed = Number(String(value).trim());
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  if (parsed === 0) return null;
  return Math.min(Math.floor(parsed), MAX_RETENTION_DAYS);
}

export function retentionCutoff(days: number | null, now: Date = new Date()): Date | null {
  if (days == null) return null;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

// ------------------------------------------------------------------
// Self-monitoring (brief §8) — pure evaluators + one collector
// ------------------------------------------------------------------

export type Severity = 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface MonitorEvaluation {
  triggered: boolean;
  severity: Severity;
  title: string;
  detail: string;
  dedupeKey: string;
  recommendation: string | null;
  playbookKey: string | null;
}

export interface MonitorDef {
  key: string;
  name: string;
  domain: 'sales' | 'inventory' | 'fraud' | 'logistics' | 'ai_platform' | 'process';
  description: string;
  /** Whether a triggered finding may auto-raise a playbook goal (still plan-approval gated). */
  autoGoal: boolean;
  evaluate(metrics: MonitorMetrics): MonitorEvaluation | null;
}

export type MonitorMetrics = {
  ordersLast7d: number;
  ordersPrior7d: number;
  lowStockCount: number;
  outOfStockCount: number;
  fraudOpen24h: number;
  fraudCriticalOpen: number;
  delayedShipments: number;
  approvalBacklog24h: number;
  aiTasksRecent: number;
  aiFailedRecent: number;
  stuckRunningTasks: number;
};

const PAID_STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] as const;

export function weekBucket(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function dayBucket(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Sales-decline detection. Requires a real baseline (>=5 prior-week orders)
 * so an empty marketplace never cries wolf; the 30% threshold keeps noise down.
 */
export function evaluateSalesDecline(m: MonitorMetrics, now = new Date()): MonitorEvaluation | null {
  if (m.ordersPrior7d < 5) return null;
  const ratio = m.ordersLast7d / m.ordersPrior7d;
  if (ratio >= 0.7) return null;
  const dropPct = Math.round((1 - ratio) * 100);
  return {
    triggered: true,
    severity: ratio < 0.5 ? 'HIGH' : 'MEDIUM',
    title: `Sales declined ${dropPct}% week-over-week`,
    detail: `${m.ordersLast7d} paid orders in the last 7 days vs ${m.ordersPrior7d} in the prior week (${dropPct}% drop). The declining-sales-recovery playbook will investigate affected products, vendor problems and stockouts.`,
    dedupeKey: `sales-decline:${weekBucket(now)}`,
    recommendation: 'Run the declining-sales-recovery playbook to coordinate Sales, Vendor Management, Inventory and Marketing.',
    playbookKey: 'declining-sales-recovery',
  };
}

export function evaluateInventoryStockouts(m: MonitorMetrics, now = new Date()): MonitorEvaluation | null {
  if (m.outOfStockCount < 5 && m.lowStockCount < 10) return null;
  const severe = m.outOfStockCount >= 10;
  return {
    triggered: true,
    severity: severe ? 'HIGH' : 'MEDIUM',
    title: severe
      ? `${m.outOfStockCount} products out of stock`
      : `${m.lowStockCount} products at or below the low-stock threshold`,
    detail: `${m.outOfStockCount} out-of-stock and ${m.lowStockCount} low-stock listings detected. Stockouts directly suppress conversion and repeat purchase.`,
    dedupeKey: `inventory-stockout:${weekBucket(now)}`,
    recommendation: 'Run the stockout-replenishment playbook and alert the affected vendors.',
    playbookKey: 'stockout-replenishment',
  };
}

export function evaluateFraudSpike(m: MonitorMetrics, now = new Date()): MonitorEvaluation | null {
  if (m.fraudOpen24h < 5) return null;
  const severe = m.fraudOpen24h >= 15 || m.fraudCriticalOpen > 0;
  return {
    triggered: true,
    severity: severe ? 'CRITICAL' : 'HIGH',
    title: `${m.fraudOpen24h} open fraud alerts in the last 24 hours`,
    detail: `${m.fraudOpen24h} new open fraud alerts${m.fraudCriticalOpen ? ` including ${m.fraudCriticalOpen} critical` : ''}. Containment decisions stay with humans; the playbook only triages.`,
    dedupeKey: `fraud-spike:${dayBucket(now)}`,
    recommendation: 'Run the fraud-response triage playbook and put a human reviewer on the critical alerts.',
    playbookKey: 'fraud-response',
  };
}

export function evaluateDeliveryDelays(m: MonitorMetrics, now = new Date()): MonitorEvaluation | null {
  if (m.delayedShipments < 5) return null;
  return {
    triggered: true,
    severity: m.delayedShipments >= 20 ? 'HIGH' : 'MEDIUM',
    title: `${m.delayedShipments} shipments are overdue`,
    detail: `${m.delayedShipments} shipments have been in transit beyond the 5-day window without a delivery event.`,
    dedupeKey: `delivery-delays:${weekBucket(now)}`,
    recommendation: 'Run the delivery-delay triage playbook; prepare customer communication for human release.',
    playbookKey: 'delivery-delay-triage',
  };
}

export function evaluateApprovalBacklog(m: MonitorMetrics, now = new Date()): MonitorEvaluation | null {
  if (m.approvalBacklog24h < 5) return null;
  return {
    triggered: true,
    severity: 'LOW',
    title: `${m.approvalBacklog24h} approval requests older than 24 hours`,
    detail: 'Approval backlog slows every governed workflow. Items waiting longer than a day usually mean an owner is missing or on leave.',
    dedupeKey: `approval-backlog:${weekBucket(now)}`,
    recommendation: 'Assign approval owners or reduce the queued volume.',
    playbookKey: null,
  };
}

export function evaluateAiFailureRate(m: MonitorMetrics, now = new Date()): MonitorEvaluation | null {
  if (m.aiTasksRecent < 10) return null;
  const rate = m.aiFailedRecent / m.aiTasksRecent;
  if (rate < 0.3) return null;
  return {
    triggered: true,
    severity: rate >= 0.5 ? 'HIGH' : 'MEDIUM',
    title: `AI workforce failure rate at ${Math.round(rate * 100)}%`,
    detail: `${m.aiFailedRecent} of the last ${m.aiTasksRecent} AI tasks failed. The ecosystem is monitoring itself: this is a platform-health finding, not a marketplace one.`,
    dedupeKey: `ai-failure-rate:${dayBucket(now)}`,
    recommendation: 'Open the Learning tab, review failure modes per agent, and apply the recommended config changes.',
    playbookKey: null,
  };
}

export function evaluateStuckRunningTasks(m: MonitorMetrics, now = new Date()): MonitorEvaluation | null {
  if (m.stuckRunningTasks < 1) return null;
  return {
    triggered: true,
    severity: 'HIGH',
    title: `${m.stuckRunningTasks} task(s) stuck in RUNNING beyond 30 minutes`,
    detail: 'Tasks claimed but never finished usually mean a crashed worker. They hold the attempt budget and block retries.',
    dedupeKey: `stuck-running:${dayBucket(now)}`,
    recommendation: 'Cancel or re-run the stuck tasks from the Tasks tab after checking the worker logs.',
    playbookKey: null,
  };
}

export const MONITORS: MonitorDef[] = [
  { key: 'sales-decline', name: 'Sales decline detector', domain: 'sales', description: 'Week-over-week paid order decline with a real baseline.', autoGoal: true, evaluate: evaluateSalesDecline },
  { key: 'inventory-stockout', name: 'Stockout detector', domain: 'inventory', description: 'Out-of-stock and low-stock pressure.', autoGoal: true, evaluate: evaluateInventoryStockouts },
  { key: 'fraud-spike', name: 'Fraud spike detector', domain: 'fraud', description: 'Open fraud alert surge with critical alert escalation.', autoGoal: true, evaluate: evaluateFraudSpike },
  { key: 'delivery-delay', name: 'Delivery delay detector', domain: 'logistics', description: 'Shipments overdue without delivery events.', autoGoal: true, evaluate: evaluateDeliveryDelays },
  { key: 'approval-backlog', name: 'Approval backlog monitor', domain: 'process', description: 'Approval requests aging beyond 24 hours.', autoGoal: false, evaluate: evaluateApprovalBacklog },
  { key: 'ai-failure-rate', name: 'AI failure-rate monitor', domain: 'ai_platform', description: 'The ecosystem monitoring its own success rate.', autoGoal: false, evaluate: evaluateAiFailureRate },
  { key: 'stuck-running-tasks', name: 'Stuck task monitor', domain: 'ai_platform', description: 'RUNNING tasks that exceeded their expected window.', autoGoal: false, evaluate: evaluateStuckRunningTasks },
];

export function monitorByKey(key: string): MonitorDef | undefined {
  return MONITORS.find((monitor) => monitor.key === key);
}

async function collectMonitorMetrics(db: Prisma.TransactionClient): Promise<MonitorMetrics> {
  const now = Date.now();
  const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now - 14 * 24 * 60 * 60 * 1000);
  const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
  const fiveDaysAgo = new Date(now - 5 * 24 * 60 * 60 * 1000);
  const thirtyMinutesAgo = new Date(now - 30 * 60 * 1000);

  const [ordersLast7d, ordersPrior7d, lowStockCount, outOfStockCount, fraudOpen24h, fraudCriticalOpen, delayedShipments, approvalBacklog24h, recentTasks, stuckRunningTasks] = await Promise.all([
    db.order.count({ where: { created_at: { gte: sevenDaysAgo }, status: { in: [...PAID_STATUSES] as never[] } } }),
    db.order.count({ where: { created_at: { gte: fourteenDaysAgo, lt: sevenDaysAgo }, status: { in: [...PAID_STATUSES] as never[] } } }),
    db.product.count({ where: { stock: { lte: 5, gt: 0 }, status: 'ACTIVE' } }),
    db.product.count({ where: { stock: { lte: 0 }, status: 'ACTIVE' } }),
    db.fraudAlert.count({ where: { status: 'PENDING_REVIEW', created_at: { gte: oneDayAgo } } }),
    // FraudAlert.severity is a 0-100 risk score; >=80 is the critical band.
    db.fraudAlert.count({ where: { status: 'PENDING_REVIEW', severity: { gte: 80 } } }),
    db.order.count({ where: { status: { in: ['SHIPPED', 'OUT_FOR_DELIVERY'] as never[] }, delivered_at: null, created_at: { lt: fiveDaysAgo } } }),
    db.aiAgentTask.count({ where: { approval_status: 'PENDING', status: 'AWAITING_APPROVAL', created_at: { lt: oneDayAgo } } }),
    db.aiAgentTask.findMany({ orderBy: { created_at: 'desc' }, take: 50, select: { status: true } }),
    db.aiAgentTask.count({ where: { status: 'RUNNING', started_at: { lt: thirtyMinutesAgo } } }),
  ]);

  return {
    ordersLast7d,
    ordersPrior7d,
    lowStockCount,
    outOfStockCount,
    fraudOpen24h,
    fraudCriticalOpen,
    delayedShipments,
    approvalBacklog24h,
    aiTasksRecent: recentTasks.length,
    aiFailedRecent: recentTasks.filter((row) => row.status === 'FAILED').length,
    stuckRunningTasks,
  };
}

export type SweepResult = {
  halted: boolean;
  metrics: MonitorMetrics;
  findings: Array<{ monitorKey: string; severity: Severity; title: string; dedupeKey: string; goalId: number | null; created: boolean }>;
  goalsAutoCreated: number;
  memoriesPurged: number;
  /** Retention purges (Phase 11): terminal goals, old collaboration messages, resolved findings. */
  goalsPurged: number;
  messagesPurged: number;
  findingsPurged: number;
};

/**
 * One autonomous sweep: collect → evaluate → upsert deduped findings →
 * (optional) auto-raise playbook goals → retention purges. Read-only over
 * marketplace data; writes are confined to findings/goals/messages/memory.
 */
export async function runAutonomousSweep(actorInput: { userId: number } | null = null): Promise<SweepResult> {
  const halt = await getWorkforceHaltState();
  assertWorkforceNotHalted(halt);
  const autoGoals = process.env.AI_AUTONOMY_AUTO_GOALS === 'true';
  const actor: AgentActor | null = actorInput ? await verifiedActor(actorInput.userId) : null;
  if (actorInput) assertAdmin(actor!, 'run an autonomous sweep');

  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const metrics = await collectMonitorMetrics(db);
    const findings: SweepResult['findings'] = [];
    let goalsAutoCreated = 0;

    for (const monitor of MONITORS) {
      const evaluation = monitor.evaluate(metrics);
      if (!evaluation) continue;
      const tenantId = getTenantContext()?.tenantId ?? null;
      // The compound-unique lookup needs a non-null tenant; the platform scope
      // (NULL tenant) uses an equivalent findFirst so the dedupe invariant
      // holds there too.
      const existing = tenantId != null
        ? await db.aiAgentFinding.findUnique({
            where: { tenant_id_dedupe_key: { tenant_id: tenantId, dedupe_key: evaluation.dedupeKey } },
          }).catch(() => null)
        : await db.aiAgentFinding.findFirst({
            where: { tenant_id: null, dedupe_key: evaluation.dedupeKey },
          }).catch(() => null);
      // A DISMISSED/ACTED/ESCALATED finding stays closed for its bucket: an
      // operator decision is not overwritten by the next sweep.
      if (existing && ['DISMISSED', 'ACTED', 'ESCALATED'].includes(existing.status)) continue;

      let findingRowId: number;
      let created = false;
      if (!existing) {
        const row = await db.aiAgentFinding.create({
          data: withTenantId({
            monitor_key: monitor.key,
            domain: monitor.domain,
            severity: evaluation.severity,
            title: evaluation.title,
            detail: evaluation.detail,
            evidence: { ...metrics } as Prisma.InputJsonValue,
            recommendation: evaluation.recommendation,
            status: 'OPEN',
            dedupe_key: evaluation.dedupeKey,
            playbook_key: evaluation.playbookKey,
          }),
        });
        findingRowId = row.id;
        created = true;
      } else {
        await db.aiAgentFinding.update({
          where: { id: existing.id },
          data: {
            severity: evaluation.severity,
            title: evaluation.title,
            detail: evaluation.detail,
            evidence: { ...metrics } as Prisma.InputJsonValue,
            recommendation: evaluation.recommendation,
            detected_at: new Date(),
          },
        });
        findingRowId = existing.id;
      }

      let goalId: number | null = existing?.goal_id ?? null;
      if (autoGoals && monitor.autoGoal && evaluation.playbookKey && !goalId) {
        // Autonomous goals ALWAYS wait for a human plan approval (createGoal
        // enforces this for non-ADMIN sources) — nothing here executes work.
        // A sweep without an available owner raises the finding and leaves the
        // goal to the operator; autonomy never invents an identity.
        try {
          const result = await createGoal(
            { userId: actor?.userId ?? await systemGoalOwnerId(db) },
            {
              title: `[auto] ${evaluation.title}`.slice(0, 200),
              objective: `${evaluation.detail} Recommendation: ${evaluation.recommendation ?? 'coordinate a response'}`,
              playbookKey: evaluation.playbookKey,
              source: 'AUTONOMOUS_MONITOR',
              priority: evaluation.severity === 'CRITICAL' ? 'CRITICAL' : evaluation.severity === 'HIGH' ? 'HIGH' : 'MEDIUM',
              idempotencyKey: `sweep-${evaluation.dedupeKey}`,
            },
          );
          goalId = result.goal.id;
          goalsAutoCreated += 1;
          await db.aiAgentFinding.update({ where: { id: findingRowId }, data: { goal_id: goalId } });
        } catch {
          // No owner available — keep the finding, skip the goal.
        }
      }

      findings.push({ monitorKey: monitor.key, severity: evaluation.severity, title: evaluation.title, dedupeKey: evaluation.dedupeKey, goalId, created });
    }

    // Retention policy: expired SHORT memories are purged every sweep, then
    // the Phase 11 ledger retention (resolved findings and old messages
    // first, terminal goals last — see the helper block above for why).
    const memoriesPurged = await db.aiAgentMemory.deleteMany({ where: { expires_at: { lt: new Date() } } });
    const findingCutoff = retentionCutoff(resolveRetentionDays(process.env.AI_FINDING_RETENTION_DAYS, DEFAULT_FINDING_RETENTION_DAYS));
    const messageCutoff = retentionCutoff(resolveRetentionDays(process.env.AI_MESSAGE_RETENTION_DAYS, DEFAULT_MESSAGE_RETENTION_DAYS));
    const goalCutoff = retentionCutoff(resolveRetentionDays(process.env.AI_GOAL_RETENTION_DAYS, DEFAULT_GOAL_RETENTION_DAYS));
    const findingsPurged = findingCutoff
      ? (await db.aiAgentFinding.deleteMany({
          where: { status: { in: ['DISMISSED', 'ACTED', 'ESCALATED'] }, resolved_at: { lt: findingCutoff } },
        })).count
      : 0;
    const messagesPurged = messageCutoff
      ? (await db.aiAgentMessage.deleteMany({ where: { created_at: { lt: messageCutoff } } })).count
      : 0;
    const goalsPurged = goalCutoff
      ? (await db.aiAgentGoal.deleteMany({
          where: { status: { in: ['COMPLETED', 'FAILED', 'CANCELLED'] }, completed_at: { lt: goalCutoff } },
        })).count
      : 0;

    await audit(db, actor, 'ai_agent_ecosystem.sweep_completed', 0, {
      findingsCount: findings.length, goalsAutoCreated, memoriesPurged: memoriesPurged.count,
      goalsPurged, messagesPurged, findingsPurged,
    });

    return {
      halted: false, metrics, findings, goalsAutoCreated, memoriesPurged: memoriesPurged.count,
      goalsPurged, messagesPurged, findingsPurged,
    };
  });
}

/** Trusted queue entry: enumerate tenant IDs only, then drop platform scope.
 * Marketplace reads, findings, retention and audit writes run independently
 * under each active tenant's runtime RLS context, never as a super-admin.
 * Failures propagate to BullMQ; retries reuse each tenant's finding buckets.
 */
export async function runScheduledAutonomousSweeps() {
  let afterId = 0;
  let tenantsSwept = 0;
  let findingsCount = 0;
  while (true) {
    const tenants = await withTenantContext(
      { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null,
        serviceIdentity: 'aiAgentAutonomy.scheduler.directory' },
      db => db.tenant.findMany({ where: { id: { gt: afterId }, status: 'ACTIVE' },
        orderBy: { id: 'asc' }, take: 100, select: { id: true } }),
    );
    if (!tenants.length) break;
    for (const tenant of tenants) {
      const result = await runWithTenantContext(
        { tenantId: tenant.id, userId: null, platformRole: null, tenantRole: null,
          serviceIdentity: 'aiAgentAutonomy.scheduler' },
        () => runAutonomousSweep(null),
      );
      tenantsSwept += 1;
      findingsCount += result.findings.length;
    }
    afterId = tenants[tenants.length - 1].id;
  }
  return { tenantsSwept, findingsCount };
}

/** Select an active administrator visible within the tenant's RLS scope.
 * Without an owner a scheduled sweep raises findings only, never invents identity.
 */
async function systemGoalOwnerId(db: Prisma.TransactionClient): Promise<number> {
  const admin = await db.user.findFirst({
    where: { role: { name: { in: ['SUPER_ADMIN', 'ADMIN'] } }, account_status: 'ACTIVE' },
    orderBy: { id: 'asc' },
    select: { id: true },
  });
  if (!admin) throw createError(409, 'NO_GOAL_OWNER', 'No active administrator exists to own an autonomous goal');
  return admin.id;
}

// ------------------------------------------------------------------
// Read models for the command center
// ------------------------------------------------------------------

export async function listGoals(query: { status?: string; page?: number; limit?: number }) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const tenantId = getTenantContext()?.tenantId;
    const where: Prisma.AiAgentGoalWhereInput = { ...(tenantId != null ? { tenant_id: tenantId } : {}) };
    if (query.status) where.status = query.status;
    const [rows, total] = await Promise.all([
      db.aiAgentGoal.findMany({ where, orderBy: { created_at: 'desc' }, skip: (page - 1) * limit, take: limit }),
      db.aiAgentGoal.count({ where }),
    ]);
    return { goals: rows, total, page, limit, totalPages: Math.ceil(total / limit) || 1 };
  });
}

export async function getGoal(goalId: number) {
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const goal = await loadGoal(db, goalId);
    const [messages, tasks] = await Promise.all([
      db.aiAgentMessage.findMany({ where: { goal_id: goal.id }, orderBy: { created_at: 'asc' }, take: 100 }),
      db.aiAgentTask.findMany({
        where: { id: { in: parseDecomposition(goal.decomposition).map((step) => step.taskId).filter((id): id is number => typeof id === 'number') } },
        select: { id: true, status: true, approval_status: true, error_code: true, error_message: true, attempt_count: true, max_attempts: true },
      }),
    ]);
    return {
      goal,
      decomposition: parseDecomposition(goal.decomposition),
      messages,
      tasks,
      report: (goal.report as GoalReport | null) ?? null,
    };
  });
}

export async function listAgentMessages(query: { goalId?: number; kind?: string; limit?: number }) {
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const tenantId = getTenantContext()?.tenantId;
    const where: Prisma.AiAgentMessageWhereInput = {
      ...(tenantId != null ? { tenant_id: tenantId } : {}),
      ...(query.goalId ? { goal_id: query.goalId } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
    };
    return db.aiAgentMessage.findMany({ where, orderBy: { created_at: 'desc' }, take: Math.min(200, Math.max(1, Number(query.limit) || 50)) });
  });
}

export async function listFindings(query: { status?: string; limit?: number }) {
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const tenantId = getTenantContext()?.tenantId;
    const where: Prisma.AiAgentFindingWhereInput = {
      ...(tenantId != null ? { tenant_id: tenantId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    return db.aiAgentFinding.findMany({ where, orderBy: [{ severity: 'desc' }, { detected_at: 'desc' }], take: Math.min(200, Math.max(1, Number(query.limit) || 50)) });
  });
}

export async function resolveFinding(
  findingId: number,
  actorInput: { userId: number },
  action: 'ACKNOWLEDGE' | 'DISMISS' | 'ESCALATE' | 'ACT',
) {
  const actor = await verifiedActor(actorInput.userId);
  assertAdmin(actor, `${action.toLowerCase()} an AI finding`);
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const tenantId = getTenantContext()?.tenantId;
    const finding = await db.aiAgentFinding.findFirst({ where: { id: findingId, ...(tenantId != null ? { tenant_id: tenantId } : {}) } });
    if (!finding) throw createError(404, 'FINDING_NOT_FOUND', 'Finding not found');
    if (['DISMISSED', 'ACTED', 'ESCALATED'].includes(finding.status)) {
      throw createError(409, 'FINDING_RESOLVED', `Finding ${findingId} is already ${finding.status}`);
    }

    let escalationCaseId: number | null = null;
    if (action === 'ESCALATE') {
      // Escalation lands in the EXISTING human support workflow (the console
      // the support team already reads) — no parallel queue is invented.
      const escalation = await db.escalationCase.create({
        data: withTenantId({
          reason: finding.domain === 'fraud' ? 'FRAUD_SUSPECTED' : 'SENSITIVE_ACTION',
          conversation_history: [] as unknown as Prisma.InputJsonValue,
          customer_info: { findingId: finding.id, monitorKey: finding.monitor_key } as Prisma.InputJsonValue,
          references: { findingId: finding.id, goalId: finding.goal_id } as Prisma.InputJsonValue,
          ai_analysis: { severity: finding.severity, title: finding.title, detail: finding.detail.slice(0, 500) } as Prisma.InputJsonValue,
          recommended_action: finding.recommendation ?? 'Review the finding and decide the response.',
          status: 'OPEN',
        }),
      });
      escalationCaseId = escalation.id;
    }

    const statusByAction: Record<typeof action, string> = {
      ACKNOWLEDGE: 'ACKNOWLEDGED',
      DISMISS: 'DISMISSED',
      ESCALATE: 'ESCALATED',
      ACT: 'ACTED',
    };
    const updated = await db.aiAgentFinding.update({
      where: { id: finding.id },
      data: {
        status: statusByAction[action],
        acknowledged_by: actor.userId,
        acknowledged_at: new Date(),
        resolved_at: action === 'ACKNOWLEDGE' ? null : new Date(),
      },
    });
    await postAgentMessage(db, {
      goalId: finding.goal_id ?? undefined,
      fromAgentType: finding.monitor_key,
      toAgentType: 'business_operations',
      kind: 'COORDINATION',
      subject: `Finding ${action.toLowerCase()}: ${finding.title.slice(0, 90)}`,
      body: `An administrator marked the finding as ${statusByAction[action]}.`,
      payload: { taskId: finding.id, decision: statusByAction[action], agentKey: finding.monitor_key },
    });
    await audit(db, actor, `ai_agent_ecosystem.finding_${action.toLowerCase()}`, finding.id, {
      monitorKey: finding.monitor_key, decision: statusByAction[action],
    });
    return { finding: updated, escalationCaseId };
  });
}

export async function autonomyOverview() {
  const halt = await getWorkforceHaltState();
  return withTenantContext(getServiceContext('aiAgentAutonomy.service'), async (db) => {
    const tenantId = getTenantContext()?.tenantId;
    const scope = { ...(tenantId != null ? { tenant_id: tenantId } : {}) };
    const [goalCounts, openFindings, recentFindings, recentMessages, insights, playbookLearning] = await Promise.all([
      db.aiAgentGoal.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
      db.aiAgentFinding.count({ where: { ...scope, status: { in: ['OPEN', 'ACKNOWLEDGED'] } } }),
      db.aiAgentFinding.findMany({ where: scope, orderBy: { detected_at: 'desc' }, take: 8 }),
      db.aiAgentMessage.findMany({ where: scope, orderBy: { created_at: 'desc' }, take: 12 }),
      learningInsights(),
      playbookInsights(),
    ]);
    const counts = Object.fromEntries(GOAL_STATUSES.map((status) => [status, 0])) as Record<string, number>;
    for (const row of goalCounts) counts[row.status] = row._count._all;
    return {
      halt,
      monitors: MONITORS.map(({ key, name, domain, description, autoGoal }) => ({ key, name, domain, description, autoGoal })),
      playbooks: PLAYBOOKS.map(({ key, name, description }) => ({ key, name, description })),
      goalCounts: counts,
      totalGoals: Object.values(counts).reduce((a, b) => a + b, 0),
      openFindings,
      recentFindings,
      recentMessages,
      insights,
      playbookInsights: playbookLearning,
    };
  });
}
