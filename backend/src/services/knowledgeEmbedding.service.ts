import { withFreshTenantContext } from '../config/database.js';
import { pageBuilderPlatformContext } from './pageBuilder.service.js';

/**
 * Semantic (vector) retrieval over the website knowledge index.
 * docs/AI_KNOWLEDGE_SYSTEM.md §7.4 / §11.
 *
 * WHAT THIS IS
 * ------------
 * A real vector-space retrieval layer:
 *
 *   • every indexed record gets a fixed-dimension, L2-normalised embedding;
 *   • a question is embedded the same way and ranked by cosine similarity
 *     against the live index rows;
 *   • only records the caller may see (active, public/role-permitted) are
 *     candidates, so the vector layer can never widen access.
 *
 * WHAT THIS IS NOT
 * ----------------
 * This PostgreSQL build has no `pgvector`, so there is no `vector` type and no
 * HNSW index. Two embedding backends are supported:
 *
 *   1. **Provider embeddings** — when `KNOWLEDGE_EMBEDDING_URL` (and optionally
 *      `KNOWLEDGE_EMBEDDING_API_KEY` / `KNOWLEDGE_EMBEDDING_MODEL`) are set, texts
 *      are embedded by that OpenAI-compatible service. This is the mode that
 *      gives true semantic recall.
 *   2. **Local hashed TF embedding** — a deterministic feature-hashing vectoriser
 *      over the record text (the same idea as scikit-learn's
 *      `HashingVectorizer`). It is a genuine vector space model and gives
 *      typo/vocabulary-overlap robustness, but it is *lexical*, not neural. It is
 *      used when no provider is configured so the pipeline works everywhere,
 *      and the admin console labels it accordingly.
 *
 * Similarity is computed in the application over a bounded candidate set because
 * without pgvector there is no server-side vector index. That is honest and fast
 * enough for a website index of this size; a pgvector deployment should switch
 * candidate selection to SQL.
 */

export const EMBEDDING_DIMENSION = 256;

export type EmbeddingProvider = 'provider' | 'local_hashed';

export interface EmbeddingBackendInfo {
  provider: EmbeddingProvider;
  model: string;
  dimension: number;
  semantic: boolean;
}

let providerDimension: number | null = null;

/** Provider health, so an outage is visible instead of silently degrading. */
const providerHealth = { calls: 0, failures: 0, lastFailureAt: null as string | null, lastError: null as string | null };

export interface EmbeddingProviderHealth {
  calls: number;
  failures: number;
  lastFailureAt: string | null;
  lastError: string | null;
}

export function embeddingProviderHealth(): EmbeddingProviderHealth {
  return { ...providerHealth };
}

/** Test hook: forget cached provider state between cases. */
export function resetEmbeddingProviderStateForTest(): void {
  providerDimension = null;
  providerHealth.calls = 0;
  providerHealth.failures = 0;
  providerHealth.lastFailureAt = null;
  providerHealth.lastError = null;
}

export function embeddingBackendInfo(): EmbeddingBackendInfo {
  const configured = Boolean(process.env.KNOWLEDGE_EMBEDDING_URL?.trim());
  return {
    provider: configured ? 'provider' : 'local_hashed',
    model: configured ? (process.env.KNOWLEDGE_EMBEDDING_MODEL || 'text-embedding-3-small') : 'hashed-tf-256',
    // For a provider the dimension is whatever the model returns; it is learnt
    // from the first successful response and is 0 until then (never a guess).
    dimension: configured ? (providerDimension ?? 0) : EMBEDDING_DIMENSION,
    // Only a real embedding model can claim semantic recall.
    semantic: configured,
  };
}

function hash32(value: string): number {
  // FNV-1a: stable across processes and platforms, so a stored vector remains
  // valid after a restart (a JavaScript `Map`-order or Math.random variant would
  // silently invalidate every stored embedding).
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'on', 'with', 'is', 'are', 'was', 'were',
  'be', 'been', 'it', 'this', 'that', 'these', 'those', 'as', 'at', 'by', 'from', 'we', 'you', 'our',
  'your', 'can', 'do', 'does', 'what', 'which', 'how', 'who', 'when', 'where', 'about', 'i', 'me',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^[-']+|[-']+$/g, ''))
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

