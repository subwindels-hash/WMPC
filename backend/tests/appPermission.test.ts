import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAppPermission,
  listAppPermissions,
  getAppPermission,
  getAppPermissionByKey,
  updateAppPermission,
  deleteAppPermission,
} from '../src/services/appPermission.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function appPermissionData(overrides: Partial<Parameters<typeof createAppPermission>[0]> = {}) {
  return {
    appId: 1,
    permission: `permission-${Date.now()}`,
    description: 'Test permission description',
    ...overrides,
  };
}

describeDb('AppPermission Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.appPermission.deleteMany({
      where: { permission: { contains: 'permission-' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.appPermission.deleteMany({
      where: { permission: { contains: 'permission-' } },
    });
  });

  describeDb('createAppPermission', () => {
    it('creates an App Permission with required fields', async () => {
      const data = appPermissionData();
      const result = await createAppPermission(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.app_id).toBe(data.appId);
      expect(result.permission).toBe(data.permission);
      expect(result.description).toBe(data.description);
    });

    it('creates an App Permission without description', async () => {
      const data = appPermissionData({ description: undefined });
      const result = await createAppPermission(data);

      expect(result).toBeDefined();
      expect(result.description).toBeNull();
    });

    it('creates permissions with different resource:action formats', async () => {
      const data1 = appPermissionData({ permission: 'products:read' });
      const data2 = appPermissionData({ permission: 'orders:write:all' });
      const data3 = appPermissionData({ permission: 'admin:*' });
      
      const result1 = await createAppPermission(data1);
      const result2 = await createAppPermission(data2);
      const result3 = await createAppPermission(data3);

      expect(result1.permission).toBe('products:read');
      expect(result2.permission).toBe('orders:write:all');
      expect(result3.permission).toBe('admin:*');
    });
  });

  describeDb('listAppPermissions', () => {
    it('returns an array of App Permissions', async () => {
      const results = await listAppPermissions();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by appId', async () => {
      const data = appPermissionData({ appId: 42 });
      await createAppPermission(data);

      const results = await listAppPermissions(42);
      expect(results.every(p => p.app_id === 42)).toBe(true);
    });

    it('returns permissions ordered by permission name', async () => {
      const data1 = appPermissionData({ permission: 'zebra:read' });
      const data2 = appPermissionData({ permission: 'alpha:write' });
      await createAppPermission(data1);
      await createAppPermission(data2);

      const results = await listAppPermissions();
      const permissions = results.map(r => r.permission);
      expect(permissions).toEqual([...permissions].sort());
    });
  });

  describeDb('getAppPermission', () => {
    it('retrieves a specific App Permission by ID', async () => {
      const data = appPermissionData();
      const created = await createAppPermission(data);

      const result = await getAppPermission(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.permission).toBe(data.permission);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAppPermission(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAppPermissionByKey', () => {
    it('retrieves an App Permission by app_id and permission', async () => {
      const data = appPermissionData();
      const created = await createAppPermission(data);

      const result = await getAppPermissionByKey(data.appId, data.permission);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.app_id).toBe(data.appId);
      expect(result?.permission).toBe(data.permission);
    });

    it('returns null for non-existent combination', async () => {
      const result = await getAppPermissionByKey(999, 'nonexistent');
      expect(result).toBeNull();
    });
  });

  describeDb('updateAppPermission', () => {
    it('updates an App Permission', async () => {
      const data = appPermissionData();
      const created = await createAppPermission(data);

      const result = await updateAppPermission(created.id, {
        permission: 'updated-permission',
        description: 'Updated description',
      });

      expect(result).toBeDefined();
      expect(result.permission).toBe('updated-permission');
      expect(result.description).toBe('Updated description');
    });

    it('partially updates an App Permission', async () => {
      const data = appPermissionData();
      const created = await createAppPermission(data);

      const result = await updateAppPermission(created.id, {
        description: 'New description',
      });

      expect(result).toBeDefined();
      expect(result.description).toBe('New description');
      expect(result.permission).toBe(data.permission); // Unchanged
    });
  });

  describeDb('deleteAppPermission', () => {
    it('deletes an App Permission', async () => {
      const data = appPermissionData();
      const created = await createAppPermission(data);

      const result = await deleteAppPermission(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAppPermission(created.id);
      expect(deleted).toBeNull();
    });
  });
});
