import { PrismaClient, Prisma } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AI Audit Log Module
// Realigned 2026-08-12 to the authoritative schema model, which is
// MODEL-centric (model_id/action/actor/metadata/timestamp). Optional
// risk signals are packed into the metadata JSON column so no audit
// data is lost; high-risk queries filter on the metadata path.
// ============================================================

/**
 * Create a new AI audit log entry
 */
export async function createAiAuditLog(input: {
  modelId: number;
  action: string;
  actor?: string;
  details?: Record<string, unknown>;
  riskScore?: number;
  confidence?: number;
}) {
  const metadata: Record<string, unknown> = {
    ...(input.details ?? {}),
    ...(input.riskScore !== undefined ? { risk_score: input.riskScore } : {}),
    ...(input.confidence !== undefined ? { confidence: input.confidence } : {}),
  };
  return prisma.aiAuditLog.create({
    data: withTenantId({
      model_id: input.modelId,
      action: input.action,
      actor: input.actor,
      metadata: metadata as Prisma.InputJsonValue,
    }),
  });
}

/**
 * List AI audit log entries
 */
export async function listAiAuditLogs(modelId?: number, action?: string, limit?: number) {
  return prisma.aiAuditLog.findMany({
    where: {
      ...(modelId ? { model_id: modelId } : {}),
      ...(action ? { action } : {}),
    },
    orderBy: { timestamp: 'desc' },
    take: limit ?? 50,
  });
}

/**
 * Get a specific AI audit log entry by ID
 */
export async function getAiAuditLog(id: number) {
  return prisma.aiAuditLog.findUnique({
    where: { id },
  });
}

/**
 * Delete an AI audit log entry
 */
export async function deleteAiAuditLog(id: number) {
  return prisma.aiAuditLog.delete({
    where: { id },
  });
}

/**
 * Get AI audit logs by date range
 */
export async function getAiAuditLogsByDate(startDate: Date, endDate: Date) {
  return prisma.aiAuditLog.findMany({
    where: {
      timestamp: {
        gte: startDate,
        lte: endDate,
      },
    },
    orderBy: { timestamp: 'desc' },
    take: 100,
  });
}

/**
 * Get high-risk AI audit logs (risk_score packed into metadata at write time)
 */
export async function getHighRiskAiAuditLogs(threshold: number = 70) {
  return prisma.aiAuditLog.findMany({
    where: {
      metadata: { path: ['risk_score'], gte: threshold },
    },
    orderBy: { timestamp: 'desc' },
    take: 50,
  });
}
