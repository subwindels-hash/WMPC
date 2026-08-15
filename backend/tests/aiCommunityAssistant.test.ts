import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAiCommunityAssistant,
  listAiCommunityAssistants,
  getAiCommunityAssistant,
  updateAiCommunityAssistant,
  deleteAiCommunityAssistant,
  toggleAiCommunityAssistant,
} from '../src/services/aiCommunityAssistant.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function assistantData(overrides: Partial<Parameters<typeof createAiCommunityAssistant>[0]> = {}) {
  return {
    name: `Test Assistant ${Date.now()}`,
    description: 'Test AI community assistant',
    communityId: 1,
    capabilities: ['moderation', 'answering', 'summarization'],
    isActive: true,
    ...overrides,
  };
}

describeDb('AI Community Assistant Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.aiCommunityAssistant.deleteMany({
      where: { name: { contains: 'Test Assistant' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.aiCommunityAssistant.deleteMany({
      where: { name: { contains: 'Test Assistant' } },
    });
  });

  describeDb('createAiCommunityAssistant', () => {
    it('creates an AI community assistant with required fields', async () => {
      const data = assistantData({ description: undefined, communityId: undefined });
      const result = await createAiCommunityAssistant(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.capabilities).toEqual(data.capabilities);
    });

    it('creates an AI community assistant with all fields', async () => {
      const data = assistantData();
      const result = await createAiCommunityAssistant(data);

      expect(result).toBeDefined();
      expect(result.description).toBe(data.description);
      expect(result.community_id).toBe(data.communityId);
      expect(result.is_active).toBe(true);
    });

    it('creates an inactive assistant', async () => {
      const data = assistantData({ isActive: false });
      const result = await createAiCommunityAssistant(data);

      expect(result.is_active).toBe(false);
    });
  });

  describeDb('listAiCommunityAssistants', () => {
    it('returns an array of AI community assistants', async () => {
      const results = await listAiCommunityAssistants();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by community ID', async () => {
      const data = assistantData({ communityId: 999 });
      await createAiCommunityAssistant(data);

      const assistants = await listAiCommunityAssistants(999);
      expect(assistants.every(a => a.community_id === 999)).toBe(true);
    });

    it('filters by active status', async () => {
      const activeData = assistantData({ isActive: true });
      await createAiCommunityAssistant(activeData);

      const activeAssistants = await listAiCommunityAssistants(undefined, true);
      expect(activeAssistants.every(a => a.is_active === true)).toBe(true);
    });
  });

  describeDb('getAiCommunityAssistant', () => {
    it('retrieves a specific AI community assistant by ID', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      const result = await getAiCommunityAssistant(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAiCommunityAssistant(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAiCommunityAssistant', () => {
    it('updates an AI community assistant', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      const result = await updateAiCommunityAssistant(created.id, {
        name: 'Updated Assistant Name',
        description: 'Updated description',
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated Assistant Name');
      expect(result.description).toBe('Updated description');
    });

    it('partially updates an AI community assistant', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      const result = await updateAiCommunityAssistant(created.id, {
        name: 'Partially Updated',
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Partially Updated');
      expect(result.description).toBe(data.description); // Unchanged
    });

    it('updates capabilities', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      const result = await updateAiCommunityAssistant(created.id, {
        capabilities: ['new_capability'],
      });

      expect(result.capabilities).toEqual(['new_capability']);
    });
  });

  describeDb('deleteAiCommunityAssistant', () => {
    it('deletes an AI community assistant', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      const result = await deleteAiCommunityAssistant(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAiCommunityAssistant(created.id);
      expect(deleted).toBeNull();
    });
  });

  describeDb('toggleAiCommunityAssistant', () => {
    it('activates an inactive assistant', async () => {
      const data = assistantData({ isActive: false });
      const created = await createAiCommunityAssistant(data);

      const result = await toggleAiCommunityAssistant(created.id, true);

      expect(result.is_active).toBe(true);
    });

    it('deactivates an active assistant', async () => {
      const data = assistantData({ isActive: true });
      const created = await createAiCommunityAssistant(data);

      const result = await toggleAiCommunityAssistant(created.id, false);

      expect(result.is_active).toBe(false);
    });
  });
});
