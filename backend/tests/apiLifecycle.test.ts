import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createApiLifecycle,
  listApiLifecycles,
  getApiLifecycle,
  getApiLifecycleByVersion,
  updateApiLifecycle,
  deleteApiLifecycle,
} from '../src/services/apiLifecycle.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function apiLifecycleData(overrides: Partial<Parameters<typeof createApiLifecycle>[0]> = {}) {
  return {
    apiId: 1,
    version: `v1.${Date.now()}`,
    stage: 'DEVELOPMENT',
    status: 'DRAFT',
    ...overrides,
  };
}

describeDb('ApiLifecycle Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.apiLifecycle.deleteMany({
      where: { version: { contains: 'v1.' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.apiLifecycle.deleteMany({
      where: { version: { contains: 'v1.' } },
    });
  });

  describeDb('createApiLifecycle', () => {
    it('creates an API Lifecycle entry with required fields', async () => {
      const data = apiLifecycleData();
      const result = await createApiLifecycle(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.api_id).toBe(data.apiId);
      expect(result.version).toBe(data.version);
      expect(result.stage).toBe(data.stage);
      expect(result.status).toBe('DRAFT');
    });

    it('creates an API Lifecycle entry with custom status', async () => {
      const data = apiLifecycleData({ status: 'PUBLISHED' });
      const result = await createApiLifecycle(data);

      expect(result).toBeDefined();
      expect(result.status).toBe('PUBLISHED');
    });

    it('creates an API Lifecycle entry with published date', async () => {
      const now = new Date();
      const data = apiLifecycleData({ publishedAt: now });
      const result = await createApiLifecycle(data);

      expect(result).toBeDefined();
      expect(result.published_at).toEqual(now);
    });
  });

  describeDb('listApiLifecycles', () => {
    it('returns an array of API Lifecycle entries', async () => {
      const results = await listApiLifecycles();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by apiId', async () => {
      const data = apiLifecycleData({ apiId: 42 });
      await createApiLifecycle(data);

      const results = await listApiLifecycles(42);
      expect(results.every(l => l.api_id === 42)).toBe(true);
    });

    it('filters by stage', async () => {
      const data = apiLifecycleData({ stage: 'PRODUCTION' });
      await createApiLifecycle(data);

      const results = await listApiLifecycles(undefined, 'PRODUCTION');
      expect(results.every(l => l.stage === 'PRODUCTION')).toBe(true);
    });

    it('filters by status', async () => {
      const data = apiLifecycleData({ status: 'DEPRECATED' });
      await createApiLifecycle(data);

      const results = await listApiLifecycles(undefined, undefined, 'DEPRECATED');
      expect(results.every(l => l.status === 'DEPRECATED')).toBe(true);
    });
  });

  describeDb('getApiLifecycle', () => {
    it('retrieves a specific API Lifecycle entry by ID', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const result = await getApiLifecycle(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.version).toBe(data.version);
      expect(result?.stage).toBe(data.stage);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getApiLifecycle(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getApiLifecycleByVersion', () => {
    it('retrieves an API Lifecycle entry by api_id and version', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const result = await getApiLifecycleByVersion(data.apiId, data.version);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.api_id).toBe(data.apiId);
      expect(result?.version).toBe(data.version);
    });

    it('returns null for non-existent combination', async () => {
      const result = await getApiLifecycleByVersion(999, 'nonexistent');
      expect(result).toBeNull();
    });
  });

  describeDb('updateApiLifecycle', () => {
    it('updates an API Lifecycle entry', async () => {
      const data = apiLifecycleData();
      const created = await createApiLifecycle(data);

      const result = await updateApiLifecycle(created.id, {
        version: 'v2.0',
        stage: 'STAGING',
        status: 'READY',
      });

      expect(result).toBeDefined();
      expect(result.version).toBe('v2.0');
      expect(result.stage).toBe('STAGING');
      expect(result.status).toBe('READY');
    });

    it('partially updates an API Lifecycle entry', async () => {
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

    it('updates publishedAt timestamp', async () => {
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
    it('deletes an API Lifecycle entry', async () => {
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
