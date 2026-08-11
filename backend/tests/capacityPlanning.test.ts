import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  createCapacityPlanning,
  listCapacityPlannings,
  getCapacityPlanning,
  getCapacityPlanningByServicePeriod,
  getCapacityUtilization,
  getCapacityAlerts,
  getCapacityHistory,
  updateCapacityPlanning,
  deleteCapacityPlanning,
} from '../src/services/capacityPlanning.service.js';

const prisma = new PrismaClient();

// Helper to create test data
function capacityPlanningData(overrides: Partial<Parameters<typeof createCapacityPlanning>[0]> = {}) {
  return {
    service: `service-${Date.now()}`,
    currentCapacity: 1000,
    predictedCapacity: 2000,
    growthRate: 25.00,
    period: `2024-Q${Math.floor(Date.now() / 1000) % 4 + 1}`,
    ...overrides,
  };
}

describe('CapacityPlanning Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.capacityPlanning.deleteMany({
      where: { service: { contains: 'service-' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.capacityPlanning.deleteMany({
      where: { service: { contains: 'service-' } },
    });
  });

  describe('createCapacityPlanning', () => {
    it('creates a Capacity Planning record with required fields', async () => {
      const data = capacityPlanningData();
      const result = await createCapacityPlanning(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.service).toBe(data.service);
      expect(result.current_capacity).toBe(1000);
      expect(result.predicted_capacity).toBe(2000);
      expect(result.growth_rate).toBe(25.00);
      expect(result.period).toBe(data.period);
    });

    it('creates a Capacity Planning record with default growth rate', async () => {
      const data = capacityPlanningData({ growthRate: undefined });
      const result = await createCapacityPlanning(data);

      expect(result).toBeDefined();
      expect(result.growth_rate).toBe(0.00);
    });

    it('creates Capacity Planning records for different services', async () => {
      const services = ['database', 'api', 'storage', 'cdn', 'cache'];
      
      for (const service of services) {
        const data = capacityPlanningData({ service, period: `${service}-2024` });
        const result = await createCapacityPlanning(data);
        expect(result.service).toBe(service);
      }
    });

    it('creates Capacity Planning records for different periods', async () => {
      const periods = ['2024-Q1', '2024-Q2', '2024-Q3', '2024-Q4', '2025-Q1'];
      
      for (const period of periods) {
        const data = capacityPlanningData({ period, service: `period-${period}` });
        const result = await createCapacityPlanning(data);
        expect(result.period).toBe(period);
      }
    });

    it('creates Capacity Planning with high utilization', async () => {
      const data = capacityPlanningData({
        currentCapacity: 1800,
        predictedCapacity: 2000,
        growthRate: 90.00,
      });
      const result = await createCapacityPlanning(data);

      expect(result).toBeDefined();
      expect(result.current_capacity).toBe(1800);
      expect(result.predicted_capacity).toBe(2000);
    });
  });

  describe('listCapacityPlannings', () => {
    it('returns an array of Capacity Planning records', async () => {
      const results = await listCapacityPlannings();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by service', async () => {
      const service = 'test-service';
      const data = capacityPlanningData({ service, period: 'test-period' });
      await createCapacityPlanning(data);

      const results = await listCapacityPlannings(service);
      expect(results.every(r => r.service === service)).toBe(true);
    });

    it('filters by period', async () => {
      const period = '2024-UNIQUE';
      const data = capacityPlanningData({ period, service: 'period-service' });
      await createCapacityPlanning(data);

      const results = await listCapacityPlannings(undefined, period);
      expect(results.every(r => r.period === period)).toBe(true);
    });

    it('orders by service ascending and period descending', async () => {
      const data1 = capacityPlanningData({ service: 'aaa', period: '2024-Q1' });
      const data2 = capacityPlanningData({ service: 'aaa', period: '2024-Q2' });
      const data3 = capacityPlanningData({ service: 'bbb', period: '2024-Q1' });
      await createCapacityPlanning(data1);
      await createCapacityPlanning(data2);
      await createCapacityPlanning(data3);

      const results = await listCapacityPlannings();
      expect(results.length).toBeGreaterThanOrEqual(3);
      // Check ordering
      for (let i = 1; i < results.length; i++) {
        if (results[i].service < results[i-1].service) {
          expect(false).toBe(true); // Should not happen
        }
        if (results[i].service === results[i-1].service) {
          expect(results[i].period >= results[i-1].period).toBe(true);
        }
      }
    });
  });

  describe('getCapacityPlanning', () => {
    it('retrieves a specific Capacity Planning record by ID', async () => {
      const data = capacityPlanningData();
      const created = await createCapacityPlanning(data);

      const result = await getCapacityPlanning(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.service).toBe(data.service);
      expect(result?.current_capacity).toBe(data.currentCapacity);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getCapacityPlanning(999999);
      expect(result).toBeNull();
    });
  });

  describe('getCapacityPlanningByServicePeriod', () => {
    it('retrieves a Capacity Planning record by service and period', async () => {
      const data = capacityPlanningData();
      const created = await createCapacityPlanning(data);

      const result = await getCapacityPlanningByServicePeriod(data.service, data.period);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.service).toBe(data.service);
      expect(result?.period).toBe(data.period);
    });

    it('returns null for non-existent combination', async () => {
      const result = await getCapacityPlanningByServicePeriod('nonexistent', 'nonexistent');
      expect(result).toBeNull();
    });
  });

  describe('getCapacityUtilization', () => {
    it('returns capacity utilization percentage', async () => {
      const data = capacityPlanningData({
        currentCapacity: 1500,
        predictedCapacity: 2000,
      });
      const created = await createCapacityPlanning(data);

      const result = await getCapacityUtilization(data.service, data.period);

      expect(result).toBeDefined();
      expect(result?.utilization_percentage).toBe(75);
    });

    it('returns null for non-existent record', async () => {
      const result = await getCapacityUtilization('nonexistent', 'nonexistent');
      expect(result).toBeNull();
    });

    it('calculates 100% utilization', async () => {
      const data = capacityPlanningData({
        currentCapacity: 2000,
        predictedCapacity: 2000,
      });
      await createCapacityPlanning(data);

      const result = await getCapacityUtilization(data.service, data.period);

      expect(result).toBeDefined();
      expect(result?.utilization_percentage).toBe(100);
    });

    it('calculates 0% utilization when current is 0', async () => {
      const data = capacityPlanningData({
        currentCapacity: 0,
        predictedCapacity: 2000,
      });
      await createCapacityPlanning(data);

      const result = await getCapacityUtilization(data.service, data.period);

      expect(result).toBeDefined();
      expect(result?.utilization_percentage).toBe(0);
    });
  });

  describe('getCapacityAlerts', () => {
    it('returns services with capacity alerts', async () => {
      const data1 = capacityPlanningData({
        currentCapacity: 1800,
        predictedCapacity: 2000,
        service: 'alert-service-1',
      });
      const data2 = capacityPlanningData({
        currentCapacity: 900,
        predictedCapacity: 1000,
        service: 'alert-service-2',
      });
      await createCapacityPlanning(data1);
      await createCapacityPlanning(data2);

      const results = await getCapacityAlerts(80);

      expect(results).toBeDefined();
      expect(results.every(r => r.utilization_percentage > 80)).toBe(true);
    });

    it('uses default threshold of 80', async () => {
      const data = capacityPlanningData({
        currentCapacity: 1700,
        predictedCapacity: 2000,
        service: 'default-threshold-service',
      });
      await createCapacityPlanning(data);

      const results = await getCapacityAlerts();

      expect(results).toBeDefined();
      expect(results.every(r => r.utilization_percentage > 80)).toBe(true);
    });

    it('respects custom threshold', async () => {
      const data = capacityPlanningData({
        currentCapacity: 600,
        predictedCapacity: 1000,
        service: 'custom-threshold-service',
      });
      await createCapacityPlanning(data);

      const results = await getCapacityAlerts(50);

      expect(results).toBeDefined();
      expect(results.every(r => r.utilization_percentage > 50)).toBe(true);
    });

    it('returns empty array for no alerts', async () => {
      const data = capacityPlanningData({
        currentCapacity: 500,
        predictedCapacity: 2000,
        service: 'no-alert-service',
      });
      await createCapacityPlanning(data);

      const results = await getCapacityAlerts(80);
      const filtered = results.filter(r => r.service === 'no-alert-service');
      expect(filtered).toEqual([]);
    });
  });

  describe('getCapacityHistory', () => {
    it('returns capacity history for a service', async () => {
      const service = 'history-service';
      const data1 = capacityPlanningData({ service, period: '2024-Q1' });
      const data2 = capacityPlanningData({ service, period: '2024-Q2' });
      const data3 = capacityPlanningData({ service, period: '2024-Q3' });
      await createCapacityPlanning(data1);
      await createCapacityPlanning(data2);
      await createCapacityPlanning(data3);

      const results = await getCapacityHistory(service);

      expect(results).toBeDefined();
      expect(results.length).toBe(3);
      expect(results.every(r => r.service === service)).toBe(true);
    });

    it('orders by period ascending', async () => {
      const service = 'order-service';
      const data1 = capacityPlanningData({ service, period: '2024-Q3' });
      const data2 = capacityPlanningData({ service, period: '2024-Q1' });
      const data3 = capacityPlanningData({ service, period: '2024-Q2' });
      await createCapacityPlanning(data1);
      await createCapacityPlanning(data2);
      await createCapacityPlanning(data3);

      const results = await getCapacityHistory(service);

      expect(results).toBeDefined();
      expect(results.length).toBe(3);
      expect(results[0].period).toBe('2024-Q1');
      expect(results[1].period).toBe('2024-Q2');
      expect(results[2].period).toBe('2024-Q3');
    });

    it('returns empty array for service with no history', async () => {
      const results = await getCapacityHistory('nonexistent-service');
      expect(results).toEqual([]);
    });
  });

  describe('updateCapacityPlanning', () => {
    it('updates a Capacity Planning record', async () => {
      const data = capacityPlanningData();
      const created = await createCapacityPlanning(data);

      const result = await updateCapacityPlanning(created.id, {
        service: 'updated-service',
        currentCapacity: 1500,
        predictedCapacity: 3000,
        growthRate: 50.00,
        period: '2024-UPDATED',
      });

      expect(result).toBeDefined();
      expect(result.service).toBe('updated-service');
      expect(result.current_capacity).toBe(1500);
      expect(result.predicted_capacity).toBe(3000);
      expect(result.growth_rate).toBe(50.00);
      expect(result.period).toBe('2024-UPDATED');
    });

    it('partially updates a Capacity Planning record', async () => {
      const data = capacityPlanningData();
      const created = await createCapacityPlanning(data);

      const result = await updateCapacityPlanning(created.id, {
        currentCapacity: 1200,
      });

      expect(result).toBeDefined();
      expect(result.current_capacity).toBe(1200);
      expect(result.service).toBe(data.service); // Unchanged
      expect(result.predicted_capacity).toBe(data.predictedCapacity); // Unchanged
    });

    it('updates growth rate', async () => {
      const data = capacityPlanningData({ growthRate: 25.00 });
      const created = await createCapacityPlanning(data);

      const result = await updateCapacityPlanning(created.id, {
        growthRate: 50.00,
      });

      expect(result).toBeDefined();
      expect(result.growth_rate).toBe(50.00);
    });
  });

  describe('deleteCapacityPlanning', () => {
    it('deletes a Capacity Planning record', async () => {
      const data = capacityPlanningData();
      const created = await createCapacityPlanning(data);

      const result = await deleteCapacityPlanning(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getCapacityPlanning(created.id);
      expect(deleted).toBeNull();
    });
  });
});
