import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq } from './dbGate.js';
import {
  createAmlTransactionMonitoring,
  listAmlTransactionMonitoring,
  getAmlTransactionMonitoring,
  updateAmlTransactionMonitoring,
  deleteAmlTransactionMonitoring,
  getHighRiskAmlTransactions,
  getAmlStatistics,
} from '../src/services/amlTransactionMonitoring.service.js';

const prisma = tenantPrisma();

// transaction_id is an Int reference; amount is Decimal(12,2); risk_score Int.
function amlData(overrides: Partial<Parameters<typeof createAmlTransactionMonitoring>[0]> = {}) {
  return {
    transactionId: 100000 + (Number(uniq().replace(/\D/g, '').slice(-5)) % 900000),
    userId: 1,
    amount: 250000.5,
    currency: 'NGN',
    riskScore: 45,
    status: 'PENDING',
    ...overrides,
  };
}

describeDb('AML Transaction Monitoring Service', () => {
  beforeAllDb(async () => {
    await prisma.amlTransactionMonitoring.deleteMany({});
  });

  afterAllDb(async () => {
    await prisma.amlTransactionMonitoring.deleteMany({});
  });

  describeDb('createAmlTransactionMonitoring', () => {
    itDb('creates a monitoring record with required fields', async () => {
      const data = amlData({ transactionId: undefined, status: undefined });
      const result = await createAmlTransactionMonitoring(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.user_id).toBe(data.userId);
      expect(Number(result.amount)).toBe(data.amount);
      expect(result.risk_score).toBe(data.riskScore);
      expect(result.status).toBe('PENDING');
    });

    itDb('creates a record with all fields', async () => {
      const data = amlData({ status: 'REVIEW' });
      const result = await createAmlTransactionMonitoring(data);

      expect(result).toBeDefined();
      expect(result.transaction_id).toBe(data.transactionId);
      expect(result.status).toBe('REVIEW');
    });

    itDb('creates a high-risk record', async () => {
      const data = amlData({ riskScore: 92, status: 'FLAGGED' });
      const result = await createAmlTransactionMonitoring(data);

      expect(result).toBeDefined();
      expect(result.risk_score).toBe(92);
    });
  });

  describeDb('listAmlTransactionMonitoring', () => {
    itDb('returns an array of records', async () => {
      const results = await listAmlTransactionMonitoring();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by user ID', async () => {
      const userId = 777;
      const data = amlData({ userId });
      await createAmlTransactionMonitoring(data);

      const results = await listAmlTransactionMonitoring(userId);
      expect(results.every((r) => r.user_id === userId)).toBe(true);
    });

    itDb('filters by status', async () => {
      const data = amlData({ status: 'REJECTED' });
      await createAmlTransactionMonitoring(data);

      const results = await listAmlTransactionMonitoring(undefined, 'REJECTED');
      expect(results.every((r) => r.status === 'REJECTED')).toBe(true);
    });
  });

  describeDb('getAmlTransactionMonitoring', () => {
    itDb('retrieves a specific record by ID', async () => {
      const data = amlData();
      const created = await createAmlTransactionMonitoring(data);

      const result = await getAmlTransactionMonitoring(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.status).toBe(data.status);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAmlTransactionMonitoring(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAmlTransactionMonitoring', () => {
    itDb('updates a record', async () => {
      const data = amlData();
      const created = await createAmlTransactionMonitoring(data);

      const result = await updateAmlTransactionMonitoring(created.id, {
        status: 'APPROVED',
        riskScore: 10,
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('APPROVED');
      expect(result.risk_score).toBe(10);
    });

    itDb('partially updates a record', async () => {
      const data = amlData();
      const created = await createAmlTransactionMonitoring(data);

      const result = await updateAmlTransactionMonitoring(created.id, {
        amount: 999.99,
      });

      expect(result).toBeDefined();
      expect(Number(result.amount)).toBe(999.99);
      expect(result.status).toBe(data.status); // Unchanged
    });
  });

  describeDb('deleteAmlTransactionMonitoring', () => {
    itDb('deletes a record', async () => {
      const data = amlData();
      const created = await createAmlTransactionMonitoring(data);

      await deleteAmlTransactionMonitoring(created.id);

      const result = await getAmlTransactionMonitoring(created.id);
      expect(result).toBeNull();
    });
  });

  describeDb('getHighRiskAmlTransactions', () => {
    itDb('returns records above the threshold', async () => {
      await createAmlTransactionMonitoring(amlData({ riskScore: 88, status: 'REVIEW' }));

      const results = await getHighRiskAmlTransactions(80);
      expect(results.every((r) => r.risk_score >= 80)).toBe(true);
    });

    itDb('uses the default threshold of 70', async () => {
      await createAmlTransactionMonitoring(amlData({ riskScore: 75, status: 'PENDING' }));

      const results = await getHighRiskAmlTransactions();
      expect(results.every((r) => r.risk_score >= 70)).toBe(true);
    });

    itDb('excludes approved transactions', async () => {
      await createAmlTransactionMonitoring(amlData({ riskScore: 99, status: 'APPROVED' }));

      const results = await getHighRiskAmlTransactions(0);
      expect(results.every((r) => r.status !== 'APPROVED')).toBe(true);
    });
  });

  describeDb('getAmlStatistics', () => {
    itDb('returns AML statistics', async () => {
      await createAmlTransactionMonitoring(amlData({ status: 'PENDING' }));

      const stats = await getAmlStatistics();

      expect(stats).toBeDefined();
      expect(stats.totalRecords).toBeGreaterThan(0);
      expect(Array.isArray(stats.byStatus)).toBe(true);
      expect(typeof Number(stats.averageRiskScore)).toBe('number');
    });
  });
});
