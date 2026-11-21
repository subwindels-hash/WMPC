import { describe, it, expect, vi } from 'vitest';
import {
  assertAgentWithinBudget,
  assertGlobalDailyCeiling,
  budgetFromAgentConfig,
  dailyWindowStart,
  globalCeilingFromEnv,
  recordTaskSpend,
  resolveCostDecision,
} from '../src/services/aiCostGovernor.service.js';
import { createError } from '../src/middleware/errorHandler.js';

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

// ============================================================
// WMPC AI cost governor (Phase 1 / directive §20 / risk R09).
// The governor must be a strict no-op unless a budget is explicitly
// configured, and enforcement must be server-side and bounded.
// ============================================================

describe('budgetFromAgentConfig', () => {
  it('is inactive when no budget is configured (null, undefined, empty config)', () => {
    expect(budgetFromAgentConfig(undefined)).toBeNull();
    expect(budgetFromAgentConfig(null)).toBeNull();
    expect(budgetFromAgentConfig({})).toBeNull();
    expect(budgetFromAgentConfig('not-an-object')).toBeNull();
  });

  it('rejects invalid budgets instead of inventing one (fail open toward no budget)', () => {
    expect(budgetFromAgentConfig({ budget_daily_units: 0 })).toBeNull();
    expect(budgetFromAgentConfig({ budget_daily_units: -5 })).toBeNull();
    expect(budgetFromAgentConfig({ budget_daily_units: 1.5 })).toBeNull();
    expect(budgetFromAgentConfig({ budget_daily_units: '500' })).toBeNull();
  });

  it('reads a valid budget and defaults suspend_on_breach to false (alert-only)', () => {
    expect(budgetFromAgentConfig({ budget_daily_units: 1000 })).toEqual({ dailyBudgetUnits: 1000, suspendOnBreach: false });
    expect(budgetFromAgentConfig({ budget_daily_units: 1000, suspend_on_breach: true })).toEqual({
      dailyBudgetUnits: 1000,
      suspendOnBreach: true,
    });
  });
});

describe('resolveCostDecision', () => {
  const budget = { dailyBudgetUnits: 100, suspendOnBreach: false };

  it('does not breach while spend stays within budget', () => {
    expect(resolveCostDecision({ budget, windowSpendBefore: 40, units: 30 })).toMatchObject({ breach: false, hardStop: false });
  });

  it('flags a first breach as MEDIUM', () => {
    const decision = resolveCostDecision({ budget, windowSpendBefore: 90, units: 20 });
    expect(decision.breach).toBe(true);
    expect(decision.severity).toBe('MEDIUM');
    expect(decision.spendAfterUnits).toBe(110);
  });

  it('escalates severity at 1.5x (HIGH) and 2x (CRITICAL)', () => {
    expect(resolveCostDecision({ budget, windowSpendBefore: 100, units: 60 }).severity).toBe('HIGH');
    expect(resolveCostDecision({ budget, windowSpendBefore: 150, units: 100 }).severity).toBe('CRITICAL');
  });

  it('hard-stops when the window was already at/over budget before this task', () => {
    expect(resolveCostDecision({ budget, windowSpendBefore: 100, units: 0 }).hardStop).toBe(true);
    expect(resolveCostDecision({ budget, windowSpendBefore: 120, units: 0 }).hardStop).toBe(true);
  });
});

describe('dailyWindowStart / globalCeilingFromEnv', () => {
  it('returns UTC midnight of the given day (deterministic across workers)', () => {
    expect(dailyWindowStart(new Date('2026-11-21T23:59:59.999Z')).toISOString()).toBe('2026-11-21T00:00:00.000Z');
  });

  it('treats an unset or invalid global ceiling as off', () => {
    expect(globalCeilingFromEnv(undefined)).toBeNull();
    expect(globalCeilingFromEnv(0)).toBeNull();
    expect(globalCeilingFromEnv(-1)).toBeNull();
    expect(globalCeilingFromEnv(12.5)).toBeNull();
    expect(globalCeilingFromEnv(5000)).toBe(5000);
  });
});

function stubDb(overrides: { spend?: number; agentConfig?: unknown; agentStatus?: string } = {}) {
  const created: Array<{ event: string; severity: string; detail: string | null }> = [];
  const updates: Array<Record<string, unknown>> = [];
  const aggregateCalls: Array<Record<string, unknown>> = [];
  const db = {
    aiAgentTask: {
      aggregate: vi.fn(async (args: Record<string, unknown>) => {
        aggregateCalls.push(args);
        return { _sum: { cost_units: overrides.spend ?? 0 } };
      }),
    },
    aiAgent: {
      findUnique: vi.fn(async () => ({ config: overrides.agentConfig, status: overrides.agentStatus ?? 'ACTIVE' })),
      update: vi.fn(async (args: Record<string, unknown>) => {
        updates.push(args);
        return {};
      }),
    },
    agentSupervisionEvent: {
      create: vi.fn(async (args: { data: { event: string; severity: string; detail: string } }) => {
        created.push(args.data);
        return {};
      }),
    },
  };
  return { db, created, updates, aggregateCalls };
}

