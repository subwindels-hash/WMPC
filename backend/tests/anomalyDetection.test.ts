import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAnomalyDetection,
  listAnomalyDetections,
  getAnomalyDetection,
  updateAnomalyDetection,
  deleteAnomalyDetection,
  getHighSeverityAnomalies,
  resolveAnomaly,
  markAsFalsePositive,
  getAnomalyStatistics,
} from '../src/services/anomalyDetection.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function anomalyData(overrides: Partial<Parameters<typeof createAnomalyDetection>[0]> = {}) {
  return {
    entityType: 'user',
    entityId: 1,
    detectionType: 'statistical',
    anomalyScore: 85,
    featureValues: { login_frequency: 10, transaction_amount: 5000 },
    expectedValues: { login_frequency: 2, transaction_amount: 1000 },
    deviations: { login_frequency: 8, transaction_amount: 4000 },
    confidence: 95,
    severity: 'HIGH',
    description: 'Unusual login and transaction pattern detected',
    status: 'DETECTED',
    ...overrides,
  };
}

describeDb('Anomaly Detection Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.anomalyDetection.deleteMany({
      where: { entity_type: 'user' },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.anomalyDetection.deleteMany({
      where: { entity_type: 'user' },
    });
  });

  describeDb('createAnomalyDetection', () => {
    it('creates an anomaly detection record with required fields', async () => {
      const data = anomalyData({
        featureValues: undefined,
        expectedValues: undefined,
        deviations: undefined,
        description: undefined,
        status: undefined,
      });
      const result = await createAnomalyDetection(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.entity_type).toBe(data.entityType);
      expect(result.entity_id).toBe(data.entityId);
      expect(result.detection_type).toBe(data.detectionType);
      expect(result.anomaly_score).toBe(data.anomalyScore);
      expect(result.confidence).toBe(data.confidence);
      expect(result.severity).toBe(data.severity);
    });

    it('creates an anomaly detection record with all fields', async () => {
      const data = anomalyData();
      const result = await createAnomalyDetection(data);

      expect(result).toBeDefined();
      expect(result.feature_values).toEqual(data.featureValues);
      expect(result.expected_values).toEqual(data.expectedValues);
      expect(result.deviations).toEqual(data.deviations);
      expect(result.description).toBe(data.description);
      expect(result.status).toBe(data.status);
    });

    it('creates a critical severity anomaly', async () => {
      const data = anomalyData({ severity: 'CRITICAL', anomalyScore: 98 });
      const result = await createAnomalyDetection(data);

      expect(result.severity).toBe('CRITICAL');
      expect(result.anomaly_score).toBe(98);
    });
  });

  describeDb('listAnomalyDetections', () => {
    it('returns an array of anomaly detections', async () => {
      const results = await listAnomalyDetections();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by entity type', async () => {
      const data = anomalyData({ entityType: 'transaction' });
      await createAnomalyDetection(data);

      const transactions = await listAnomalyDetections('transaction');
      expect(transactions.every(t => t.entity_type === 'transaction')).toBe(true);
    });

    it('filters by entity ID', async () => {
      const data = anomalyData({ entityId: 999 });
      await createAnomalyDetection(data);

      const records = await listAnomalyDetections(undefined, 999);
      expect(records.every(r => r.entity_id === 999)).toBe(true);
    });

    it('filters by severity', async () => {
      const data = anomalyData({ severity: 'CRITICAL' });
      await createAnomalyDetection(data);

      const critical = await listAnomalyDetections(undefined, undefined, 'CRITICAL');
      expect(critical.every(c => c.severity === 'CRITICAL')).toBe(true);
    });

    it('filters by status', async () => {
      const data = anomalyData({ status: 'INVESTIGATING' });
      await createAnomalyDetection(data);

      const investigating = await listAnomalyDetections(undefined, undefined, undefined, 'INVESTIGATING');
      expect(investigating.every(i => i.status === 'INVESTIGATING')).toBe(true);
    });
  });

  describeDb('getAnomalyDetection', () => {
    it('retrieves a specific anomaly detection by ID', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await getAnomalyDetection(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.entity_type).toBe(data.entityType);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAnomalyDetection(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAnomalyDetection', () => {
    it('updates an anomaly detection', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await updateAnomalyDetection(created.id, {
        anomalyScore: 90,
        severity: 'CRITICAL',
        status: 'INVESTIGATING',
      });

      expect(result).toBeDefined();
      expect(result.anomaly_score).toBe(90);
      expect(result.severity).toBe('CRITICAL');
      expect(result.status).toBe('INVESTIGATING');
    });

    it('partially updates an anomaly detection', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await updateAnomalyDetection(created.id, {
        status: 'RESOLVED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('RESOLVED');
      expect(result.anomaly_score).toBe(data.anomalyScore); // Unchanged
    });
  });

  describeDb('deleteAnomalyDetection', () => {
    it('deletes an anomaly detection', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await deleteAnomalyDetection(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAnomalyDetection(created.id);
      expect(deleted).toBeNull();
    });
  });

  describeDb('getHighSeverityAnomalies', () => {
    it('returns high and critical severity anomalies', async () => {
      const data1 = anomalyData({ severity: 'HIGH', status: 'DETECTED' });
      await createAnomalyDetection(data1);
      const data2 = anomalyData({ severity: 'CRITICAL', status: 'INVESTIGATING' });
      await createAnomalyDetection(data2);

      const highSeverity = await getHighSeverityAnomalies();

      expect(Array.isArray(highSeverity)).toBe(true);
      expect(highSeverity.every(h => ['HIGH', 'CRITICAL'].includes(h.severity))).toBe(true);
    });

    it('excludes resolved anomalies', async () => {
      const data = anomalyData({ severity: 'HIGH', status: 'RESOLVED' });
      await createAnomalyDetection(data);

      const highSeverity = await getHighSeverityAnomalies();

      expect(highSeverity.every(h => h.status !== 'RESOLVED')).toBe(true);
    });
  });

  describeDb('resolveAnomaly', () => {
    it('marks an anomaly as resolved', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await resolveAnomaly(created.id, 'Issue fixed');

      expect(result.status).toBe('RESOLVED');
      expect(result.resolved_at).toBeDefined();
    });

    it('marks an anomaly as resolved without note', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await resolveAnomaly(created.id);

      expect(result.status).toBe('RESOLVED');
    });
  });

  describeDb('markAsFalsePositive', () => {
    it('marks an anomaly as false positive', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await markAsFalsePositive(created.id, 'Normal behavior');

      expect(result.status).toBe('FALSE_POSITIVE');
      expect(result.resolved_at).toBeDefined();
    });

    it('marks an anomaly as false positive without reason', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await markAsFalsePositive(created.id);

      expect(result.status).toBe('FALSE_POSITIVE');
    });
  });

  describeDb('getAnomalyStatistics', () => {
    it('returns anomaly statistics', async () => {
      const data1 = anomalyData({ severity: 'LOW' });
      await createAnomalyDetection(data1);
      const data2 = anomalyData({ severity: 'HIGH' });
      await createAnomalyDetection(data2);

      const stats = await getAnomalyStatistics();

      expect(stats).toBeDefined();
      expect(stats.totalAnomalies).toBeGreaterThan(0);
      expect(stats.bySeverity).toBeInstanceOf(Array);
      expect(stats.byType).toBeInstanceOf(Array);
      expect(stats.byStatus).toBeInstanceOf(Array);
      expect(stats.byEntityType).toBeInstanceOf(Array);
    });
  });
});
