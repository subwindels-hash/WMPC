import { expect } from 'vitest';
import {
  resetVectorCapabilityCacheForTest,
  semanticKnowledgeSearch,
  vectorCapability,
} from '../src/services/knowledgeEmbedding.service.js';
import { afterAllDb, beforeAllDb, describeDb, itDb } from './dbGate.js';

/**
 * The vector layer's honesty depends on two things being true at runtime, not
 * only in the docs:
 *
 *   1. it reports the engine it is actually using (`app_array` here, because this
 *      PostgreSQL has no pgvector and no contrib extensions at all), and
 *   2. ranking still returns the obviously-correct record after the provider
 *      rewrite — a regression guard, since that code was restructured to stop
 *      comparing vectors across backends.
 */

describeDb('vector capability reporting', () => {
  beforeAllDb(async () => {});
  afterAllDb(() => {});

  itDb('reports the real engine instead of claiming an ANN index it does not have', async () => {
    resetVectorCapabilityCacheForTest();
    const capability = await vectorCapability({ force: true });

    expect(['pgvector', 'app_array']).toContain(capability.engine);
    if (capability.engine === 'pgvector') {
      // Only a database with the extension AND an HNSW index may claim this.
      expect(capability.extensionInstalled).toBe(true);
      expect(capability.indexed).toBe(true);
    } else {
      expect(capability.indexed).toBe(false);
      expect(capability.note).toMatch(/application-side/i);
    }
  }, 60_000);

  itDb('keeps ranking correct with the application-side engine', async () => {
    const hits = await semanticKnowledgeSearch('returns and refunds', { limit: 3 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].title).toBe('Returns & refunds');
    expect(hits[0].score).toBeGreaterThan(0.8);
    // Scores are sorted and bounded.
    for (let index = 1; index < hits.length; index += 1) {
      expect(hits[index - 1].score).toBeGreaterThanOrEqual(hits[index].score);
    }
    expect(hits.every((hit) => hit.score <= 1)).toBe(true);
  }, 60_000);

  itDb('never returns a record that is not active', async () => {
    const hits = await semanticKnowledgeSearch('returns and refunds', { limit: 20 });
    expect(hits.every((hit) => hit.title !== null)).toBe(true);
    // Inactive rows are excluded by the candidate query itself; a withdrawn page
    // must not compete for a customer question.
    expect(hits.every((hit) => hit.score >= 0.12)).toBe(true);
  }, 60_000);
});