/** Deterministic feature-hashing vector (local backend). */
export function localEmbedding(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIMENSION).fill(0);
  const tokens = tokenize(text);
  if (!tokens.length) return vector;

  const counts = new Map<string, number>();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
    // Bigrams add a little word-order signal without a model.
    // (Handled below by pairing adjacent tokens.)
  }
  for (let index = 0; index < tokens.length - 1; index += 1) {
    const bigram = `${tokens[index]}_${tokens[index + 1]}`;
    counts.set(bigram, (counts.get(bigram) ?? 0) + 1);
  }

  for (const [term, count] of counts) {
    const bucket = hash32(term) % EMBEDDING_DIMENSION;
    const sign = (hash32(`sign:${term}`) & 1) === 0 ? 1 : -1;
    // Sub-linear term frequency keeps long records from dominating.
    vector[bucket] += sign * (1 + Math.log(count));
  }

  const norm = Math.sqrt(vector.reduce((total, value) => total + value * value, 0));
  if (norm === 0) return vector;
  return vector.map((value) => value / norm);
}

/** How many texts one provider request carries. Real providers accept arrays. */
const PROVIDER_BATCH_SIZE = 64;
const PROVIDER_TIMEOUT_MS = 20_000;

function noteProviderFailure(error: unknown): void {
  providerHealth.failures += 1;
  providerHealth.lastFailureAt = new Date().toISOString();
  providerHealth.lastError = error instanceof Error ? error.message.slice(0, 200) : String(error).slice(0, 200);
}

/**
 * Embed a batch in ONE request. Returns null when the provider is unreachable or
 * returns something unusable — the caller then falls back to the local vectoriser
 * and labels those rows as local, so the two vector spaces never mix.
 */
async function providerEmbeddings(texts: string[]): Promise<number[][] | null> {
  const url = process.env.KNOWLEDGE_EMBEDDING_URL?.trim();
  if (!url || !texts.length) return null;
  providerHealth.calls += 1;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.KNOWLEDGE_EMBEDDING_API_KEY ? { Authorization: `Bearer ${process.env.KNOWLEDGE_EMBEDDING_API_KEY}` } : {}),
      },
      body: JSON.stringify({
        model: process.env.KNOWLEDGE_EMBEDDING_MODEL || 'text-embedding-3-small',
        input: texts.map((text) => text.slice(0, 8000)),
      }),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
    if (!response.ok) {
      noteProviderFailure(new Error(`HTTP ${response.status}`));
      return null;
    }
    const payload = (await response.json()) as { data?: Array<{ embedding?: number[]; index?: number }> };
    const rows = payload.data ?? [];
    if (rows.length !== texts.length) {
      noteProviderFailure(new Error(`expected ${texts.length} embeddings, received ${rows.length}`));
      return null;
    }
    // Providers are allowed to answer out of order; honour `index` when present.
    const ordered = rows.every((row) => typeof row.index === 'number')
      ? [...rows].sort((a, b) => (a.index as number) - (b.index as number))
      : rows;

    const vectors: number[][] = [];
    for (const row of ordered) {
      const vector = row.embedding;
      if (!Array.isArray(vector) || vector.length === 0) {
        noteProviderFailure(new Error('provider returned an empty embedding'));
        return null;
      }
      if (providerDimension !== null && vector.length !== providerDimension) {
        // A model change mid-flight would silently corrupt the index.
        noteProviderFailure(new Error(`dimension changed from ${providerDimension} to ${vector.length}`));
        return null;
      }
      providerDimension = vector.length;
      const norm = Math.sqrt(vector.reduce((total, value) => total + value * value, 0));
      vectors.push(norm === 0 ? vector : vector.map((value) => value / norm));
    }
    return vectors;
  } catch (error) {
    // A provider outage must degrade to the local vectoriser, never fail a sync.
    noteProviderFailure(error);
    return null;
  }
}

/**
 * Embed many texts with the configured backend.
 *
 * Each result carries the backend that actually produced it. That label is the
 * whole safety story: a row embedded by the local vectoriser is never compared
 * against a provider vector, because cosine similarity between two different
 * vector spaces is meaningless — it produces confident nonsense.
 */
