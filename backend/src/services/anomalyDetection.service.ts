import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Anomaly Detection Module
// ============================================================

/**
 * Create a new anomaly detection record
 */
export async function createAnomalyDetection(input: {
  entityType: string; // user | transaction | order | product | system
  entityId: number;
  detectionType: string; // statistical | ml | rule_based | threshold
  anomalyScore: number; // 0-100
  featureValues?: Record<string, number>;
  expectedValues?: Record<string, number>;
  deviations?: Record<string, number>;
  confidence: number; // 0-100
  severity: string; // LOW | MEDIUM | HIGH | CRITICAL
  description?: string;
  status?: string; // DETECTED | INVESTIGATING | RESOLVED | FALSE_POSITIVE
}) {
  return prisma.anomalyDetection.create({
    data: withTenantId({
      entity_type: input.entityType,
      entity_id: input.entityId,
      detection_type: input.detectionType,
      anomaly_score: input.anomalyScore,
      feature_values: input.featureValues as unknown as Record<string, number>,
      expected_values: input.expectedValues as unknown as Record<string, number>,
      deviations: input.deviations as unknown as Record<string, number>,
      confidence: input.confidence,
      severity: input.severity,
      description: input.description,
      status: input.status ?? 'DETECTED',
    }),
  });
}

/**
 * List anomaly detection records
 */
export async function listAnomalyDetections(
  entityType?: string,
  entityId?: number,
  severity?: string,
  status?: string
) {
  return prisma.anomalyDetection.findMany({
    where: {
      ...(entityType ? { entity_type: entityType } : {}),
      ...(entityId ? { entity_id: entityId } : {}),
      ...(severity ? { severity } : {}),
      ...(status ? { status } : {}),
    },
    orderBy: { anomaly_score: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific anomaly detection record by ID
 */
export async function getAnomalyDetection(id: number) {
  return prisma.anomalyDetection.findUnique({
    where: { id },
  });
}

/**
 * Update an anomaly detection record
 */
export async function updateAnomalyDetection(
  id: number,
  input: {
    entityType?: string;
    entityId?: number;
    detectionType?: string;
    anomalyScore?: number;
    featureValues?: Record<string, number>;
    expectedValues?: Record<string, number>;
    deviations?: Record<string, number>;
    confidence?: number;
    severity?: string;
    description?: string;
    status?: string;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.entityType !== undefined) data.entity_type = input.entityType;
  if (input.entityId !== undefined) data.entity_id = input.entityId;
  if (input.detectionType !== undefined) data.detection_type = input.detectionType;
  if (input.anomalyScore !== undefined) data.anomaly_score = input.anomalyScore;
  if (input.featureValues !== undefined) data.feature_values = input.featureValues;
  if (input.expectedValues !== undefined) data.expected_values = input.expectedValues;
  if (input.deviations !== undefined) data.deviations = input.deviations;
  if (input.confidence !== undefined) data.confidence = input.confidence;
  if (input.severity !== undefined) data.severity = input.severity;
  if (input.description !== undefined) data.description = input.description;
  if (input.status !== undefined) data.status = input.status;

  return prisma.anomalyDetection.update({
    where: { id },
    data,
  });
}

/**
 * Delete an anomaly detection record
 */
export async function deleteAnomalyDetection(id: number) {
  return prisma.anomalyDetection.delete({
    where: { id },
  });
}

/**
 * Get high-severity anomalies
 */
export async function getHighSeverityAnomalies() {
  return prisma.anomalyDetection.findMany({
    where: {
      severity: { in: ['HIGH', 'CRITICAL'] },
      status: { in: ['DETECTED', 'INVESTIGATING'] },
    },
    orderBy: [{ severity: 'desc' }, { anomaly_score: 'desc' }],
    take: 50,
  });
}

/**
 * Mark anomaly as resolved
 */
export async function resolveAnomaly(id: number, resolutionNote?: string) {
  return prisma.anomalyDetection.update({
    where: { id },
    data: {
      status: 'RESOLVED',
      description: resolutionNote ? `${prisma.anomalyDetection.fields.description} - RESOLVED: ${resolutionNote}` : undefined,
      resolved_at: new Date(),
    },
  });
}

/**
 * Mark anomaly as false positive
 */
export async function markAsFalsePositive(id: number, reason?: string) {
  return prisma.anomalyDetection.update({
    where: { id },
    data: {
      status: 'FALSE_POSITIVE',
      description: reason ? `${prisma.anomalyDetection.fields.description} - FALSE_POSITIVE: ${reason}` : undefined,
      resolved_at: new Date(),
    },
  });
}

/**
 * Get anomaly statistics
 */
export async function getAnomalyStatistics() {
  const [total, bySeverity, byType, byStatus, byEntityType] = await Promise.all([
    prisma.anomalyDetection.count(),
    prisma.anomalyDetection.groupBy({
      by: ['severity'],
      _count: true,
    }),
    prisma.anomalyDetection.groupBy({
      by: ['detection_type'],
      _count: true,
    }),
    prisma.anomalyDetection.groupBy({
      by: ['status'],
      _count: true,
    }),
    prisma.anomalyDetection.groupBy({
      by: ['entity_type'],
      _count: true,
    }),
  ]);

  return {
    totalAnomalies: total,
    bySeverity,
    byType,
    byStatus,
    byEntityType,
  };
}
