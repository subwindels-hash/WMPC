import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs dev utility, shared with the CLI runner.
import { createStubEmbeddingServer, stubEmbed } from '../scripts/stub-embedding-server.mjs';
import {
  cosineSimilarity,
  embeddingBackendInfo,
  embeddingProviderHealth,
  embedText,
  embedTexts,
  resetEmbeddingProviderStateForTest,
} from '../src/services/knowledgeEmbedding.service.js';

/**
 * Contract tests for the PROVIDER branch of the vector layer (§11).
 *
 * These exercised a path that had never actually run: with no API key the
 * provider code was dead code. Running it against a stub that speaks the same
 * wire format found real defects — one HTTP request per record, a dimension that
 * was guessed instead of learnt, and — worst — a search that compared stored
 * vectors across backends even though its own comment claimed it did not.
 *
 * The stub maps words onto shared concepts, so a paraphrase with no words in
 * common scores high. That is the difference between real semantic recall and
 * the lexical fallback, and these tests keep the two distinguishable.
 */

const DIMENSION = 384;
let stub: { server: import('node:http').Server; stats: { requests: number; inputs: number; lastBatchSize: number } };
let baseUrl: string;

beforeAll(async () => {
  stub = createStubEmbeddingServer({ dimension: DIMENSION });
  await new Promise<void>((resolve) => stub.server.listen(0, '127.0.0.1', resolve));
  const address = stub.server.address();
  if (!address || typeof address === 'string') throw new Error('stub server did not bind');
  baseUrl = `http://127.0.0.1:${address.port}/v1/embeddings`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => stub.server.close(() => resolve()));
  delete process.env.KNOWLEDGE_EMBEDDING_URL;
  delete process.env.KNOWLEDGE_EMBEDDING_MODEL;
});

beforeEach(() => {
  process.env.KNOWLEDGE_EMBEDDING_URL = baseUrl;
  process.env.KNOWLEDGE_EMBEDDING_MODEL = 'stub-concept-384';
  resetEmbeddingProviderStateForTest();
});

describe('provider embeddings', () => {
  it('reports itself as semantic only when a provider is configured', async () => {
    expect(embeddingBackendInfo()).toMatchObject({ provider: 'provider', semantic: true, model: 'stub-concept-384' });

    const { provider, vector } = await embedText('cheap laptop for school');
    expect(provider).toBe('provider');
    expect(vector).toHaveLength(DIMENSION);
    // The width is learnt from the provider's answer, never assumed.
    expect(embeddingBackendInfo().dimension).toBe(DIMENSION);

    delete process.env.KNOWLEDGE_EMBEDDING_URL;
    resetEmbeddingProviderStateForTest();
    expect(embeddingBackendInfo()).toMatchObject({ provider: 'local_hashed', semantic: false, dimension: 256 });
  });

  it('returns unit vectors, so cosine is a true similarity', async () => {
    const { vector } = await embedText('wallet and escrow payments');
    const norm = Math.sqrt(vector.reduce((total, value) => total + value * value, 0));
    expect(norm).toBeCloseTo(1, 6);
  });

  it('knows paraphrases that share no words — the point of a semantic backend', async () => {
    const query = await embedText('cheap computer for school');
    const paraphrase = await embedText('affordable student laptops');
    const unrelated = await embedText('how to return a fridge');

    const near = cosineSimilarity(query.vector, paraphrase.vector);
    const far = cosineSimilarity(query.vector, unrelated.vector);
    expect(near).toBeGreaterThan(0.5);
    expect(near).toBeGreaterThan(far + 0.25);

    // The same pair under the lexical vectoriser shares no tokens at all, which
    // is precisely why it is not allowed to answer customer questions.
    const localNear = cosineSimilarity(stubEmbed('cheap computer for school', 256) && (await localVector('cheap computer for school')), await localVector('affordable student laptops'));
    expect(localNear).toBeLessThan(0.2);
  });

  it('batches many texts into few requests', async () => {
    const texts = Array.from({ length: 150 }, (_value, index) => `product number ${index} with a warranty`);
    const before = stub.stats.requests;
    const results = await embedTexts(texts);
    const used = stub.stats.requests - before;

    expect(results).toHaveLength(150);
    expect(results.every((result) => result.provider === 'provider')).toBe(true);
    // 150 texts at 64 per request = 3 requests, not 150.
    expect(used).toBe(3);
  });

  it('degrades to the local vectoriser, and says so, when the provider fails', async () => {
    const failing = createStubEmbeddingServer({ dimension: DIMENSION, fail: true });
    await new Promise<void>((resolve) => failing.server.listen(0, '127.0.0.1', resolve));
    const address = failing.server.address();
    if (!address || typeof address === 'string') throw new Error('failing stub did not bind');

    process.env.KNOWLEDGE_EMBEDDING_URL = `http://127.0.0.1:${address.port}/v1/embeddings`;
    resetEmbeddingProviderStateForTest();

    const { vector, provider } = await embedText('returns and refunds policy');
    expect(provider).toBe('local_hashed');
    expect(vector).toHaveLength(256);
    // The outage is recorded rather than hidden.
    expect(embeddingProviderHealth().failures).toBeGreaterThan(0);
    expect(embeddingProviderHealth().lastError).toContain('503');

    await new Promise<void>((resolve) => failing.server.close(() => resolve()));
  });

  it('rejects a mid-flight dimension change instead of mixing vector spaces', async () => {
    const first = await embedText('first text');
    expect(first.vector).toHaveLength(DIMENSION);

    // A different model behind the same URL would otherwise silently corrupt the
    // index: 384-d vectors would be compared with, say, 512-d ones.
    const other = createStubEmbeddingServer({ dimension: 512 });
    await new Promise<void>((resolve) => other.server.listen(0, '127.0.0.1', resolve));
    const address = other.server.address();
    if (!address || typeof address === 'string') throw new Error('second stub did not bind');
    process.env.KNOWLEDGE_EMBEDDING_URL = `http://127.0.0.1:${address.port}/v1/embeddings`;

    const second = await embedText('second text');
    expect(second.provider).toBe('local_hashed');
    expect(second.vector).toHaveLength(256);
    expect(embeddingProviderHealth().lastError).toMatch(/dimension changed/);

    await new Promise<void>((resolve) => other.server.close(() => resolve()));
  });
});

/** Local vectoriser output, without going through the provider branch. */
async function localVector(text: string): Promise<number[]> {
  const saved = process.env.KNOWLEDGE_EMBEDDING_URL;
  delete process.env.KNOWLEDGE_EMBEDDING_URL;
  try {
    return (await embedText(text)).vector;
  } finally {
    if (saved !== undefined) process.env.KNOWLEDGE_EMBEDDING_URL = saved;
  }
}
