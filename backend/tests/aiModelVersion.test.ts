import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAiModelVersion,
  listAiModelVersions,
  getAiModelVersion,
  updateAiModelVersion,
  deleteAiModelVersion,
  getLatestModelVersion,
} from '../src/services/aiModelVersion.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function versionData(overrides: Partial<Parameters<typeof createAiModelVersion>[0]> = {}) {
  return {
    modelId: 1,
    version: `1.0.${Date.now()}`,
    description: 'Test model version',
    config: { learning_rate: 0.001, batch_size: 32 },
    performanceMetrics: { accuracy: 0.95, f1_score: 0.92 },
    isActive: true,
    ...overrides,
  };
}

describeDb('AI Model Version Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.aiModelVersion.deleteMany({
      where: { version: { contains: '1.0.' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.aiModelVersion.deleteMany({
      where: { version: { contains: '1.0.' } },
    });
  });

  describeDb('createAiModelVersion', () => {
    it('creates an AI model version with required fields', async () => {
      const data = versionData({ description: undefined, config: undefined, performanceMetrics: undefined });
      const result = await createAiModelVersion(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.model_id).toBe(data.modelId);
      expect(result.version).toBe(data.version);
    });

    it('creates an AI model version with all fields', async () => {
      const data = versionData();
      const result = await createAiModelVersion(data);

      expect(result).toBeDefined();
      expect(result.description).toBe(data.description);
      expect(result.config).toEqual(data.config);
      expect(result.performance_metrics).toEqual(data.performanceMetrics);
      expect(result.is_active).toBe(true);
    });

    it('creates an inactive version', async () => {
      const data = versionData({ isActive: false });
      const result = await createAiModelVersion(data);

      expect(result.is_active).toBe(false);
    });
  });

  describeDb('listAiModelVersions', () => {
    it('returns an array of AI model versions', async () => {
      const results = await listAiModelVersions();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by model ID', async () => {
      const data = versionData({ modelId: 999 });
      await createAiModelVersion(data);

      const versions = await listAiModelVersions(999);
      expect(versions.every(v => v.model_id === 999)).toBe(true);
    });

    it('filters by active status', async () => {
      const activeData = versionData({ isActive: true });
      await createAiModelVersion(activeData);

      const activeVersions = await listAiModelVersions(undefined, true);
      expect(activeVersions.every(v => v.is_active === true)).toBe(true);
    });
  });

  describeDb('getAiModelVersion', () => {
    it('retrieves a specific AI model version by ID', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const result = await getAiModelVersion(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.version).toBe(data.version);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAiModelVersion(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAiModelVersion', () => {
    it('updates an AI model version', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const result = await updateAiModelVersion(created.id, {
        version: '2.0.0',
        description: 'Updated description',
      });

      expect(result).toBeDefined();
      expect(result.version).toBe('2.0.0');
      expect(result.description).toBe('Updated description');
    });

    it('partially updates an AI model version', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const result = await updateAiModelVersion(created.id, {
        version: '1.1.0',
      });

      expect(result).toBeDefined();
      expect(result.version).toBe('1.1.0');
      expect(result.description).toBe(data.description); // Unchanged
    });

    it('updates config', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const result = await updateAiModelVersion(created.id, {
        config: { learning_rate: 0.01 },
      });

      expect(result.config).toEqual({ learning_rate: 0.01 });
    });
  });

  describeDb('deleteAiModelVersion', () => {
    it('deletes an AI model version', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const result = await deleteAiModelVersion(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAiModelVersion(created.id);
      expect(deleted).toBeNull();
    });
  });

  describeDb('getLatestModelVersion', () => {
    it('returns the latest version for a model', async () => {
      const data1 = versionData({ version: '1.0.0' });
      await createAiModelVersion(data1);
      const data2 = versionData({ version: '2.0.0' });
      await createAiModelVersion(data2);

      const latest = await getLatestModelVersion(1);

      expect(latest).toBeDefined();
      expect(latest?.version).toBe('2.0.0');
    });

    it('returns null when no versions exist for model', async () => {
      const latest = await getLatestModelVersion(999999);
      expect(latest).toBeNull();
    });
  });
});
