import { PrismaClient, SecurityDomain } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 13 — Step 127: Enterprise AI Security Operations Center.
// Supersedes (absorbs, not duplicates) the existing Fraud Detection Engine
// (Step 10) + Security Enhancements (Step 24). Consumes FraudAlert signals.
// ============================================================

/** Aggregate a user's risk score from existing signals. Pure-ish. */
export async function computeUserRisk(userId: number): Promise<{ score: number; factors: Record<string, number> }> {
  const [fraudAlerts, failedLogins, deviceCount] = await Promise.all([
    prisma.fraudAlert.count({ where: { target_user_id: userId, status: { in: ['PENDING_REVIEW', 'INVESTIGATING'] } } }),
    prisma.loginActivity.count({ where: { user_id: userId, success: false } }),
    prisma.deviceFingerprint.count({ where: { user_id: userId } }),
  ]);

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
  return prisma.securityEvent.create({
    data: {
      domain: input.domain as SecurityDomain,
      severity: input.severity as never,
      entity_type: input.entityType,
      entity_id: input.entityId,
      title: input.title,
      description: input.description,
      source: input.source ?? 'system',
      metadata: input.metadata as never,
      fraud_alert_id: input.fraudAlertId,
    },
  });
}

export async function listSecurityEvents(opts: { domain?: string; severity?: string; limit?: number } = {}) {
  return prisma.securityEvent.findMany({
    where: {
      ...(opts.domain ? { domain: opts.domain as SecurityDomain } : {}),
      ...(opts.severity ? { severity: opts.severity as never } : {}),
    },
    orderBy: { created_at: 'desc' },
    take: opts.limit ?? 100,
  });
}

export async function createIncident(input: { title: string; severity?: string; eventIds?: number[] }) {
  return prisma.incidentCase.create({
    data: {
      title: input.title,
      severity: (input.severity ?? 'HIGH') as never,
      event_ids: input.eventIds ?? [],
    },
  });
}

export async function resolveIncident(incidentId: number, resolution: string) {
  return prisma.incidentCase.update({
    where: { id: incidentId },
    data: { status: 'RESOLVED', resolution },
  });
}

/** AI-SOC dashboard: aggregates events + incidents + top-risk entities. */
export async function socDashboard() {
  const [eventsByDomain, eventsBySeverity, openIncidents, criticalEvents, recentEvents] = await Promise.all([
    prisma.securityEvent.groupBy({ by: ['domain'], _count: true }),
    prisma.securityEvent.groupBy({ by: ['severity'], _count: true }),
    prisma.incidentCase.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
    prisma.securityEvent.count({ where: { severity: 'CRITICAL' } }),
    prisma.securityEvent.findMany({ orderBy: { created_at: 'desc' }, take: 20 }),
  ]);
  return { eventsByDomain, eventsBySeverity, openIncidents, criticalEvents, recentEvents };
}

export function assertAdmin(roleName: string): void {
  if (roleName !== 'ADMIN' && roleName !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'AI-SOC is admin-only');
  }
}
