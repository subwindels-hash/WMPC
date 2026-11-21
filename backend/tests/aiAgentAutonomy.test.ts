import { describe, it, expect } from 'vitest';
import {
  PLAYBOOKS,
  MONITORS,
  GOAL_STATUSES,
  GOAL_PRIORITIES,
  decomposeObjective,
  orderGoalSteps,
  validatePlaybook,
  verifyStepOutcome,
  buildGoalReport,
  buildLearningInsights,
  evaluateSalesDecline,
  evaluateInventoryStockouts,
  evaluateFraudSpike,
  evaluateDeliveryDelays,
  evaluateApprovalBacklog,
  evaluateAiFailureRate,
  evaluateStuckRunningTasks,
  weekBucket,
  dayBucket,
  type GoalStep,
  type MonitorMetrics,
} from '../src/services/aiAgentAutonomy.service.js';
import { WORKFORCE_PROFILES, resolveHaltState } from '../src/services/aiWorkforce.service.js';
import { WMPC_AGENT_TOOLS } from '../src/services/aiAgentRuntime.service.js';

const baseMetrics: MonitorMetrics = {
  ordersLast7d: 100,
  ordersPrior7d: 100,
  lowStockCount: 0,
  outOfStockCount: 0,
  fraudOpen24h: 0,
  fraudCriticalOpen: 0,
  delayedShipments: 0,
  approvalBacklog24h: 0,
  aiTasksRecent: 0,
  aiFailedRecent: 0,
  stuckRunningTasks: 0,
};

describe('ecosystem registry', () => {
  it('registers the two agents the brief names that were missing', () => {
    const keys = WORKFORCE_PROFILES.map((profile) => profile.key);
    expect(keys).toContain('business-intelligence');
    expect(keys).toContain('business-operations');
  });

  it('keeps the business-intelligence agent reporting-only and the coordinator allowlisted', () => {
    const bi = WORKFORCE_PROFILES.find((profile) => profile.key === 'business-intelligence');
    const ops = WORKFORCE_PROFILES.find((profile) => profile.key === 'business-operations');
    expect(bi?.reportingOnly).toBe(true);
    expect(bi?.tools.every((tool) => WMPC_AGENT_TOOLS.find((candidate) => candidate.name === tool)?.risk === 'READ')).toBe(true);
    // The coordinator's single write surface is the approval-gated workflow trigger.
    expect(ops?.tools.filter((tool) => WMPC_AGENT_TOOLS.find((candidate) => candidate.name === tool)?.risk !== 'READ')).toEqual(['workflow.trigger']);
    expect(WMPC_AGENT_TOOLS.find((candidate) => candidate.name === 'workflow.trigger')?.approvalRequired).toBe(true);
  });

  it('validates every shipped playbook', () => {
    for (const playbook of PLAYBOOKS) {
      expect(() => validatePlaybook(playbook)).not.toThrow();
    }
  });

  it('has unique playbook and monitor keys', () => {
    expect(new Set(PLAYBOOKS.map((playbook) => playbook.key)).size).toBe(PLAYBOOKS.length);
    expect(new Set(MONITORS.map((monitor) => monitor.key)).size).toBe(MONITORS.length);
  });

  it('ships the declining-sales collaboration flow from the brief', () => {
    const playbook = PLAYBOOKS.find((candidate) => candidate.key === 'declining-sales-recovery');
    expect(playbook).toBeDefined();
    const profiles = playbook!.steps.map((step) => step.profileKey);
    expect(profiles).toContain('business-intelligence');
    expect(profiles).toContain('pipeline');
    expect(profiles).toContain('campaigner');
    expect(profiles).toContain('vendor-success');
    expect(profiles).toContain('business-operations');
    // The campaign step must be consent-gated and never a send.
    const marketing = playbook!.steps.find((step) => step.profileKey === 'campaigner');
    expect(marketing?.tool).toBe('campaign.consent_status');
  });

  it('only gives playbook-linked monitors the auto-goal capability', () => {
    const triggering: Record<string, Partial<MonitorMetrics>> = {
      'sales-decline': { ordersPrior7d: 100, ordersLast7d: 50 },
      'inventory-stockout': { outOfStockCount: 12 },
      'fraud-spike': { fraudOpen24h: 9 },
      'delivery-delay': { delayedShipments: 6 },
    };
    for (const monitor of MONITORS) {
      const evaluation = monitor.evaluate({ ...baseMetrics, ...(triggering[monitor.key] ?? {}) });
      if (monitor.autoGoal) {
        expect(evaluation, monitor.key).not.toBeNull();
        expect(evaluation!.playbookKey, monitor.key).toBeTruthy();
        expect(PLAYBOOKS.some((playbook) => playbook.key === evaluation!.playbookKey), monitor.key).toBe(true);
      }
    }
  });
});

