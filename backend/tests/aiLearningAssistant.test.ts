import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq } from './dbGate.js';
import {
  createAiLearningAssistant,
  listAiLearningAssistants,
  getAiLearningAssistant,
  updateAiLearningAssistant,
  deleteAiLearningAssistant,
} from '../src/services/aiLearningAssistant.service.js';

const prisma = tenantPrisma();

// Schema is a per-user Q&A INTERACTION LOG (user_id/query/response/context) —
// not an assistant profile registry (no name/description/specialty/is_active).
function assistantData(overrides: Partial<Parameters<typeof createAiLearningAssistant>[0]> = {}) {
  return {
    userId: 1,
    query: `Explain closures ${uniq()}`,
    response: 'A closure captures its lexical scope.',
    context: { topic: 'javascript', level: 'intermediate' },
    ...overrides,
  };
}

describeDb('AI Learning Assistant Service', () => {
  beforeAllDb(async () => {
    await prisma.aiLearningAssistant.deleteMany({});
  });

  afterAllDb(async () => {
    await prisma.aiLearningAssistant.deleteMany({});
  });

  describeDb('createAiLearningAssistant', () => {
    itDb('creates an interaction with required fields', async () => {
      const data = assistantData({ context: undefined });
      const result = await createAiLearningAssistant(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.user_id).toBe(data.userId);
      expect(result.query).toBe(data.query);
      expect(result.response).toBe(data.response);
    });

    itDb('creates an interaction with context', async () => {
      const data = assistantData();
      const result = await createAiLearningAssistant(data);

      expect(result).toBeDefined();
      expect(result.context).toEqual(data.context);
    });
  });

  describeDb('listAiLearningAssistants', () => {
    itDb('returns an array of interactions', async () => {
      const results = await listAiLearningAssistants();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by userId', async () => {
      const userId = 555;
      const data = assistantData({ userId });
      await createAiLearningAssistant(data);

      const results = await listAiLearningAssistants(userId);
      expect(results.every((r) => r.user_id === userId)).toBe(true);
    });

    itDb('filters by query search', async () => {
      const marker = `marker-${uniq()}`;
      const data = assistantData({ query: `${marker} explanation` });
      await createAiLearningAssistant(data);

      const results = await listAiLearningAssistants(undefined, marker);
      expect(results.every((r) => r.query.includes(marker))).toBe(true);
    });
  });

  describeDb('getAiLearningAssistant', () => {
    itDb('retrieves a specific interaction by ID', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      const result = await getAiLearningAssistant(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.response).toBe(data.response);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAiLearningAssistant(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAiLearningAssistant', () => {
    itDb('updates an interaction response', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      const result = await updateAiLearningAssistant(created.id, {
        response: 'Corrected explanation',
        context: { topic: 'typescript' },
      });

      expect(result).toBeDefined();
      expect(result.response).toBe('Corrected explanation');
      expect(result.context).toEqual({ topic: 'typescript' });
    });

    itDb('partially updates an interaction', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      const result = await updateAiLearningAssistant(created.id, {
        query: 'Updated question',
      });

      expect(result).toBeDefined();
      expect(result.query).toBe('Updated question');
      expect(result.response).toBe(data.response); // Unchanged
    });
  });

  describeDb('deleteAiLearningAssistant', () => {
    itDb('deletes an interaction', async () => {
      const data = assistantData();
      const created = await createAiLearningAssistant(data);

      await deleteAiLearningAssistant(created.id);

      const result = await getAiLearningAssistant(created.id);
      expect(result).toBeNull();
    });
  });
});