export async function embedTexts(texts: string[]): Promise<Array<{ vector: number[]; provider: EmbeddingProvider }>> {
  const results: Array<{ vector: number[]; provider: EmbeddingProvider }> = [];
  const configured = Boolean(process.env.KNOWLEDGE_EMBEDDING_URL?.trim());

  for (let start = 0; start < texts.length; start += PROVIDER_BATCH_SIZE) {
    const chunk = texts.slice(start, start + PROVIDER_BATCH_SIZE);
    const prepared = chunk.map((text) => String(text ?? '').trim());
    const remote = configured && prepared.some(Boolean) ? await providerEmbeddings(prepared) : null;
    prepared.forEach((text, index) => {
      if (remote) results.push({ vector: remote[index], provider: 'provider' });
      else results.push({ vector: localEmbedding(text), provider: 'local_hashed' });
    });
  }
  return results;
}

/** Embed a single text with the configured backend (provider first, local fallback). */
export async function embedText(text: string): Promise<{ vector: number[]; provider: EmbeddingProvider }> {
  const [result] = await embedTexts([text]);
  return result;
}

/**
 * Does this database have pgvector, and is an ANN index actually in play?
 *
 * Reported rather than assumed: the ranking this service performs is a full
 * application-side cosine over a bounded candidate set, which is correct but not
 * an approximate-nearest-neighbour index. An operator needs to know which one
 * they are running (§14).
 */
export type VectorEngine = 'pgvector' | 'app_array';

export interface VectorCapability {
  engine: VectorEngine;
  extensionAvailable: boolean;
  extensionInstalled: boolean;
  version: string | null;
  /** True when a pgvector column + index exist, i.e. ANN could be used. */
  indexed: boolean;
  note: string;
}

let capabilityCache: { at: number; value: VectorCapability } | null = null;

export async function vectorCapability(options: { force?: boolean } = {}): Promise<VectorCapability> {
  const now = Date.now();
  if (!options.force && capabilityCache && now - capabilityCache.at < 60_000) return capabilityCache.value;

  const fallback: VectorCapability = {
    engine: 'app_array',
    extensionAvailable: false,
    extensionInstalled: false,
    version: null,
    indexed: false,
    note: 'Application-side cosine over a bounded candidate set (no ANN index).',
  };

  const value = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const available = await db.$queryRawUnsafe<Array<{ name: string; default_version: string }>>(
      "select name, default_version from pg_available_extensions where name = 'vector'",
    );
    const installed = await db.$queryRawUnsafe<Array<{ extversion: string }>>(
      "select extversion from pg_extension where extname = 'vector'",
    );
    const indexed = installed.length
      ? (await db.$queryRawUnsafe<Array<{ count: bigint | number }>>(
        "select count(*)::int as count from pg_indexes where tablename = 'search_indexes' and indexdef ilike '%hnsw%'",
      ))[0].count
      : 0;
    const hasIndex = Number(indexed) > 0;
    return {
      engine: (installed.length && hasIndex ? 'pgvector' : 'app_array') as VectorEngine,
      extensionAvailable: available.length > 0,
      extensionInstalled: installed.length > 0,
      version: installed[0]?.extversion ?? null,
      indexed: hasIndex,
      note: installed.length && hasIndex
        ? 'pgvector present with an HNSW index.'
        : installed.length
          ? 'pgvector installed but no HNSW index — ranking is still application-side.'
          : 'Application-side cosine over a bounded candidate set (no ANN index).',
    };
  }).catch(() => fallback);

  capabilityCache = { at: now, value };
  return value;
}

