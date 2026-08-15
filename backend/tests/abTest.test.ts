import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createAbTest,
  listAbTests,
  getAbTest,
  updateAbTest,
  deleteAbTest,
} from '../src/services/abTest.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function abTestData(overrides: Partial<Parameters<typeof createAbTest>[0]> = {}) {
  return {
    name: `Test AB Test ${uniq()}`,
    pageId: 1,
    variants: [
      { name: 'Control', blocks: {}, weight: 50 },
      { name: 'Variant A', blocks: {}, weight: 50 },
    ],
    ...overrides,
  };
}

describeDb('AbTest Service', () => {
  beforeAllDb(async () => {
    await prisma.abTest.deleteMany({});
    // Clean up any existing test data
    await prisma.abTest.deleteMany({
      where: { name: { contains: 'Test AB Test' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.abTest.deleteMany({
      where: { name: { contains: 'Test AB Test' } },
    });
  });

  describeDb('createAbTest', () => {
    itDb('creates an AB test with required fields', async () => {
      const data = abTestData();
      const result = await createAbTest(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.variants).toEqual(data.variants);
      expect(result.status).toBe('DRAFT');
    });

    itDb('creates an AB test with optional fields', async () => {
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
    itDb('returns an array of AB tests', async () => {
      const results = await listAbTests();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by status', async () => {
      // Create a test with specific status
      const data = abTestData({ status: 'RUNNING' });
      await createAbTest(data);

      const runningTests = await listAbTests('RUNNING');
      expect(runningTests.every(t => t.status === 'RUNNING')).toBe(true);
    });
  });

  describeDb('getAbTest', () => {
    itDb('retrieves a specific AB test by ID', async () => {
      const data = abTestData();
      const created = await createAbTest(data);

      const result = await getAbTest(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAbTest(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAbTest', () => {
    itDb('updates an AB test', async () => {
      const data = abTestData();
      const created = await createAbTest(data);

      const result = await updateAbTest(created.id, {
        name: `Updated AB Test ${uniq()}`,
        status: 'COMPLETED',
        winnerVariant: 'Variant A',
      });

      expect(result).toBeDefined();
      expect(result.name).toContain('Updated AB Test');
      expect(result.status).toBe('COMPLETED');
      expect(result.winner_variant).toBe('Variant A');
    });

    itDb('partially updates an AB test', async () => {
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
    itDb('deletes an AB test', async () => {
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
