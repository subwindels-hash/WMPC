import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createAppStoreVersion,
  listAppStoreVersions,
  getAppStoreVersion,
  getAppStoreVersionByKey,
  getLatestVersion,
  updateAppStoreVersion,
  deleteAppStoreVersion,
} from '../src/services/appStoreVersion.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function appStoreVersionData(overrides: Partial<Parameters<typeof createAppStoreVersion>[0]> = {}) {
  return {
    appId: 1,
    version: `v1.${uniq()}.0`,
    changelog: 'Initial release',
    fileUrl: 'https://example.com/app-v1.0.0.zip',
    isActive: true,
    ...overrides,
  };
}

describeDb('AppStoreVersion Service', () => {
  beforeAllDb(async () => {
    await prisma.appStoreVersion.deleteMany({});
    // Clean up any existing test data
    await prisma.appStoreVersion.deleteMany({
      where: { version: { contains: 'v1.' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.appStoreVersion.deleteMany({
      where: { version: { contains: 'v1.' } },
    });
  });

  describeDb('createAppStoreVersion', () => {
    itDb('creates an App Store Version with required fields', async () => {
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

    itDb('creates an App Store Version without optional fields', async () => {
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

    itDb('creates versions with semantic versioning', async () => {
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
    itDb('returns an array of App Store Versions', async () => {
      const results = await listAppStoreVersions();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by appId', async () => {
      const data = appStoreVersionData({ appId: 42, version: `v42.${uniq()}` });
      await createAppStoreVersion(data);

      const results = await listAppStoreVersions(42);
      expect(results.every(v => v.app_id === 42)).toBe(true);
    });

    itDb('filters by isActive status', async () => {
      const activeData = appStoreVersionData({ isActive: true, version: `active-${uniq()}` });
      const inactiveData = appStoreVersionData({ isActive: false, version: `inactive-${uniq()}` });
      await createAppStoreVersion(activeData);
      await createAppStoreVersion(inactiveData);

      const activeVersions = await listAppStoreVersions(undefined, true);
      expect(activeVersions.every(v => v.is_active === true)).toBe(true);
    });

    itDb('orders by app_id ascending and version descending', async () => {
      const data1 = appStoreVersionData({ appId: 2, version: `1.0.0-${uniq()}` });
      const data2 = appStoreVersionData({ appId: 1, version: `2.0.0-${uniq()}` });
      const data3 = appStoreVersionData({ appId: 1, version: `1.0.0-${uniq()}` });
      const created = await Promise.all([
        createAppStoreVersion(data1),
        createAppStoreVersion(data2),
        createAppStoreVersion(data3),
      ]);

      const results = await listAppStoreVersions();
      // Scope the ordering check to the trio created here: the result set also
      // contains sibling tests' rows with mixed version formats ('v1.x' sorts
      // above '2.0.0' as a string), which makes a global assertion meaningless.
      const ids = new Set(created.map((v) => v.id));
      const trio = results.filter((v) => ids.has(v.id));
      expect(trio.length).toBe(3);
      // app_id ascending: app 1 rows come before the app 2 row
      const app2Index = trio.findIndex((v) => v.app_id === 2);
      const app1Versions = trio.filter((v) => v.app_id === 1);
      expect(app1Versions.length).toBe(2);
      // within app 1, version descending: '2.0.0-…' precedes '1.0.0-…'
      const idx2 = app1Versions.findIndex((v) => v.version.startsWith('2.0.0'));
      const idx1 = app1Versions.findIndex((v) => v.version.startsWith('1.0.0'));
      expect(idx2).toBeLessThan(idx1);
      expect(app2Index).toBeGreaterThan(idx2);
      expect(app2Index).toBeGreaterThan(idx1);
    });
  });

  describeDb('getAppStoreVersion', () => {
    itDb('retrieves a specific App Store Version by ID', async () => {
      const data = appStoreVersionData();
      const created = await createAppStoreVersion(data);

      const result = await getAppStoreVersion(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.version).toBe(data.version);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAppStoreVersion(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAppStoreVersionByKey', () => {
    itDb('retrieves an App Store Version by app_id and version', async () => {
      const data = appStoreVersionData();
      const created = await createAppStoreVersion(data);

      const result = await getAppStoreVersionByKey(data.appId, data.version);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.app_id).toBe(data.appId);
      expect(result?.version).toBe(data.version);
    });

    itDb('returns null for non-existent combination', async () => {
      const result = await getAppStoreVersionByKey(999, 'nonexistent');
      expect(result).toBeNull();
    });
  });

  describeDb('getLatestVersion', () => {
    itDb('retrieves the latest version for an app', async () => {
      const appId = 100;
      await createAppStoreVersion({ appId, version: '1.0.0' });
      await createAppStoreVersion({ appId, version: '1.1.0' });
      await createAppStoreVersion({ appId, version: '2.0.0' });

      const result = await getLatestVersion(appId);

      expect(result).toBeDefined();
      expect(result?.version).toBe('2.0.0');
    });

    itDb('returns null for app with no versions', async () => {
      const result = await getLatestVersion(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAppStoreVersion', () => {
    itDb('updates an App Store Version', async () => {
      const data = appStoreVersionData();
      const created = await createAppStoreVersion(data);

      const updatedVersion = `2.0.0-${uniq()}`;
      const result = await updateAppStoreVersion(created.id, {
        version: updatedVersion,
        changelog: 'Major update',
        fileUrl: 'https://example.com/app-v2.0.0.zip',
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.version).toBe(updatedVersion);
      expect(result.changelog).toBe('Major update');
      expect(result.file_url).toBe('https://example.com/app-v2.0.0.zip');
      expect(result.is_active).toBe(false);
    });

    itDb('partially updates an App Store Version', async () => {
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
    itDb('deletes an App Store Version', async () => {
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
