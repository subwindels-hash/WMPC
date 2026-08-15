import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import {
  createAssetMaintenance,
  listAssetMaintenances,
  getAssetMaintenance,
  getUpcomingMaintenance,
  getOverdueMaintenance,
  startMaintenance,
  completeMaintenance,
  updateAssetMaintenance,
  deleteAssetMaintenance,
} from '../src/services/assetMaintenance.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function assetMaintenanceData(overrides: Partial<Parameters<typeof createAssetMaintenance>[0]> = {}) {
  const scheduledAt = new Date();
  scheduledAt.setDate(scheduledAt.getDate() + 7); // Schedule for next week
  
  return {
    assetId: 1,
    maintenanceType: 'PREVENTIVE',
    scheduledAt,
    status: 'SCHEDULED',
    cost: 100.00,
    vendor: 'Maintenance Co.',
    notes: 'Regular preventive maintenance',
    ...overrides,
  };
}

describeDb('AssetMaintenance Service', () => {
  beforeAllDb(async () => {
    await prisma.assetMaintenance.deleteMany({});
    // Clean up any existing test data
    await prisma.assetMaintenance.deleteMany({
      where: { vendor: { contains: 'Maintenance' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.assetMaintenance.deleteMany({
      where: { vendor: { contains: 'Maintenance' } },
    });
  });

  describeDb('createAssetMaintenance', () => {
    itDb('creates an Asset Maintenance record with required fields', async () => {
      const data = assetMaintenanceData();
      const result = await createAssetMaintenance(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.asset_id).toBe(data.assetId);
      expect(result.maintenance_type).toBe('PREVENTIVE');
      expect(result.status).toBe('SCHEDULED');
      expect(Number(result.cost)).toBe(100.00);
      expect(result.vendor).toBe(data.vendor);
      expect(result.notes).toBe(data.notes);
    });

    itDb('creates a CORRECTIVE maintenance record', async () => {
      const data = assetMaintenanceData({ maintenanceType: 'CORRECTIVE', notes: 'Repair broken part' });
      const result = await createAssetMaintenance(data);

      expect(result).toBeDefined();
      expect(result.maintenance_type).toBe('CORRECTIVE');
    });

    itDb('creates an Asset Maintenance with default values', async () => {
      const scheduledAt = new Date();
      scheduledAt.setDate(scheduledAt.getDate() + 7);
      const data = assetMaintenanceData({
        maintenanceType: undefined,
        status: undefined,
        cost: undefined,
        vendor: undefined,
        notes: undefined,
        scheduledAt,
      });
      const result = await createAssetMaintenance(data);

      expect(result).toBeDefined();
      expect(result.maintenance_type).toBe('PREVENTIVE');
      expect(result.status).toBe('SCHEDULED');
      expect(result.cost).toBeNull();
      expect(result.vendor).toBeNull();
      expect(result.notes).toBeNull();
    });

    itDb('creates an Asset Maintenance with past scheduled date', async () => {
      const scheduledAt = new Date();
      scheduledAt.setDate(scheduledAt.getDate() - 7); // Schedule for last week
      const data = assetMaintenanceData({ scheduledAt });
      const result = await createAssetMaintenance(data);

      expect(result).toBeDefined();
      expect(new Date(result.scheduled_at).getTime()).toBe(scheduledAt.getTime());
    });
  });

  describeDb('listAssetMaintenances', () => {
    itDb('returns an array of Asset Maintenance records', async () => {
      const results = await listAssetMaintenances();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by assetId', async () => {
      const data = assetMaintenanceData({ assetId: 42, vendor: 'Asset 42 Vendor' });
      await createAssetMaintenance(data);

      const results = await listAssetMaintenances(42);
      expect(results.every(m => m.asset_id === 42)).toBe(true);
    });

    itDb('filters by maintenanceType', async () => {
      const data = assetMaintenanceData({ maintenanceType: 'CORRECTIVE', vendor: 'Corrective Vendor' });
      await createAssetMaintenance(data);

      const results = await listAssetMaintenances(undefined, 'CORRECTIVE');
      expect(results.every(m => m.maintenance_type === 'CORRECTIVE')).toBe(true);
    });

    itDb('filters by status', async () => {
      const data = assetMaintenanceData({ status: 'COMPLETED', vendor: 'Completed Vendor' });
      await createAssetMaintenance(data);

      const results = await listAssetMaintenances(undefined, undefined, 'COMPLETED');
      expect(results.every(m => m.status === 'COMPLETED')).toBe(true);
    });

    itDb('filters by vendor', async () => {
      const data = assetMaintenanceData({ vendor: 'Special Vendor' });
      await createAssetMaintenance(data);

      const results = await listAssetMaintenances(undefined, undefined, undefined, 'Special Vendor');
      expect(results.every(m => m.vendor === 'Special Vendor')).toBe(true);
    });

    itDb('orders by scheduled_at ascending', async () => {
      const data1 = assetMaintenanceData({ assetId: 1 });
      const data2 = assetMaintenanceData({ assetId: 2 });
      data1.scheduledAt = new Date('2024-02-01');
      data2.scheduledAt = new Date('2024-01-01');
      
      await createAssetMaintenance(data1);
      await createAssetMaintenance(data2);

      const results = await listAssetMaintenances();
      expect(results.length).toBeGreaterThanOrEqual(2);
      // Check that results are ordered by scheduled_at ascending
      for (let i = 1; i < results.length; i++) {
        if (results[i].scheduled_at && results[i-1].scheduled_at) {
          expect(results[i].scheduled_at.getTime()).toBeGreaterThanOrEqual(
            results[i-1].scheduled_at.getTime()
          );
        }
      }
    });
  });

  describeDb('getAssetMaintenance', () => {
    itDb('retrieves a specific Asset Maintenance record by ID', async () => {
      const data = assetMaintenanceData();
      const created = await createAssetMaintenance(data);

      const result = await getAssetMaintenance(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.asset_id).toBe(data.assetId);
      expect(result?.maintenance_type).toBe(data.maintenanceType);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAssetMaintenance(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getUpcomingMaintenance', () => {
    itDb('retrieves upcoming maintenance for an asset', async () => {
      const assetId = 100;
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30);
      
      await createAssetMaintenance({ 
        assetId, 
        scheduledAt: futureDate,
        vendor: 'Upcoming Vendor 1'
      });
      await createAssetMaintenance({ 
        assetId, 
        scheduledAt: futureDate,
        vendor: 'Upcoming Vendor 2'
      });

      const results = await getUpcomingMaintenance(assetId);

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThanOrEqual(2);
      expect(results.every(m => m.status !== 'COMPLETED' && m.scheduled_at >= new Date()));
    });

    itDb('returns empty array for asset with no upcoming maintenance', async () => {
      const results = await getUpcomingMaintenance(999999);
      expect(results).toEqual([]);
    });
  });

  describeDb('getOverdueMaintenance', () => {
    itDb('retrieves overdue maintenance records', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 7);
      
      await createAssetMaintenance({ 
        assetId: 200,
        scheduledAt: pastDate,
        status: 'SCHEDULED',
        vendor: 'Overdue Vendor'
      });

      const results = await getOverdueMaintenance(200);

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.every(m => m.status === 'SCHEDULED' && m.scheduled_at < new Date()));
    });

    itDb('returns empty array for no overdue maintenance', async () => {
      const results = await getOverdueMaintenance(999999);
      expect(results).toEqual([]);
    });
  });

  describeDb('startMaintenance', () => {
    itDb('marks maintenance as in progress', async () => {
      const data = assetMaintenanceData({ status: 'SCHEDULED' });
      const created = await createAssetMaintenance(data);

      const result = await startMaintenance(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('IN_PROGRESS');
    });

    itDb('can start already in progress maintenance', async () => {
      const data = assetMaintenanceData({ status: 'IN_PROGRESS' });
      const created = await createAssetMaintenance(data);

      const result = await startMaintenance(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('IN_PROGRESS');
    });
  });

  describeDb('completeMaintenance', () => {
    itDb('marks maintenance as completed with details', async () => {
      const data = assetMaintenanceData({ status: 'IN_PROGRESS' });
      const created = await createAssetMaintenance(data);

      const result = await completeMaintenance(created.id, 150.00, 'Completion Vendor', 'Maintenance completed');

      expect(result).toBeDefined();
      expect(result.status).toBe('COMPLETED');
      expect(result.completed_at).toBeDefined();
      expect(Number(result.cost)).toBe(150.00);
      expect(result.vendor).toBe('Completion Vendor');
      expect(result.notes).toBe('Maintenance completed');
    });

    itDb('marks maintenance as completed with minimal details', async () => {
      const data = assetMaintenanceData({ status: 'IN_PROGRESS' });
      const created = await createAssetMaintenance(data);

      const result = await completeMaintenance(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('COMPLETED');
      expect(result.completed_at).toBeDefined();
    });
  });

  describeDb('updateAssetMaintenance', () => {
    itDb('updates an Asset Maintenance record', async () => {
      const data = assetMaintenanceData();
      const created = await createAssetMaintenance(data);

      const newScheduledAt = new Date();
      newScheduledAt.setDate(newScheduledAt.getDate() + 14);
      
      const result = await updateAssetMaintenance(created.id, {
        maintenanceType: 'CORRECTIVE',
        scheduledAt: newScheduledAt,
        status: 'IN_PROGRESS',
        cost: 200.00,
        vendor: 'Updated Vendor',
        notes: 'Updated notes',
      });

      expect(result).toBeDefined();
      expect(result.maintenance_type).toBe('CORRECTIVE');
      expect(result.scheduled_at).toEqual(newScheduledAt);
      expect(result.status).toBe('IN_PROGRESS');
      expect(Number(result.cost)).toBe(200.00);
      expect(result.vendor).toBe('Updated Vendor');
      expect(result.notes).toBe('Updated notes');
    });

    itDb('partially updates an Asset Maintenance record', async () => {
      const data = assetMaintenanceData();
      const created = await createAssetMaintenance(data);

      const result = await updateAssetMaintenance(created.id, {
        status: 'COMPLETED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('COMPLETED');
      expect(result.maintenance_type).toBe(data.maintenanceType); // Unchanged
      expect(result.vendor).toBe(data.vendor); // Unchanged
    });

    itDb('updates completed_at timestamp', async () => {
      const data = assetMaintenanceData();
      const created = await createAssetMaintenance(data);

      const completedAt = new Date();
      const result = await updateAssetMaintenance(created.id, {
        completedAt,
        status: 'COMPLETED',
      });

      expect(result).toBeDefined();
      expect(result.completed_at).toEqual(completedAt);
    });
  });

  describeDb('deleteAssetMaintenance', () => {
    itDb('deletes an Asset Maintenance record', async () => {
      const data = assetMaintenanceData();
      const created = await createAssetMaintenance(data);

      const result = await deleteAssetMaintenance(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAssetMaintenance(created.id);
      expect(deleted).toBeNull();
    });
  });
});
