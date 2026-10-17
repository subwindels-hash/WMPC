import { Prisma, PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { getServiceContext, getTenantContext, withTenantContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  WMPC_AGENT_TOOLS,
  authorizeTool,
  planAgentRequest,
  runToolStep,
  type AgentActor,
  type AgentPlan,
  type AgentRole,
} from './aiAgentRuntime.service.js';
import { getAiInferenceProvider, AiRuntimeUnavailableError } from './aiInference.service.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// WMPC Native AI Workforce — governed orchestration layer
// (2026-10-17)
//
// ONE orchestration layer over the machines that already exist:
//   • agent registry / departments / memory / metrics -> aiAgentOs
//   • tool registry / planner / role authorization    -> aiAgentRuntime
//   • task ledger                                     -> AiAgentTask
//   • domain truth                                    -> dispute / refund /
//     revenueGuardian / fraud / consentPrivacy services (read-only tools)
//
// It adds exactly the pieces that were missing and nothing else:
// durable task state, correlation IDs, race-proof idempotency,
// attributable approvals, retry/cancel, and human-handoff enforcement.
//
// Hard rules encoded here (not just documented):
//   1. No financial writer is registered as a tool. AI cannot refund,
//      release escrow, move money, change bank details or permissions.
//   2. Every tool call is role-authorized AND profile-allowlisted.
//   3. Every mutation passes through an attributed approval.
//   4. Execution never calls the model. A provider outage degrades the
//      prose, never the task or the marketplace.
//   5. Audit payloads are redacted before they are written.
// ============================================================

export type WorkforceProfile = {
  key: string;
  name: string;
  agentType: string;
  department: string;
  description: string;
  tools: string[];
  defaultTool: string;
  intents: string[];
  /** Actions this profile may never take, persisted onto the agent config. */
  forbidden: string[];
  /** Reporting-only profiles can read and summarise; they never execute work. */
  reportingOnly?: boolean;
  /** Caller roles this profile may serve. Enforced before any tool runs. */
  roles: AgentRole[];
};

/** Actions no AI profile may ever perform, regardless of approval. */
export const AI_FORBIDDEN_ACTIONS = [
  'issue_refund',
  'approve_refund',
  'release_escrow',
  'change_ledger',
  'modify_payment',
  'change_bank_details',
  'change_settlement_destination',
  'change_payout_destination',
  'change_permissions',
  'change_security_settings',
  'settle_unauthorized',
  'purchase',
  'credit_wallet',
] as const;

const READ = ['catalog.search', 'orders.find', 'knowledge.search'];
const SUPPORT_READ = [...READ, 'disputes.list', 'refunds.list', 'care.handoff_status'];

/**
 * The 16 named workforce agents from the brief, plus four executive
 * reporting profiles. None of these is a new independent agent runtime —
 * each is a governed task profile over the existing registry and the
 * existing domain services.
 */
const RAW_PROFILES: Omit<WorkforceProfile, 'roles'>[] = [
  {
    key: 'commerce-assistant', name: 'Commerce Assistant', agentType: 'commerce_assistant',
    department: 'Marketplace Support', defaultTool: 'catalog.search',
    description: 'Product discovery, cart and order guidance grounded in live marketplace data.',
    tools: [...SUPPORT_READ, 'marketplace.summary'],
    intents: ['product', 'buy', 'price', 'cart', 'checkout', 'catalog', 'recommend', 'compare', 'shop'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'resolution-pro', name: 'Resolution Pro', agentType: 'resolution_pro',
    department: 'Dispute & Escalation', defaultTool: 'disputes.list',
    description: 'Triages complaints, gathers dispute context and escalates to a human decision-maker.',
    tools: ['disputes.list', 'refunds.list', 'orders.find', 'knowledge.search', 'care.handoff_status'],
    intents: ['complaint', 'resolve', 'problem', 'issue', 'not delivered', 'wrong item', 'damaged'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'pipeline', name: 'Pipeline', agentType: 'pipeline',
    department: 'Sales', defaultTool: 'marketplace.summary',
    description: 'Sales pipeline and order conversion reporting over authorised order data.',
    tools: ['marketplace.summary', 'orders.find'],
    intents: ['pipeline', 'lead', 'conversion', 'sales', 'deal', 'funnel'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'customer-success', name: 'Customer Success', agentType: 'customer_success',
    department: 'Customer Success', defaultTool: 'orders.find',
    description: 'Post-purchase health: order status, delivery questions and follow-up.',
    tools: [...SUPPORT_READ, 'marketplace.summary'],
    intents: ['customer success', 'retention', 'follow up', 'post-purchase', 'delivery', 'track'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'campaigner', name: 'Campaigner', agentType: 'campaigner',
    department: 'Marketing', defaultTool: 'campaign.consent_status',
    description: 'Marketing planning only. Drafts are prepared by humans; every send requires verified consent and human release.',
    // Deliberately no send/dispatch tool exists. The only campaign-adjacent
    // tool reads consent, so the workforce can never message a non-consenting
    // recipient.
    tools: ['campaign.consent_status', 'knowledge.search', 'marketplace.summary'],
    intents: ['campaign', 'marketing', 'newsletter', 'promotion', 'audience', 'consent'],
    forbidden: [...AI_FORBIDDEN_ACTIONS, 'send_campaign', 'send_marketing_message'],
  },
  {
    key: 'collector', name: 'Collector', agentType: 'collector',
    department: 'Revenue & Finance', defaultTool: 'revenue.cases',
    description: 'Reads overdue cases and recommends a contact strategy. Contact itself is handled by the human-supervised revenue workflow.',
    tools: ['revenue.cases', 'orders.find', 'knowledge.search'],
    intents: ['overdue', 'collect', 'outstanding', 'payment reminder', 'debt', 'invoice'],
    forbidden: [...AI_FORBIDDEN_ACTIONS, 'contact_customer_without_consent'],
  },
  {
    key: 'ledger-assistant', name: 'Ledger Assistant', agentType: 'ledger_assistant',
    department: 'Revenue & Finance', defaultTool: 'marketplace.summary',
    description: 'Read-only reconciliation reporting. Never writes a ledger entry.',
    tools: ['marketplace.summary', 'orders.find', 'refunds.list'],
    intents: ['ledger', 'reconcile', 'settlement', 'balance', 'accounting'],
    forbidden: [...AI_FORBIDDEN_ACTIONS, 'write_ledger_entry'],
  },
  {
    key: 'product-analyst', name: 'Product Analyst', agentType: 'product_analyst',
    department: 'Marketplace Operations', defaultTool: 'marketplace.summary',
    description: 'Catalogue performance and low-stock analysis.',
    tools: ['marketplace.summary', 'catalog.search', 'inventory.low_stock'],
    intents: ['analyst', 'product performance', 'best selling', 'category', 'stock'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'revenue-guardian', name: 'Revenue Guardian', agentType: 'revenue_guardian',
    department: 'Revenue & Finance', defaultTool: 'revenue.cases',
    description: 'Revenue at risk, recovery recommendations and executive revenue answers.',
    tools: ['revenue.cases', 'marketplace.summary', 'knowledge.search'],
    intents: ['revenue', 'at risk', 'recovery', 'forecast', 'cash flow'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'fraud-sentinel', name: 'Fraud Sentinel', agentType: 'fraud_sentinel',
    department: 'Security & Risk', defaultTool: 'fraud.alerts',
    description: 'Surfaces fraud alerts and risk context. Cannot restrict, ban or freeze an account.',
    tools: ['fraud.alerts', 'orders.find', 'knowledge.search'],
    intents: ['fraud', 'suspicious', 'abuse', 'chargeback', 'scam'],
    forbidden: [...AI_FORBIDDEN_ACTIONS, 'restrict_account', 'ban_user'],
  },
  {
    key: 'disputes-assistant', name: 'Disputes Assistant', agentType: 'disputes_assistant',
    department: 'Dispute & Escalation', defaultTool: 'disputes.list',
    description: 'Dispute preparation and evidence summary. Resolution stays with a human adjudicator.',
    tools: ['disputes.list', 'refunds.list', 'orders.find', 'knowledge.search'],
    intents: ['dispute', 'claim', 'chargeback', 'arbitration'],
    forbidden: [...AI_FORBIDDEN_ACTIONS, 'resolve_dispute'],
  },
  {
    key: 'fulfillment-ops', name: 'Fulfillment Ops', agentType: 'fulfillment_ops',
    department: 'Marketplace Operations', defaultTool: 'orders.find',
    description: 'Fulfilment exceptions and low-stock triage; can start an existing workflow only after human approval.',
    tools: ['orders.find', 'inventory.low_stock', 'workflow.trigger'],
    intents: ['fulfilment', 'fulfillment', 'shipping', 'dispatch', 'warehouse', 'delayed'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'vendor-success', name: 'Vendor Success', agentType: 'vendor_success',
    department: 'Vendor Support', defaultTool: 'marketplace.summary',
    description: 'Vendor-scoped performance and growth guidance.',
    tools: ['marketplace.summary', 'orders.find', 'inventory.low_stock', 'knowledge.search'],
    intents: ['vendor', 'seller', 'store performance', 'onboarding'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'inventory-ops', name: 'Inventory Ops', agentType: 'inventory_ops',
    department: 'Marketplace Operations', defaultTool: 'inventory.low_stock',
    description: 'Stock-out and replenishment intelligence.',
    tools: ['inventory.low_stock', 'catalog.search', 'orders.find'],
    intents: ['inventory', 'stock', 'restock', 'out of stock'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'incident-communication', name: 'Incident Communication', agentType: 'incident_communication',
    department: 'Customer Success', defaultTool: 'knowledge.search',
    description: 'Drafts incident messaging for human release. Cannot send a notification on its own.',
    tools: ['knowledge.search', 'orders.find', 'marketplace.summary'],
    intents: ['incident', 'outage', 'announcement', 'status update', 'communication'],
    forbidden: [...AI_FORBIDDEN_ACTIONS, 'send_notification'],
  },
  {
    key: 'security-abuse-guardian', name: 'Security & Abuse Guardian', agentType: 'security_abuse_guardian',
    department: 'Security & Risk', defaultTool: 'fraud.alerts',
    description: 'Security signal triage over fraud alerts. Never changes security settings.',
    tools: ['fraud.alerts', 'orders.find', 'knowledge.search'],
    intents: ['security', 'account takeover', 'abuse', 'attack', 'intrusion'],
    forbidden: [...AI_FORBIDDEN_ACTIONS, 'change_security_settings', 'restrict_account'],
  },

  // ---- Executive profiles: reporting views only, never executors ----
  {
    key: 'executive-ceo', name: 'AI CEO (reporting profile)', agentType: 'executive_ceo',
    department: 'Executive', defaultTool: 'marketplace.summary', reportingOnly: true,
    description: 'Executive reporting view across marketplace, revenue and risk. Read-only by construction.',
    tools: ['marketplace.summary', 'revenue.cases', 'fraud.alerts'],
    intents: ['ceo', 'company performance', 'executive summary'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'executive-coo', name: 'AI COO (reporting profile)', agentType: 'executive_coo',
    department: 'Executive', defaultTool: 'orders.find', reportingOnly: true,
    description: 'Operations reporting view over orders, fulfilment and inventory.',
    tools: ['orders.find', 'inventory.low_stock', 'marketplace.summary'],
    intents: ['coo', 'operations summary', 'fulfilment health'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'executive-cfo', name: 'AI CFO (reporting profile)', agentType: 'executive_cfo',
    department: 'Executive', defaultTool: 'revenue.cases', reportingOnly: true,
    description: 'Finance reporting view over revenue recovery and refund exposure.',
    tools: ['revenue.cases', 'refunds.list', 'marketplace.summary'],
    intents: ['cfo', 'finance summary', 'revenue report'],
    forbidden: [...AI_FORBIDDEN_ACTIONS],
  },
  {
    key: 'executive-cmo', name: 'AI CMO (reporting profile)', agentType: 'executive_cmo',
    department: 'Executive', defaultTool: 'marketplace.summary', reportingOnly: true,
    description: 'Marketing reporting view; consent coverage, never a sender.',
    tools: ['marketplace.summary', 'campaign.consent_status'],
    intents: ['cmo', 'marketing summary', 'campaign report'],
    forbidden: [...AI_FORBIDDEN_ACTIONS, 'send_campaign'],
  },
];

const ALL_ROLES: AgentRole[] = ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN'];
const STAFF: AgentRole[] = ['VENDOR', 'ADMIN', 'SUPER_ADMIN'];
const PLATFORM_STAFF: AgentRole[] = ['ADMIN', 'SUPER_ADMIN'];

/**
 * Role scope per profile. A profile can never serve a role it does not
 * declare, even when the underlying tool would technically permit it — this
 * is what stops a vendor reaching platform-wide finance data through a
 * generic analytics tool.
 */
const PROFILE_ROLES: Record<string, AgentRole[]> = {
  'commerce-assistant': ALL_ROLES,
  'resolution-pro': ALL_ROLES,
  'customer-success': ALL_ROLES,
  'disputes-assistant': ALL_ROLES,
  'pipeline': STAFF,
  'campaigner': PLATFORM_STAFF,
  'collector': PLATFORM_STAFF,
  'ledger-assistant': PLATFORM_STAFF,
  'product-analyst': STAFF,
  'revenue-guardian': PLATFORM_STAFF,
  'fraud-sentinel': PLATFORM_STAFF,
  'fulfillment-ops': STAFF,
  'vendor-success': STAFF,
  'inventory-ops': STAFF,
  'incident-communication': PLATFORM_STAFF,
  'security-abuse-guardian': PLATFORM_STAFF,
  'executive-ceo': PLATFORM_STAFF,
  'executive-coo': PLATFORM_STAFF,
  'executive-cfo': PLATFORM_STAFF,
  'executive-cmo': PLATFORM_STAFF,
};

/** The governed registry: 16 named agents + 4 executive reporting profiles. */
export const WORKFORCE_PROFILES: WorkforceProfile[] = RAW_PROFILES.map((profile) => ({
  ...profile,
  roles: PROFILE_ROLES[profile.key] ?? PLATFORM_STAFF,
}));

export const TASK_STATUSES = ['PENDING', 'AWAITING_APPROVAL', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
const TERMINAL: TaskStatus[] = ['COMPLETED', 'FAILED', 'CANCELLED'];

export function profileByKey(key: string): WorkforceProfile | undefined {
  return WORKFORCE_PROFILES.find((p) => p.key === key || p.agentType === key);
}

// ------------------------------------------------------------------
// Pure helpers (imported directly by tests; no DB access)
// ------------------------------------------------------------------

function normalizeRole(role: string): AgentRole {
  if (role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'VENDOR') return role;
  return 'CUSTOMER';
}

export function toActor(userId: number, role: string): AgentActor {
  return { userId, role: normalizeRole(role) };
}

/**
 * Route a free-text request to exactly one governed profile.
 * Explicit key wins; otherwise deterministic intent scoring with a stable
 * tie-break on registry order, so the same input always reaches the same
 * agent (no model in the routing path).
 */
export function routeWorkforceTask(input: { agentKey?: string; message: string }): {
  profile: WorkforceProfile;
  confidence: number;
  reason: string;
} {
  if (input.agentKey) {
    const profile = profileByKey(input.agentKey);
    if (!profile) {
      throw createError(400, 'UNKNOWN_AGENT_PROFILE', `Unknown agent profile: ${input.agentKey}`);
    }
    return { profile, confidence: 1, reason: 'explicit agent key' };
  }
  const text = input.message.toLowerCase();
  let best: { profile: WorkforceProfile; hits: string[] } | null = null;
  for (const profile of WORKFORCE_PROFILES) {
    const hits = profile.intents.filter((intent) => text.includes(intent));
    if (!hits.length) continue;
    if (!best || hits.length > best.hits.length) best = { profile, hits };
  }
  if (!best) {
    return { profile: profileByKey('commerce-assistant')!, confidence: 0.3, reason: 'no intent matched; default marketplace assistant' };
  }
  const confidence = Math.min(0.95, 0.5 + best.hits.length * 0.15);
  return { profile: best.profile, confidence, reason: `matched ${best.hits.join(', ')}` };
}

/**
 * Build a plan for a profile: keep only planner steps the profile is
 * allowlisted for, otherwise fall back to its default read tool. The
 * planner can therefore never smuggle a tool the profile does not own.
 */
const GENERIC_TOOLS = new Set(['marketplace.summary', 'knowledge.search']);

export function planForProfile(profile: WorkforceProfile, message: string): AgentPlan {
  const base = planAgentRequest(message);
  // Generic analytics/FAQ tools lose to the profile's own domain tool. A
  // "revenue at risk" question routed to Revenue Guardian must read revenue
  // cases, not a marketplace aggregate that happens to be allowlisted.
  const allowed = base.steps.filter((step) => profile.tools.includes(step.tool) && !GENERIC_TOOLS.has(step.tool));
  const steps = allowed.length ? allowed : [{ tool: profile.defaultTool, args: {} }];
  const requiresApproval = steps.some(
    (step) => WMPC_AGENT_TOOLS.find((tool) => tool.name === step.tool)?.approvalRequired === true,
  );
  return { intent: base.intent, confidence: base.confidence, steps, requiresApproval };
}

export type PolicyDecision = 'ALLOW' | 'AWAITING_APPROVAL' | 'BLOCK';

/**
 * Server-side policy gate. Runs before any task is created, and again before
 * it executes, so a rule change between submit and run cannot be bypassed.
 */
export function evaluatePolicy(
  profile: WorkforceProfile,
  plan: AgentPlan,
  actor: AgentActor,
): { decision: PolicyDecision; reasons: string[]; requiresApproval: boolean } {
  const reasons: string[] = [];
  let requiresApproval = false;

  if (!profile.roles.includes(actor.role)) {
    return {
      decision: 'BLOCK',
      reasons: [`${profile.key} is not available to role ${actor.role}`],
      requiresApproval: false,
    };
  }

  for (const step of plan.steps) {
    const tool = WMPC_AGENT_TOOLS.find((candidate) => candidate.name === step.tool);
    if (!tool) {
      return { decision: 'BLOCK', reasons: [`unknown tool: ${step.tool}`], requiresApproval: false };
    }
    if ((AI_FORBIDDEN_ACTIONS as readonly string[]).includes(step.tool)) {
      return { decision: 'BLOCK', reasons: [`AI must not ${step.tool}`], requiresApproval: false };
    }
    if (!profile.tools.includes(tool.name)) {
      return { decision: 'BLOCK', reasons: [`${profile.key} is not allowed to use ${tool.name}`], requiresApproval: false };
    }
    if (profile.reportingOnly && tool.risk !== 'READ') {
      return { decision: 'BLOCK', reasons: [`${profile.key} is a reporting profile and may only read`], requiresApproval: false };
    }
    try {
      authorizeTool(tool, actor);
    } catch {
      return { decision: 'BLOCK', reasons: [`role ${actor.role} cannot use ${tool.name}`], requiresApproval: false };
    }
    if (tool.approvalRequired) {
      requiresApproval = true;
      reasons.push(`${tool.name} requires human approval`);
    }
  }

  return {
    decision: requiresApproval ? 'AWAITING_APPROVAL' : 'ALLOW',
    reasons,
    requiresApproval: requiresApproval || plan.requiresApproval,
  };
}

/** Keys an audit record may carry. Anything else is dropped, not masked. */
const AUDIT_KEYS = new Set([
  'taskId', 'correlationId', 'agentKey', 'agentType', 'intent', 'tool', 'status',
  'attempt', 'maxAttempts', 'errorCode', 'approvalStatus', 'decision', 'reason',
  'durationMs', 'resultCount', 'actorRole', 'tenantId', 'sessionKey', 'handoff',
]);

/**
 * Redact an audit payload. Only allowlisted scalar keys survive; every value
 * is truncated. Message bodies, tool arguments, customer identifiers and
 * payment data are removed rather than masked so they cannot be reassembled.
 */
export function redactAuditPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (!AUDIT_KEYS.has(key)) continue;
    if (value === null || value === undefined) continue;
    if (typeof value === 'number' || typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'string') out[key] = value.slice(0, 120);
  }
  return out;
}

/** Idempotency keys are stored as a hash so a leaked table cannot be replayed. */
export function idempotencyHash(tenantId: number | null, actorId: number, clientKey: string): string {
  return crypto.createHash('sha256').update(`${tenantId ?? 'platform'}|${actorId}|${clientKey.trim()}`).digest('hex');
}

/** Deterministic, human-readable summary when the model is unavailable. */
export function fallbackSummary(results: Array<{ tool: string; status: string; data?: unknown }>): string {
  if (!results.length) return 'No tool was executed for this task.';
  const lines = results.map((result) => {
    if (result.status !== 'COMPLETED') return `${result.tool}: failed — ${describeToolError(result.data)}`;
    const rows = Array.isArray(result.data) ? result.data.length : null;
    return rows === null ? `${result.tool}: completed` : `${result.tool}: ${rows} record${rows === 1 ? '' : 's'}`;
  });
  return lines.join('\n');
}

export function describeToolError(data: unknown): string {
  const payload = data as { error?: unknown; code?: unknown } | null;
  if (payload && typeof payload.error === 'string' && payload.error.trim()) return payload.error.slice(0, 200);
  return 'the tool did not return a usable result';
}

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  if (TERMINAL.includes(from)) return false;
  if (from === 'AWAITING_APPROVAL') return to === 'PENDING' || to === 'CANCELLED';
  if (from === 'PENDING') return to === 'RUNNING' || to === 'AWAITING_APPROVAL' || to === 'CANCELLED';
  if (from === 'RUNNING') return to === 'COMPLETED' || to === 'FAILED' || to === 'PENDING';
  return false;
}

export function isTerminal(status: string): boolean {
  return TERMINAL.includes(status as TaskStatus);
}

/**
 * Decide what a finished attempt means. A failure with attempts left goes
 * back to PENDING (recoverable); a failure at the limit is terminal FAILED
 * and carries the actionable error. Pure so the retry policy is testable
 * without a database.
 */
export function resolveRunOutcome(input: {
  failed: boolean;
  attemptCountAfterThisRun: number;
  maxAttempts: number;
}): { status: TaskStatus; retryable: boolean; completed: boolean } {
  if (!input.failed) return { status: 'COMPLETED', retryable: false, completed: true };
  const retryable = input.attemptCountAfterThisRun < input.maxAttempts;
  return { status: retryable ? 'PENDING' : 'FAILED', retryable, completed: false };
}

// ------------------------------------------------------------------
// Context + identity
// ------------------------------------------------------------------

function tenantScope(): { tenant_id?: number } {
  const ctx = getTenantContext();
  return ctx?.tenantId != null ? { tenant_id: ctx.tenantId } : {};
}

/** Re-read the role from the database; a stale JWT can never authorize work. */
async function verifiedActor(userId: number): Promise<AgentActor> {
  const user = await withTenantContext(authIdentityContext(), (db) =>
    db.user.findUnique({ where: { id: userId }, select: { role: { select: { name: true } } } }),
  );
  if (!user) throw createError(401, 'UNAUTHORIZED', 'User not found');
  return { userId, role: normalizeRole(user.role.name) };
}

async function audit(db: Prisma.TransactionClient, actor: AgentActor, action: string, payload: Record<string, unknown>) {
  await db.auditLog.create({
    data: withTenantId({
      user_id: actor.userId,
      role: actor.role,
      action_type: action,
      entity_type: 'ai_workforce_task',
      entity_id: typeof payload.taskId === 'number' ? payload.taskId : null,
      metadata: redactAuditPayload({ ...payload, actorRole: actor.role }) as Prisma.InputJsonValue,
    }),
  });
}

// ------------------------------------------------------------------
// Agent registry binding
// ------------------------------------------------------------------

/**
 * Bind a profile to the EXISTING AiAgent registry. The row carries the
 * profile's allowlist and forbidden set, so pausing or retiring it in the
 * registry genuinely stops work.
 */
async function ensureAgent(profile: WorkforceProfile, db: Prisma.TransactionClient) {
  const existing = await db.aiAgent.findFirst({
    where: { agent_type: profile.agentType },
    orderBy: { id: 'asc' },
  });
  if (existing) return existing;

  const created = await db.aiAgent.create({
    data: withTenantId({
      name: profile.name,
      agent_type: profile.agentType,
      description: profile.description,
      status: 'ACTIVE',
      config: {
        profile_key: profile.key,
        department: profile.department,
        allowed_tools: profile.tools,
        forbidden: profile.forbidden,
        reporting_only: profile.reportingOnly === true,
        approval_policy: 'high-impact actions require an attributable human approval',
      } as Prisma.InputJsonValue,
    }),
  });
  try {
    await db.aiAgentPermission.createMany({
      data: profile.tools.map((tool) => {
        const [resource, action] = tool.split('.');
        return withTenantId({ agent_id: created.id, resource, action: action ?? 'read' });
      }),
      skipDuplicates: true,
    });
  } catch {
    // Permission rows are advisory; the allowlist in config is authoritative.
  }
  return created;
}

function assertAgentRunnable(agent: { status: string; name: string }) {
  if (agent.status !== 'ACTIVE' && agent.status !== 'REGISTERED') {
    throw createError(
      409,
      'AGENT_UNAVAILABLE',
      `${agent.name} is ${agent.status.toLowerCase()} in the agent registry and cannot accept tasks`,
    );
  }
}

// ------------------------------------------------------------------
// Task lifecycle
// ------------------------------------------------------------------

export type SubmitTaskInput = {
  agentKey?: string;
  message: string;
  idempotencyKey?: string;
  sessionKey?: string;
  parentTaskId?: number;
  maxAttempts?: number;
};

export async function submitTask(actorInput: { userId: number }, input: SubmitTaskInput) {
  if (typeof input.message !== 'string' || !input.message.trim()) {
    throw createError(400, 'EMPTY_TASK', 'A task message is required');
  }
  const actor = await verifiedActor(actorInput.userId);
  const routed = routeWorkforceTask({ agentKey: input.agentKey, message: input.message });
  const plan = planForProfile(routed.profile, input.message);
  const policy = evaluatePolicy(routed.profile, plan, actor);
  const tenantId = getTenantContext()?.tenantId ?? null;
  const idemKey = input.idempotencyKey ? idempotencyHash(tenantId, actor.userId, input.idempotencyKey) : null;

  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    if (idemKey) {
      const existing = await db.aiAgentTask.findUnique({ where: { idempotency_key: idemKey } });
      if (existing) return { task: existing, duplicate: true };
    }

    const agent = await ensureAgent(routed.profile, db);
    assertAgentRunnable(agent);

    const status: TaskStatus =
      policy.decision === 'BLOCK' ? 'FAILED' : policy.decision === 'AWAITING_APPROVAL' ? 'AWAITING_APPROVAL' : 'PENDING';
    const correlationId = crypto.randomUUID();

    try {
      const task = await db.aiAgentTask.create({
        data: withTenantId({
          agent_id: agent.id,
          correlation_id: correlationId,
          idempotency_key: idemKey,
          parent_task_id: input.parentTaskId ?? null,
          session_key: input.sessionKey ?? null,
          status,
          approval_status: policy.requiresApproval ? 'PENDING' : 'NOT_REQUIRED',
          max_attempts: Math.min(Math.max(input.maxAttempts ?? 3, 1), 5),
          error_code: policy.decision === 'BLOCK' ? 'POLICY_BLOCKED' : null,
          error_message: policy.decision === 'BLOCK' ? policy.reasons.join('; ') : null,
          completed_at: policy.decision === 'BLOCK' ? new Date() : null,
          input: {
            agentKey: routed.profile.key,
            agentType: routed.profile.agentType,
            intent: plan.intent,
            // The request text is stored for the task owner's context. Audit
            // records never carry it (see redactAuditPayload).
            request: input.message.slice(0, 4000),
            steps: plan.steps,
            routing: { confidence: routed.confidence, reason: routed.reason },
            policy: { decision: policy.decision, reasons: policy.reasons },
          } as Prisma.InputJsonValue,
        }),
      });

      await audit(db, actor, 'ai_workforce.task_submitted', {
        taskId: task.id, correlationId, agentKey: routed.profile.key, agentType: routed.profile.agentType,
        intent: plan.intent, status, decision: policy.decision, approvalStatus: task.approval_status,
        tenantId: tenantId ?? undefined,
      });

      return { task, duplicate: false };
    } catch (error) {
      // Concurrent duplicate: the unique index wins, so the loser reads the winner.
      if (idemKey && (error as { code?: string }).code === 'P2002') {
        const existing = await db.aiAgentTask.findUnique({ where: { idempotency_key: idemKey } });
        if (existing) return { task: existing, duplicate: true };
      }
      throw error;
    }
  });
}

async function loadTask(db: Prisma.TransactionClient, taskId: number) {
  const task = await db.aiAgentTask.findFirst({ where: { id: taskId, ...tenantScope() } });
  if (!task) throw createError(404, 'TASK_NOT_FOUND', 'AI workforce task not found');
  return task;
}

function planFromTask(task: { input: Prisma.JsonValue }): { steps: Array<{ tool: string; args: Record<string, unknown> }>; agentKey: string } {
  const input = task.input as { steps?: Array<{ tool: string; args?: Record<string, unknown> }>; agentKey?: string } | null;
  const steps = (input?.steps ?? []).map((step) => ({ tool: step.tool, args: step.args ?? {} }));
  return { steps, agentKey: input?.agentKey ?? '' };
}

export async function approveTask(
  taskId: number,
  actorInput: { userId: number },
  options: { note?: string; run?: boolean } = {},
) {
  const actor = await verifiedActor(actorInput.userId);
  if (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Only an administrator can approve an AI workforce action');
  }
  const result = await withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const task = await loadTask(db, taskId);
    if (task.approval_status !== 'PENDING') {
      throw createError(409, 'APPROVAL_NOT_PENDING', `Task ${taskId} is not awaiting approval (${task.approval_status})`);
    }
    if (task.status !== 'AWAITING_APPROVAL') {
      throw createError(409, 'TASK_NOT_RUNNABLE', `Task ${taskId} is ${task.status}`);
    }
    const updated = await db.aiAgentTask.update({
      where: { id: task.id },
      data: {
        approval_status: 'APPROVED',
        approved_by: actor.userId,
        approved_at: new Date(),
        approval_note: options.note?.slice(0, 500) ?? null,
        status: 'PENDING',
      },
    });
    await audit(db, actor, 'ai_workforce.task_approved', {
      taskId: task.id, correlationId: task.correlation_id, approvalStatus: 'APPROVED',
      agentKey: planFromTask(task).agentKey,
    });
    return updated;
  });
  if (options.run) return { task: result, run: await runTask(taskId, actorInput) };
  return { task: result, run: null };
}

export async function rejectTask(taskId: number, actorInput: { userId: number }, note?: string) {
  const actor = await verifiedActor(actorInput.userId);
  if (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Only an administrator can reject an AI workforce action');
  }
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const task = await loadTask(db, taskId);
    if (task.approval_status !== 'PENDING') {
      throw createError(409, 'APPROVAL_NOT_PENDING', `Task ${taskId} is not awaiting approval`);
    }
    const updated = await db.aiAgentTask.update({
      where: { id: task.id },
      data: {
        approval_status: 'REJECTED',
        approved_by: actor.userId,
        approved_at: new Date(),
        approval_note: note?.slice(0, 500) ?? null,
        status: 'CANCELLED',
        cancelled_at: new Date(),
        completed_at: new Date(),
      },
    });
    await audit(db, actor, 'ai_workforce.task_rejected', {
      taskId: task.id, correlationId: task.correlation_id, approvalStatus: 'REJECTED',
    });
    return updated;
  });
}

export async function cancelTask(taskId: number, actorInput: { userId: number }, reason?: string) {
  const actor = await verifiedActor(actorInput.userId);
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const task = await loadTask(db, taskId);
    if (isTerminal(task.status)) {
      throw createError(409, 'TASK_NOT_RUNNABLE', `Task ${taskId} is already ${task.status}`);
    }
    const updated = await db.aiAgentTask.update({
      where: { id: task.id },
      data: {
        status: 'CANCELLED',
        cancelled_at: new Date(),
        completed_at: new Date(),
        approval_status: task.approval_status === 'PENDING' ? 'REJECTED' : task.approval_status,
        error_code: 'CANCELLED',
        error_message: reason?.slice(0, 500) ?? 'Cancelled by operator',
      },
    });
    await audit(db, actor, 'ai_workforce.task_cancelled', {
      taskId: task.id, correlationId: task.correlation_id, reason: reason?.slice(0, 120),
    });
    return updated;
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(onTimeout()), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

/**
 * Execute an approved task. This is the only place a workforce tool runs,
 * and it never calls the language model — so a provider outage cannot stop
 * a task, a checkout, or the marketplace.
 */
export async function runTask(taskId: number, actorInput: { userId: number }) {
  const actor = await verifiedActor(actorInput.userId);
  const timeoutMs = Number(process.env.AI_WORKFORCE_STEP_TIMEOUT_MS ?? 15000);

  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const task = await loadTask(db, taskId);

    if (task.approval_status === 'PENDING') {
      throw createError(409, 'APPROVAL_REQUIRED', 'This task requires human approval before it can run');
    }
    if (task.approval_status === 'REJECTED') {
      throw createError(409, 'TASK_NOT_RUNNABLE', 'This task was rejected');
    }
    if (task.status === 'RUNNING') {
      throw createError(409, 'TASK_ALREADY_RUNNING', 'This task is already running');
    }
    if (task.status === 'COMPLETED') {
      return { task, results: (task.output as { results?: unknown })?.results ?? [], retryable: false };
    }
    if (task.status === 'CANCELLED') {
      throw createError(409, 'TASK_NOT_RUNNABLE', 'This task was cancelled');
    }
    if (task.attempt_count >= task.max_attempts) {
      throw createError(409, 'TASK_RETRY_EXHAUSTED', `Task ${taskId} exhausted ${task.max_attempts} attempts`);
    }

    const { steps, agentKey } = planFromTask(task);
    const profile = profileByKey(agentKey);
    if (!profile) throw createError(409, 'UNKNOWN_AGENT_PROFILE', `Task references unknown profile ${agentKey || '(none)'}`);

    // Re-plan server-side: a task row cannot smuggle a tool that policy would
    // reject today (registry changes, role changes, profile edits).
    const replanned = planForProfile(profile, String((task.input as { request?: string })?.request ?? ''));
    const policy = evaluatePolicy(profile, replanned, actor);
    if (policy.decision === 'BLOCK') {
      const blocked = await db.aiAgentTask.update({
        where: { id: task.id },
        data: {
          status: 'FAILED', error_code: 'POLICY_BLOCKED',
          error_message: policy.reasons.join('; '), completed_at: new Date(),
        },
      });
      await audit(db, actor, 'ai_workforce.task_blocked', { taskId: task.id, correlationId: task.correlation_id, decision: 'BLOCK' });
      return { task: blocked, results: [], retryable: false, error: policy.reasons.join('; ') };
    }
    if (policy.decision === 'AWAITING_APPROVAL' && task.approval_status !== 'APPROVED') {
      throw createError(409, 'APPROVAL_REQUIRED', 'This task requires human approval before it can run');
    }

    const claimed = await db.aiAgentTask.updateMany({
      where: { id: task.id, status: { in: ['PENDING', 'FAILED'] }, attempt_count: task.attempt_count },
      data: { status: 'RUNNING', started_at: new Date(), attempt_count: { increment: 1 }, error_code: null, error_message: null },
    });
    if (claimed.count === 0) {
      throw createError(409, 'TASK_ALREADY_RUNNING', 'This task was claimed by another worker');
    }

    const startedAt = Date.now();
    const results: Array<{ tool: string; status: string; data?: unknown }> = [];
    let failure: { code: string; message: string } | null = null;

    for (const step of steps.length ? steps : replanned.steps) {
      const tool = WMPC_AGENT_TOOLS.find((candidate) => candidate.name === step.tool);
      if (!tool) {
        failure = { code: 'UNKNOWN_AGENT_TOOL', message: `Unknown tool ${step.tool}` };
        break;
      }
      try {
        const result = await withTimeout(
          runToolStep(step, actor, db),
          timeoutMs,
          () => createError(504, 'TOOL_TIMEOUT', `${step.tool} exceeded ${timeoutMs}ms`),
        );
        results.push(result);
        if (result.status === 'FAILED') {
          failure = { code: 'TOOL_FAILED', message: describeToolError(result.data) };
          break;
        }
      } catch (error) {
        failure = {
          code: (error as { code?: string }).code ?? 'TOOL_TIMEOUT',
          message: (error as Error).message,
        };
        results.push({ tool: step.tool, status: 'FAILED', data: { error: failure.message, code: failure.code } });
        break;
      }
    }

    const completedAt = new Date();
    const durationMs = Date.now() - startedAt;
    const outcome = resolveRunOutcome({
      failed: failure !== null,
      attemptCountAfterThisRun: task.attempt_count + 1,
      maxAttempts: task.max_attempts,
    });
    const retryable = outcome.retryable;

    const output = {
      results,
      summary: fallbackSummary(results),
      durationMs,
      agentKey: profile.key,
      degraded: false,
      ...(failure ? { error: failure } : {}),
    };

    const updated = await db.aiAgentTask.update({
      where: { id: task.id },
      data: {
        status: outcome.status,
        output: output as unknown as Prisma.InputJsonValue,
        completed_at: outcome.completed ? completedAt : null,
        error_code: failure?.code ?? null,
        error_message: failure ? failure.message : null,
      },
    });

    if (!failure) {
      await db.aiAgent.update({ where: { id: task.agent_id }, data: { tasks_completed: { increment: 1 } } }).catch(() => undefined);
    }

    await audit(db, actor, failure ? 'ai_workforce.task_failed' : 'ai_workforce.task_completed', {
      taskId: task.id, correlationId: task.correlation_id, agentKey: profile.key,
      status: updated.status, attempt: updated.attempt_count, maxAttempts: updated.max_attempts,
      errorCode: failure?.code, durationMs, resultCount: results.length,
    });

    return { task: updated, results, retryable, error: failure?.message ?? null };
  });
}

/**
 * Best-effort prose summary. This is the ONLY place inference is used, and it
 * runs after the task is already durable. Failure is recorded as `degraded`
 * and never changes the task status.
 */
export async function summarizeTask(taskId: number, actorInput: { userId: number }) {
  const actor = await verifiedActor(actorInput.userId);
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const task = await loadTask(db, taskId);
    const output = task.output as { results?: unknown; summary?: string } | null;
    if (!output?.results) return { summary: null, degraded: true, reason: 'task has no results yet' };
    const provider = getAiInferenceProvider();
    try {
      const generated = await provider.generate({
        system: 'You summarise authorised WMPC tool results for a staff member. Never invent records. Never claim an action that did not run. Be brief.',
        messages: [{ role: 'user', content: `Results:\n${JSON.stringify(output.results).slice(0, 6000)}` }],
      });
      await audit(db, actor, 'ai_workforce.task_summarized', { taskId: task.id, correlationId: task.correlation_id, status: task.status });
      return { summary: generated.text, degraded: false, provider: generated.provider, model: generated.model };
    } catch (error) {
      const unavailable = error instanceof AiRuntimeUnavailableError || (error as { code?: string }).code === 'AI_RUNTIME_UNAVAILABLE';
      return {
        summary: output.summary ?? fallbackSummary([]),
        degraded: true,
        reason: unavailable ? 'local inference unavailable' : 'inference failed',
        provider: provider.kind,
      };
    }
  });
}

// ------------------------------------------------------------------
// Human handoff
// ------------------------------------------------------------------

/**
 * The single rule for "a human owns this conversation, so the AI must stop
 * replying". Pure so every reply path can share it without a second DB hop.
 */
export function handoffBlocksReply(status: string | null | undefined): boolean {
  return status === 'HANDED_OFF';
}

/**
 * Enforcement point for the AI workforce paths. Callers that already hold a
 * transaction (the commerce assistant) apply `handoffBlocksReply` to the row
 * they read themselves, so the rule still has exactly one definition.
 */
export async function assertAiReplyAllowed(sessionKey: string) {
  const session = await withTenantContext(getServiceContext('aiWorkforce.service'), (db) =>
    db.aiAgentSession.findUnique({ where: { session_key: sessionKey }, select: { status: true, context: true } }),
  );
  if (!session) return { allowed: true, status: 'NOT_FOUND' as const };
  if (handoffBlocksReply(session.status)) {
    throw createError(409, 'HUMAN_HANDOFF_ACTIVE', 'A human agent owns this conversation. AI replies are paused until it is handed back.');
  }
  return { allowed: true, status: session.status };
}

export async function handoffToHuman(taskId: number, actorInput: { userId: number }, reason: string) {
  const actor = await verifiedActor(actorInput.userId);
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const task = await loadTask(db, taskId);
    const sessionKey = task.session_key ?? `task-${task.correlation_id ?? task.id}`;
    const existing = await db.aiAgentSession.findUnique({ where: { session_key: sessionKey } });
    const handoff = { taskId: task.id, by: actor.userId, at: new Date().toISOString(), reason: reason.slice(0, 300) };
    const session = existing
      ? await db.aiAgentSession.update({
          where: { id: existing.id },
          data: {
            status: 'HANDED_OFF',
            context: { ...((existing.context as Record<string, unknown>) ?? {}), handoff } as Prisma.InputJsonValue,
          },
        })
      : await db.aiAgentSession.create({
          data: withTenantId({
            agent_id: task.agent_id,
            session_key: sessionKey,
            participants: [actor.userId],
            status: 'HANDED_OFF',
            context: { handoff } as Prisma.InputJsonValue,
          }),
        });

    await db.aiAgentTask.update({
      where: { id: task.id },
      data: { session_key: sessionKey },
    });
    await audit(db, actor, 'ai_workforce.task_handed_off', {
      taskId: task.id, correlationId: task.correlation_id, sessionKey, handoff: 'true',
    });
    return { session, handoff };
  });
}

