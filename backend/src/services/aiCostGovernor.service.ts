import { createError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import type { PrismaClient } from '@prisma/client';

// ============================================================
// WMPC AI cost governor (Phase 1 — Milestone 1 execution controls)
//
// Implements directive §20 cost governance / risk R09:
//   - per-agent daily spending budgets
//   - global AI spending ceiling
//   - abnormal-consumption alerts (supervision events)
//   - automatic suspension of excessive workloads
//
// Enforcement is SERVER-SIDE, never prompt-borne: budgets are read from
// the agent row's governance config (the same `AiAgent.config` JSON that
// `effectiveTools()` reads) and from environment configuration, and the
// pre-run gate runs inside `runTask()` before a task can claim execution.
//
// The governor is INACTIVE unless a budget is explicitly configured:
//   - no `budget_daily_units` on the agent config  → per-agent controls off
//   - no WMPC_AI_GLOBAL_DAILY_UNITS env            → global ceiling off
// Configuring a budget changes nothing else about the task path: it can
// only block execution, alert operators, or pause an agent — it can never
// enable an action. Cost metering itself already exists on the ledger
// (`ai_agent_tasks.cost_units`); this module aggregates that ledger rather
// than introducing a parallel accounting system (Phase 2 FF-A may add an
// incremental spend ledger if aggregation becomes a hot path).
// ============================================================

export interface CostGovernorBudget {
  /** Maximum `cost_units` an agent may consume in the rolling daily window. */
  dailyBudgetUnits: number;
  /** Pause the agent automatically when a breach is detected. Default: false (alert only). */
  suspendOnBreach: boolean;
}

export interface CostDecision {
  /** True when spend (window + this task) exceeds the configured budget. */
  breach: boolean;
  /** True when the window was already at/over budget BEFORE this task — no further runs. */
  hardStop: boolean;
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  /** Window spend after this task's units are added. */
  spendAfterUnits: number;
  budget: number;
}

/** UTC-midnight daily window — deterministic across workers and timezones. */
export function dailyWindowStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Read the per-agent budget from the agent row's governance config JSON.
 * Returns null when unset or invalid — the governor must fail open toward
 * "no budget configured" and never invent a budget the operator did not set.
 * Accepted shape: { budget_daily_units: <positive int>, suspend_on_breach?: <bool> }
 */
export function budgetFromAgentConfig(config: unknown): CostGovernorBudget | null {
  if (config === null || typeof config !== 'object') return null;
  const raw = (config as { budget_daily_units?: unknown; suspend_on_breach?: unknown }).budget_daily_units;
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw <= 0) return null;
  return {
    dailyBudgetUnits: raw,
    suspendOnBreach: (config as { suspend_on_breach?: unknown }).suspend_on_breach === true,
  };
}

/** Global ceiling from env. Unset/invalid → null (ceiling off). */
export function globalCeilingFromEnv(value: unknown = env.WMPC_AI_GLOBAL_DAILY_UNITS): number | null {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) return null;
  return value;
}

/**
 * Decide what a spend reading means against a budget.
 * Severity ladder: first breach MEDIUM; ≥1.5× budget HIGH; ≥2× budget CRITICAL.
 */
export function resolveCostDecision(params: {
  budget: CostGovernorBudget;
  windowSpendBefore: number;
  units: number;
}): CostDecision {
  const { budget, windowSpendBefore, units } = params;
  const spendAfterUnits = windowSpendBefore + units;
  const breach = spendAfterUnits > budget.dailyBudgetUnits;
  const hardStop = windowSpendBefore >= budget.dailyBudgetUnits;
  const ratio = budget.dailyBudgetUnits > 0 ? spendAfterUnits / budget.dailyBudgetUnits : Infinity;
  const severity: CostDecision['severity'] = ratio >= 2 ? 'CRITICAL' : ratio >= 1.5 ? 'HIGH' : 'MEDIUM';
  return { breach, hardStop, severity, spendAfterUnits, budget: budget.dailyBudgetUnits };
}

/** Sum of `cost_units` the agent consumed inside the daily window. */
export async function windowSpend(db: Pick<PrismaClient, 'aiAgentTask'>, agentId: number, windowStart: Date): Promise<number> {
  const aggregated = await db.aiAgentTask.aggregate({
    _sum: { cost_units: true },
    where: { agent_id: agentId, created_at: { gte: windowStart } },
  });
  return aggregated._sum.cost_units ?? 0;
}

