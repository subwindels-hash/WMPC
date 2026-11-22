import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

function registered(router: Router): string[] {
  const stack = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> }).stack;
  const out: string[] = [];
  for (const layer of stack) {
    if (!layer.route) continue;
    for (const method of Object.keys(layer.route.methods)) {
      out.push(`${method.toUpperCase()} ${layer.route.path}`);
    }
  }
  return out;
}

const root = path.resolve('src');
const repoRoot = path.resolve('..');

describe('AI agent ecosystem HTTP surface', () => {
  it('exposes every ecosystem operation the command center calls', async () => {
    const { aiWorkforceRoutes } = await import('../src/routes/aiWorkforce.routes.js');
    const routes = registered(aiWorkforceRoutes);
    for (const route of [
      'GET /autonomy',
      'GET /goals',
      'POST /goals',
      'GET /goals/:id',
      'POST /goals/:id/approve',
      'POST /goals/:id/reject',
      'POST /goals/:id/run',
      'POST /goals/:id/cancel',
      'GET /messages',
      'GET /findings',
      'POST /findings/:id/resolve',
      'GET /insights',
      'POST /sweep',
      'GET /halt',
      'POST /halt',
    ]) {
      expect(routes, route).toContain(route);
    }
  });

  it('extends the existing /ai-workforce surface instead of adding a second platform', async () => {
    const source = fs.readFileSync(path.join(root, 'routes', 'index.ts'), 'utf8');
    expect(source).toContain("router.use('/ai-workforce', aiWorkforceRoutes)");
    // The ecosystem endpoints live on the SAME admin-gated router.
    const routes = fs.readFileSync(path.join(root, 'routes', 'aiWorkforce.routes.ts'), 'utf8');
    expect(routes.indexOf("router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'))")).toBeLessThan(routes.indexOf("router.get('/goals'"));
  });
});

describe('AI agent ecosystem service exports', () => {
  it('exports the autonomy primitives the controller and worker bind to', async () => {
    const autonomy = await import('../src/services/aiAgentAutonomy.service.js');
    for (const name of [
      'PLAYBOOKS', 'MONITORS', 'GOAL_STATUSES', 'GOAL_PRIORITIES',
      'createGoal', 'approveGoalPlan', 'rejectGoalPlan', 'cancelGoal', 'runGoal', 'runQueuedGoal',
      'listGoals', 'getGoal', 'listAgentMessages', 'listFindings', 'resolveFinding',
      'learningInsights', 'runAutonomousSweep', 'autonomyOverview',
      'decomposeObjective', 'orderGoalSteps', 'validatePlaybook', 'buildLearningInsights',
    ]) {
      expect(autonomy, name).toHaveProperty(name);
    }
  });

  it('exports the emergency halt primitives from the workforce orchestrator', async () => {
    const workforce = await import('../src/services/aiWorkforce.service.js');
    for (const name of ['AI_HALT_SETTING_KEY', 'resolveHaltState', 'assertWorkforceNotHalted', 'getWorkforceHaltState', 'setWorkforceHalt']) {
      expect(workforce, name).toHaveProperty(name);
    }
  });
});

