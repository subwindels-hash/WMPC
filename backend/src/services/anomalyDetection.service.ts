import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Anomaly Detection Module
// Realigned 2026-08-12 to the authoritative schema model, which is
// METRIC-centric (metric_name/expected_value/actual_value/deviation_pct/
// severity/detected_at/status) — no entity/anomaly_score/description
// columns exist in the frozen baseline. deviation_pct is derived at
// write time so queries stay index-friendly.
// ============================================================

function deviationPct(expected: number, actual: number): number {
  if (expected === 0) return actual === 0 ? 0 : 100;
  return Math.round((Math.abs(actual - expected) / Math.abs(expected)) * 10000) / 100;
}

/**
 * Create a new anomaly detection record
 */
export async function createAnomalyDetection(input: {
  metricName: string;
  expectedValue: number;
  actualValue: number;
  severity?: string; // LOW | MEDIUM | HIGH | CRITICAL
  status?: string; // OPEN | ACKNOWLEDGED | RESOLVED | FALSE_POSITIVE
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('anomalyDetection.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.anomalyDetection.create({
    data: withTenantId({
      metric_name: input.metricName,
      expected_value: input.expectedValue,
      actual_value: input.actualValue,
      deviation_pct: deviationPct(input.expectedValue, input.actualValue),
      severity: input.severity ?? 'LOW',
      status: input.status ?? 'OPEN',
    }),
  });
  });}

/**
 * List anomaly detection records
 */
export async function listAnomalyDetections(
  metricName?: string,
  severity?: string,
  status?: string
) {
  return withTenantContext(anomalyDetectionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.anomalyDetection.findMany({
    where: {
      ...(metricName ? { metric_name: metricName } : {}),
      ...(severity ? { severity } : {}),
      ...(status ? { status } : {}),
    },
    orderBy: { deviation_pct: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get a specific anomaly detection record by ID
 */
export async function getAnomalyDetection(id: number) {
  return withTenantContext(anomalyDetectionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.anomalyDetection.findUnique({
    where: { id },
  });

  });
}

/**
 * Update an anomaly detection record (deviation_pct recomputed on write)
 */
export async function updateAnomalyDetection(
  id: number,
  input: {
    metricName?: string;
    expectedValue?: number;
    actualValue?: number;
    severity?: string;
    status?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('anomalyDetection.service'), async (dbtx) => {
  const prisma = dbtx;

  const current = await prisma.anomalyDetection.findUnique({ where: { id } });
  if (!current) return null;
  const expected = input.expectedValue ?? Number(current.expected_value);
  const actual = input.actualValue ?? Number(current.actual_value);

  return prisma.anomalyDetection.update({
    where: { id },
    data: {
      metric_name: input.metricName,
      expected_value: input.expectedValue,
      actual_value: input.actualValue,
      deviation_pct: deviationPct(expected, actual),
      severity: input.severity,
      status: input.status,
    },
  });
  });}

/**
 * Delete an anomaly detection record
 */
export async function deleteAnomalyDetection(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('anomalyDetection.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.anomalyDetection.delete({
    where: { id },
  });
  });}

/**
 * Get high-severity anomalies
 */
export async function getHighSeverityAnomalies() {
  return withTenantContext(anomalyDetectionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.anomalyDetection.findMany({
    where: {
      severity: { in: ['HIGH', 'CRITICAL'] },
      status: { in: ['OPEN', 'ACKNOWLEDGED'] },
    },
    orderBy: [{ severity: 'desc' }, { deviation_pct: 'desc' }],
    take: 50,
  });

  });
}

/**
 * Mark anomaly as resolved
 */
export async function resolveAnomaly(id: number, _resolutionNote?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('anomalyDetection.service'), async (dbtx) => {
  const prisma = dbtx;

  // no note/resolved_at columns on this model — status transition is the record
  return prisma.anomalyDetection.update({
    where: { id },
    data: { status: 'RESOLVED' },
  });
  });}

/**
 * Mark anomaly as false positive
 */
export async function markAsFalsePositive(id: number, _reason?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('anomalyDetection.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.anomalyDetection.update({
    where: { id },
    data: { status: 'FALSE_POSITIVE' },
  });
  });}

/**
 * Get anomaly statistics
 */
export async function getAnomalyStatistics() {return withTenantContext(anomalyDetectionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;

  const [total, bySeverity, byMetric, byStatus] = await Promise.all([
    prisma.anomalyDetection.count(),
    prisma.anomalyDetection.groupBy({
      by: ['severity'],
      _count: true,
    }),
    prisma.anomalyDetection.groupBy({
      by: ['metric_name'],
      _count: true,
    }),
    prisma.anomalyDetection.groupBy({
      by: ['status'],
      _count: true,
    }),
  ]);

  return {
    totalAnomalies: total,
    bySeverity,
    byMetric,
    byStatus,
  };

  });
}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function anomalyDetectionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'anomalyDetection.public',
    requestId: undefined,
  };
}