describe('deterministic goal decomposition', () => {
  it('matches the declining-sales playbook', () => {
    const result = decomposeObjective('We have a sales decline in electronics — coordinate a recovery plan');
    expect(result.playbookKey).toBe('declining-sales-recovery');
    expect(result.steps.length).toBeGreaterThan(3);
  });

  it('falls back to a governed investigate→analyze→coordinate plan', () => {
    const result = decomposeObjective('Improve vendor onboarding completion');
    expect(result.playbookKey).toBeNull();
    expect(result.steps.map((step) => step.key)).toEqual(['bi-analysis', 'specialist-investigation', 'ops-coordinate']);
    for (const step of result.steps) {
      const profile = WORKFORCE_PROFILES.find((candidate) => candidate.key === step.profileKey);
      expect(profile).toBeDefined();
      expect(profile!.tools).toContain(step.tool);
    }
  });

  it('is deterministic: the same objective always yields the same plan', () => {
    const a = decomposeObjective('Restock the warehouse before the weekend rush');
    const b = decomposeObjective('Restock the warehouse before the weekend rush');
    expect(a).toEqual(b);
  });

  it('never plans a step whose tool the profile does not own or that is forbidden', () => {
    for (const playbook of PLAYBOOKS) {
      for (const step of playbook.steps) {
        const profile = WORKFORCE_PROFILES.find((candidate) => candidate.key === step.profileKey)!;
        expect(profile.tools).toContain(step.tool);
      }
    }
  });
});

describe('goal plan ordering', () => {
  const steps: GoalStep[] = [
    { key: 'c', profileKey: 'business-operations', tool: 'marketplace.summary', description: 'c', taskMessage: 'c', dependsOn: ['b'] },
    { key: 'a', profileKey: 'business-intelligence', tool: 'marketplace.summary', description: 'a', taskMessage: 'a', dependsOn: [] },
    { key: 'b', profileKey: 'pipeline', tool: 'orders.find', description: 'b', taskMessage: 'b', dependsOn: ['a'] },
  ];

  it('orders steps after their dependencies', () => {
    const ordered = orderGoalSteps(steps).map((step) => step.key);
    expect(ordered.indexOf('a')).toBeLessThan(ordered.indexOf('b'));
    expect(ordered.indexOf('b')).toBeLessThan(ordered.indexOf('c'));
  });

  it('keeps extended step fields through ordering (resume ledger survives)', () => {
    const extended = steps.map((step, index) => ({ ...step, taskId: index + 1, outcome: 'COMPLETED', note: 'n' }));
    const ordered = orderGoalSteps(extended);
    expect(ordered.every((step) => typeof step.taskId === 'number' && step.outcome === 'COMPLETED')).toBe(true);
  });

  it('refuses unknown dependencies and cycles instead of running a partial plan', () => {
    expect(() => orderGoalSteps([{ ...steps[1], dependsOn: ['ghost'] }])).toThrow();
    expect(() => orderGoalSteps([
      { key: 'x', profileKey: 'pipeline', tool: 'orders.find', description: 'x', taskMessage: 'x', dependsOn: ['y'] },
      { key: 'y', profileKey: 'pipeline', tool: 'orders.find', description: 'y', taskMessage: 'y', dependsOn: ['x'] },
    ])).toThrow();
  });
});

describe('step verification', () => {
  it('does not celebrate an empty success', () => {
    expect(verifyStepOutcome([]).verified).toBe(false);
  });
  it('does not celebrate a partial run', () => {
    expect(verifyStepOutcome([{ tool: 'orders.find', status: 'COMPLETED' }, { tool: 'orders.find', status: 'FAILED' }]).verified).toBe(false);
  });
  it('verifies only when every tool call completed', () => {
    expect(verifyStepOutcome([{ tool: 'orders.find', status: 'COMPLETED' }]).verified).toBe(true);
  });
});

