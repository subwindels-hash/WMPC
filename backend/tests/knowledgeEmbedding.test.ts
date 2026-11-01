import { describe, expect, it } from 'vitest';
import {
  EMBEDDING_DIMENSION,
  cosineSimilarity,
  embedText,
  embeddingBackendInfo,
  localEmbedding,
} from '../src/services/knowledgeEmbedding.service.js';

/**
 * Offline contract tests for the website-AI vector layer
 * (docs/AI_KNOWLEDGE_SYSTEM.md §11).
 *
 * The point of these tests is honesty as much as correctness: they pin the
 * behaviour that separates "real embedding provider" from "local lexical
 * vectoriser", because the assistant only uses the vector layer when
 * `embeddingBackendInfo().semantic` is true. Without that gate, a lexical
 * fallback would quietly replace a truthful "I don't know" with a
 * plausible-looking wrong page.
 */

describe('website AI — vector retrieval contract', () => {
  it('reports the local backend as non-semantic when no provider is configured', () => {
    const info = embeddingBackendInfo();
    // The test environment has no KNOWLEDGE_EMBEDDING_URL, so this must be the
    // local vectoriser — and it must not claim semantic capability.
    expect(info.provider).toBe('local_hashed');
    expect(info.semantic).toBe(false);
    expect(info.dimension).toBe(EMBEDDING_DIMENSION);
  });

  it('produces stable, normalised, fixed-dimension vectors', () => {
    const first = localEmbedding('MacBook Air M2 laptop with 256GB storage');
    const second = localEmbedding('MacBook Air M2 laptop with 256GB storage');
    expect(first).toHaveLength(EMBEDDING_DIMENSION);
    // Deterministic across calls (and across processes: the hash is FNV-1a, not
    // a per-process random projection), so stored vectors stay valid on restart.
    expect(first).toEqual(second);
    const norm = Math.sqrt(first.reduce((total, value) => total + value * value, 0));
    expect(Math.abs(norm - 1)).toBeLessThan(1e-6);
  });

  it('ranks overlapping text above unrelated text', () => {
    const query = localEmbedding('returns and refunds policy');
    const related = localEmbedding('Returns & refunds — return windows and refund timelines');
    const unrelated = localEmbedding('Lagos Fashion Week live event tickets');
    expect(cosineSimilarity(query, related)).toBeGreaterThan(cosineSimilarity(query, unrelated));
  });

  it('is case and punctuation tolerant', () => {
    const a = localEmbedding('Cheap Laptop For Students!');
    const b = localEmbedding('cheap laptop for students');
    expect(cosineSimilarity(a, b)).toBeGreaterThan(0.99);
  });

  it('treats an empty query as no signal instead of matching everything', () => {
    const empty = localEmbedding('   ');
    expect(empty.every((value) => value === 0)).toBe(true);
    expect(cosineSimilarity(empty, localEmbedding('anything at all'))).toBe(0);
  });

  it('never compares vectors of different dimensions as if they were equal', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0])).toBe(0);
  });

  it('degrades to the local vectoriser when the provider is unreachable', async () => {
    // Point the provider at a closed port for this test only.
    const previous = process.env.KNOWLEDGE_EMBEDDING_URL;
    process.env.KNOWLEDGE_EMBEDDING_URL = 'http://127.0.0.1:9/embeddings';
    try {
      const result = await embedText('refund policy for damaged goods');
      expect(result.provider).toBe('local_hashed');
      expect(result.vector).toHaveLength(EMBEDDING_DIMENSION);
    } finally {
      if (previous === undefined) delete process.env.KNOWLEDGE_EMBEDDING_URL;
      else process.env.KNOWLEDGE_EMBEDDING_URL = previous;
    }
  }, 20_000);
});
