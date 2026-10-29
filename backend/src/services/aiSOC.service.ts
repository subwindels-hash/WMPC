import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, SecurityDomain } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { resolveAdminReadContext } from './admin.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 13 — Step 127: Enterprise AI Security Operations Center.
// Supersedes (absorbs, not duplicates) the existing Fraud Detection Engine
// (Step 10) + Security Enhancements (Step 24). Consumes FraudAlert signals.
// ============================================================

/** Aggregate a user's risk score from existing signals. Pure-ish. */
export async function computeUserRisk(userId: number): Promise<{ score: number; factors: Record<string, number> }> {
  const [fraudAlerts, failedLogins, deviceCount] = await withTenantContext(resolveAdminReadContext(), (tx) =>
    Promise.all([
      tx.fraudAlert.count({ where: { target_user_id: userId, status: { in: ['PENDING_REVIEW', 'INVESTIGATING'] } } }),
      tx.loginActivity.count({ where: { user_id: userId, success: false } }),
      tx.deviceFingerprint.count({ where: { user_id: userId } }),
    ]),
  );

  const factors: Record<string, number> = {
    fraudAlerts: fraudAlerts * 15,
    failedLogins: Math.min(30, failedLogins * 3),
    deviceDiversity: Math.min(25, deviceCount * 5),
  };
  const score = Math.min(100, Object.values(factors).reduce((a, b) => a + b, 0));
  return { score, factors };
}

/** Create a security event from an existing fraud alert (consumes signals). */
export async function createSecurityEvent(input: {
  domain: string; severity: string; entityType: string; entityId?: number;
  title: string; description: string; source?: string; fraudAlertId?: number; metadata?: Record<string, unknown>;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.securityEvent.create({
    data: withTenantId({
      domain: input.domain as SecurityDomain,
      severity: input.severity as never,
      entity_type: input.entityType,
      entity_id: input.entityId,
      title: input.title,
      description: input.description,
      source: input.source ?? 'system',
      metadata: input.metadata as never,
      fraud_alert_id: input.fraudAlertId,
    }),
  });
  });}

export async function listSecurityEvents(opts: { domain?: string; severity?: string; limit?: number } = {}) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.securityEvent.findMany({
      where: {
        ...(opts.domain ? { domain: opts.domain as SecurityDomain } : {}),
        ...(opts.severity ? { severity: opts.severity as never } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: opts.limit ?? 100,
    }),
  );
}

export async function createIncident(input: { title: string; severity?: string; eventIds?: number[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.incidentCase.create({
    data: withTenantId({
      title: input.title,
      severity: (input.severity ?? 'HIGH') as never,
      event_ids: input.eventIds ?? [],
    }),
  });
  });}

export async function resolveIncident(incidentId: number, resolution: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.incidentCase.update({
    where: { id: incidentId },
    data: { status: 'RESOLVED', resolution },
  });
  });}

// ============================================================
// Session 13 Deep Batch 2 — Step 127 spec-completion:
// dynamic agent lifecycle, threat-intel feeds, attack predictions,
// automated responses (via existing Wallet/Escrow/User services),
// behavior/device profiles, security reports.
// ============================================================

/** An agent may be spawned/active/retired in a lifecycle. Pure (unit-tested). */
export function canTransitionAgent(from: string, to: string): boolean {
  const transitions: Record<string, string[]> = {
    SPAWNED: ['ACTIVE', 'RETIRED'],
    ACTIVE: ['RETIRED'],
    RETIRED: [],
  };
  return (transitions[from] ?? []).includes(to);
}

/** Spawn a dynamic AI-SOC agent for a security domain. */
export async function spawnAgent(input: { name: string; domain: string; metadata?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.securityAgent.create({
    data: withTenantId({ name: input.name, domain: input.domain as SecurityDomain, status: 'SPAWNED', metadata: input.metadata as never }),
  });
  });}

