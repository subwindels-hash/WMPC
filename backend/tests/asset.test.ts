import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createAsset,
  listAssets,
  getAsset,
  updateAsset,
  deleteAsset,
} from '../src/services/asset.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function assetData(overrides: Partial<Parameters<typeof createAsset>[0]> = {}) {
  return {
    name: `Test Asset ${uniq()}`,
    assetType: 'EQUIPMENT',
    serialNumber: `SN-${uniq()}`,
    location: 'Warehouse A',
    status: 'AVAILABLE',
    value: 5000.00,
    depreciationRate: 10.00,
    lifecycleStage: 'ACTIVE',
    assignedTo: null,
    metadata: { brand: 'Test Brand', model: 'Test Model' },
    ...overrides,
  };
}

describeDb('Asset Service', () => {
  beforeAllDb(async () => {
    // Clean up any existing test data
    await prisma.asset.deleteMany({
      where: { name: { contains: 'Test Asset' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.asset.deleteMany({
      where: { name: { contains: 'Test Asset' } },
    });
  });

  describeDb('createAsset', () => {
    itDb('creates an Asset with required fields', async () => {
      const data = assetData();
      const result = await createAsset(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.asset_type).toBe('EQUIPMENT');
      expect(result.serial_number).toBe(data.serialNumber);
      expect(result.location).toBe(data.location);
      expect(result.status).toBe('AVAILABLE');
      expect(Number(result.value)).toBe(5000.00);
      expect(Number(result.depreciation_rate)).toBe(10.00);
      expect(result.lifecycle_stage).toBe('ACTIVE');
      expect(result.assigned_to).toBeNull();
      expect(result.metadata).toEqual(data.metadata);
    });

    itDb('creates an Asset with defaults', async () => {
      const data = assetData({
        status: undefined,
        lifecycleStage: undefined,
        value: undefined,
        depreciationRate: undefined,
        serialNumber: undefined,
        location: undefined,
        assignedTo: undefined,
        metadata: undefined,
      });
      const result = await createAsset(data);

      expect(result).toBeDefined();
      expect(result.status).toBe('AVAILABLE');
      expect(result.lifecycle_stage).toBe('ACTIVE');
      expect(result.value).toBeNull();
      expect(result.depreciation_rate).toBeNull();
      expect(result.serial_number).toBeNull();
      expect(result.location).toBeNull();
      expect(result.assigned_to).toBeNull();
      expect(result.metadata).toBeNull();
    });

    itDb('creates Assets with different types', async () => {
      const types = ['PHYSICAL', 'IT', 'SOFTWARE', 'VEHICLE', 'WAREHOUSE', 'BUILDING', 'EQUIPMENT', 'LICENSE'];
      
      for (const type of types) {
        const data = assetData({ assetType: type, name: `Asset ${type} ${uniq()}` });
        const result = await createAsset(data);
        expect(result.asset_type).toBe(type);
      }
    });

    itDb('creates Assets with different statuses', async () => {
      const statuses = ['AVAILABLE', 'ASSIGNED', 'MAINTENANCE', 'RETIRED'];
      
      for (const status of statuses) {
        const data = assetData({ status, name: `Asset ${status} ${uniq()}` });
        const result = await createAsset(data);
        expect(result.status).toBe(status);
      }
    });
  });

  describeDb('listAssets', () => {
    itDb('returns an array of Assets', async () => {
      const results = await listAssets();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by assetType', async () => {
      const data = assetData({ assetType: 'IT', name: `IT Asset ${uniq()}` });
      await createAsset(data);

      const results = await listAssets('IT');
      expect(results.every(a => a.asset_type === 'IT')).toBe(true);
    });

    itDb('filters by status', async () => {
      const data = assetData({ status: 'ASSIGNED', name: `Assigned Asset ${uniq()}` });
      await createAsset(data);

      const results = await listAssets(undefined, 'ASSIGNED');
      expect(results.every(a => a.status === 'ASSIGNED')).toBe(true);
    });

    itDb('filters by location', async () => {
      const data = assetData({ location: 'Office B', name: `Office B Asset ${uniq()}` });
      await createAsset(data);

      const results = await listAssets(undefined, undefined, 'Office B');
      expect(results.every(a => a.location === 'Office B')).toBe(true);
    });

    itDb('filters by assignedTo', async () => {
      const data = assetData({ assignedTo: 42, name: `Assigned to 42 Asset ${uniq()}` });
      await createAsset(data);

      const results = await listAssets(undefined, undefined, undefined, 42);
      expect(results.every(a => a.assigned_to === 42)).toBe(true);
    });
  });

  describeDb('getAsset', () => {
    itDb('retrieves a specific Asset by ID', async () => {
      const data = assetData();
      const created = await createAsset(data);

      const result = await getAsset(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
      expect(result?.asset_type).toBe(data.assetType);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAsset(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAsset', () => {
    itDb('updates an Asset', async () => {
      const data = assetData();
      const created = await createAsset(data);

      const result = await updateAsset(created.id, {
        name: 'Updated Asset',
        assetType: 'IT',
        location: 'Data Center',
        status: 'ASSIGNED',
        value: 10000.00,
        assignedTo: 100,
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated Asset');
      expect(result.asset_type).toBe('IT');
      expect(result.location).toBe('Data Center');
      expect(result.status).toBe('ASSIGNED');
      expect(Number(result.value)).toBe(10000.00);
      expect(result.assigned_to).toBe(100);
    });

    itDb('partially updates an Asset', async () => {
      const data = assetData();
      const created = await createAsset(data);

      const result = await updateAsset(created.id, {
        status: 'MAINTENANCE',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('MAINTENANCE');
      expect(result.name).toBe(data.name); // Unchanged
      expect(result.asset_type).toBe(data.assetType); // Unchanged
    });

    itDb('updates lifecycle stage', async () => {
      const data = assetData();
      const created = await createAsset(data);

      const result = await updateAsset(created.id, {
        lifecycleStage: 'RETIRED',
      });

      expect(result).toBeDefined();
      expect(result.lifecycle_stage).toBe('RETIRED');
    });

    itDb('updates metadata', async () => {
      const data = assetData();
      const created = await createAsset(data);

      const result = await updateAsset(created.id, {
        metadata: { brand: 'New Brand', model: 'New Model', year: 2024 },
      });

      expect(result).toBeDefined();
      expect(result.metadata).toEqual({ brand: 'New Brand', model: 'New Model', year: 2024 });
    });
  });

  describeDb('deleteAsset', () => {
    itDb('deletes an Asset', async () => {
      const data = assetData();
      const created = await createAsset(data);

      const result = await deleteAsset(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAsset(created.id);
      expect(deleted).toBeNull();
    });
  });
});
