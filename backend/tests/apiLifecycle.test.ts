import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createApiLifecycle,
  listApiLifecycles,
  getApiLifecycle,
  getApiLifecycleByVersion,
  updateApiLifecycle,
  deleteApiLifecycle,
} from '../src/services/apiLifecycle.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function apiLifecycleData(overrides: Partial<Parameters<typeof createApiLifecycle>[0]> = {}) {
  return {
    apiId: 1,
    version: `v1.${uniq()}`,
    stage: 'DEVELOPMENT',
    status: 'DRAFT',
    ...overrides,
  };
}

describeDb('ApiLifecycle Service', () => {
  beforeAllDb(async () => {
    await prisma.apiLifecycle.deleteMany({});
    // Clean up any existing test data
    await prisma.apiLifecycle.deleteMany({
      where: { version: { contains: 'v1.' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.apiLifecycle.deleteMany({
      where: { version: { contains: 'v1.' } },
    });
  });

  describeDb('createApiLifecycle', () => {
    itDb('creates an API Lifecycle entry with required fields', async () => {
      const data = apiLifecycleData();
      const result = await createApiLifecycle(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.api_id).toBe(data.apiId);
      expect(result.version).toBe(data.version);
      expect(result.stage).toBe(data.stage);
      expect(result.status).toBe('DRAFT');
    });

    itDb('creates an API Lifecycle entry with custom status', async () => {
      const data = apiLifecycleData({ status: 'PUBLISHED' });
      const result = await createApiLifecycle(data);

      expect(result).toBeDefined();
      expect(result.status).toBe('PUBLISHED');
    });

    itDb('creates an API Lifecycle entry with published date', async () => {
      const now = new Date();
      const data = apiLifecycleData({ publishedAt: now });
      const result = await createApiLifecycle(data);

      expect(result).toBeDefined();
      expect(result.published_at).toEqual(now);
    });
  });

  describeDb('listApiLifecycles', () => {
    itDb('returns an array of API Lifecycle entries', async () => {
      const results = await listApiLifecycles();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by apiId', async () => {
      const data = apiLifecycleData({ apiId: 42 });
      await createApiLifecycle(data);

      const results = await listApiLifecycles(42);
      expect(results.every(l => l.api_id === 42)).toBe(true);
    });

    itDb('filters by stage', async () => {
      const data = apiLifecycleData({ stage: 'PRODUCTION' });
      await createApiLifecycle(data);

      const results = await listApiLifecycles(undefined, 'PRODUCTION');
      expect(results.every(l => l.stage === 'PRODUCTION')).toBe(true);
    });

    itDb('filters by status', async () => {
      const data = apiLifecycleData({ status: 'DEPRECATED' });
      await createApiLifecycle(data);

      const results = await listApiLifecycles(undefined, undefined, 'DEPRECATED');
      expect(results.every(l => l.status === 'DEPRECATED')).toBe(true);
    });
  });

  describeDb('getApiLifecycle', () => {
    itDb('retrieves a specific API Lifecycle entry by ID', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const result = await getApiLifecycle(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.version).toBe(data.version);
      expect(result?.stage).toBe(data.stage);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getApiLifecycle(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getApiLifecycleByVersion', () => {
    itDb('retrieves an API Lifecycle entry by api_id and version', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const result = await getApiLifecycleByVersion(data.apiId, data.version);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.api_id).toBe(data.apiId);
      expect(result?.version).toBe(data.version);
    });

    itDb('returns null for non-existent combination', async () => {
      const result = await getApiLifecycleByVersion(999, 'nonexistent');
      expect(result).toBeNull();
    });
  });

  describeDb('updateApiLifecycle', () => {
    itDb('updates an API Lifecycle entry', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const result = await updateApiLifecycle(created.id, {
        version: `v2.0-${uniq()}`,
        stage: 'STAGING',
        status: 'READY',
      });

      expect(result).toBeDefined();
      expect(result.version).toContain('v2.0');
      expect(result.stage).toBe('STAGING');
      expect(result.status).toBe('READY');
    });

    itDb('partially updates an API Lifecycle entry', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const result = await updateApiLifecycle(created.id, {
        status: 'ARCHIVED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('ARCHIVED');
      expect(result.version).toBe(data.version); // Unchanged
      expect(result.stage).toBe(data.stage); // Unchanged
    });

    itDb('updates publishedAt timestamp', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const now = new Date();
      const result = await updateApiLifecycle(created.id, {
        publishedAt: now,
      });

      expect(result).toBeDefined();
      expect(result.published_at).toEqual(now);
    });
  });

  describeDb('deleteApiLifecycle', () => {
    itDb('deletes an API Lifecycle entry', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const result = await deleteApiLifecycle(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getApiLifecycle(created.id);
      expect(deleted).toBeNull();
    });
  });
});