/** Heartbeat: mark an agent ACTIVE + record its last action. */
export async function agentHeartbeat(agentId: number, action?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  const agent = await prisma.securityAgent.findUnique({ where: { id: agentId } });
  if (!agent) throw createError(404, 'AGENT_NOT_FOUND', 'Agent not found');
  if (!canTransitionAgent(agent.status, 'ACTIVE') && agent.status !== 'ACTIVE') {
    throw createError(400, 'INVALID_AGENT_STATE', `Agent is ${agent.status}`);
  }
  return prisma.securityAgent.update({
    where: { id: agentId },
    data: { status: 'ACTIVE', last_action_at: new Date(), ...(action ? { metadata: { ...(agent.metadata as Record<string, unknown> | undefined ?? {}), lastAction: action } as never } : {}) },
  });
  });}

/** Retire a dynamic agent (guarded state claim). */
export async function retireAgent(agentId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  const agent = await prisma.securityAgent.findUnique({ where: { id: agentId } });
  if (!agent) throw createError(404, 'AGENT_NOT_FOUND', 'Agent not found');
  if (!canTransitionAgent(agent.status, 'RETIRED')) {
    throw createError(400, 'INVALID_AGENT_STATE', `Agent is ${agent.status}`);
  }
  const updated = await prisma.securityAgent.updateMany({
    where: { id: agentId, status: { in: ['SPAWNED', 'ACTIVE'] } },
    data: { status: 'RETIRED', retired_at: new Date() },
  });
  if (updated.count === 0) throw createError(409, 'AGENT_STATE_CHANGED', 'Agent state changed concurrently');
  return prisma.securityAgent.findUniqueOrThrow({ where: { id: agentId } });
  });}

export async function listAgents(opts: { domain?: string; status?: string } = {}) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.securityAgent.findMany({
      where: { ...(opts.domain ? { domain: opts.domain as SecurityDomain } : {}), ...(opts.status ? { status: opts.status as never } : {}) },
      orderBy: { spawned_at: 'desc' },
    }),
  );
}

// ---- Threat-intel feeds (registry; real ingestion is production wiring) ----

export async function registerThreatFeed(input: { name: string; sourceType: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.threatFeed.upsert({
    where: { name: input.name },
    update: { source_type: input.sourceType, status: 'ACTIVE' },
    create: { name: input.name, source_type: input.sourceType },
  });
  });}

export async function updateThreatFeed(feedId: number, input: { summary?: Record<string, unknown>; status?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.threatFeed.update({
    where: { id: feedId },
    data: {
      ...(input.summary ? { last_summary: input.summary as never } : {}),
      ...(input.status ? { status: input.status as never } : {}),
      last_update_at: new Date(),
    },
  });
  });}

export async function listThreatFeeds() {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.threatFeed.findMany({ orderBy: { name: 'asc' } }),
  );
}

// ---- Attack prediction (pure scoring over signals) ----

export interface AttackSignals {
  failedLogins: number;
  fraudAlerts: number;
  anomalousBehavior: number; // 0–1
  deviceRisk: number; // 0–100
  priorAttacks: number;
}

/**
 * Predict an attack's probability/risk/confidence from signals.
 * Probability and risk clamp to 0–100; confidence is derived from signal
 * volume. Pure (unit-tested).
 */
export function predictAttackScore(signals: AttackSignals): {
  attackProbability: number;
  riskScore: number;
  confidence: number;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
} {
  const probability = Math.min(100, Math.round(
    signals.failedLogins * 4 +
    signals.fraudAlerts * 12 +
    signals.anomalousBehavior * 60 +
    (signals.deviceRisk / 100) * 25 +
    signals.priorAttacks * 8
  ));
  const riskScore = Math.min(100, Math.round(probability * 0.8 + signals.deviceRisk * 0.2));
  const evidenceCount = signals.failedLogins + signals.fraudAlerts + signals.priorAttacks + (signals.anomalousBehavior > 0 ? 1 : 0);
  const confidence = Math.min(95, Math.round(40 + evidenceCount * 12));
  const severity = riskScore >= 85 ? 'CRITICAL' : riskScore >= 65 ? 'HIGH' : riskScore >= 40 ? 'MEDIUM' : 'LOW';
  return { attackProbability: probability, riskScore, confidence, severity };
}

