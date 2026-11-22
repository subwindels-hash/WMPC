import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { runWithTenantContext, withTenantContext, type RequestContext } from '../src/config/database.js';
import { approveTask, submitTask } from '../src/services/aiWorkforce.service.js';
import { approveGoalPlan, autonomyOverview, createGoal, runAutonomousSweep, runGoal, runScheduledAutonomousSweeps } from '../src/services/aiAgentAutonomy.service.js';

// Real, explicitly gated evidence. No mocked database, policy, tool or role.
// Use a disposable migrated database; retain audit events for inspection.
const describeEvidence = process.env.WMPC_RUN_AI_EVIDENCE === '1' ? describe : describe.skip;
const tag = `ai-evidence-${randomUUID()}`;
const superContext: RequestContext = {
  tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null,
  serviceIdentity: 'test.ai-ecosystem-evidence', requestId: tag,
};
let tenantA: number;
let tenantB: number;
let adminId: number;
function scope(tenantId: number): RequestContext {
  return { ...superContext, tenantId, userId: adminId, platformRole: 'ADMIN', tenantRole: 'ADMIN' };
}
const inA = <T>(work: () => Promise<T>) => runWithTenantContext(scope(tenantA), work);

describeEvidence('AI ecosystem real PostgreSQL 17 evidence', () => {
  beforeAll(async () => {
    await withTenantContext(superContext, async (db) => {
      const version = await db.$queryRawUnsafe<Array<{ server_version_num: string }>>('SHOW server_version_num');
      expect(Number(version[0].server_version_num)).toBeGreaterThanOrEqual(170000);
      const role = await db.role.upsert({ where: { name: 'ADMIN' }, update: {}, create: { name: 'ADMIN' } });
      const a = await db.tenant.create({ data: { name: tag, slug: `${tag}-a`, status: 'ACTIVE' } });
      const b = await db.tenant.create({ data: { name: `${tag}-b`, slug: `${tag}-b`, status: 'ACTIVE' } });
      tenantA = a.id;
      tenantB = b.id;
      const admin = await db.user.create({ data: {
        tenant_id: tenantA, email: `${tag}@example.test`, password_hash: 'not-a-login',
        first_name: 'Evidence', last_name: 'Admin', role_id: role.id,
      } });
      adminId = admin.id;
    });
  });

  it('isolates reads and rejects cross-tenant inserts on all three ledger tables', async () => {
    for (const table of ['ai_agent_goals', 'ai_agent_messages', 'ai_agent_findings']) {
      await withTenantContext(scope(tenantA), async (db) => {
        const role = await db.$queryRawUnsafe<Array<{ current_user: string }>>('SELECT current_user::text AS current_user');
        expect(role[0].current_user).toBe('wmpc_runtime');
      });
      const correlation = randomUUID();
      if (table === 'ai_agent_goals') {
        await withTenantContext(scope(tenantA), db => db.aiAgentGoal.create({ data: {
          tenant_id: tenantA, title: tag, objective: tag, correlation_id: correlation, requested_by: adminId,
        } }));
        await expect(withTenantContext(scope(tenantB), db => db.aiAgentGoal.create({ data: {
          tenant_id: tenantA, title: tag, objective: tag, correlation_id: randomUUID(), requested_by: adminId,
        } }))).rejects.toThrow();
      } else if (table === 'ai_agent_messages') {
        await withTenantContext(scope(tenantA), db => db.aiAgentMessage.create({ data: {
          tenant_id: tenantA, from_agent_type: 'business-operations', subject: tag, body: tag, correlation_id: correlation,
        } }));
        await expect(withTenantContext(scope(tenantB), db => db.aiAgentMessage.create({ data: {
          tenant_id: tenantA, from_agent_type: 'business-operations', subject: tag, body: tag, correlation_id: randomUUID(),
        } }))).rejects.toThrow();
      } else {
        await withTenantContext(scope(tenantA), db => db.aiAgentFinding.create({ data: {
          tenant_id: tenantA, monitor_key: tag, title: tag, detail: tag, dedupe_key: correlation,
        } }));
        await expect(withTenantContext(scope(tenantB), db => db.aiAgentFinding.create({ data: {
          tenant_id: tenantA, monitor_key: tag, title: tag, detail: tag, dedupe_key: randomUUID(),
        } }))).rejects.toThrow();
      }
      await withTenantContext(scope(tenantB), async (db) => {
        const rows = await db.$queryRawUnsafe<Array<{ count: bigint }>>(`SELECT count(*) FROM "${table}" WHERE tenant_id = $1`, tenantA);
        expect(Number(rows[0].count)).toBe(0);
        const changed = await db.$executeRawUnsafe(`UPDATE "${table}" SET tenant_id = $1 WHERE tenant_id = $2`, tenantB, tenantA);
        expect(changed).toBe(0);
        expect(await db.$executeRawUnsafe(`DELETE FROM "${table}" WHERE tenant_id = $1`, tenantA)).toBe(0);
      });
    }
  });

  it('executes a read goal exactly once under duplicate deliveries through the real runtime', async () => {
    const created = await inA(() => createGoal({ userId: adminId }, {
      objective: 'Find internal operating guidance', idempotencyKey: `${tag}-read`,
    }));
    // Narrow the persisted plan to a single shipped read tool: this tests the
    // executor, not a heuristic's choice of collaboration playbook.
    await withTenantContext(scope(tenantA), db => db.aiAgentGoal.update({ where: { id: created.goal.id }, data: {
      status: 'DRAFT', plan_approval_status: 'NOT_REQUIRED', steps_total: 1,
      decomposition: [{ key: 'guidance', profileKey: 'campaigner', tool: 'knowledge.search',
        description: 'Read internal guidance', taskMessage: 'Read internal operating guidance',
        args: { query: tag }, dependsOn: [] }],
    } }));
    const deliveries = await Promise.allSettled([
      inA(() => runGoal(created.goal.id, { userId: adminId })),
      inA(() => runGoal(created.goal.id, { userId: adminId })),
    ]);
    const winner = deliveries.find(row => row.status === 'fulfilled');
    if (!winner || winner.status !== 'fulfilled') throw new Error('Neither duplicate delivery completed');
    const loser = deliveries.find(row => row.status === 'rejected');
    expect(loser).toMatchObject({ status: 'rejected', reason: { code: 'GOAL_NOT_RUNNABLE' } });
    const result = winner.value;
    expect(result.goal?.status).toBe('COMPLETED');
    expect(result.goal?.completed_at).toBeInstanceOf(Date);
    expect(result.report.status).toBe('COMPLETED');
    expect(result.goal?.steps_completed).toBe(1);
    await withTenantContext(scope(tenantA), async (db) => {
      const messages = await db.aiAgentMessage.findMany({ where: { goal_id: created.goal.id } });
      expect(messages.some(row => row.kind === 'REPORT')).toBe(true);
      const plan = result.goal?.decomposition as Array<{ taskId: number }>;
      const task = await db.aiAgentTask.findUniqueOrThrow({ where: { id: plan[0].taskId } });
      expect(task.input).toMatchObject({ steps: [{ tool: 'knowledge.search', args: { query: tag } }] });
      expect(await db.auditLog.count({ where: { action_type: 'ai_agent_ecosystem.goal_completed', entity_id: created.goal.id } })).toBe(1);
    });
    await expect(inA(() => runGoal(created.goal.id, { userId: adminId }))).rejects.toMatchObject({ code: 'GOAL_NOT_RUNNABLE' });
  });

  it('runs the complete declining-sales collaboration and records scoped outcome memory', async () => {
    const created = await inA(() => createGoal({ userId: adminId }, {
      objective: 'Investigate declining sales and coordinate a recovery plan', playbookKey: 'declining-sales-recovery',
    }));
    const result = await inA(() => runGoal(created.goal.id, { userId: adminId }));
    expect(result.goal?.status).toBe('COMPLETED');
    expect(result.report.counts).toEqual({ total: 6, completed: 6, failed: 0, awaiting: 0 });
    expect(result.report.steps.map(step => step.profileKey)).toEqual([
      'business-intelligence', 'pipeline', 'vendor-success', 'inventory-ops', 'campaigner', 'business-operations',
    ]);
    await withTenantContext(scope(tenantA), async db => {
      expect(await db.aiAgentMessage.count({ where: { goal_id: created.goal.id, kind: 'FINDING' } })).toBe(6);
      const memories = await db.aiAgentMemory.findMany({ where: { key: { startsWith: `goal:${created.goal.id}:` } } });
      expect(memories).toHaveLength(6);
      expect(memories.every(row => row.tenant_id === tenantA && row.expires_at !== null)).toBe(true);
      expect(await db.aiAgentMemory.count({ where: { key: `goal-outcome:${created.goal.id}`, memory_type: 'LONG' } })).toBe(1);
    });
  });

  it('resumes a parked task after human approval without retaining stale awaiting counters', async () => {
    const submitted = await inA(() => submitTask({ userId: adminId }, {
      agentKey: 'campaigner', message: 'Read internal operating guidance',
      steps: [{ tool: 'knowledge.search', args: { query: tag } }],
    }));
    const created = await inA(() => createGoal({ userId: adminId }, { objective: 'Read internal operating guidance' }));
    await withTenantContext(scope(tenantA), async db => {
      await db.aiAgentTask.update({ where: { id: submitted.task.id }, data: {
        status: 'AWAITING_APPROVAL', approval_status: 'PENDING',
      } });
      await db.aiAgentGoal.update({ where: { id: created.goal.id }, data: {
        status: 'EXECUTING', plan_approval_status: 'NOT_REQUIRED', steps_total: 1, steps_awaiting: 1,
        decomposition: [{ key: 'guidance', profileKey: 'campaigner', tool: 'knowledge.search',
          description: 'Read guidance', taskMessage: 'Read guidance', dependsOn: [],
          taskId: submitted.task.id, outcome: 'AWAITING_APPROVAL' }],
      } });
    });
    await inA(() => approveTask(submitted.task.id, { userId: adminId }, { run: false }));
    const result = await inA(() => runGoal(created.goal.id, { userId: adminId }));
    expect(result.goal?.status).toBe('COMPLETED');
    expect(result.goal?.steps_awaiting).toBe(0);
    expect(result.report.status).toBe('COMPLETED');
  });

  it('halts execution and sweeps without advancing the goal', async () => {
    const created = await inA(() => createGoal({ userId: adminId }, { objective: 'Read guidance' }));
    vi.stubEnv('AI_WORKFORCE_EMERGENCY_HALT', 'true');
    try {
      await expect(inA(() => runGoal(created.goal.id, { userId: adminId }))).rejects.toMatchObject({ code: 'WORKFORCE_HALTED' });
      await expect(inA(() => runAutonomousSweep({ userId: adminId }))).rejects.toMatchObject({ code: 'WORKFORCE_HALTED' });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('raises one approval-gated goal per tenant finding bucket when auto-goals are enabled', async () => {
    await withTenantContext(scope(tenantA), async db => {
      const vendor = await db.vendorProfile.create({ data: {
        tenant_id: tenantA, user_id: adminId, business_name: tag, what_are_you_selling: 'Evidence fixtures',
      } });
      await db.product.createMany({ data: Array.from({ length: 6 }, (_, i) => ({
        tenant_id: tenantA, vendor_id: vendor.id, name: `${tag}-${i}`, slug: `${tag}-${i}`,
        price: 1, stock: 0, status: 'ACTIVE' as const,
      })) });
    });
    vi.stubEnv('AI_AUTONOMY_AUTO_GOALS', 'true');
    try {
      const scheduled = await runScheduledAutonomousSweeps();
      expect(scheduled.tenantsSwept).toBeGreaterThanOrEqual(2);
      const finding = await withTenantContext(scope(tenantA), db => db.aiAgentFinding.findFirstOrThrow({
        where: { monitor_key: 'inventory-stockout' },
      }));
      const second = await inA(() => runAutonomousSweep({ userId: adminId }));
      expect(finding.goal_id).toBeTypeOf('number');
      expect(second.findings.find(row => row.monitorKey === 'inventory-stockout')?.goalId).toBe(finding.goal_id);
      expect(second.goalsAutoCreated).toBe(0);
      await withTenantContext(scope(tenantA), async db => {
        const goal = await db.aiAgentGoal.findUniqueOrThrow({ where: { id: finding.goal_id! } });
        expect(goal.status).toBe('AWAITING_APPROVAL');
        expect(goal.source).toBe('AUTONOMOUS_MONITOR');
        expect(goal.approved_by).toBeNull();
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('persists autonomous plans pending approval and records a human approval', async () => {
    const created = await inA(() => createGoal({ userId: adminId }, {
      objective: 'Investigate stock pressure', playbookKey: 'stockout-replenishment',
      source: 'AUTONOMOUS_MONITOR', idempotencyKey: `${tag}-approval`,
    }));
    expect(created.goal.status).toBe('AWAITING_APPROVAL');
    await expect(inA(() => runGoal(created.goal.id, { userId: adminId }))).rejects.toMatchObject({ code: 'PLAN_APPROVAL_REQUIRED' });
    const approved = await inA(() => approveGoalPlan(created.goal.id, { userId: adminId }, 'Evidence approval'));
    expect(approved.approved_by).toBe(adminId);
    expect(approved.plan_approval_status).toBe('APPROVED');
  });

  it('runs a real sweep with tenant-safe retention and returns learning through the overview', async () => {
    const old = new Date('2000-01-01T00:00:00Z');
    const fixture = await withTenantContext(scope(tenantA), async db => {
      const terminal = await db.aiAgentGoal.create({ data: {
        tenant_id: tenantA, title: tag, objective: tag, requested_by: adminId,
        correlation_id: randomUUID(), status: 'COMPLETED', completed_at: old,
      } });
      const active = await db.aiAgentGoal.create({ data: {
        tenant_id: tenantA, title: tag, objective: tag, requested_by: adminId,
        correlation_id: randomUUID(), status: 'EXECUTING', created_at: old,
      } });
      const message = await db.aiAgentMessage.create({ data: {
        tenant_id: tenantA, goal_id: terminal.id, from_agent_type: 'business-operations',
        subject: tag, body: tag, correlation_id: randomUUID(), created_at: old,
      } });
      const resolved = await db.aiAgentFinding.create({ data: {
        tenant_id: tenantA, goal_id: terminal.id, monitor_key: tag, title: tag, detail: tag,
        dedupe_key: randomUUID(), status: 'ACTED', resolved_at: old,
      } });
      const open = await db.aiAgentFinding.create({ data: {
        tenant_id: tenantA, monitor_key: tag, title: tag, detail: tag,
        dedupe_key: randomUUID(), status: 'OPEN', created_at: old,
      } });
      return { terminal, active, message, resolved, open };
    });
    const sibling = await withTenantContext(scope(tenantB), db => db.aiAgentGoal.create({ data: {
      tenant_id: tenantB, title: tag, objective: tag, requested_by: adminId,
      correlation_id: randomUUID(), status: 'COMPLETED', completed_at: old,
    } }));
    const sweep = await inA(() => runAutonomousSweep({ userId: adminId }));
    expect(sweep.goalsPurged).toBeGreaterThanOrEqual(1);
    expect(sweep.messagesPurged).toBeGreaterThanOrEqual(1);
    expect(sweep.findingsPurged).toBeGreaterThanOrEqual(1);
    await withTenantContext(scope(tenantA), async db => {
      expect(await db.aiAgentGoal.findUnique({ where: { id: fixture.terminal.id } })).toBeNull();
      expect(await db.aiAgentGoal.findUnique({ where: { id: fixture.active.id } })).not.toBeNull();
      expect(await db.aiAgentMessage.findUnique({ where: { id: fixture.message.id } })).toBeNull();
      expect(await db.aiAgentFinding.findUnique({ where: { id: fixture.resolved.id } })).toBeNull();
      expect(await db.aiAgentFinding.findUnique({ where: { id: fixture.open.id } })).not.toBeNull();
      const audit = await db.auditLog.findFirst({ where: { action_type: 'ai_agent_ecosystem.sweep_completed' }, orderBy: { id: 'desc' } });
      expect(audit?.metadata).toMatchObject({ goalsPurged: sweep.goalsPurged, messagesPurged: sweep.messagesPurged, findingsPurged: sweep.findingsPurged });
    });
    await withTenantContext(scope(tenantB), async db => {
      expect(await db.aiAgentGoal.findUnique({ where: { id: sibling.id } })).not.toBeNull();
    });
    const overview = await inA(() => autonomyOverview());
    expect(overview.playbookInsights.length).toBeGreaterThan(0);
  });
});