/**
 * Pre-run gate. Throws 409 BUDGET_EXCEEDED when the agent's configured daily
 * budget is already exhausted — the task is refused BEFORE the atomic claim,
 * so no attempt is consumed and no tool runs. Inactive without a budget.
 */
export async function assertAgentWithinBudget(
  db: Pick<PrismaClient, 'aiAgentTask'>,
  params: { agentId: number; profileKey: string; agentConfig: unknown },
): Promise<void> {
  const budget = budgetFromAgentConfig(params.agentConfig);
  if (!budget) return;
  const spend = await windowSpend(db, params.agentId, dailyWindowStart());
  if (spend >= budget.dailyBudgetUnits) {
    throw createError(
      409,
      'BUDGET_EXCEEDED',
      `Agent ${params.profileKey} reached its daily budget of ${budget.dailyBudgetUnits} units (spent ${spend}). The budget resets at UTC midnight.`,
    );
  }
}

/**
 * Pre-run global ceiling across ALL agents. Inactive unless
 * WMPC_AI_GLOBAL_DAILY_UNITS is set. Aggregates the task ledger for the
 * daily window; Phase 2 (FF-A) may replace aggregation with an incremental
 * spend ledger if this becomes a hot path.
 */
export async function assertGlobalDailyCeiling(
  db: Pick<PrismaClient, 'aiAgentTask'>,
  now: Date = new Date(),
  ceiling: number | null = globalCeilingFromEnv(),
): Promise<void> {
  if (!ceiling) return;
  const aggregated = await db.aiAgentTask.aggregate({
    _sum: { cost_units: true },
    where: { created_at: { gte: dailyWindowStart(now) } },
  });
  const spend = aggregated._sum.cost_units ?? 0;
  if (spend >= ceiling) {
    throw createError(
      409,
      'GLOBAL_BUDGET_EXCEEDED',
      `Platform-wide AI spend reached the global daily ceiling of ${ceiling} units (spent ${spend}). No further agent tasks can run until the window resets.`,
    );
  }
}

/**
 * Post-execution recording. Reads the ledger after the task update, raises a
 * supervision event on breach, and — only when `suspend_on_breach` is true on
 * the agent config — pauses the agent with a second supervision event.
 * BEST-EFFORT by design: a governor fault must never corrupt the task's own
 * completion path, so every failure inside this function is swallowed.
 */
export async function recordTaskSpend(
  db: Pick<PrismaClient, 'aiAgentTask' | 'agentSupervisionEvent' | 'aiAgent'>,
  params: { agentId: number; profileKey: string; units: number; tenantId?: number | null },
): Promise<void> {
  try {
    const agent = await db.aiAgent.findUnique({
      where: { id: params.agentId },
      select: { config: true, status: true },
    });
    const budget = budgetFromAgentConfig(agent?.config);
    if (!budget) return;

    const windowStart = dailyWindowStart();
    const spendBefore = await windowSpend(db, params.agentId, windowStart);
    // recordTaskSpend runs AFTER the task row update, so the current task's
    // units are already inside the aggregate; do not double-count.
    const decision = resolveCostDecision({ budget, windowSpendBefore: spendBefore, units: 0 });
    if (!decision.breach) return;

    await db.agentSupervisionEvent.create({
      data: {
        agent_id: params.agentId,
        event: 'COST_BUDGET_EXCEEDED',
        severity: decision.severity,
        detail: `Agent ${params.profileKey} consumed ${decision.spendAfterUnits}/${decision.budget} daily units.`,
        tenant_id: params.tenantId ?? null,
      },
    });

    if (budget.suspendOnBreach && agent?.status === 'ACTIVE') {
      await db.aiAgent.update({ where: { id: params.agentId }, data: { status: 'PAUSED' } });
      await db.agentSupervisionEvent.create({
        data: {
          agent_id: params.agentId,
          event: 'COST_SUSPENSION',
          severity: decision.severity,
          detail: `Agent ${params.profileKey} auto-paused by cost governor (daily budget ${decision.budget} units exceeded).`,
          tenant_id: params.tenantId ?? null,
        },
      });
    }
  } catch {
    // Deliberate: cost-governor side effects are advisory + best-effort.
    // The authoritative task state is already durable before this runs.
  }
}