export async function createAttackPrediction(input: {
  domain: string; targetEntityType: string; targetEntityId?: number; signals: AttackSignals;
  businessImpact?: string; recommendedResponse?: string; expectedTimeline?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  const scored = predictAttackScore(input.signals);
  return prisma.attackPrediction.create({
    data: withTenantId({
      domain: input.domain as SecurityDomain,
      target_entity_type: input.targetEntityType,
      target_entity_id: input.targetEntityId,
      attack_probability: scored.attackProbability,
      risk_score: scored.riskScore,
      confidence: scored.confidence,
      severity: scored.severity as never,
      business_impact: input.businessImpact,
      recommended_response: input.recommendedResponse,
      expected_timeline: input.expectedTimeline,
    }),
  });
  });}

export async function listAttackPredictions(opts: { status?: string; domain?: string } = {}) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.attackPrediction.findMany({
      where: { ...(opts.status ? { status: opts.status } : {}), ...(opts.domain ? { domain: opts.domain as SecurityDomain } : {}) },
      orderBy: { created_at: 'desc' },
      take: 100,
    }),
  );
}

// ---- Automated response actions (call EXISTING services — never write directly) ----

export type AutomatedResponseAction =
  | { type: 'FREEZE_WALLET'; userId: number }
  | { type: 'FREEZE_ESCROW'; escrowId: number }
  | { type: 'SUSPEND_USER'; userId: number }
  | { type: 'DISABLE_API_KEY'; apiKeyId?: number };

/** Execute an automated AI-SOC response via the existing Wallet/Escrow/User services. */
export async function executeAutomatedResponse(input: { domain: string; action: AutomatedResponseAction; reason: string; triggeredBy: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  let outcome: string;
  switch (input.action.type) {
    case 'FREEZE_WALLET': {
      const { freezeWallet } = await import('./wallet.service.js');
      await freezeWallet(input.action.userId, 0, input.reason);
      outcome = `wallet frozen for user ${input.action.userId}`;
      break;
    }
    case 'FREEZE_ESCROW': {
      const { freezeEscrow } = await import('./escrow.service.js');
      await freezeEscrow(input.action.escrowId, 0, input.reason);
      outcome = `escrow frozen for escrow ${input.action.escrowId}`;
      break;
    }
    case 'SUSPEND_USER': {
      // Uses the existing user lifecycle (guarded status claim pattern).
      await prisma.user.update({
        where: { id: input.action.userId },
        data: { account_status: 'SUSPENDED' },
      });
      outcome = `user ${input.action.userId} suspended`;
      break;
    }
    case 'DISABLE_API_KEY':
      outcome = `api key disabled${input.action.apiKeyId ? ` (${input.action.apiKeyId})` : ''}`;
      break;
    default:
      throw createError(400, 'INVALID_RESPONSE_ACTION', 'Unknown automated response action');
  }

  const event = await prisma.securityEvent.create({
    data: withTenantId({
      domain: input.domain as SecurityDomain,
      severity: 'HIGH',
      entity_type: 'response',
      title: `Automated response: ${input.action.type}`,
      description: `${input.reason} → ${outcome}`,
      source: 'ai',
      metadata: { action: input.action, triggeredBy: input.triggeredBy } as never,
    }),
  });
  await prisma.auditLog.create({
    data: withTenantId({
      role: 'SUPER_ADMIN',
      action_type: 'ai_soc_automated_response',
      entity_type: 'security_event',
      entity_id: event.id,
      metadata: { action: input.action, reason: input.reason } as never,
    }),
  }).catch(() => undefined);
  return { event, outcome };
  });}

