import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq } from './dbGate.js';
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

const prisma = tenantPrisma();

// Schema: metric_name / expected_value / actual_value / deviation_pct /
// severity / status — no entity_type/entity_id columns exist.
function anomalyData(overrides: Partial<Parameters<typeof createAnomalyDetection>[0]> = {}) {
  return {
    metricName: `metric-${uniq()}`,
    expectedValue: 100,
    actualValue: 150,
    severity: 'MEDIUM',
    status: 'OPEN',
    ...overrides,
  };
}

describeDb('Anomaly Detection Service', () => {
  beforeAllDb(async () => {
    await prisma.anomalyDetection.deleteMany({});
  });

  afterAllDb(async () => {
    await prisma.anomalyDetection.deleteMany({});
  });

  describeDb('createAnomalyDetection', () => {
    itDb('creates a record with required fields', async () => {
      const data = anomalyData({ severity: undefined, status: undefined });
      const result = await createAnomalyDetection(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.metric_name).toBe(data.metricName);
      expect(Number(result.expected_value)).toBe(data.expectedValue);
      expect(Number(result.actual_value)).toBe(data.actualValue);
      expect(result.severity).toBe('LOW');
      expect(result.status).toBe('OPEN');
    });

    itDb('creates a record with all fields', async () => {
      const data = anomalyData();
      const result = await createAnomalyDetection(data);

      expect(result).toBeDefined();
      expect(result.severity).toBe('MEDIUM');
      // deviation = (actual - expected) / expected * 100
      expect(Number(result.deviation_pct)).toBeCloseTo(50);
    });

    itDb('creates a critical severity anomaly', async () => {
      const data = anomalyData({ severity: 'CRITICAL', actualValue: 400 });
      const result = await createAnomalyDetection(data);

      expect(result).toBeDefined();
      expect(result.severity).toBe('CRITICAL');
    });
  });

  describeDb('listAnomalyDetections', () => {
    itDb('returns an array of records', async () => {
      const results = await listAnomalyDetections();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by metric name', async () => {
      const data = anomalyData();
      await createAnomalyDetection(data);

      const results = await listAnomalyDetections(data.metricName);
      expect(results.every((r) => r.metric_name === data.metricName)).toBe(true);
    });

    itDb('filters by severity', async () => {
      const data = anomalyData({ severity: 'HIGH' });
      await createAnomalyDetection(data);

      const results = await listAnomalyDetections(undefined, 'HIGH');
      expect(results.every((r) => r.severity === 'HIGH')).toBe(true);
    });

    itDb('filters by status', async () => {
      const data = anomalyData({ status: 'ACKNOWLEDGED' });
      await createAnomalyDetection(data);

      const results = await listAnomalyDetections(undefined, undefined, 'ACKNOWLEDGED');
      expect(results.every((r) => r.status === 'ACKNOWLEDGED')).toBe(true);
    });
  });

  describeDb('getAnomalyDetection', () => {
    itDb('retrieves a specific record by ID', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await getAnomalyDetection(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.severity).toBe(data.severity);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAnomalyDetection(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAnomalyDetection', () => {
    itDb('updates a record', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await updateAnomalyDetection(created.id, {
        severity: 'HIGH',
        actualValue: 300,
      });

      expect(result).toBeDefined();
      expect(result?.severity).toBe('HIGH');
      expect(Number(result?.actual_value)).toBe(300);
      expect(Number(result?.deviation_pct)).toBeCloseTo(200);
    });

    itDb('partially updates a record', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await updateAnomalyDetection(created.id, {
        status: 'ACKNOWLEDGED',
      });

      expect(result).toBeDefined();
      expect(result?.status).toBe('ACKNOWLEDGED');
      expect(result?.metric_name).toBe(data.metricName); // Unchanged
    });
  });

  describeDb('deleteAnomalyDetection', () => {
    itDb('deletes a record', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      await deleteAnomalyDetection(created.id);

      const result = await getAnomalyDetection(created.id);
      expect(result).toBeNull();
    });
  });

  describeDb('getHighSeverityAnomalies', () => {
    itDb('returns HIGH and CRITICAL anomalies', async () => {
      await createAnomalyDetection(anomalyData({ severity: 'HIGH' }));
      await createAnomalyDetection(anomalyData({ severity: 'CRITICAL' }));

      const results = await getHighSeverityAnomalies();
      expect(results.every((r) => r.severity === 'HIGH' || r.severity === 'CRITICAL')).toBe(true);
    });

    itDb('excludes resolved anomalies', async () => {
      await createAnomalyDetection(anomalyData({ severity: 'CRITICAL', status: 'RESOLVED' }));

      const results = await getHighSeverityAnomalies();
      expect(results.every((r) => r.status !== 'RESOLVED')).toBe(true);
    });
  });

  describeDb('resolveAnomaly', () => {
    itDb('marks an anomaly as resolved', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await resolveAnomaly(created.id, 'Fixed by scaling up');

      expect(result).toBeDefined();
      expect(result.status).toBe('RESOLVED');
    });
  });

  describeDb('markAsFalsePositive', () => {
    itDb('marks an anomaly as false positive', async () => {
      const data = anomalyData();
      const created = await createAnomalyDetection(data);

      const result = await markAsFalsePositive(created.id, 'Expected seasonal spike');

      expect(result).toBeDefined();
      expect(result.status).toBe('FALSE_POSITIVE');
    });
  });

  describeDb('getAnomalyStatistics', () => {
    itDb('returns anomaly statistics', async () => {
      await createAnomalyDetection(anomalyData({ severity: 'HIGH' }));

      const stats = await getAnomalyStatistics();

      expect(stats).toBeDefined();
      expect(stats.totalAnomalies).toBeGreaterThan(0);
      expect(Array.isArray(stats.bySeverity)).toBe(true);
      expect(Array.isArray(stats.byMetric)).toBe(true);
      expect(Array.isArray(stats.byStatus)).toBe(true);
    });
  });
});
