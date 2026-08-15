import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 192 — Semantic Search
// Vector embedding-based search for natural language understanding.
// Uses an LLM provider seam to generate embeddings; falls back to
// keyword search when no embedding provider is configured.
// ============================================================

export function semanticSearchPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'semanticSearch.service',
    requestId: undefined,
  };
}

// ---- Embedding provider seam ----

export type EmbeddingProvider = (text: string) => Promise<number[]>;

let embeddingProvider: EmbeddingProvider | null = null;

export function setEmbeddingProvider(provider: EmbeddingProvider | null): EmbeddingProvider | null {
  const previous = embeddingProvider;
  embeddingProvider = provider;
  return previous;
}

export async function generateEmbedding(text: string): Promise<number[] | null> {
  if (!embeddingProvider) return null;
  try {
    return await embeddingProvider(text);
  } catch {
    return null;
  }
}

// ---- Store embeddings for a product ----

export async function indexProductEmbedding(productId: number, name: string, description?: string | null, tags?: string[]) {
  if (!embeddingProvider) return null;
  
  const text = [name, description, (tags ?? []).join(' ')].filter(Boolean).join(' ');
  const embedding = await generateEmbedding(text);
  if (!embedding) return null;

  return withTenantContext(getServiceContext('semanticSearch.service'), async (dbtx) => {
    const p = dbtx;
    return p.productSearchEmbedding.upsert({
      where: { product_id: productId },
      update: { embedding: embedding as never, updated_at: new Date() },
      create: { product_id: productId, embedding: embedding as never, model_name: 'default', dimensions: embedding.length },
    });
  });
}

// ---- Search by embedding similarity ----

export interface SemanticSearchResult {
  productId: number;
  score: number;
}

export async function searchByEmbedding(
  query: string,
  opts: { limit?: number; minScore?: number } = {}
): Promise<SemanticSearchResult[]> {
  const limit = opts.limit ?? 20;
  const minScore = opts.minScore ?? 0.5;

  const queryEmbedding = await generateEmbedding(query);
  if (!queryEmbedding) return [];

  return withTenantContext(semanticSearchPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const indexed = await p.productSearchEmbedding.findMany({
      where: { product: { status: 'ACTIVE' } },
      select: { product_id: true, embedding: true },
      take: 500,
    });

    const scored = indexed
      .filter((row) => row.embedding && Array.isArray(row.embedding))
      .map((row) => ({
        productId: row.product_id,
        score: cosineSimilarity(queryEmbedding, row.embedding as unknown as number[]),
      }))
      .filter((r) => r.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return scored;
  });
}

// ---- Cosine similarity (vector dot product) ----

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// ---- Compute similarity scores for all active products (background job) ----

export async function reindexAllEmbeddings() {
  if (!embeddingProvider) return { indexed: 0, skipped: 0, error: 'No embedding provider configured' };

  return withTenantContext(semanticSearchPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const products = await p.product.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true, description: true, tags: true },
    });

    let indexed = 0;
    for (const product of products) {
      try {
        const text = [product.name, product.description, (product.tags ?? []).join(' ')].filter(Boolean).join(' ');
        const embedding = await generateEmbedding(text);
        if (embedding) {
          await p.productSearchEmbedding.upsert({
            where: { product_id: product.id },
            update: { embedding: embedding as never, updated_at: new Date() },
            create: { product_id: product.id, embedding: embedding as never, model_name: 'default', dimensions: embedding.length },
          });
          indexed += 1;
        }
      } catch {
        // Skip unindexable products
      }
    }
    return { indexed, skipped: products.length - indexed };
  });
}