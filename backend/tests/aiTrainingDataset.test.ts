import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createAiTrainingDataset,
  listAiTrainingDatasets,
  getAiTrainingDataset,
  updateAiTrainingDataset,
  deleteAiTrainingDataset,
  getDatasetsBySize,
  getDatasetStatistics,
} from '../src/services/aiTrainingDataset.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function datasetData(overrides: Partial<Parameters<typeof createAiTrainingDataset>[0]> = {}) {
  return {
    name: `Test Dataset ${uniq()}`,
    description: 'Test AI training dataset',
    format: 'text',
    sizeBytes: 1024 * 1024, // 1MB
    source: 'internal',
    isActive: true,
    ...overrides,
  };
}

describeDb('AI Training Dataset Service', () => {
  beforeAllDb(async () => {
    await prisma.aiTrainingDataset.deleteMany({});
    // Clean up any existing test data
    await prisma.aiTrainingDataset.deleteMany({
      where: { name: { contains: 'Test Dataset' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.aiTrainingDataset.deleteMany({
      where: { name: { contains: 'Test Dataset' } },
    });
  });

  describeDb('createAiTrainingDataset', () => {
    itDb('creates an AI training dataset with required fields', async () => {
      const data = datasetData({ description: undefined, source: undefined });
      const result = await createAiTrainingDataset(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.format).toBe(data.format);
      expect(result.size_bytes).toBe(data.sizeBytes);
    });

    itDb('creates an AI training dataset with all fields', async () => {
      const data = datasetData();
      const result = await createAiTrainingDataset(data);

      expect(result).toBeDefined();
      expect(result.description).toBe(data.description);
      expect(result.source).toBe(data.source);
      expect(result.is_active).toBe(true);
    });

    itDb('creates an inactive dataset', async () => {
      const data = datasetData({ isActive: false });
      const result = await createAiTrainingDataset(data);

      expect(result.is_active).toBe(false);
    });
  });

  describeDb('listAiTrainingDatasets', () => {
    itDb('returns an array of AI training datasets', async () => {
      const results = await listAiTrainingDatasets();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by data type', async () => {
      const data = datasetData({ format: 'image' });
      await createAiTrainingDataset(data);

      const imageDatasets = await listAiTrainingDatasets('image');
      expect(imageDatasets.every(d => d.format === 'image')).toBe(true);
    });

    itDb('filters by active status', async () => {
      const activeData = datasetData({ isActive: true });
      await createAiTrainingDataset(activeData);

      const activeDatasets = await listAiTrainingDatasets(undefined, true);
      expect(activeDatasets.every(d => d.is_active === true)).toBe(true);
    });
  });

  describeDb('getAiTrainingDataset', () => {
    itDb('retrieves a specific AI training dataset by ID', async () => {
      const data = datasetData();
      const created = await createAiTrainingDataset(data);

      const result = await getAiTrainingDataset(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAiTrainingDataset(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAiTrainingDataset', () => {
    itDb('updates an AI training dataset', async () => {
      const data = datasetData();
      const created = await createAiTrainingDataset(data);

      const result = await updateAiTrainingDataset(created.id, {
        name: 'Updated Dataset Name',
        description: 'Updated description',
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated Dataset Name');
      expect(result.description).toBe('Updated description');
    });

    itDb('partially updates an AI training dataset', async () => {
      const data = datasetData();
      const created = await createAiTrainingDataset(data);

      const result = await updateAiTrainingDataset(created.id, {
        name: 'Partially Updated',
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Partially Updated');
      expect(result.description).toBe(data.description); // Unchanged
    });

    itDb('updates format and source', async () => {
      const data = datasetData();
      const created = await createAiTrainingDataset(data);

      const result = await updateAiTrainingDataset(created.id, {
        format: 'image',
        source: 'external',
      });

      expect(result.format).toBe('image');
      expect(result.source).toBe('external');
    });
  });

  describeDb('deleteAiTrainingDataset', () => {
    itDb('deletes an AI training dataset', async () => {
      const data = datasetData();
      const created = await createAiTrainingDataset(data);

      const result = await deleteAiTrainingDataset(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAiTrainingDataset(created.id);
      expect(deleted).toBeNull();
    });
  });

  describeDb('getDatasetsBySize', () => {
    itDb('returns datasets within size range', async () => {
      const data = datasetData({ sizeBytes: 5000 });
      await createAiTrainingDataset(data);

      const results = await getDatasetsBySize(1000, 10000);

      expect(Array.isArray(results)).toBe(true);
      expect(results.every(d => d.size_bytes >= 1000 && d.size_bytes <= 10000)).toBe(true);
    });

    itDb('returns empty array when no datasets in range', async () => {
      const results = await getDatasetsBySize(0, 1000); // all fixtures are 1MB — range must be outside
      expect(results).toEqual([]);
    });
  });

  describeDb('getDatasetStatistics', () => {
    itDb('returns dataset statistics', async () => {
      const data1 = datasetData({ format: 'text' });
      await createAiTrainingDataset(data1);
      const data2 = datasetData({ format: 'image' });
      await createAiTrainingDataset(data2);

      const stats = await getDatasetStatistics();

      expect(stats).toBeDefined();
      expect(stats.totalDatasets).toBeGreaterThan(0);
      expect(stats.byFormat).toBeInstanceOf(Array);
    });
  });
});
