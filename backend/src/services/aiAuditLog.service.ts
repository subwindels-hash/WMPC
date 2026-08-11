import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AI Audit Log Module
// ============================================================

/**
 * Create a new AI audit log entry
 */
export async function createAiAuditLog(input: {
  agentId?: number;
  action: string;
  details?: Record<string, unknown>;
  riskScore?: number;
  confidence?: number;
}) {
  return prisma.aiAuditLog.create({
    data: withTenantId({
      agent_id: input.agentId,
      action: input.action,
      details: input.details as unknown as Record<string, unknown>,
      risk_score: input.riskScore,
      confidence: input.confidence,
    }),
  });
}

/**
 * List AI audit log entries
 */
export async function listAiAuditLogs(agentId?: number, action?: string, limit?: number) {
  return prisma.aiAuditLog.findMany({
    where: {
      ...(agentId ? { agent_id: agentId } : {}),
      ...(action ? { action } : {}),
    },
    orderBy: { created_at: 'desc' },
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
      created_at: {
        gte: startDate,
        lte: endDate,
      },
    },
    orderBy: { created_at: 'desc' },
    take: 100,
  });
}

/**
 * Get high-risk AI audit logs
 */
export async function getHighRiskAiAuditLogs(threshold: number = 70) {
  return prisma.aiAuditLog.findMany({
    where: {
      risk_score: { gte: threshold },
    },
    orderBy: [{ risk_score: 'desc' }, { created_at: 'desc' }],
    take: 50,
  });
}