export async function resumeFromHuman(sessionKey: string, actorInput: { userId: number }, note?: string) {
  const actor = await verifiedActor(actorInput.userId);
  if (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Only an administrator can hand a conversation back to AI');
  }
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const session = await db.aiAgentSession.findUnique({ where: { session_key: sessionKey } });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Conversation not found');
    const context = (session.context as Record<string, unknown>) ?? {};
    const updated = await db.aiAgentSession.update({
      where: { id: session.id },
      data: {
        status: 'OPEN',
        context: { ...context, handback: { at: new Date().toISOString(), by: actor.userId, note: note?.slice(0, 300) ?? null } } as Prisma.InputJsonValue,
      },
    });
    await audit(db, actor, 'ai_workforce.task_handed_back', { sessionKey, handoff: 'resumed' });
    return updated;
  });
}

// ------------------------------------------------------------------
// Read models for the admin surface
// ------------------------------------------------------------------

export async function listTasks(query: {
  status?: string; agentKey?: string; page?: number; limit?: number; pendingApproval?: boolean;
}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const where: Prisma.AiAgentTaskWhereInput = { ...tenantScope() } as Prisma.AiAgentTaskWhereInput;
    if (query.status) where.status = query.status;
    if (query.pendingApproval) {
      where.status = 'AWAITING_APPROVAL';
      where.approval_status = 'PENDING';
    }
    if (query.agentKey) {
      const agents = await db.aiAgent.findMany({
        where: { agent_type: { in: WORKFORCE_PROFILES.filter((p) => p.key === query.agentKey || p.agentType === query.agentKey).map((p) => p.agentType) } },
        select: { id: true },
      });
      where.agent_id = { in: agents.map((agent) => agent.id) };
    }
    const [rows, total] = await Promise.all([
      db.aiAgentTask.findMany({ where, orderBy: { created_at: 'desc' }, skip: (page - 1) * limit, take: limit }),
      db.aiAgentTask.count({ where }),
    ]);
    const agentIds = [...new Set(rows.map((row) => row.agent_id))];
    const agents = await db.aiAgent.findMany({
      where: { id: { in: agentIds } },
      select: { id: true, name: true, agent_type: true, status: true },
    });
    const byId = new Map(agents.map((agent) => [agent.id, agent]));
    return {
      tasks: rows.map((row) => toTaskView(row, byId.get(row.agent_id))),
      total, page, limit, totalPages: Math.ceil(total / limit) || 1,
    };
  });
}