describe('goal report', () => {
  it('summarises counts honestly, including failures and approvals', () => {
    const report = buildGoalReport(
      { id: 7, title: 'Recover sales', status: 'COMPLETED', playbook_key: 'declining-sales-recovery', steps_total: 6, steps_completed: 4, steps_failed: 1, steps_awaiting: 1 },
      [
        { key: 'a', profileKey: 'p', tool: 't', description: 'a', taskMessage: '', dependsOn: [], outcome: 'COMPLETED' },
        { key: 'b', profileKey: 'p', tool: 't', description: 'b', taskMessage: '', dependsOn: [], outcome: 'FAILED', note: 'tool timeout' },
      ],
    );
    expect(report.counts).toEqual({ total: 6, completed: 4, failed: 1, awaiting: 1 });
    expect(report.summary).toContain('4/6 steps verified complete');
    expect(report.summary).toContain('1 failed');
    expect(report.summary).toContain('1 awaiting human approval');
    expect(report.steps[1].note).toBe('tool timeout');
  });
});

describe('learning insights', () => {
  it('computes per-agent success rates and failure modes deterministically', () => {
    const rows = [
      { agentKey: 'pipeline', status: 'COMPLETED', errorCode: null, durationMs: 100 },
      { agentKey: 'pipeline', status: 'COMPLETED', errorCode: null, durationMs: 120 },
      { agentKey: 'pipeline', status: 'FAILED', errorCode: 'TOOL_TIMEOUT', durationMs: null },
      { agentKey: 'pipeline', status: 'FAILED', errorCode: 'TOOL_TIMEOUT', durationMs: null },
      { agentKey: 'pipeline', status: 'FAILED', errorCode: 'POLICY_BLOCKED', durationMs: null },
    ];
    const insights = buildLearningInsights(rows);
    expect(insights).toHaveLength(1);
    const insight = insights[0];
    expect(insight.agentKey).toBe('pipeline');
    expect(insight.successRate).toBe(40);
    expect(insight.topFailureCodes[0]).toEqual({ code: 'TOOL_TIMEOUT', count: 2 });
    expect(insight.recommendations.some((r) => r.includes('Timeout'))).toBe(true);
    expect(insight.recommendations.some((r) => r.includes('Policy blocks'))).toBe(true);
    expect(insight.recommendations.some((r) => r.includes('below the 70% bar'))).toBe(true);
  });

  it('recommends trusted agents for more autonomy only with a clean record', () => {
    const clean = buildLearningInsights([1, 2, 3, 4, 5].map((n) => ({ agentKey: 'bi', status: 'COMPLETED', errorCode: null, durationMs: n })));
    expect(clean[0].recommendations.some((r) => r.includes('good candidate'))).toBe(true);
    const mixed = buildLearningInsights([
      ...[1, 2, 3, 4].map((n) => ({ agentKey: 'bi', status: 'COMPLETED', errorCode: null, durationMs: n })),
      { agentKey: 'bi', status: 'FAILED', errorCode: 'TOOL_FAILED', durationMs: null },
    ]);
    expect(mixed[0].recommendations.some((r) => r.includes('good candidate'))).toBe(false);
  });
});