describe('goal execution uses the governed runtime', () => {
  it('submitTask accepts goal linkage and explicit allowlisted steps', async () => {
    const source = fs.readFileSync(path.join(root, 'services', 'aiWorkforce.service.ts'), 'utf8');
    expect(source).toContain('goalId?: number');
    expect(source).toContain('steps?: Array<{ tool: string; args?: Record<string, unknown> }>');
    // The run path evaluates the steps that will actually run — a stored step
    // can never dodge the policy gate at execution time.
    expect(source).toContain('plannedSteps');
  });

  it('the goal runner sequences tasks through submitTask and runTask — never a second runtime', async () => {
    const source = fs.readFileSync(path.join(root, 'services', 'aiAgentAutonomy.service.ts'), 'utf8');
    expect(source).toContain('submitTask(');
    expect(source).toContain('await runTask(taskId, { userId })');
    expect(source).toContain('assertWorkforceNotHalted');
    expect(source).not.toContain('credit_wallet');
    expect(source).not.toContain('approveRefund');
    expect(source).not.toContain('releaseEscrow');
  });

  it('autonomous goals are born awaiting a human plan approval', async () => {
    const source = fs.readFileSync(path.join(root, 'services', 'aiAgentAutonomy.service.ts'), 'utf8');
    expect(source).toContain("approvalRequired = source !== 'ADMIN'");
  });

  it('the worker handles goal and sweep payloads', async () => {
    const worker = fs.readFileSync(path.join(root, 'queue', 'aiWorkforce.worker.ts'), 'utf8');
    expect(worker).toContain('runScheduledAutonomousSweeps');
    expect(worker).toContain('runQueuedGoal');
    expect(worker).toContain('runQueuedTask');
  });

  it('the sweep scheduler is opt-in, operator-paced and removes stale schedules', async () => {
    const job = await import('../src/jobs/aiAgentAutonomy.job.js');
    // Disabled states: unset, empty, zero, negative, garbage, above the ceiling.
    expect(job.sweepIntervalMinutes(undefined)).toBeNull();
    expect(job.sweepIntervalMinutes('')).toBeNull();
    expect(job.sweepIntervalMinutes('0')).toBeNull();
    expect(job.sweepIntervalMinutes('-5')).toBeNull();
    expect(job.sweepIntervalMinutes('every hour')).toBeNull();
    expect(job.sweepIntervalMinutes('1441')).toBeNull();
    // Valid cadences: positive integers within the one-day ceiling.
    expect(job.sweepIntervalMinutes('60')).toBe(60);
    expect(job.sweepIntervalMinutes(' 15 ')).toBe(15);
    expect(job.sweepIntervalMinutes('1440')).toBe(1440);
    // Fractional values floor to whole minutes instead of a 59s busy loop.
    expect(job.sweepIntervalMinutes('1.9')).toBe(1);
    // The fixed scheduler id means replicas upsert one cadence, never duplicate timers.
    expect(job.AI_SWEEP_SCHEDULER_ID).toBe('ai-autonomy-sweep');
  });

  it('queues the recurring sweep behind the async worker and the explicit cadence only', () => {
    const queueSource = fs.readFileSync(path.join(root, 'queue', 'queue.ts'), 'utf8');
    expect(queueSource).toContain("env.AI_WORKFORCE_ASYNC === 'true' ? process.env.AI_AUTONOMY_SWEEP_MINUTES : '0'");
    expect(queueSource).not.toContain("&& process.env.AI_AUTONOMY_SWEEP_MINUTES");
    expect(queueSource).toContain('scheduleAiAutonomySweep');
    // The env contract documents both ecosystem toggles.
    const envSource = fs.readFileSync(path.join(root, 'config', 'env.ts'), 'utf8');
    expect(envSource).toContain('AI_AUTONOMY_SWEEP_MINUTES');
    expect(envSource).toContain('AI_AUTONOMY_AUTO_GOALS');
  });

  it('applies the retention policy inside every sweep (goals, messages, findings)', async () => {
    const autonomy = await import('../src/services/aiAgentAutonomy.service.js');
    for (const name of ['resolveRetentionDays', 'retentionCutoff', 'playbookInsights', 'buildPlaybookInsights']) {
      expect(autonomy, name).toHaveProperty(name);
    }
    const source = fs.readFileSync(path.join(root, 'services', 'aiAgentAutonomy.service.ts'), 'utf8');
    // Purge order: findings and messages BEFORE the goals they reference.
    const findingsIdx = source.indexOf('findingsPurged = findingCutoff');
    const messagesIdx = source.indexOf('messagesPurged = messageCutoff');
    const goalsIdx = source.indexOf('goalsPurged = goalCutoff');
    expect(findingsIdx).toBeGreaterThan(-1);
    expect(messagesIdx).toBeGreaterThan(findingsIdx);
    expect(goalsIdx).toBeGreaterThan(messagesIdx);
    // Terminal goals only — an EXECUTING or AWAITING_APPROVAL goal is never purged.
    expect(source).toContain("status: { in: ['COMPLETED', 'FAILED', 'CANCELLED'] }, completed_at: { lt: goalCutoff }");
    expect(source).toContain("status: { in: ['DISMISSED', 'ACTED', 'ESCALATED'] }, resolved_at: { lt: findingCutoff }");
  });

  it('preserves sweep counts through the shared audit redactor', async () => {
    const { redactAuditPayload } = await import('../src/services/aiWorkforce.service.js');
    const counts = { findingsCount: 4, goalsAutoCreated: 1, memoriesPurged: 2, goalsPurged: 3, messagesPurged: 5, findingsPurged: 6 };
    expect(redactAuditPayload({ ...counts, message: 'private text', args: { secret: 'hidden' } })).toEqual(counts);
  });

  it('accepts disabled cadence values in the startup env schema', async () => {
    const { envSchema } = await import('../src/config/env.js');
    const schema = envSchema.shape.AI_AUTONOMY_SWEEP_MINUTES;
    for (const value of [undefined, '', '0', '-1', 'invalid', '1441']) expect(schema.parse(value)).toBeUndefined();
    expect(schema.parse('60')).toBe(60);
  });

  it('declares the retention env contract with 0 = keep forever', () => {
    const envSource = fs.readFileSync(path.join(root, 'config', 'env.ts'), 'utf8');
    for (const key of ['AI_GOAL_RETENTION_DAYS', 'AI_MESSAGE_RETENTION_DAYS', 'AI_FINDING_RETENTION_DAYS']) {
      expect(envSource, key).toContain(key);
    }
  });
});

describe('halt control read failures', () => {
  it('does not treat a database outage as permission to resume work', async () => {
    const database = await import('../src/config/database.js');
    const workforce = await import('../src/services/aiWorkforce.service.js');
    const context = vi.spyOn(database, 'withTenantContext').mockRejectedValue(new Error('settings unavailable'));
    try {
      await expect(workforce.getWorkforceHaltState()).rejects.toThrow('settings unavailable');
    } finally {
      context.mockRestore();
    }
  });
});