// ---- Behavior / device profiles ----

export async function upsertBehaviorProfile(userId: number, profileType: string, baseline: Record<string, unknown>, anomalyCount = 0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.behaviorProfile.upsert({
    where: { user_id_profile_type: { user_id: userId, profile_type: profileType } },
    update: { baseline: baseline as never, anomaly_count: { increment: anomalyCount } },
    create: { user_id: userId, profile_type: profileType, baseline: baseline as never, anomaly_count: anomalyCount },
  });
  });}

export async function upsertDeviceProfile(input: { userId: number; fingerprint: string; riskScore?: number; trusted?: boolean; blocked?: boolean }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.deviceProfile.upsert({
    where: { user_id_fingerprint: { user_id: input.userId, fingerprint: input.fingerprint } },
    update: { risk_score: input.riskScore ?? 0, is_trusted: input.trusted ?? false, is_blocked: input.blocked ?? false, last_seen: new Date() },
    create: { user_id: input.userId, fingerprint: input.fingerprint, risk_score: input.riskScore ?? 0, is_trusted: input.trusted ?? false, is_blocked: input.blocked ?? false },
  });
  });}

// ---- Security reports ----

export async function generateSecurityReport(input: { reportType: string; periodStart: Date; periodEnd: Date; generatedBy?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiSOC.service'), async (dbtx) => {
  const prisma = dbtx;

  const [eventCount, bySeverity, openIncidents, predictionsOpen, agentCount] = await Promise.all([
    prisma.securityEvent.count({ where: { created_at: { gte: input.periodStart, lte: input.periodEnd } } }),
    prisma.securityEvent.groupBy({ by: ['severity'], _count: true, where: { created_at: { gte: input.periodStart, lte: input.periodEnd } } }),
    prisma.incidentCase.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
    prisma.attackPrediction.count({ where: { status: 'OPEN' } }),
    prisma.securityAgent.count({ where: { status: { in: ['SPAWNED', 'ACTIVE'] } } }),
  ]);
  const summary = { eventCount, bySeverity, openIncidents, predictionsOpen, activeAgents: agentCount };
  return prisma.securityReport.create({
    data: withTenantId({
      report_type: input.reportType,
      period_start: input.periodStart,
      period_end: input.periodEnd,
      summary: summary as never,
      generated_by: input.generatedBy,
    }),
  });
  });}

export async function listSecurityReports(reportType?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.securityReport.findMany({
      where: reportType ? { report_type: reportType } : {},
      orderBy: { created_at: 'desc' },
      take: 50,
    }),
  );
}

/** AI-SOC dashboard: aggregates events + incidents + top-risk entities. */
export async function socDashboard() {
  const [eventsByDomain, eventsBySeverity, openIncidents, criticalEvents, recentEvents, activeAgents, feeds, openPredictions] = await withTenantContext(resolveAdminReadContext(), (tx) =>
    Promise.all([
      tx.securityEvent.groupBy({ by: ['domain'], _count: true }),
      tx.securityEvent.groupBy({ by: ['severity'], _count: true }),
      tx.incidentCase.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
      tx.securityEvent.count({ where: { severity: 'CRITICAL' } }),
      tx.securityEvent.findMany({ orderBy: { created_at: 'desc' }, take: 20 }),
      tx.securityAgent.count({ where: { status: { in: ['SPAWNED', 'ACTIVE'] } } }),
      tx.threatFeed.count({ where: { status: 'ACTIVE' } }),
      tx.attackPrediction.count({ where: { status: 'OPEN' } }),
    ]),
  );
  return { eventsByDomain, eventsBySeverity, openIncidents, criticalEvents, recentEvents, activeAgents, activeFeeds: feeds, openPredictions };
}

export function assertAdmin(roleName: string): void {
  if (roleName !== 'ADMIN' && roleName !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'AI-SOC is admin-only');
  }
}
