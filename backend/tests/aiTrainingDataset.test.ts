import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAiTrainingDataset,
  listAiTrainingDatasets,
  getAiTrainingDataset,
  updateAiTrainingDataset,
  deleteAiTrainingDataset,
  getDatasetsBySize,
  getDatasetStatistics,
} from '../src/services/aiTrainingDataset.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function datasetData(overrides: Partial<Parameters<typeof createAiTrainingDataset>[0]> = {}) {
  return {
    name: `Test Dataset ${Date.now()}`,
    description: 'Test AI training dataset',
    dataType: 'text',
    sizeBytes: 1024 * 1024, // 1MB
    recordCount: 1000,
    source: 'internal',
    qualityScore: 95,
    isActive: true,
    ...overrides,
  };
}

describeDb('AI Training Dataset Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.aiTrainingDataset.deleteMany({
      where: { name: { contains: 'Test Dataset' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.aiTrainingDataset.deleteMany({
      where: { name: { contains: 'Test Dataset' } },
    });
  });

  describeDb('createAiTrainingDataset', () => {
    it('creates an AI training dataset with required fields', async () => {
      const data = datasetData({ description: undefined, source: undefined, qualityScore: undefined });
      const result = await createAiTrainingDataset(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.data_type).toBe(data.dataType);
      expect(result.size_bytes).toBe(data.sizeBytes);
      expect(result.record_count).toBe(data.recordCount);
    });

    it('creates an AI training dataset with all fields', async () => {
      const data = datasetData();
      const result = await createAiTrainingDataset(data);

      expect(result).toBeDefined();
      expect(result.description).toBe(data.description);
      expect(result.source).toBe(data.source);
      expect(result.quality_score).toBe(data.qualityScore);
      expect(result.is_active).toBe(true);
    });

    it('creates an inactive dataset', async () => {
      const data = datasetData({ isActive: false });
      const result = await createAiTrainingDataset(data);

      expect(result.is_active).toBe(false);
    });
  });

  describeDb('listAiTrainingDatasets', () => {
    it('returns an array of AI training datasets', async () => {
      const results = await listAiTrainingDatasets();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by data type', async () => {
      const data = datasetData({ dataType: 'image' });
      await createAiTrainingDataset(data);

      const imageDatasets = await listAiTrainingDatasets('image');
      expect(imageDatasets.every(d => d.data_type === 'image')).toBe(true);
    });

    it('filters by active status', async () => {
      const activeData = datasetData({ isActive: true });
      await createAiTrainingDataset(activeData);

      const activeDatasets = await listAiTrainingDatasets(undefined, true);
      expect(activeDatasets.every(d => d.is_active === true)).toBe(true);
    });
  });

  describeDb('getAiTrainingDataset', () => {
    it('retrieves a specific AI training dataset by ID', async () => {
      const data = datasetData();
      const created = await createAiTrainingDataset(data);

      const result = await getAiTrainingDataset(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAiTrainingDataset(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAiTrainingDataset', () => {
    it('updates an AI training dataset', async () => {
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

    it('partially updates an AI training dataset', async () => {
      const data = datasetData();
      const created = await createAiTrainingDataset(data);

      const result = await updateAiTrainingDataset(created.id, {
        name: 'Partially Updated',
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Partially Updated');
      expect(result.description).toBe(data.description); // Unchanged
    });

    it('updates quality score', async () => {
      const data = datasetData({ qualityScore: 80 });
      const created = await createAiTrainingDataset(data);

      const result = await updateAiTrainingDataset(created.id, {
        qualityScore: 98,
      });

      expect(result.quality_score).toBe(98);
    });
  });

  describeDb('deleteAiTrainingDataset', () => {
    it('deletes an AI training dataset', async () => {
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
    it('returns datasets within size range', async () => {
      const data = datasetData({ sizeBytes: 5000 });
      await createAiTrainingDataset(data);

      const results = await getDatasetsBySize(1000, 10000);

      expect(Array.isArray(results)).toBe(true);
      expect(results.every(d => d.size_bytes >= 1000 && d.size_bytes <= 10000)).toBe(true);
    });

    it('returns empty array when no datasets in range', async () => {
      const results = await getDatasetsBySize(1000000, 2000000);
      expect(results).toEqual([]);
    });
  });

  describeDb('getDatasetStatistics', () => {
    it('returns dataset statistics', async () => {
      const data1 = datasetData({ dataType: 'text' });
      await createAiTrainingDataset(data1);
      const data2 = datasetData({ dataType: 'image' });
      await createAiTrainingDataset(data2);

      const stats = await getDatasetStatistics();

      expect(stats).toBeDefined();
      expect(stats.totalDatasets).toBeGreaterThan(0);
      expect(stats.byType).toBeInstanceOf(Array);
    });
  });
});
