import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAiAuditLog,
  listAiAuditLogs,
  getAiAuditLog,
  deleteAiAuditLog,
  getAiAuditLogsByDate,
  getHighRiskAiAuditLogs,
} from '../src/services/aiAuditLog.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function auditLogData(overrides: Partial<Parameters<typeof createAiAuditLog>[0]> = {}) {
  return {
    agentId: 1,
    action: 'model_decision',
    details: { model: 'test-model', decision: 'approved' },
    riskScore: 10,
    confidence: 95,
    ...overrides,
  };
}

describeDb('AI Audit Log Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.aiAuditLog.deleteMany({
      where: { action: { contains: 'model_decision' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.aiAuditLog.deleteMany({
      where: { action: { contains: 'model_decision' } },
    });
  });

  describeDb('createAiAuditLog', () => {
    it('creates an AI audit log with required fields', async () => {
      const data = auditLogData({ agentId: undefined, riskScore: undefined, confidence: undefined });
      const result = await createAiAuditLog(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.action).toBe(data.action);
    });

    it('creates an AI audit log with all fields', async () => {
      const data = auditLogData();
      const result = await createAiAuditLog(data);

      expect(result).toBeDefined();
      expect(result.agent_id).toBe(data.agentId);
      expect(result.risk_score).toBe(data.riskScore);
      expect(result.confidence).toBe(data.confidence);
    });
  });

  describeDb('listAiAuditLogs', () => {
    it('returns an array of AI audit logs', async () => {
      const results = await listAiAuditLogs();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by agent ID', async () => {
      const data = auditLogData({ agentId: 999 });
      await createAiAuditLog(data);

      const logs = await listAiAuditLogs(999);
      expect(logs.every(l => l.agent_id === 999)).toBe(true);
    });

    it('filters by action', async () => {
      const data = auditLogData({ action: 'custom_action' });
      await createAiAuditLog(data);

      const logs = await listAiAuditLogs(undefined, 'custom_action');
      expect(logs.every(l => l.action === 'custom_action')).toBe(true);
    });

    it('respects limit', async () => {
      const logs = await listAiAuditLogs(undefined, undefined, 5);
      expect(logs.length).toBeLessThanOrEqual(5);
    });
  });

  describeDb('getAiAuditLog', () => {
    it('retrieves a specific AI audit log by ID', async () => {
      const data = auditLogData();
      const created = await createAiAuditLog(data);

      const result = await getAiAuditLog(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.action).toBe(data.action);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAiAuditLog(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('deleteAiAuditLog', () => {
    it('deletes an AI audit log', async () => {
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
    it('returns logs within date range', async () => {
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

    it('returns empty array for future dates', async () => {
      const futureStart = new Date();
      futureStart.setFullYear(futureStart.getFullYear() + 1);
      const futureEnd = new Date(futureStart);
      futureEnd.setDate(futureEnd.getDate() + 1);

      const results = await getAiAuditLogsByDate(futureStart, futureEnd);
      expect(results).toEqual([]);
    });
  });

  describeDb('getHighRiskAiAuditLogs', () => {
    it('returns logs with risk score above threshold', async () => {
      const data = auditLogData({ riskScore: 85 });
      await createAiAuditLog(data);

      const results = await getHighRiskAiAuditLogs(80);

      expect(Array.isArray(results)).toBe(true);
      expect(results.every(r => r.risk_score >= 80)).toBe(true);
    });

    it('uses default threshold of 70', async () => {
      const data = auditLogData({ riskScore: 75 });
      await createAiAuditLog(data);

      const results = await getHighRiskAiAuditLogs();

      expect(results.every(r => r.risk_score >= 70)).toBe(true);
    });

    it('returns empty array when no high-risk logs', async () => {
      const results = await getHighRiskAiAuditLogs(100);
      expect(results).toEqual([]);
    });
  });
});
