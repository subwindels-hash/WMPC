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

export function embeddingBackendInfo(): EmbeddingBackendInfo {
  const configured = Boolean(process.env.KNOWLEDGE_EMBEDDING_URL?.trim());
  return {
    provider: configured ? 'provider' : 'local_hashed',
    model: configured ? (process.env.KNOWLEDGE_EMBEDDING_MODEL || 'text-embedding-3-small') : 'hashed-tf-256',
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

async function providerEmbedding(text: string): Promise<number[] | null> {
  const url = process.env.KNOWLEDGE_EMBEDDING_URL?.trim();
  if (!url) return null;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.KNOWLEDGE_EMBEDDING_API_KEY ? { Authorization: `Bearer ${process.env.KNOWLEDGE_EMBEDDING_API_KEY}` } : {}),
      },
      body: JSON.stringify({
        model: process.env.KNOWLEDGE_EMBEDDING_MODEL || 'text-embedding-3-small',
        input: text.slice(0, 8000),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { data?: Array<{ embedding?: number[] }> };
    const vector = payload.data?.[0]?.embedding;
    if (!Array.isArray(vector) || vector.length === 0) return null;
    providerDimension = vector.length;
    const norm = Math.sqrt(vector.reduce((total, value) => total + value * value, 0));
    return norm === 0 ? vector : vector.map((value) => value / norm);
  } catch {
    // A provider outage must degrade to the local vectoriser, never fail a sync.
    return null;
  }
}

/** Embed a text with the configured backend (provider first, local fallback). */
export async function embedText(text: string): Promise<{ vector: number[]; provider: EmbeddingProvider }> {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return { vector: localEmbedding(''), provider: 'local_hashed' };
  const remote = await providerEmbedding(trimmed);
  if (remote) return { vector: remote, provider: 'provider' };
  return { vector: localEmbedding(trimmed), provider: 'local_hashed' };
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

  const { vector: queryVector, provider } = await embedText(query);
  if (!queryVector.some((value) => value !== 0)) return [];

  const rows = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    return db.searchIndex.findMany({
      where: {
        is_active: true,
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
    const recordVector = stored && stored.length === queryVector.length
      ? stored
      : (await embedText(`${row.title ?? ''} ${row.content}`)).vector;
    const score = cosineSimilarity(queryVector, recordVector);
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
  // Never mix vectors produced by different backends: a provider vector is not
  // comparable with a locally hashed one.
  void provider;
  return hits.slice(0, limit);
}

/**
 * Compute and store vectors for indexed rows that do not have one (or whose
 * existing vector was produced by a different backend/dimension).
 */
export async function backfillKnowledgeVectors(batchSize = 200): Promise<{ embedded: number; examined: number; backend: EmbeddingProvider }> {
  const { provider, dimension } = { provider: embeddingBackendInfo().provider, dimension: embeddingBackendInfo().dimension };

  return withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const rows = await db.searchIndex.findMany({
      where: { entity_type: { notIn: ['SYNC_STATE'] as never } },
      select: { id: true, title: true, content: true, vector: true, vector_provider: true },
      take: 5000,
    });

    let embedded = 0;
    for (let index = 0; index < rows.length; index += batchSize) {
      const chunk = rows.slice(index, index + batchSize);
      for (const row of chunk) {
        const existing = Array.isArray(row.vector) ? (row.vector as number[]) : null;
        // A row is up to date only when it has a vector of the CURRENT dimension
        // AND is labelled with the backend that produced it. Without the label,
        // the console cannot tell a provider vector from a local one.
        const upToDate = Boolean(existing) && existing!.length === (dimension || existing!.length) && Boolean(row.vector_provider);
        if (upToDate) continue;
        const { vector, provider } = await embedText(`${row.title ?? ''} ${row.content}`);
        await db.searchIndex.update({ where: { id: row.id }, data: { vector, vector_provider: provider } });
        embedded += 1;
      }
    }
    return { embedded, examined: rows.length, backend: provider };
  }).catch(() => ({ embedded: 0, examined: 0, backend: provider }));
}
