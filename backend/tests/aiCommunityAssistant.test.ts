import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq } from './dbGate.js';
import {
  createAiCommunityAssistant,
  listAiCommunityAssistants,
  getAiCommunityAssistant,
  updateAiCommunityAssistant,
  deleteAiCommunityAssistant,
} from '../src/services/aiCommunityAssistant.service.js';

const prisma = tenantPrisma();

// Schema is a Q&A INTERACTION LOG (query/response/context) — not an assistant
// profile registry (no name/description/community_id/capabilities/is_active).
function assistantData(overrides: Partial<Parameters<typeof createAiCommunityAssistant>[0]> = {}) {
  return {
    query: `How do I reset my password? ${uniq()}`,
    response: 'Use the forgot-password flow.',
    context: { community: 'support', tone: 'helpful' },
    ...overrides,
  };
}

describeDb('AI Community Assistant Service', () => {
  beforeAllDb(async () => {
    await prisma.aiCommunityAssistant.deleteMany({});
  });

  afterAllDb(async () => {
    await prisma.aiCommunityAssistant.deleteMany({});
  });

  describeDb('createAiCommunityAssistant', () => {
    itDb('creates an interaction with required fields', async () => {
      const data = assistantData({ context: undefined });
      const result = await createAiCommunityAssistant(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.query).toBe(data.query);
      expect(result.response).toBe(data.response);
    });

    itDb('creates an interaction with context', async () => {
      const data = assistantData();
      const result = await createAiCommunityAssistant(data);

      expect(result).toBeDefined();
      expect(result.context).toEqual(data.context);
    });
  });

  describeDb('listAiCommunityAssistants', () => {
    itDb('returns an array of interactions', async () => {
      const results = await listAiCommunityAssistants();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by query search', async () => {
      const marker = `needle-${uniq()}`;
      const data = assistantData({ query: `${marker} and more` });
      await createAiCommunityAssistant(data);

      const results = await listAiCommunityAssistants(marker);
      expect(results.every((r) => r.query.includes(marker))).toBe(true);
    });
  });

  describeDb('getAiCommunityAssistant', () => {
    itDb('retrieves a specific interaction by ID', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      const result = await getAiCommunityAssistant(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.response).toBe(data.response);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAiCommunityAssistant(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAiCommunityAssistant', () => {
    itDb('updates an interaction response and context', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      const result = await updateAiCommunityAssistant(created.id, {
        response: 'Corrected answer',
        context: { community: 'billing' },
      });

      expect(result).toBeDefined();
      expect(result.response).toBe('Corrected answer');
      expect(result.context).toEqual({ community: 'billing' });
    });

    itDb('partially updates an interaction', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      const result = await updateAiCommunityAssistant(created.id, {
        response: 'Updated only the response',
      });

      expect(result).toBeDefined();
      expect(result.response).toBe('Updated only the response');
      expect(result.query).toBe(data.query); // Unchanged
    });
  });

  describeDb('deleteAiCommunityAssistant', () => {
    itDb('deletes an interaction', async () => {
      const data = assistantData();
      const created = await createAiCommunityAssistant(data);

      await deleteAiCommunityAssistant(created.id);

      const result = await getAiCommunityAssistant(created.id);
      expect(result).toBeNull();
    });
  });
});
