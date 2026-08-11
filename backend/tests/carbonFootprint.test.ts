import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  createCarbonFootprint,
  listCarbonFootprints,
  getCarbonFootprint,
  getCarbonFootprintByKey,
  getTotalEmissions,
  getEmissionsByScope,
  getEmissionsBySource,
  getEmissionsTrend,
  getScopeEmissions,
  updateCarbonFootprint,
  deleteCarbonFootprint,
} from '../src/services/carbonFootprint.service.js';

const prisma = new PrismaClient();

// Helper to create test data
function carbonFootprintData(overrides: Partial<Parameters<typeof createCarbonFootprint>[0]> = {}) {
  return {
    scope: 'scope1',
    source: 'infra',
    co2eKg: 1000.00,
    period: `2024-${Math.floor(Date.now() / 1000) % 12 + 1}`,
    ...overrides,
  };
}

describe('CarbonFootprint Service', () => {
  beforeAll(async () => {
    await prisma.carbonFootprint.deleteMany({
      where: { source: { contains: 'infra' } },
    });
  });

  afterAll(async () => {
    await prisma.carbonFootprint.deleteMany({
      where: { source: { contains: 'infra' } },
    });
  });

  describe('createCarbonFootprint', () => {
    it('creates a Carbon Footprint record', async () => {
      const data = carbonFootprintData();
      const result = await createCarbonFootprint(data);
      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.scope).toBe('scope1');
      expect(result.source).toBe('infra');
      expect(result.co2e_kg).toBe(1000.00);
    });

    it('creates records for all scopes', async () => {
      const scopes = ['scope1', 'scope2', 'scope3'];
      for (const scope of scopes) {
        const data = carbonFootprintData({ scope, source: `${scope}-source` });
        const result = await createCarbonFootprint(data);
        expect(result.scope).toBe(scope);
      }
    });

    it('creates records for all sources', async () => {
      const sources = ['infra', 'shipping', 'packaging'];
      for (const source of sources) {
        const data = carbonFootprintData({ source, period: `${source}-period` });
        const result = await createCarbonFootprint(data);
        expect(result.source).toBe(source);
      }
    });
  });

  describe('listCarbonFootprints', () => {
    it('returns an array of Carbon Footprint records', async () => {
      const results = await listCarbonFootprints();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by scope', async () => {
      const data = carbonFootprintData({ scope: 'scope2', source: 'scope2-test' });
      await createCarbonFootprint(data);
      const results = await listCarbonFootprints('scope2');
      expect(results.every(r => r.scope === 'scope2')).toBe(true);
    });

    it('filters by source', async () => {
      const data = carbonFootprintData({ source: 'shipping', period: 'shipping-period' });
      await createCarbonFootprint(data);
      const results = await listCarbonFootprints(undefined, 'shipping');
      expect(results.every(r => r.source === 'shipping')).toBe(true);
    });

    it('filters by period', async () => {
      const period = '2024-01';
      const data = carbonFootprintData({ period, source: 'period-test' });
      await createCarbonFootprint(data);
      const results = await listCarbonFootprints(undefined, undefined, period);
      expect(results.every(r => r.period === period)).toBe(true);
    });
  });

  describe('getCarbonFootprint', () => {
    it('retrieves a specific Carbon Footprint by ID', async () => {
      const data = carbonFootprintData();
      const created = await createCarbonFootprint(data);
      const result = await getCarbonFootprint(created.id);
      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getCarbonFootprint(999999);
      expect(result).toBeNull();
    });
  });

  describe('getCarbonFootprintByKey', () => {
    it('retrieves a Carbon Footprint by scope, source, and period', async () => {
      const data = carbonFootprintData();
      const created = await createCarbonFootprint(data);
      const result = await getCarbonFootprintByKey(data.scope, data.source, data.period);
      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
    });
  });

  describe('getTotalEmissions', () => {
    it('returns total emissions for a period', async () => {
      const period = '2024-total-test';
      await createCarbonFootprint({ scope: 'scope1', source: 'infra', co2eKg: 500, period });
      await createCarbonFootprint({ scope: 'scope2', source: 'shipping', co2eKg: 300, period });
      const result = await getTotalEmissions(period);
      expect(result).toBe(800);
    });
  });

  describe('getEmissionsByScope', () => {
    it('returns emissions grouped by scope', async () => {
      const period = '2024-scope-test';
      await createCarbonFootprint({ scope: 'scope1', source: 'infra', co2eKg: 500, period });
      await createCarbonFootprint({ scope: 'scope2', source: 'shipping', co2eKg: 300, period });
      const results = await getEmissionsByScope(period);
      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
    });
  });

  describe('getEmissionsBySource', () => {
    it('returns emissions grouped by source', async () => {
      const period = '2024-source-test';
      await createCarbonFootprint({ scope: 'scope1', source: 'infra', co2eKg: 500, period });
      await createCarbonFootprint({ scope: 'scope1', source: 'shipping', co2eKg: 300, period });
      const results = await getEmissionsBySource(period);
      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
    });
  });

  describe('getEmissionsTrend', () => {
    it('returns emissions trend', async () => {
      const results = await getEmissionsTrend();
      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeLessThanOrEqual(12);
    });
  });

  describe('getScopeEmissions', () => {
    it('returns scope 1, 2, 3 emissions', async () => {
      const period = '2024-scopes-test';
      await createCarbonFootprint({ scope: 'scope1', source: 'infra', co2eKg: 100, period });
      await createCarbonFootprint({ scope: 'scope2', source: 'shipping', co2eKg: 200, period });
      await createCarbonFootprint({ scope: 'scope3', source: 'packaging', co2eKg: 300, period });
      const results = await getScopeEmissions(period);
      expect(results).toBeDefined();
      expect(results.scope1).toBe(100);
      expect(results.scope2).toBe(200);
      expect(results.scope3).toBe(300);
    });
  });

  describe('updateCarbonFootprint', () => {
    it('updates a Carbon Footprint record', async () => {
      const data = carbonFootprintData();
      const created = await createCarbonFootprint(data);
      const result = await updateCarbonFootprint(created.id, {
        co2eKg: 1500.00,
        period: '2024-02',
      });
      expect(result).toBeDefined();
      expect(result.co2e_kg).toBe(1500.00);
      expect(result.period).toBe('2024-02');
    });
  });

  describe('deleteCarbonFootprint', () => {
    it('deletes a Carbon Footprint record', async () => {
      const data = carbonFootprintData();
      const created = await createCarbonFootprint(data);
      const result = await deleteCarbonFootprint(created.id);
      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);
      const deleted = await getCarbonFootprint(created.id);
      expect(deleted).toBeNull();
    });
  });
});
