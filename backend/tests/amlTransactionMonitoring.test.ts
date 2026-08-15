import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAmlTransactionMonitoring,
  listAmlTransactionMonitoring,
  getAmlTransactionMonitoring,
  updateAmlTransactionMonitoring,
  deleteAmlTransactionMonitoring,
  getHighRiskAmlTransactions,
  getAmlStatistics,
} from '../src/services/amlTransactionMonitoring.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function amlData(overrides: Partial<Parameters<typeof createAmlTransactionMonitoring>[0]> = {}) {
  return {
    transactionId: `TXN-${Date.now()}`,
    userId: 1,
    amount: 1000.0,
    currency: 'NGN',
    riskScore: 45,
    riskLevel: 'MEDIUM',
    monitoringType: 'velocity',
    details: { pattern: 'multiple_transactions' },
    status: 'PENDING',
    ...overrides,
  };
}

describeDb('AML Transaction Monitoring Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.amlTransactionMonitoring.deleteMany({
      where: { transaction_id: { contains: 'TXN-' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.amlTransactionMonitoring.deleteMany({
      where: { transaction_id: { contains: 'TXN-' } },
    });
  });

  describeDb('createAmlTransactionMonitoring', () => {
    it('creates an AML monitoring record with required fields', async () => {
      const data = amlData({ details: undefined, status: undefined });
      const result = await createAmlTransactionMonitoring(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.transaction_id).toBe(data.transactionId);
      expect(result.user_id).toBe(data.userId);
      expect(result.amount).toBe(data.amount);
      expect(result.currency).toBe(data.currency);
      expect(result.risk_score).toBe(data.riskScore);
      expect(result.risk_level).toBe(data.riskLevel);
      expect(result.monitoring_type).toBe(data.monitoringType);
    });

    it('creates an AML monitoring record with all fields', async () => {
      const data = amlData();
      const result = await createAmlTransactionMonitoring(data);

      expect(result).toBeDefined();
      expect(result.details).toEqual(data.details);
      expect(result.status).toBe(data.status);
    });

    it('creates a high-risk AML monitoring record', async () => {
      const data = amlData({ riskScore: 85, riskLevel: 'HIGH' });
      const result = await createAmlTransactionMonitoring(data);

      expect(result.risk_score).toBe(85);
      expect(result.risk_level).toBe('HIGH');
    });
  });

  describeDb('listAmlTransactionMonitoring', () => {
    it('returns an array of AML monitoring records', async () => {
      const results = await listAmlTransactionMonitoring();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by user ID', async () => {
      const data = amlData({ userId: 999 });
      await createAmlTransactionMonitoring(data);

      const records = await listAmlTransactionMonitoring(999);
      expect(records.every(r => r.user_id === 999)).toBe(true);
    });

    it('filters by risk level', async () => {
      const data = amlData({ riskLevel: 'HIGH' });
      await createAmlTransactionMonitoring(data);

      const highRisk = await listAmlTransactionMonitoring(undefined, 'HIGH');
      expect(highRisk.every(r => r.risk_level === 'HIGH')).toBe(true);
    });

    it('filters by monitoring type', async () => {
      const data = amlData({ monitoringType: 'pattern' });
      await createAmlTransactionMonitoring(data);

      const patternRecords = await listAmlTransactionMonitoring(undefined, undefined, 'pattern');
      expect(patternRecords.every(r => r.monitoring_type === 'pattern')).toBe(true);
    });

    it('filters by status', async () => {
      const data = amlData({ status: 'REVIEW' });
      await createAmlTransactionMonitoring(data);

      const reviewRecords = await listAmlTransactionMonitoring(undefined, undefined, undefined, 'REVIEW');
      expect(reviewRecords.every(r => r.status === 'REVIEW')).toBe(true);
    });
  });

  describeDb('getAmlTransactionMonitoring', () => {
    it('retrieves a specific AML monitoring record by ID', async () => {
      const data = amlData();
      const created = await createAmlTransactionMonitoring(data);

      const result = await getAmlTransactionMonitoring(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.transaction_id).toBe(data.transactionId);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAmlTransactionMonitoring(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAmlTransactionMonitoring', () => {
    it('updates an AML monitoring record', async () => {
      const data = amlData();
      const created = await createAmlTransactionMonitoring(data);

      const result = await updateAmlTransactionMonitoring(created.id, {
        riskScore: 75,
        riskLevel: 'HIGH',
        status: 'REVIEW',
      });

      expect(result).toBeDefined();
      expect(result.risk_score).toBe(75);
      expect(result.risk_level).toBe('HIGH');
      expect(result.status).toBe('REVIEW');
    });

    it('partially updates an AML monitoring record', async () => {
      const data = amlData();
      const created = await createAmlTransactionMonitoring(data);

      const result = await updateAmlTransactionMonitoring(created.id, {
        status: 'APPROVED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('APPROVED');
      expect(result.risk_score).toBe(data.riskScore); // Unchanged
    });
  });

  describeDb('deleteAmlTransactionMonitoring', () => {
    it('deletes an AML monitoring record', async () => {
      const data = amlData();
      const created = await createAmlTransactionMonitoring(data);

      const result = await deleteAmlTransactionMonitoring(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAmlTransactionMonitoring(created.id);
      expect(deleted).toBeNull();
    });
  });

  describeDb('getHighRiskAmlTransactions', () => {
    it('returns high-risk AML transactions', async () => {
      const data = amlData({ riskScore: 85, status: 'PENDING' });
      await createAmlTransactionMonitoring(data);

      const highRisk = await getHighRiskAmlTransactions(80);

      expect(Array.isArray(highRisk)).toBe(true);
      expect(highRisk.every(r => r.risk_score >= 80)).toBe(true);
    });

    it('uses default threshold of 70', async () => {
      const data = amlData({ riskScore: 75 });
      await createAmlTransactionMonitoring(data);

      const highRisk = await getHighRiskAmlTransactions();

      expect(highRisk.every(r => r.risk_score >= 70)).toBe(true);
    });

    it('excludes approved transactions', async () => {
      const data = amlData({ riskScore: 90, status: 'APPROVED' });
      await createAmlTransactionMonitoring(data);

      const highRisk = await getHighRiskAmlTransactions(80);

      expect(highRisk.every(r => r.status !== 'APPROVED')).toBe(true);
    });
  });

  describeDb('getAmlStatistics', () => {
    it('returns AML statistics', async () => {
      const data1 = amlData({ riskLevel: 'LOW' });
      await createAmlTransactionMonitoring(data1);
      const data2 = amlData({ riskLevel: 'HIGH' });
      await createAmlTransactionMonitoring(data2);

      const stats = await getAmlStatistics();

      expect(stats).toBeDefined();
      expect(stats.totalTransactions).toBeGreaterThan(0);
      expect(stats.byRiskLevel).toBeInstanceOf(Array);
      expect(stats.byType).toBeInstanceOf(Array);
      expect(stats.byStatus).toBeInstanceOf(Array);
    });
  });
});
