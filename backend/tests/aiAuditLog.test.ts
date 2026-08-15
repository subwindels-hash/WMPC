import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import {
  createAiAuditLog,
  listAiAuditLogs,
  getAiAuditLog,
  deleteAiAuditLog,
  getAiAuditLogsByDate,
  getHighRiskAiAuditLogs,
} from '../src/services/aiAuditLog.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function auditLogData(overrides: Partial<Parameters<typeof createAiAuditLog>[0]> = {}) {
  return {
    modelId: 1,
    action: 'model_decision',
    details: { model: 'test-model', decision: 'approved' },
    riskScore: 10,
    confidence: 95,
    ...overrides,
  };
}

describeDb('AI Audit Log Service', () => {
  beforeAllDb(async () => {
    await prisma.aiAuditLog.deleteMany({});
    // Clean up any existing test data
    await prisma.aiAuditLog.deleteMany({
      where: { action: { contains: 'model_decision' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.aiAuditLog.deleteMany({
      where: { action: { contains: 'model_decision' } },
    });
  });

  describeDb('createAiAuditLog', () => {
    itDb('creates an AI audit log with required fields', async () => {
      const data = auditLogData({ riskScore: undefined, confidence: undefined });
      const result = await createAiAuditLog(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.action).toBe(data.action);
    });

    itDb('creates an AI audit log with all fields', async () => {
      const data = auditLogData();
      const result = await createAiAuditLog(data);

      expect(result).toBeDefined();
      // riskScore/confidence are packed into the metadata JSON column (schema has no scalar columns for them)
      expect(result.model_id).toBe(data.modelId);
      expect((result.metadata as Record<string, unknown>).risk_score).toBe(data.riskScore);
      expect((result.metadata as Record<string, unknown>).confidence).toBe(data.confidence);
    });
  });

  describeDb('listAiAuditLogs', () => {
    itDb('returns an array of AI audit logs', async () => {
      const results = await listAiAuditLogs();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by model ID', async () => {
      const data = auditLogData({ modelId: 999 });
      await createAiAuditLog(data);

      const logs = await listAiAuditLogs(999);
      expect(logs.every(l => l.model_id === 999)).toBe(true);
    });

    itDb('filters by action', async () => {
      const data = auditLogData({ action: 'custom_action' });
      await createAiAuditLog(data);

      const logs = await listAiAuditLogs(undefined, 'custom_action');
      expect(logs.every(l => l.action === 'custom_action')).toBe(true);
    });

    itDb('respects limit', async () => {
      const logs = await listAiAuditLogs(undefined, undefined, 5);
      expect(logs.length).toBeLessThanOrEqual(5);
    });
  });

  describeDb('getAiAuditLog', () => {
    itDb('retrieves a specific AI audit log by ID', async () => {
      const data = auditLogData();
      const created = await createAiAuditLog(data);

      const result = await getAiAuditLog(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.action).toBe(data.action);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAiAuditLog(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('deleteAiAuditLog', () => {
    itDb('deletes an AI audit log', async () => {
      const data = auditLogData();
      const created = await createAiAuditLog(data);

      const result = await deleteAiAuditLog(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAiAuditLog(created.id);
      expect(deleted).toBeNull();
    });
  });

  describeDb('getAiAuditLogsByDate', () => {
    itDb('returns logs within date range', async () => {
      const data = auditLogData();
      await createAiAuditLog(data);

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 1);
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + 1);

      const results = await getAiAuditLogsByDate(startDate, endDate);

      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeGreaterThan(0);
    });

    itDb('returns empty array for future dates', async () => {
      const futureStart = new Date();
      futureStart.setFullYear(futureStart.getFullYear() + 1);
      const futureEnd = new Date(futureStart);
      futureEnd.setDate(futureEnd.getDate() + 1);

      const results = await getAiAuditLogsByDate(futureStart, futureEnd);
      expect(results).toEqual([]);
    });
  });

  describeDb('getHighRiskAiAuditLogs', () => {
    itDb('returns logs with risk score above threshold', async () => {
      const data = auditLogData({ riskScore: 85 });
      await createAiAuditLog(data);

      const results = await getHighRiskAiAuditLogs(80);

      expect(Array.isArray(results)).toBe(true);
      expect(results.every(r => ((r.metadata as Record<string, unknown>).risk_score as number) >= 80)).toBe(true);
    });

    itDb('uses default threshold of 70', async () => {
      const data = auditLogData({ riskScore: 75 });
      await createAiAuditLog(data);

      const results = await getHighRiskAiAuditLogs();

      expect(results.every(r => ((r.metadata as Record<string, unknown>).risk_score as number) >= 70)).toBe(true);
    });

    itDb('returns empty array when no high-risk logs', async () => {
      const results = await getHighRiskAiAuditLogs(100);
      expect(results).toEqual([]);
    });
  });
});
