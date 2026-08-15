import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 192 — Similar Product Discovery
// Finds products similar to a given product by category, tags,
// attributes, and vendor. Extends the existing product catalog.
// ============================================================

export function similarProductsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'similarProducts.service',
    requestId: undefined,
  };
}

export interface SimilarProductResult {
  id: number;
  name: string;
  slug: string;
  price: number;
  images: any;
  category?: { id: number; name: string } | null;
  vendor?: { id: number; vendor_profile?: { business_name?: string } | null } | null;
  similarityScore: number;
  similarityType: string;
  averageRating?: number;
  salesCount?: number;
}

// ---- Find similar products by attributes ----

export async function findSimilarByAttributes(
  productId: number,
  opts: { limit?: number; minScore?: number } = {}
): Promise<SimilarProductResult[]> {
  const limit = opts.limit ?? 8;
  const minScore = opts.minScore ?? 30;

  return withTenantContext(similarProductsPlatformContext(), async (dbtx) => {
    const p = dbtx;

    const product = await p.product.findUnique({
      where: { id: productId },
      select: { id: true, category_id: true, tags: true, vendor_id: true, name: true },
    });
    if (!product) return [];

    // Check for existing computed similar products
    const cached = await p.similarProduct.findMany({
      where: { product_id: productId, score: { gte: minScore } },
      orderBy: { score: 'desc' },
      take: limit,
      include: {
        similarProduct: {
          include: {
            category: { select: { id: true, name: true } },
            vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
          },
        },
      },
    });
    if (cached.length > 0) {
      return cached.map((c) => ({
        id: c.similarProduct.id,
        name: c.similarProduct.name,
        slug: c.similarProduct.slug,
        price: Number(c.similarProduct.price),
        images: c.similarProduct.images,
        category: c.similarProduct.category,
        vendor: c.similarProduct.vendor,
        similarityScore: Number(c.score),
        similarityType: c.similarity_type,
        averageRating: Number(c.similarProduct.average_rating),
        salesCount: c.similarProduct.sales_count,
      }));
    }

    // Compute on-the-fly: find products in same category or with overlapping tags
    const candidates = await p.product.findMany({
      where: {
        id: { not: productId },
        status: 'ACTIVE',
        OR: [
          { category_id: product.category_id ?? undefined },
          { tags: { hasSome: product.tags } },
          { vendor_id: product.vendor_id }, // same vendor = similar
        ],
      },
      include: {
        category: { select: { id: true, name: true } },
        vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
      },
      take: 100,
    });

    const productTags = new Set((product.tags ?? []).map((t: string) => t.toLowerCase()));
    const results = candidates.map((candidate) => {
      let score = 0;
      let type = 'ATTRIBUTE';

      // Same category = strong signal
      if (candidate.category_id && candidate.category_id === product.category_id) {
        score += 40;
        type = 'CATEGORY';
      }

      // Tag overlap = strong signal
      const candidateTags = new Set((candidate.tags ?? []).map((t: string) => t.toLowerCase()));
      const overlap = [...productTags].filter((t) => candidateTags.has(t)).length;
      if (overlap > 0) {
        score += Math.min(overlap * 15, 45);
        type = type === 'CATEGORY' ? 'CATEGORY' : 'TAG';
      }

      // Same vendor (but different product) = moderate signal
      if (candidate.vendor_id === product.vendor_id && candidate.id !== productId) {
        score += 15;
      }

      // Name similarity (token overlap in product name)
      const nameTokens = new Set(product.name.toLowerCase().split(/\s+/));
      const candidateTokens = candidate.name.toLowerCase().split(/\s+/);
      const nameOverlap = candidateTokens.filter((t) => nameTokens.has(t)).length;
      if (nameOverlap > 0) {
        score += Math.min(nameOverlap * 10, 30);
      }

      return {
        ...candidate,
        similarityScore: Math.min(Math.round(score), 100),
        similarityType: type,
      };
    })
    .filter((r) => r.similarityScore >= minScore)
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, limit);

    // Store computed results for caching
    for (const result of results) {
      try {
        await p.similarProduct.upsert({
          where: {
            product_id_similar_product_id_similarity_type: {
              product_id: productId,
              similar_product_id: result.id,
              similarity_type: result.similarityType,
            },
          },
          update: { score: result.similarityScore, calculated_at: new Date() },
          create: {
            product_id: productId,
            similar_product_id: result.id,
            similarity_type: result.similarityType,
            score: result.similarityScore,
          },
        });
      } catch {
        // best-effort caching
      }
    }

    return results.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      price: Number(r.price),
      images: r.images,
      category: r.category,
      vendor: r.vendor,
      similarityScore: r.similarityScore,
      similarityType: r.similarityType,
      averageRating: Number(r.average_rating),
      salesCount: r.sales_count,
    }));
  });
}

// ---- Recompute all similar products (background job) ----

export async function recalcAllSimilarProducts() {
  return withTenantContext(similarProductsPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const products = await p.product.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true },
    });

    let computed = 0;
    for (const product of products) {
      try {
        await findSimilarByAttributes(product.id, { limit: 8 });
        computed += 1;
      } catch {
        // skip
      }
    }
    return { computed, total: products.length };
  });
}