describe('autonomous monitors', () => {
  it('sales decline needs a real baseline and a real drop', () => {
    expect(evaluateSalesDecline({ ...baseMetrics, ordersPrior7d: 4, ordersLast7d: 0 })).toBeNull();
    expect(evaluateSalesDecline({ ...baseMetrics, ordersPrior7d: 100, ordersLast7d: 80 })).toBeNull();
    const medium = evaluateSalesDecline({ ...baseMetrics, ordersPrior7d: 100, ordersLast7d: 60 });
    expect(medium?.severity).toBe('MEDIUM');
    const high = evaluateSalesDecline({ ...baseMetrics, ordersPrior7d: 100, ordersLast7d: 40 });
    expect(high?.severity).toBe('HIGH');
    expect(high?.playbookKey).toBe('declining-sales-recovery');
  });

  it('stockouts trigger at threshold and name the replenishment playbook', () => {
    expect(evaluateInventoryStockouts(baseMetrics)).toBeNull();
    expect(evaluateInventoryStockouts({ ...baseMetrics, lowStockCount: 12 })?.severity).toBe('MEDIUM');
    expect(evaluateInventoryStockouts({ ...baseMetrics, outOfStockCount: 12 })?.severity).toBe('HIGH');
  });

  it('fraud spikes escalate to CRITICAL when critical alerts are open', () => {
    expect(evaluateFraudSpike(baseMetrics)).toBeNull();
    expect(evaluateFraudSpike({ ...baseMetrics, fraudOpen24h: 6 })?.severity).toBe('HIGH');
    expect(evaluateFraudSpike({ ...baseMetrics, fraudOpen24h: 6, fraudCriticalOpen: 1 })?.severity).toBe('CRITICAL');
  });

  it('delivery delays and approval backlog trigger with the right severities', () => {
    expect(evaluateDeliveryDelays(baseMetrics)).toBeNull();
    expect(evaluateDeliveryDelays({ ...baseMetrics, delayedShipments: 6 })?.severity).toBe('MEDIUM');
    expect(evaluateDeliveryDelays({ ...baseMetrics, delayedShipments: 21 })?.severity).toBe('HIGH');
    expect(evaluateApprovalBacklog({ ...baseMetrics, approvalBacklog24h: 6 })?.severity).toBe('LOW');
  });

  it('the ecosystem monitors its own failure rate and stuck tasks', () => {
    expect(evaluateAiFailureRate({ ...baseMetrics, aiTasksRecent: 8, aiFailedRecent: 8 })).toBeNull(); // window too small
    expect(evaluateAiFailureRate({ ...baseMetrics, aiTasksRecent: 10, aiFailedRecent: 2 })).toBeNull();
    expect(evaluateAiFailureRate({ ...baseMetrics, aiTasksRecent: 10, aiFailedRecent: 3 })?.severity).toBe('MEDIUM');
    expect(evaluateAiFailureRate({ ...baseMetrics, aiTasksRecent: 10, aiFailedRecent: 6 })?.severity).toBe('HIGH');
    expect(evaluateStuckRunningTasks({ ...baseMetrics, stuckRunningTasks: 1 })?.severity).toBe('HIGH');
  });

  it('dedupe keys are bucketed so a dismissed finding is not resurrected every sweep', () => {
    const now = new Date('2026-11-21T10:00:00Z');
    expect(evaluateSalesDecline({ ...baseMetrics, ordersPrior7d: 100, ordersLast7d: 50 }, now)?.dedupeKey).toBe(`sales-decline:${weekBucket(now)}`);
    expect(evaluateFraudSpike({ ...baseMetrics, fraudOpen24h: 9 }, now)?.dedupeKey).toBe(`fraud-spike:${dayBucket(now)}`);
  });
});

describe('emergency halt resolution', () => {
  it('engages from the platform setting with its reason', () => {
    const state = resolveHaltState({ halted: true, reason: 'incident 4102' }, undefined);
    expect(state).toEqual({ halted: true, source: 'SETTING', reason: 'incident 4102' });
  });

  it('the env override can only add a halt, never remove one', () => {
    expect(resolveHaltState({ halted: false }, 'true')).toEqual({ halted: true, source: 'ENV', reason: 'AI_WORKFORCE_EMERGENCY_HALT=true' });
    expect(resolveHaltState(undefined, 'true').halted).toBe(true);
    expect(resolveHaltState({ halted: true }, undefined).halted).toBe(true);
    expect(resolveHaltState({ halted: false }, 'false')).toEqual({ halted: false, source: 'NONE', reason: null });
    expect(resolveHaltState(null, undefined).halted).toBe(false);
  });

  it('keeps the goal vocabulary closed', () => {
    expect(GOAL_STATUSES).toEqual(['DRAFT', 'AWAITING_APPROVAL', 'EXECUTING', 'MONITORING', 'COMPLETED', 'FAILED', 'CANCELLED']);
    expect(GOAL_PRIORITIES).toEqual(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
  });
});