describe('overview learning integration', () => {
  it('returns playbook learning through the overview without shadowing the collector', async () => {
    const database = await import('../src/config/database.js');
    const autonomy = await import('../src/services/aiAgentAutonomy.service.js');
    const goalRows = [{
      playbook_key: 'declining-sales-recovery', status: 'COMPLETED', error_code: null,
      source: 'ADMIN', steps_total: 5, steps_completed: 5, steps_failed: 0, steps_awaiting: 0,
    }];
    const db = {
      platformSetting: { findUnique: vi.fn().mockResolvedValue(null) },
      aiAgentGoal: {
        groupBy: vi.fn().mockResolvedValue([{ status: 'COMPLETED', _count: { _all: 1 } }]),
        findMany: vi.fn().mockResolvedValue(goalRows),
      },
      aiAgentFinding: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
      aiAgentMessage: { findMany: vi.fn().mockResolvedValue([]) },
      aiAgentTask: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const context = vi.spyOn(database, 'withTenantContext').mockImplementation(async (_scope, work) => work(db as never));
    try {
      const overview = await autonomy.autonomyOverview();
      expect(overview.totalGoals).toBe(1);
      expect(overview.insights).toEqual([]);
      expect(overview.playbookInsights).toEqual([
        expect.objectContaining({ playbookKey: 'declining-sales-recovery', completed: 1, successRate: 100 }),
      ]);
      expect(db.aiAgentGoal.findMany).toHaveBeenCalledOnce();
    } finally {
      context.mockRestore();
    }
  });
});

describe('persistence layer', () => {
  it('adds the three ecosystem tables to the Prisma domain schema', () => {
    const schema = fs.readFileSync(path.join(repoRoot, 'backend', 'prisma', 'domains', '11_platform_intelligence_commerce_os.prisma'), 'utf8');
    for (const model of ['model AiAgentGoal ', 'model AiAgentMessage ', 'model AiAgentFinding ']) {
      expect(schema).toContain(model);
    }
    expect(schema).toContain('@@map("ai_agent_goals")');
    expect(schema).toContain('@@map("ai_agent_messages")');
    expect(schema).toContain('@@map("ai_agent_findings")');
    expect(schema).toContain('@@unique([tenant_id, dedupe_key])');
  });

  it('ships an idempotent migration with tenant isolation on every new table', () => {
    const migration = fs.readFileSync(
      path.join(repoRoot, 'backend', 'prisma', 'migrations', '20261121000000_ai_agent_ecosystem', 'migration.sql'),
      'utf8',
    );
    for (const table of ['ai_agent_goals', 'ai_agent_messages', 'ai_agent_findings']) {
      expect(migration).toContain(`CREATE TABLE IF NOT EXISTS "${table}"`);
      expect(migration).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      expect(migration).toContain(`DROP POLICY IF EXISTS tenant_isolation ON "${table}"`);
      expect(migration.split(`CREATE POLICY tenant_isolation ON "${table}"`).length).toBe(2);
    }
  });
});

describe('command center frontend', () => {
  const page = fs.readFileSync(path.join(repoRoot, 'frontend', 'src', 'app', 'dashboard', 'admin', 'ai-workforce', 'page.tsx'), 'utf8');

  it('renders the six command-center surfaces and hits the real endpoints', () => {
    for (const endpoint of [
      '/ai-workforce/autonomy',
      '/ai-workforce/goals',
      '/ai-workforce/goals/${goalId}',
      '/ai-workforce/messages',
      '/ai-workforce/findings',
      '/ai-workforce/findings/${findingId}/resolve',
      '/ai-workforce/insights',
      '/ai-workforce/sweep',
      '/ai-workforce/halt',
    ]) {
      expect(page).toContain(endpoint);
    }
    for (const tab of ['Goals', 'Collaboration', 'Findings', 'Learning', 'Controls']) {
      expect(page).toContain(`label: '${tab}'`);
    }
  });

  it('keeps the page admin-only and free of simulated state', () => {
    expect(page).toContain("allowedRoles={['ADMIN', 'SUPER_ADMIN']}");
    expect(page.toLowerCase()).not.toContain('mockdata');
    expect(page).toContain('The workforce API did not respond');
  });

  it('surfaces the emergency halt with a mandatory reason', () => {
    expect(page).toContain('Engage emergency halt');
    expect(page).toContain('A reason is required for an emergency halt');
  });
});

describe('freeze governance', () => {
  it('registers the ecosystem surface expansion as approved exceptions', () => {
    const baseline = JSON.parse(fs.readFileSync(path.join(repoRoot, 'docs', 'ops', 'feature-freeze-baseline.json'), 'utf8'));
    const exceptions = baseline.approvedExceptions as Array<{ metric: string; delta: number; reason: string; ticket: string }>;
    const ecosystem = exceptions.filter((exception) => exception.reason.includes('AI Agent Ecosystem') || exception.ticket.includes('AI-AGENT-ECOSYSTEM'));
    const models = ecosystem.find((exception) => exception.metric === 'prismaModels');
    const services = ecosystem.find((exception) => exception.metric === 'backendServices');
    expect(models?.delta).toBeGreaterThanOrEqual(3);
    expect(services?.delta).toBeGreaterThanOrEqual(1);
  });
});
