import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AML Transaction Monitoring Module
// ============================================================

/**
 * Create a new AML transaction monitoring record
 */
export async function createAmlTransactionMonitoring(input: {
  transactionId: string;
  userId: number;
  amount: number;
  currency: string;
  riskScore: number;
  riskLevel: string; // LOW | MEDIUM | HIGH | CRITICAL
  monitoringType: string; // velocity | pattern | behavioral | compliance
  details?: Record<string, unknown>;
  status?: string; // PENDING | REVIEW | APPROVED | REJECTED | FLAGGED
}) {
  return prisma.amlTransactionMonitoring.create({
    data: withTenantId({
      transaction_id: input.transactionId,
      user_id: input.userId,
      amount: input.amount,
      currency: input.currency,
      risk_score: input.riskScore,
      risk_level: input.riskLevel,
      monitoring_type: input.monitoringType,
      details: input.details as unknown as Record<string, unknown>,
      status: input.status ?? 'PENDING',
    }),
  });
}

/**
 * List AML transaction monitoring records
 */
export async function listAmlTransactionMonitoring(
  userId?: number,
  riskLevel?: string,
  monitoringType?: string,
  status?: string
) {
  return prisma.amlTransactionMonitoring.findMany({
    where: {
      ...(userId ? { user_id: userId } : {}),
      ...(riskLevel ? { risk_level: riskLevel } : {}),
      ...(monitoringType ? { monitoring_type: monitoringType } : {}),
      ...(status ? { status } : {}),
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific AML transaction monitoring record by ID
 */
export async function getAmlTransactionMonitoring(id: number) {
  return prisma.amlTransactionMonitoring.findUnique({
    where: { id },
  });
}

/**
 * Update an AML transaction monitoring record
 */
export async function updateAmlTransactionMonitoring(
  id: number,
  input: {
    transactionId?: string;
    userId?: number;
    amount?: number;
    currency?: string;
    riskScore?: number;
    riskLevel?: string;
    monitoringType?: string;
    details?: Record<string, unknown>;
    status?: string;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.transactionId !== undefined) data.transaction_id = input.transactionId;
  if (input.userId !== undefined) data.user_id = input.userId;
  if (input.amount !== undefined) data.amount = input.amount;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.riskScore !== undefined) data.risk_score = input.riskScore;
  if (input.riskLevel !== undefined) data.risk_level = input.riskLevel;
  if (input.monitoringType !== undefined) data.monitoring_type = input.monitoringType;
  if (input.details !== undefined) data.details = input.details;
  if (input.status !== undefined) data.status = input.status;

  return prisma.amlTransactionMonitoring.update({
    where: { id },
    data,
  });
}

/**
 * Delete an AML transaction monitoring record
 */
export async function deleteAmlTransactionMonitoring(id: number) {
  return prisma.amlTransactionMonitoring.delete({
    where: { id },
  });
}

/**
 * Get high-risk AML transactions
 */
export async function getHighRiskAmlTransactions(threshold: number = 70) {
  return prisma.amlTransactionMonitoring.findMany({
    where: {
      risk_score: { gte: threshold },
      status: { in: ['PENDING', 'REVIEW', 'FLAGGED'] },
    },
    orderBy: [{ risk_score: 'desc' }, { created_at: 'desc' }],
    take: 50,
  });
}

/**
 * Get AML statistics
 */
export async function getAmlStatistics() {
  const [total, byRiskLevel, byType, byStatus] = await Promise.all([
    prisma.amlTransactionMonitoring.count(),
    prisma.amlTransactionMonitoring.groupBy({
      by: ['risk_level'],
      _count: true,
    }),
    prisma.amlTransactionMonitoring.groupBy({
      by: ['monitoring_type'],
      _count: true,
    }),
    prisma.amlTransactionMonitoring.groupBy({
      by: ['status'],
      _count: true,
    }),
  ]);

  return {
    totalTransactions: total,
    byRiskLevel,
    byType,
    byStatus,
  };
}