function toTaskView(
  row: {
    id: number; agent_id: number; status: string; approval_status: string; correlation_id: string | null;
    attempt_count: number; max_attempts: number; error_code: string | null; error_message: string | null;
    created_at: Date; started_at: Date | null; completed_at: Date | null; session_key: string | null;
    input: Prisma.JsonValue; output: Prisma.JsonValue;
  },
  agent?: { id: number; name: string; agent_type: string; status: string },
) {
  const input = (row.input ?? {}) as { agentKey?: string; intent?: string; request?: string; steps?: unknown };
  const output = (row.output ?? {}) as { summary?: string; degraded?: boolean; results?: unknown[] };
  return {
    id: row.id,
    correlation_id: row.correlation_id,
    agent: agent ? { id: agent.id, name: agent.name, type: agent.agent_type, status: agent.status } : { id: row.agent_id, name: 'Unknown', type: 'unknown', status: 'UNKNOWN' },
    agentKey: input.agentKey ?? null,
    intent: input.intent ?? null,
    request: input.request ? `${input.request.slice(0, 160)}${input.request.length > 160 ? '…' : ''}` : null,
    steps: Array.isArray(input.steps) ? input.steps.map((step) => (step as { tool?: string }).tool).filter(Boolean) : [],
    status: row.status,
    approval_status: row.approval_status,
    attempt_count: row.attempt_count,
    max_attempts: row.max_attempts,
    error_code: row.error_code,
    error_message: row.error_message,
    summary: output.summary ?? null,
    degraded: output.degraded === true,
    result_count: Array.isArray(output.results) ? output.results.length : 0,
    session_key: row.session_key,
    created_at: row.created_at,
    started_at: row.started_at,
    completed_at: row.completed_at,
  };
}

