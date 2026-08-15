import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createAssetDepreciation,
  listAssetDepreciations,
  getAssetDepreciation,
  getAssetDepreciationByPeriod,
  getTotalAccumulatedDepreciation,
  getDepreciationHistory,
  updateAssetDepreciation,
  deleteAssetDepreciation,
} from '../src/services/assetDepreciation.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function assetDepreciationData(overrides: Partial<Parameters<typeof createAssetDepreciation>[0]> = {}) {
  return {
    assetId: 1,
    method: 'STRAIGHT_LINE',
    period: `2024-Q${Math.floor(Date.now() / 1000) % 4 + 1}`,
    valueBefore: 10000.00,
    valueAfter: 8000.00,
    accumulated: 2000.00,
    ...overrides,
  };
}

describeDb('AssetDepreciation Service', () => {
  beforeAllDb(async () => {
    await prisma.assetDepreciation.deleteMany({});
    // Clean up any existing test data
    await prisma.assetDepreciation.deleteMany({
      where: { asset_id: { in: [1, 2, 42, 99] } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.assetDepreciation.deleteMany({
      where: { asset_id: { in: [1, 2, 42, 99] } },
    });
  });

  describeDb('createAssetDepreciation', () => {
    itDb('creates an Asset Depreciation record with required fields', async () => {
      const data = assetDepreciationData();
      const result = await createAssetDepreciation(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.asset_id).toBe(data.assetId);
      expect(result.method).toBe('STRAIGHT_LINE');
      expect(result.period).toBe(data.period);
      expect(Number(result.value_before)).toBe(10000.00);
      expect(Number(result.value_after)).toBe(8000.00);
      expect(Number(result.accumulated)).toBe(2000.00);
    });

    itDb('creates an Asset Depreciation with DECLINING method', async () => {
      const data = assetDepreciationData({
        method: 'DECLINING',
        period: `2024-DECLINING-${Date.now()}`,
      });
      const result = await createAssetDepreciation(data);

      expect(result).toBeDefined();
      expect(result.method).toBe('DECLINING');
    });

    itDb('creates an Asset Depreciation with default method', async () => {
      const data = assetDepreciationData({ method: undefined });
      const result = await createAssetDepreciation(data);

      expect(result).toBeDefined();
      expect(result.method).toBe('STRAIGHT_LINE');
    });

    itDb('creates an Asset Depreciation with default accumulated', async () => {
      const data = assetDepreciationData({ accumulated: undefined });
      const result = await createAssetDepreciation(data);

      expect(result).toBeDefined();
      expect(Number(result.accumulated)).toBe(0);
    });

    itDb('creates monthly depreciation records', async () => {
      const months = ['2024-01', '2024-02', '2024-03', '2024-04'];
      
      for (const month of months) {
        const data = assetDepreciationData({ period: month, assetId: 1 });
        // Skip if already exists
        const existing = await prisma.assetDepreciation.findFirst({
          where: { asset_id: 1, period: month },
        });
        if (!existing) {
          const result = await createAssetDepreciation(data);
          expect(result.period).toBe(month);
        }
      }
    });
  });

  describeDb('listAssetDepreciations', () => {
    itDb('returns an array of Asset Depreciation records', async () => {
      const results = await listAssetDepreciations();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by assetId', async () => {
      const data = assetDepreciationData({ assetId: 42, period: `42-${Date.now()}` });
      await createAssetDepreciation(data);

      const results = await listAssetDepreciations(42);
      expect(results.every(d => d.asset_id === 42)).toBe(true);
    });

    itDb('filters by method', async () => {
      const data = assetDepreciationData({ method: 'DECLINING', period: `DECLINING-${Date.now()}` });
      await createAssetDepreciation(data);

      const results = await listAssetDepreciations(undefined, 'DECLINING');
      expect(results.every(d => d.method === 'DECLINING')).toBe(true);
    });

    itDb('filters by period', async () => {
      const period = `2025-01`;
      const data = assetDepreciationData({ period, assetId: 2 });
      await createAssetDepreciation(data);

      const results = await listAssetDepreciations(undefined, undefined, period);
      expect(results.every(d => d.period === period)).toBe(true);
    });
  });

  describeDb('getAssetDepreciation', () => {
    itDb('retrieves a specific Asset Depreciation record by ID', async () => {
      const data = assetDepreciationData();
      const created = await createAssetDepreciation(data);

      const result = await getAssetDepreciation(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.asset_id).toBe(data.assetId);
      expect(Number(result?.value_before)).toBe(data.valueBefore);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAssetDepreciation(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAssetDepreciationByPeriod', () => {
    itDb('retrieves an Asset Depreciation record by asset_id and period', async () => {
      // unique (asset_id, period) so findFirst is deterministic
      const data = assetDepreciationData({ assetId: 42, period: `2024-Q9-${uniq()}` });
      const created = await createAssetDepreciation(data);

      const result = await getAssetDepreciationByPeriod(data.assetId, data.period);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.asset_id).toBe(data.assetId);
      expect(result?.period).toBe(data.period);
    });

    itDb('returns null for non-existent combination', async () => {
      const result = await getAssetDepreciationByPeriod(999, 'nonexistent');
      expect(result).toBeNull();
    });
  });

  describeDb('getTotalAccumulatedDepreciation', () => {
    itDb('returns total accumulated depreciation for an asset', async () => {
      const assetId = 100;
      await createAssetDepreciation({ assetId, period: '2024-01', valueBefore: 10000, valueAfter: 9000, accumulated: 1000 });
      await createAssetDepreciation({ assetId, period: '2024-02', valueBefore: 9000, valueAfter: 8000, accumulated: 2000 });
      await createAssetDepreciation({ assetId, period: '2024-03', valueBefore: 8000, valueAfter: 7000, accumulated: 3000 });

      const result = await getTotalAccumulatedDepreciation(assetId);

      expect(Number(result)).toBe(6000);
    });

    itDb('returns 0 for asset with no depreciation records', async () => {
      const result = await getTotalAccumulatedDepreciation(999999);
      expect(Number(result)).toBe(0);
    });
  });

  describeDb('getDepreciationHistory', () => {
    itDb('returns depreciation history for an asset', async () => {
      const assetId = 200;
      await createAssetDepreciation({ assetId, period: '2024-01', valueBefore: 10000, valueAfter: 9000, accumulated: 1000 });
      await createAssetDepreciation({ assetId, period: '2024-02', valueBefore: 9000, valueAfter: 8000, accumulated: 2000 });
      await createAssetDepreciation({ assetId, period: '2024-03', valueBefore: 8000, valueAfter: 7000, accumulated: 3000 });

      const results = await getDepreciationHistory(assetId);

      expect(results).toBeDefined();
      expect(results.length).toBe(3);
      expect(results[0].period).toBe('2024-01');
      expect(results[1].period).toBe('2024-02');
      expect(results[2].period).toBe('2024-03');
    });

    itDb('returns empty array for asset with no depreciation history', async () => {
      const results = await getDepreciationHistory(999999);
      expect(results).toEqual([]);
    });

    itDb('returns history ordered by created_at ascending', async () => {
      const assetId = 300;
      await createAssetDepreciation({ assetId, period: '2024-03', valueBefore: 8000, valueAfter: 7000, accumulated: 3000 });
      await createAssetDepreciation({ assetId, period: '2024-01', valueBefore: 10000, valueAfter: 9000, accumulated: 1000 });
      await createAssetDepreciation({ assetId, period: '2024-02', valueBefore: 9000, valueAfter: 8000, accumulated: 2000 });

      const results = await getDepreciationHistory(assetId);

      expect(results).toBeDefined();
      expect(results.length).toBe(3);
      // Should be ordered by created_at ascending
      expect(results[0].period).toBe('2024-01');
      expect(results[1].period).toBe('2024-02');
      expect(results[2].period).toBe('2024-03');
    });
  });

  describeDb('updateAssetDepreciation', () => {
    itDb('updates an Asset Depreciation record', async () => {
      const data = assetDepreciationData();
      const created = await createAssetDepreciation(data);

      const result = await updateAssetDepreciation(created.id, {
        method: 'DECLINING',
        valueBefore: 12000.00,
        valueAfter: 9000.00,
        accumulated: 3000.00,
      });

      expect(result).toBeDefined();
      expect(result.method).toBe('DECLINING');
      expect(Number(result.value_before)).toBe(12000.00);
      expect(Number(result.value_after)).toBe(9000.00);
      expect(Number(result.accumulated)).toBe(3000.00);
    });

    itDb('partially updates an Asset Depreciation record', async () => {
      const data = assetDepreciationData();
      const created = await createAssetDepreciation(data);

      const result = await updateAssetDepreciation(created.id, {
        accumulated: 2500.00,
      });

      expect(result).toBeDefined();
      expect(Number(result.accumulated)).toBe(2500.00);
      expect(result.method).toBe(data.method); // Unchanged
      expect(Number(result.value_before)).toBe(data.valueBefore); // Unchanged
    });

    itDb('updates period', async () => {
      const data = assetDepreciationData();
      const created = await createAssetDepreciation(data);

      const result = await updateAssetDepreciation(created.id, {
        period: '2024-05',
      });

      expect(result).toBeDefined();
      expect(result.period).toBe('2024-05');
    });
  });

  describeDb('deleteAssetDepreciation', () => {
    itDb('deletes an Asset Depreciation record', async () => {
      const data = assetDepreciationData();
      const created = await createAssetDepreciation(data);

      const result = await deleteAssetDepreciation(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAssetDepreciation(created.id);
      expect(deleted).toBeNull();
    });
  });
});
