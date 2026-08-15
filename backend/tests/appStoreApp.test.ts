import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAppStoreApp,
  listAppStoreApps,
  getAppStoreApp,
  getAppStoreAppBySlug,
  incrementInstallCount,
  updateAppStoreApp,
  deleteAppStoreApp,
} from '../src/services/appStoreApp.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function appStoreAppData(overrides: Partial<Parameters<typeof createAppStoreApp>[0]> = {}) {
  return {
    name: `Test App ${Date.now()}`,
    slug: `test-app-${Date.now()}`,
    appType: 'marketplace',
    developer: 'Test Developer',
    version: '1.0.0',
    description: 'Test app description',
    config: { timeout: 30000 },
    permissions: ['products:read', 'orders:write'],
    rating: 4.5,
    installCount: 100,
    isVerified: false,
    isActive: true,
    ...overrides,
  };
}

describeDb('AppStoreApp Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.appStoreApp.deleteMany({
      where: { slug: { contains: 'test-app-' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.appStoreApp.deleteMany({
      where: { slug: { contains: 'test-app-' } },
    });
  });

  describeDb('createAppStoreApp', () => {
    it('creates an App Store App with required fields', async () => {
      const data = appStoreAppData();
      const result = await createAppStoreApp(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.slug).toBe(data.slug);
      expect(result.app_type).toBe('marketplace');
      expect(result.developer).toBe(data.developer);
      expect(result.version).toBe('1.0.0');
      expect(result.description).toBe(data.description);
      expect(result.config).toEqual(data.config);
      expect(result.permissions).toEqual(data.permissions);
      expect(result.rating).toBe(4.5);
      expect(result.install_count).toBe(100);
      expect(result.is_verified).toBe(false);
      expect(result.is_active).toBe(true);
    });

    it('creates an App Store App with minimal fields', async () => {
      const data = appStoreAppData({
        description: undefined,
        config: undefined,
        permissions: undefined,
        rating: undefined,
        installCount: undefined,
        isVerified: undefined,
        isActive: undefined,
      });
      const result = await createAppStoreApp(data);

      expect(result).toBeDefined();
      expect(result.description).toBeNull();
      expect(result.config).toEqual({});
      expect(result.permissions).toEqual([]);
      expect(result.rating).toBe(0.00);
      expect(result.install_count).toBe(0);
      expect(result.is_verified).toBe(false);
      expect(result.is_active).toBe(true);
    });

    it('creates apps with different types', async () => {
      const types = ['payment', 'shipping', 'erp', 'crm', 'marketing', 'ai', 'analytics', 'security', 'tax'];
      
      for (const type of types) {
        const data = appStoreAppData({ appType: type, slug: `app-${type}-${Date.now()}` });
        const result = await createAppStoreApp(data);
        expect(result.app_type).toBe(type);
      }
    });
  });

  describeDb('listAppStoreApps', () => {
    it('returns an array of App Store Apps', async () => {
      const results = await listAppStoreApps();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by appType', async () => {
      const data = appStoreAppData({ appType: 'payment', slug: `payment-app-${Date.now()}` });
      await createAppStoreApp(data);

      const results = await listAppStoreApps('payment');
      expect(results.every(a => a.app_type === 'payment')).toBe(true);
    });

    it('filters by developer', async () => {
      const data = appStoreAppData({ developer: 'Acme Corp', slug: `acme-app-${Date.now()}` });
      await createAppStoreApp(data);

      const results = await listAppStoreApps(undefined, 'Acme Corp');
      expect(results.every(a => a.developer === 'Acme Corp')).toBe(true);
    });

    it('filters by isActive status', async () => {
      const activeData = appStoreAppData({ isActive: true, slug: `active-app-${Date.now()}` });
      const inactiveData = appStoreAppData({ isActive: false, slug: `inactive-app-${Date.now()}` });
      await createAppStoreApp(activeData);
      await createAppStoreApp(inactiveData);

      const activeApps = await listAppStoreApps(undefined, undefined, true);
      expect(activeApps.every(a => a.is_active === true)).toBe(true);
    });

    it('filters by isVerified status', async () => {
      const verifiedData = appStoreAppData({ isVerified: true, slug: `verified-app-${Date.now()}` });
      const unverifiedData = appStoreAppData({ isVerified: false, slug: `unverified-app-${Date.now()}` });
      await createAppStoreApp(verifiedData);
      await createAppStoreApp(unverifiedData);

      const verifiedApps = await listAppStoreApps(undefined, undefined, undefined, true);
      expect(verifiedApps.every(a => a.is_verified === true)).toBe(true);
    });
  });

  describeDb('getAppStoreApp', () => {
    it('retrieves a specific App Store App by ID', async () => {
      const data = appStoreAppData();
      const created = await createAppStoreApp(data);

      const result = await getAppStoreApp(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
      expect(result?.slug).toBe(data.slug);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAppStoreApp(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAppStoreAppBySlug', () => {
    it('retrieves an App Store App by slug', async () => {
      const data = appStoreAppData();
      const created = await createAppStoreApp(data);

      const result = await getAppStoreAppBySlug(data.slug);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.slug).toBe(data.slug);
    });

    it('returns null for non-existent slug', async () => {
      const result = await getAppStoreAppBySlug('nonexistent-slug');
      expect(result).toBeNull();
    });
  });

  describeDb('incrementInstallCount', () => {
    it('increments the install count', async () => {
      const data = appStoreAppData({ installCount: 10 });
      const created = await createAppStoreApp(data);

      const result = await incrementInstallCount(created.id);

      expect(result).toBeDefined();
      expect(result.install_count).toBe(11);
    });

    it('increments from zero', async () => {
      const data = appStoreAppData({ installCount: 0, slug: `zero-app-${Date.now()}` });
      const created = await createAppStoreApp(data);

      const result = await incrementInstallCount(created.id);

      expect(result).toBeDefined();
      expect(result.install_count).toBe(1);
    });
  });

  describeDb('updateAppStoreApp', () => {
    it('updates an App Store App', async () => {
      const data = appStoreAppData();
      const created = await createAppStoreApp(data);

      const result = await updateAppStoreApp(created.id, {
        name: 'Updated App Name',
        version: '2.0.0',
        isVerified: true,
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated App Name');
      expect(result.version).toBe('2.0.0');
      expect(result.is_verified).toBe(true);
      expect(result.is_active).toBe(false);
    });

    it('partially updates an App Store App', async () => {
      const data = appStoreAppData();
      const created = await createAppStoreApp(data);

      const result = await updateAppStoreApp(created.id, {
        rating: 4.8,
      });

      expect(result).toBeDefined();
      expect(result.rating).toBe(4.8);
      expect(result.name).toBe(data.name); // Unchanged
      expect(result.version).toBe(data.version); // Unchanged
    });
  });

  describeDb('deleteAppStoreApp', () => {
    it('deletes an App Store App', async () => {
      const data = appStoreAppData();
      const created = await createAppStoreApp(data);

      const result = await deleteAppStoreApp(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAppStoreApp(created.id);
      expect(deleted).toBeNull();
    });
  });
});