export async function getTask(taskId: number) {
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const task = await loadTask(db, taskId);
    const agent = await db.aiAgent.findUnique({ where: { id: task.agent_id }, select: { id: true, name: true, agent_type: true, status: true } });
    return { ...toTaskView(task, agent ?? undefined), results: (task.output as { results?: unknown })?.results ?? [] };
  });
}

export async function workforceOverview() {
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const scope = tenantScope();
    const [agents, grouped, pendingApprovals, openHandoffs, recent] = await Promise.all([
      db.aiAgent.findMany({
        where: { agent_type: { in: WORKFORCE_PROFILES.map((profile) => profile.agentType) } },
        select: { id: true, name: true, agent_type: true, status: true, tasks_completed: true },
      }),
      db.aiAgentTask.groupBy({ by: ['status'], where: scope as Prisma.AiAgentTaskWhereInput, _count: { _all: true } }),
      db.aiAgentTask.count({ where: { ...scope, approval_status: 'PENDING' } as Prisma.AiAgentTaskWhereInput }),
      db.aiAgentSession.count({ where: { ...scope, status: 'HANDED_OFF' } as Prisma.AiAgentSessionWhereInput }),
      db.aiAgentTask.findMany({ where: scope as Prisma.AiAgentTaskWhereInput, orderBy: { created_at: 'desc' }, take: 8 }),
    ]);

    const byType = new Map(agents.map((agent) => [agent.agent_type, agent]));
    const counts = Object.fromEntries(TASK_STATUSES.map((status) => [status, 0])) as Record<string, number>;
    for (const row of grouped) counts[row.status] = row._count._all;

    return {
      profiles: WORKFORCE_PROFILES.map((profile) => {
        const agent = byType.get(profile.agentType);
        return {
          key: profile.key, name: profile.name, agentType: profile.agentType,
          department: profile.department, description: profile.description,
          reportingOnly: profile.reportingOnly === true,
          tools: profile.tools, forbidden: profile.forbidden,
          registered: Boolean(agent),
          status: agent?.status ?? 'NOT_REGISTERED',
          agentId: agent?.id ?? null,
          tasksCompleted: agent?.tasks_completed ?? 0,
        };
      }),
      counts,
      totalTasks: Object.values(counts).reduce((a, b) => a + b, 0),
      pendingApprovals,
      openHandoffs,
      recentTasks: recent.map((task) => ({
        id: task.id, correlation_id: task.correlation_id, status: task.status,
        approval_status: task.approval_status, created_at: task.created_at,
      })),
    };
  });
}

export async function workforceAudit(taskId?: number, limit = 50) {
  return withTenantContext(getServiceContext('aiWorkforce.service'), async (db) => {
    const rows = await db.auditLog.findMany({
      where: {
        entity_type: 'ai_workforce_task',
        ...(taskId ? { entity_id: taskId } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(200, Math.max(1, limit)),
    });
    return rows.map((row) => ({
      id: row.id, action: row.action_type, actor_role: row.role, task_id: row.entity_id,
      metadata: row.metadata, at: row.created_at,
    }));
  });
}

export async function runtimeStatus() {
  const provider = getAiInferenceProvider();
  const health = await provider.health();
  return {
    provider: health.provider,
    model: health.model,
    available: health.available,
    detail: health.error ?? null,
    marketplaceImpact: 'none — orchestration executes tools without calling the model',
    fallback: 'deterministic tool-only summaries',
  };
}
