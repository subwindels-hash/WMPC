import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAbTest,
  listAbTests,
  getAbTest,
  updateAbTest,
  deleteAbTest,
} from '../src/services/abTest.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function abTestData(overrides: Partial<Parameters<typeof createAbTest>[0]> = {}) {
  return {
    name: `Test AB Test ${Date.now()}`,
    pageId: 1,
    variants: [
      { name: 'Control', blocks: {}, weight: 50 },
      { name: 'Variant A', blocks: {}, weight: 50 },
    ],
    ...overrides,
  };
}

describeDb('AbTest Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.abTest.deleteMany({
      where: { name: { contains: 'Test AB Test' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.abTest.deleteMany({
      where: { name: { contains: 'Test AB Test' } },
    });
  });

  describeDb('createAbTest', () => {
    it('creates an AB test with required fields', async () => {
      const data = abTestData();
      const result = await createAbTest(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.variants).toEqual(data.variants);
      expect(result.status).toBe('DRAFT');
    });

    it('creates an AB test with optional fields', async () => {
      const data = abTestData({
        trafficSplit: { control: 60, variant: 40 },
        status: 'RUNNING',
      });
      const result = await createAbTest(data);

      expect(result).toBeDefined();
      expect(result.traffic_split).toEqual(data.trafficSplit);
      expect(result.status).toBe('RUNNING');
    });
  });

  describeDb('listAbTests', () => {
    it('returns an array of AB tests', async () => {
      const results = await listAbTests();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by status', async () => {
      // Create a test with specific status
      const data = abTestData({ status: 'RUNNING' });
      await createAbTest(data);

      const runningTests = await listAbTests('RUNNING');
      expect(runningTests.every(t => t.status === 'RUNNING')).toBe(true);
    });
  });

  describeDb('getAbTest', () => {
    it('retrieves a specific AB test by ID', async () => {
      const data = abTestData();
      const created = await createAbTest(data);

      const result = await getAbTest(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAbTest(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAbTest', () => {
    it('updates an AB test', async () => {
      const data = abTestData();
      const created = await createAbTest(data);

      const result = await updateAbTest(created.id, {
        name: 'Updated AB Test',
        status: 'COMPLETED',
        winnerVariant: 'Variant A',
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated AB Test');
      expect(result.status).toBe('COMPLETED');
      expect(result.winner_variant).toBe('Variant A');
    });

    it('partially updates an AB test', async () => {
      const data = abTestData();
      const created = await createAbTest(data);

      const result = await updateAbTest(created.id, {
        status: 'PAUSED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('PAUSED');
      expect(result.name).toBe(data.name); // Unchanged
    });
  });

  describeDb('deleteAbTest', () => {
    it('deletes an AB test', async () => {
      const data = abTestData();
      const created = await createAbTest(data);

      const result = await deleteAbTest(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAbTest(created.id);
      expect(deleted).toBeNull();
    });
  });
});
