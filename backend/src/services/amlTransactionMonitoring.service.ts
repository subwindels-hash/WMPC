import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AML Transaction Monitoring Module
// Realigned 2026-08-12 to the authoritative schema model
// (user_id/transaction_id/amount/currency/risk_score/status/detected_at)
// — no risk_level/monitoring_type/details/created_at columns exist in
// the frozen baseline.
// ============================================================

/**
 * Create a new AML transaction monitoring record
 */
export async function createAmlTransactionMonitoring(input: {
  transactionId?: number;
  userId: number;
  amount: number;
  currency: string;
  riskScore: number;
  status?: string; // PENDING | REVIEW | APPROVED | REJECTED | FLAGGED
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('amlTransactionMonitoring.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.amlTransactionMonitoring.create({
    data: withTenantId({
      transaction_id: input.transactionId,
      user_id: input.userId,
      amount: input.amount,
      currency: input.currency,
      risk_score: input.riskScore,
      status: input.status ?? 'PENDING',
    }),
  });
  });}

/**
 * List AML transaction monitoring records
 */
export async function listAmlTransactionMonitoring(
  userId?: number,
  status?: string
) {
  return prisma.amlTransactionMonitoring.findMany({
    where: {
      ...(userId ? { user_id: userId } : {}),
      ...(status ? { status } : {}),
    },
    orderBy: { detected_at: 'desc' },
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
    transactionId?: number;
    userId?: number;
    amount?: number;
    currency?: string;
    riskScore?: number;
    status?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('amlTransactionMonitoring.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.transactionId !== undefined) data.transaction_id = input.transactionId;
  if (input.userId !== undefined) data.user_id = input.userId;
  if (input.amount !== undefined) data.amount = input.amount;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.riskScore !== undefined) data.risk_score = input.riskScore;
  if (input.status !== undefined) data.status = input.status;

  return prisma.amlTransactionMonitoring.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an AML transaction monitoring record
 */
export async function deleteAmlTransactionMonitoring(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('amlTransactionMonitoring.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.amlTransactionMonitoring.delete({
    where: { id },
  });
  });}

/**
 * Get high-risk AML transactions
 */
export async function getHighRiskAmlTransactions(threshold: number = 70) {
  return prisma.amlTransactionMonitoring.findMany({
    where: {
      risk_score: { gte: threshold },
      status: { in: ['PENDING', 'REVIEW', 'FLAGGED'] },
    },
    orderBy: [{ risk_score: 'desc' }, { detected_at: 'desc' }],
    take: 50,
  });
}

/**
 * Get AML statistics
 */
export async function getAmlStatistics() {
  const [total, byStatus, riskAvg] = await Promise.all([
    prisma.amlTransactionMonitoring.count(),
    prisma.amlTransactionMonitoring.groupBy({
      by: ['status'],
      _count: true,
    }),
    prisma.amlTransactionMonitoring.aggregate({
      _avg: { risk_score: true },
    }),
  ]);

  return {
    totalRecords: total,
    byStatus,
    averageRiskScore: riskAvg._avg.risk_score ?? 0,
  };
}
