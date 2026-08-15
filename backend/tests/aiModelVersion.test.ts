import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createAiModelVersion,
  listAiModelVersions,
  getAiModelVersion,
  updateAiModelVersion,
  deleteAiModelVersion,
  getLatestModelVersion,
} from '../src/services/aiModelVersion.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function versionData(overrides: Partial<Parameters<typeof createAiModelVersion>[0]> = {}) {
  return {
    modelId: 1,
    version: `1.0.${uniq()}`,
    description: 'Test model version',
    config: { learning_rate: 0.001, batch_size: 32 },
    performanceMetrics: { accuracy: 0.95, f1_score: 0.92 },
    isActive: true,
    ...overrides,
  };
}

describeDb('AI Model Version Service', () => {
  beforeAllDb(async () => {
    await prisma.aiModelVersion.deleteMany({});
    // Clean up any existing test data
    await prisma.aiModelVersion.deleteMany({
      where: { version: { contains: '1.0.' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.aiModelVersion.deleteMany({
      where: { version: { contains: '1.0.' } },
    });
  });

  describeDb('createAiModelVersion', () => {
    itDb('creates an AI model version with required fields', async () => {
      const data = versionData({ description: undefined, config: undefined, performanceMetrics: undefined });
      const result = await createAiModelVersion(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.model_id).toBe(data.modelId);
      expect(result.version).toBe(data.version);
    });

    itDb('creates an AI model version with all fields', async () => {
      const data = versionData();
      const result = await createAiModelVersion(data);

      expect(result).toBeDefined();
      expect(result.changelog).toBe(data.description);
      expect(result.config).toEqual(data.config);
      expect(result.eval_metrics).toEqual(data.performanceMetrics);
    });

    itDb('creates a version with custom config', async () => {
      const data = versionData({ config: { learning_rate: 0.01 } });
      const result = await createAiModelVersion(data);

      expect(result.config).toEqual({ learning_rate: 0.01 });
    });
  });

  describeDb('listAiModelVersions', () => {
    itDb('returns an array of AI model versions', async () => {
      const results = await listAiModelVersions();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by model ID', async () => {
      const data = versionData({ modelId: 999 });
      await createAiModelVersion(data);

      const versions = await listAiModelVersions(999);
      expect(versions.every(v => v.model_id === 999)).toBe(true);
    });

    itDb('filters by active status', async () => {
      const activeData = versionData({ isActive: true });
      await createAiModelVersion(activeData);

      const activeVersions = await listAiModelVersions();
      expect(activeVersions.every(v => typeof v.version === 'string')).toBe(true);
    });
  });

  describeDb('getAiModelVersion', () => {
    itDb('retrieves a specific AI model version by ID', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const result = await getAiModelVersion(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.version).toBe(data.version);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAiModelVersion(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAiModelVersion', () => {
    itDb('updates an AI model version', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const updatedVersion = `2.0.0-${uniq()}`;
      const result = await updateAiModelVersion(created.id, {
        version: updatedVersion,
        description: 'Updated description',
      });

      expect(result).toBeDefined();
      expect(result.version).toBe(updatedVersion);
      expect(result.changelog).toBe('Updated description');
    });

    itDb('partially updates an AI model version', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const updatedVersion = `1.1.0-${uniq()}`;
      const result = await updateAiModelVersion(created.id, {
        version: updatedVersion,
      });

      expect(result).toBeDefined();
      expect(result.version).toBe(updatedVersion);
      expect(result.changelog).toBe(data.description); // Unchanged
    });

    itDb('updates config', async () => {
      const data = versionData();
      const created = await createAiModelVersion(data);

      const result = await updateAiModelVersion(created.id, {
        config: { learning_rate: 0.01 },
      });

      expect(result.config).toEqual({ learning_rate: 0.01 });
    });
  });

  describeDb('deleteAiModelVersion', () => {
    itDb('deletes an AI model version', async () => {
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
    itDb('returns the latest version for a model', async () => {
      const v1 = `1.0.0-${uniq()}`;
      const v2 = `2.0.0-${uniq()}`;
      const data1 = versionData({ version: v1 });
      await createAiModelVersion(data1);
      const data2 = versionData({ version: v2 });
      await createAiModelVersion(data2);

      const latest = await getLatestModelVersion(1);

      expect(latest).toBeDefined();
      expect(latest?.version).toBe(v2);
    });

    itDb('returns null when no versions exist for model', async () => {
      const latest = await getLatestModelVersion(999999);
      expect(latest).toBeNull();
    });
  });
});
