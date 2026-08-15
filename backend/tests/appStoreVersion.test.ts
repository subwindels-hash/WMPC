import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAppStoreVersion,
  listAppStoreVersions,
  getAppStoreVersion,
  getAppStoreVersionByKey,
  getLatestVersion,
  updateAppStoreVersion,
  deleteAppStoreVersion,
} from '../src/services/appStoreVersion.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function appStoreVersionData(overrides: Partial<Parameters<typeof createAppStoreVersion>[0]> = {}) {
  return {
    appId: 1,
    version: `v1.${Date.now()}.0`,
    changelog: 'Initial release',
    fileUrl: 'https://example.com/app-v1.0.0.zip',
    isActive: true,
    ...overrides,
  };
}

describeDb('AppStoreVersion Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.appStoreVersion.deleteMany({
      where: { version: { contains: 'v1.' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.appStoreVersion.deleteMany({
      where: { version: { contains: 'v1.' } },
    });
  });

  describeDb('createAppStoreVersion', () => {
    it('creates an App Store Version with required fields', async () => {
      const data = appStoreVersionData();
      const result = await createAppStoreVersion(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.app_id).toBe(data.appId);
      expect(result.version).toBe(data.version);
      expect(result.changelog).toBe(data.changelog);
      expect(result.file_url).toBe(data.fileUrl);
      expect(result.is_active).toBe(true);
    });

    it('creates an App Store Version without optional fields', async () => {
      const data = appStoreVersionData({
        changelog: undefined,
        fileUrl: undefined,
        isActive: undefined,
      });
      const result = await createAppStoreVersion(data);

      expect(result).toBeDefined();
      expect(result.changelog).toBeNull();
      expect(result.file_url).toBeNull();
      expect(result.is_active).toBe(true);
    });

    it('creates versions with semantic versioning', async () => {
      const versions = ['1.0.0', '1.1.0', '2.0.0', '2.1.0-beta.1'];
      
      for (const version of versions) {
        const data = appStoreVersionData({ version, appId: 1 });
        // Skip if version already exists for this app
        const existing = await prisma.appStoreVersion.findUnique({
          where: { app_id_version: { app_id: 1, version } },
        });
        if (!existing) {
          const result = await createAppStoreVersion(data);
          expect(result.version).toBe(version);
        }
      }
    });
  });

  describeDb('listAppStoreVersions', () => {
    it('returns an array of App Store Versions', async () => {
      const results = await listAppStoreVersions();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by appId', async () => {
      const data = appStoreVersionData({ appId: 42, version: `v42.${Date.now()}` });
      await createAppStoreVersion(data);

      const results = await listAppStoreVersions(42);
      expect(results.every(v => v.app_id === 42)).toBe(true);
    });

    it('filters by isActive status', async () => {
      const activeData = appStoreVersionData({ isActive: true, version: `active-${Date.now()}` });
      const inactiveData = appStoreVersionData({ isActive: false, version: `inactive-${Date.now()}` });
      await createAppStoreVersion(activeData);
      await createAppStoreVersion(inactiveData);

      const activeVersions = await listAppStoreVersions(undefined, true);
      expect(activeVersions.every(v => v.is_active === true)).toBe(true);
    });

    it('orders by app_id ascending and version descending', async () => {
      const data1 = appStoreVersionData({ appId: 2, version: '1.0.0' });
      const data2 = appStoreVersionData({ appId: 1, version: '2.0.0' });
      const data3 = appStoreVersionData({ appId: 1, version: '1.0.0' });
      await createAppStoreVersion(data1);
      await createAppStoreVersion(data2);
      await createAppStoreVersion(data3);

      const results = await listAppStoreVersions();
      // Check ordering: app_id ascending, then version descending within each app
      for (let i = 1; i < results.length; i++) {
        if (results[i].app_id < results[i - 1].app_id) {
          // Should not happen - app_id should be ascending
          expect(false).toBe(true);
        }
        if (results[i].app_id === results[i - 1].app_id) {
          // Within same app, version should be descending
          expect(results[i].version >= results[i - 1].version).toBe(true);
        }
      }
    });
  });

  describeDb('getAppStoreVersion', () => {
    it('retrieves a specific App Store Version by ID', async () => {
      const data = appStoreVersionData();
      const created = await createAppStoreVersion(data);

      const result = await getAppStoreVersion(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.version).toBe(data.version);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAppStoreVersion(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAppStoreVersionByKey', () => {
    it('retrieves an App Store Version by app_id and version', async () => {
      const data = appStoreVersionData();
      const created = await createAppStoreVersion(data);

      const result = await getAppStoreVersionByKey(data.appId, data.version);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.app_id).toBe(data.appId);
      expect(result?.version).toBe(data.version);
    });

    it('returns null for non-existent combination', async () => {
      const result = await getAppStoreVersionByKey(999, 'nonexistent');
      expect(result).toBeNull();
    });
  });

  describeDb('getLatestVersion', () => {
    it('retrieves the latest version for an app', async () => {
      const appId = 100;
      await createAppStoreVersion({ appId, version: '1.0.0' });
      await createAppStoreVersion({ appId, version: '1.1.0' });
      await createAppStoreVersion({ appId, version: '2.0.0' });

      const result = await getLatestVersion(appId);

      expect(result).toBeDefined();
      expect(result?.version).toBe('2.0.0');
    });

    it('returns null for app with no versions', async () => {
      const result = await getLatestVersion(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAppStoreVersion', () => {
    it('updates an App Store Version', async () => {
      const data = appStoreVersionData();
      const created = await createAppStoreVersion(data);

      const result = await updateAppStoreVersion(created.id, {
        version: '2.0.0',
        changelog: 'Major update',
        fileUrl: 'https://example.com/app-v2.0.0.zip',
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.version).toBe('2.0.0');
      expect(result.changelog).toBe('Major update');
      expect(result.file_url).toBe('https://example.com/app-v2.0.0.zip');
      expect(result.is_active).toBe(false);
    });

    it('partially updates an App Store Version', async () => {
      const data = appStoreVersionData();
      const created = await createAppStoreVersion(data);

      const result = await updateAppStoreVersion(created.id, {
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.is_active).toBe(false);
      expect(result.version).toBe(data.version); // Unchanged
      expect(result.changelog).toBe(data.changelog); // Unchanged
    });
  });

  describeDb('deleteAppStoreVersion', () => {
    it('deletes an App Store Version', async () => {
      const data = appStoreVersionData();
      const created = await createAppStoreVersion(data);

      const result = await deleteAppStoreVersion(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAppStoreVersion(created.id);
      expect(deleted).toBeNull();
    });
  });
});
