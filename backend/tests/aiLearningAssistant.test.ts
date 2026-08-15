import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAiLearningAssistant,
  listAiLearningAssistants,
  getAiLearningAssistant,
  updateAiLearningAssistant,
  deleteAiLearningAssistant,
} from '../src/services/aiLearningAssistant.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function assistantData(overrides: Partial<Parameters<typeof createAiLearningAssistant>[0]> = {}) {
  return {
    name: `Test Learning Assistant ${Date.now()}`,
    description: 'Test AI learning assistant',
    specialty: 'mathematics',
    modelId: 'math-model-v1',
    isActive: true,
    ...overrides,
  };
}

describeDb('AI Learning Assistant Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.aiLearningAssistant.deleteMany({
      where: { name: { contains: 'Test Learning Assistant' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.aiLearningAssistant.deleteMany({
      where: { name: { contains: 'Test Learning Assistant' } },
    });
  });

  describeDb('createAiLearningAssistant', () => {
    it('creates an AI learning assistant with required fields', async () => {
      const data = assistantData({ description: undefined, specialty: undefined, modelId: undefined });
      const result = await createAiLearningAssistant(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
    });

    it('creates an AI learning assistant with all fields', async () => {
      const data = assistantData();
      const result = await createAiLearningAssistant(data);

      expect(result).toBeDefined();
      expect(result.description).toBe(data.description);
      expect(result.specialty).toBe(data.specialty);
      expect(result.model_id).toBe(data.modelId);
      expect(result.is_active).toBe(true);
    });

    it('creates an inactive assistant', async () => {
      const data = assistantData({ isActive: false });
      const result = await createAiLearningAssistant(data);

      expect(result.is_active).toBe(false);
    });
  });

  describeDb('listAiLearningAssistants', () => {
    it('returns an array of AI learning assistants', async () => {
      const results = await listAiLearningAssistants();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by specialty', async () => {
      const data = assistantData({ specialty: 'physics' });
      await createAiLearningAssistant(data);

      const physicsAssistants = await listAiLearningAssistants('physics');
      expect(physicsAssistants.every(a => a.specialty === 'physics')).toBe(true);
    });

    it('filters by active status', async () => {
      const activeData = assistantData({ isActive: true });
      await createAiLearningAssistant(activeData);

      const activeAssistants = await listAiLearningAssistants(undefined, true);
      expect(activeAssistants.every(a => a.is_active === true)).toBe(true);
    });
  });

  describeDb('getAiLearningAssistant', () => {
    it('retrieves a specific AI learning assistant by ID', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      const result = await getAiLearningAssistant(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAiLearningAssistant(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAiLearningAssistant', () => {
    it('updates an AI learning assistant', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      const result = await updateAiLearningAssistant(created.id, {
        name: 'Updated Learning Assistant',
        description: 'Updated description',
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated Learning Assistant');
      expect(result.description).toBe('Updated description');
    });

    it('partially updates an AI learning assistant', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      const result = await updateAiLearningAssistant(created.id, {
        name: 'Partially Updated',
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Partially Updated');
      expect(result.description).toBe(data.description); // Unchanged
    });

    it('updates specialty', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      const result = await updateAiLearningAssistant(created.id, {
        specialty: 'computer_science',
      });

      expect(result.specialty).toBe('computer_science');
    });
  });

  describeDb('deleteAiLearningAssistant', () => {
    it('deletes an AI learning assistant', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      const result = await deleteAiLearningAssistant(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAiLearningAssistant(created.id);
      expect(deleted).toBeNull();
    });
  });
});