export function resetVectorCapabilityCacheForTest(): void {
  capabilityCache = null;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    normA += a[index] * a[index];
    normB += b[index] * b[index];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface SemanticHit {
  id: number;
  entityType: string;
  entityId: number;
  title: string | null;
  canonicalUrl: string | null;
  excerpt: string;
  score: number;
}

/**
 * Rank active index records against a question by cosine similarity.
 *
 * Access rules are applied while selecting candidates: only `is_active` rows are
 * considered, and only public/`CUSTOMER`-visible ones, so the semantic layer can
 * never surface a draft, a withdrawn record or a staff-only page (§11).
 */
export async function semanticKnowledgeSearch(
  query: string,
  options: { limit?: number; minScore?: number; entityTypes?: string[]; candidateCap?: number } = {},
): Promise<SemanticHit[]> {
  const limit = Math.min(Math.max(options.limit ?? 5, 1), 20);
  const minScore = options.minScore ?? 0.12;
  const candidateCap = Math.min(Math.max(options.candidateCap ?? 2500, 50), 5000);

  // The backend that embedded the QUESTION is the only backend whose stored
  // vectors are comparable with it. During a provider outage the query is
  // embedded locally, and we then match local vectors rather than pretending a
  // provider vector means the same thing.
  const { vector: queryVector, provider: queryProvider } = await embedText(query);
  if (!queryVector.some((value) => value !== 0)) return [];

  const rows = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    return db.searchIndex.findMany({
      where: {
        is_active: true,
        vector_provider: queryProvider,
        entity_type: options.entityTypes?.length
          ? { in: options.entityTypes }
          : { notIn: ['SYNC_STATE'] },
      },
      orderBy: { last_indexed_at: 'desc' },
      take: candidateCap,
      select: { id: true, entity_type: true, entity_id: true, title: true, content: true, vector: true, embedding: true },
    });
  }).catch(() => [] as Array<{
    id: number; entity_type: string; entity_id: number; title: string | null;
    content: string; vector: unknown; embedding: unknown;
  }>);

  const hits: SemanticHit[] = [];
  for (const row of rows) {
    const meta = (row.embedding ?? {}) as { canonicalUrl?: string; visibility?: string; allowedRoles?: string[] };
    if (meta.visibility === 'ROLE_RESTRICTED' && !(meta.allowedRoles ?? []).includes('CUSTOMER')) continue;

    const stored = Array.isArray(row.vector) ? (row.vector as number[]) : null;
    // No on-the-fly re-embedding here: with a real provider that would be one
    // HTTP request per row. A row whose vector is missing or of another width is
    // stale and simply does not participate until the next backfill.
    if (!stored || stored.length !== queryVector.length) continue;
    const score = cosineSimilarity(queryVector, stored);
    if (score < minScore) continue;
    hits.push({
      id: row.id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      title: row.title,
      canonicalUrl: meta.canonicalUrl ?? null,
      excerpt: String(row.content ?? '').replace(/\s+/g, ' ').slice(0, 240),
      score: Math.round(score * 1000) / 1000,
    });
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit);
}

/**
 * Compute and store vectors for indexed rows whose vector is missing, was
 * produced by a DIFFERENT backend, or has the wrong width.
 *
 * The backend comparison matters: switching from provider embeddings to the
 * local vectoriser (or to a different model) must invalidate stored vectors,
 * otherwise the index would keep a mix of incomparable vectors forever.
 */
export async function backfillKnowledgeVectors(batchSize = 200): Promise<{ embedded: number; examined: number; backend: EmbeddingProvider; batches: number }> {
  const initial = embeddingBackendInfo();

  return withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const rows = await db.searchIndex.findMany({
      where: { entity_type: { notIn: ['SYNC_STATE'] as never } },
      select: { id: true, title: true, content: true, vector: true, vector_provider: true },
      take: 5000,
      orderBy: { id: 'asc' },
    });

    let embedded = 0;
    let batches = 0;
    for (let index = 0; index < rows.length; index += batchSize) {
      const chunk = rows.slice(index, index + batchSize);
      const current = embeddingBackendInfo();
      // Until the provider has answered once its width is unknown; a row cannot
      // be declared up to date against an unknown dimension.
      const currentDimension = current.provider === 'provider' ? providerDimension : EMBEDDING_DIMENSION;

      const stale = chunk.filter((row) => {
        const existing = Array.isArray(row.vector) ? (row.vector as number[]) : null;
        if (!existing || !existing.length) return true;
        if (row.vector_provider !== current.provider) return true;
        if (currentDimension === null) return true;
        return existing.length !== currentDimension;
      });
      if (!stale.length) continue;

      batches += 1;
      const results = await embedTexts(stale.map((row) => `${row.title ?? ''} ${row.content}`));
      for (let index2 = 0; index2 < stale.length; index2 += 1) {
        const row = stale[index2];
        const result = results[index2];
        await db.searchIndex.update({ where: { id: row.id }, data: { vector: result.vector, vector_provider: result.provider } });
        embedded += 1;
      }
    }
    return { embedded, examined: rows.length, backend: embeddingBackendInfo().provider, batches };
  }).catch(() => ({ embedded: 0, examined: 0, backend: initial.provider, batches: 0 }));
}