describe('assertAgentWithinBudget', () => {
  it('is a no-op (zero queries) when the agent has no configured budget', async () => {
    const { db, aggregateCalls } = stubDb({ agentConfig: {} });
    await expect(
      assertAgentWithinBudget(db, { agentId: 1, profileKey: 'commerce-assistant', agentConfig: {} }),
    ).resolves.toBeUndefined();
    expect(aggregateCalls).toHaveLength(0);
  });

  it('allows execution while spend is below budget', async () => {
    const { db } = stubDb({ agentConfig: { budget_daily_units: 100 }, spend: 40 });
    await expect(
      assertAgentWithinBudget(db, { agentId: 1, profileKey: 'commerce-assistant', agentConfig: { budget_daily_units: 100 } }),
    ).resolves.toBeUndefined();
  });

  it('refuses execution with 409 BUDGET_EXCEEDED once the budget is exhausted', async () => {
    const { db } = stubDb({ agentConfig: { budget_daily_units: 100 }, spend: 100 });
    const error = await assertAgentWithinBudget(db, {
      agentId: 1,
      profileKey: 'commerce-assistant',
      agentConfig: { budget_daily_units: 100 },
    }).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as { code?: string }).code).toBe('BUDGET_EXCEEDED');
    expect((error as { statusCode?: number }).statusCode).toBe(409);
  });

  it('aggregates only the current agent inside the daily window', async () => {
    const { db, aggregateCalls } = stubDb({ agentConfig: { budget_daily_units: 100 }, spend: 10 });
    await assertAgentWithinBudget(db, { agentId: 7, profileKey: 'collector', agentConfig: { budget_daily_units: 100 } }).catch(
      () => undefined,
    );
    const where = (aggregateCalls[0] as { where: { agent_id: number; created_at: { gte: Date } } }).where;
    expect(where.agent_id).toBe(7);
    expect(where.created_at.gte).toBeInstanceOf(Date);
  });
});

describe('assertGlobalDailyCeiling', () => {
  it('is a no-op when no global ceiling is configured (zero queries)', async () => {
    const { db, aggregateCalls } = stubDb();
    await expect(assertGlobalDailyCeiling(db, new Date(), null)).resolves.toBeUndefined();
    expect(aggregateCalls).toHaveLength(0);
  });

  it('refuses execution with 409 GLOBAL_BUDGET_EXCEEDED when platform spend reaches the ceiling', async () => {
    const { db } = stubDb({ spend: 5000 });
    const error = await assertGlobalDailyCeiling(db, new Date(), 5000).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as { code?: string }).code).toBe('GLOBAL_BUDGET_EXCEEDED');
  });
});

describe('recordTaskSpend', () => {
  it('is a no-op when the agent has no configured budget', async () => {
    const { db, created } = stubDb({ agentConfig: {} });
    await recordTaskSpend(db, { agentId: 1, profileKey: 'collector', units: 25, tenantId: 3 });
    expect(created).toHaveLength(0);
  });

  it('raises a COST_BUDGET_EXCEEDED supervision event with tenant scoping on breach', async () => {
    const { db, created } = stubDb({ agentConfig: { budget_daily_units: 100 }, spend: 110 });
    await recordTaskSpend(db, { agentId: 1, profileKey: 'collector', units: 0, tenantId: 3 });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ event: 'COST_BUDGET_EXCEEDED', severity: 'MEDIUM' });
    expect(created[0].detail).toContain('collector');
  });

  it('auto-pauses an ACTIVE agent only when suspend_on_breach is configured', async () => {
    const { db, updates, created } = stubDb({
      agentConfig: { budget_daily_units: 100, suspend_on_breach: true },
      agentStatus: 'ACTIVE',
      spend: 220,
    });
    await recordTaskSpend(db, { agentId: 1, profileKey: 'collector', units: 0, tenantId: 3 });
    expect(updates).toEqual([{ where: { id: 1 }, data: { status: 'PAUSED' } }]);
    expect(created.map((event) => event.event)).toEqual(['COST_BUDGET_EXCEEDED', 'COST_SUSPENSION']);
    expect(created[1].severity).toBe('CRITICAL');
  });

  it('never suspends a paused agent and never suspends without the flag', async () => {
    const alertOnly = stubDb({ agentConfig: { budget_daily_units: 100 }, agentStatus: 'ACTIVE', spend: 150 });
    await recordTaskSpend(alertOnly.db, { agentId: 1, profileKey: 'collector', units: 0, tenantId: null });
    expect(alertOnly.updates).toHaveLength(0);

    const pausedAgent = stubDb({
      agentConfig: { budget_daily_units: 100, suspend_on_breach: true },
      agentStatus: 'PAUSED',
      spend: 150,
    });
    await recordTaskSpend(pausedAgent.db, { agentId: 1, profileKey: 'collector', units: 0, tenantId: null });
    expect(pausedAgent.updates).toHaveLength(0);
    expect(pausedAgent.created).toHaveLength(1); // alert only
  });

  it('swallows governor faults so the task completion path is never disturbed', async () => {
    const failingDb = stubDb({ agentConfig: { budget_daily_units: 100 } });
    failingDb.db.aiAgent.findUnique = vi.fn(async () => {
      throw new Error('governor storage down');
    });
    await expect(
      recordTaskSpend(failingDb.db, { agentId: 1, profileKey: 'collector', units: 10, tenantId: 3 }),
    ).resolves.toBeUndefined();
  });

  it('documents that createError(409, BUDGET_EXCEEDED) is the refusal contract', () => {
    const error = createError(409, 'BUDGET_EXCEEDED', 'refused');
    expect((error as { code?: string }).code).toBe('BUDGET_EXCEEDED');
  });
});
