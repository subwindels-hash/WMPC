import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 192 — Product Search Metadata
// Manage search keywords, alternative names, boost scores,
// and visibility controls for products.
// ============================================================

export function searchMetadataPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'searchMetadata.service',
    requestId: undefined,
  };
}

// ---- Get or create search metadata for a product ----

export async function getOrCreateMetadata(productId: number) {
  return withTenantContext(searchMetadataPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const existing = await p.productSearchMetadata.findUnique({ where: { product_id: productId } });
    if (existing) return existing;

    return p.productSearchMetadata.create({
      data: { product_id: productId } as any,
    });
  });
}

// ---- Update search metadata ----

export async function updateSearchMetadata(
  productId: number,
  input: {
    searchKeywords?: string[];
    alternativeNames?: string[];
    boostScore?: number;
    searchVisible?: boolean;
  }
) {
  return withTenantContext(getServiceContext('searchMetadata.service'), async (dbtx) => {
    const p = dbtx;
    const data: any = {};
    if (input.searchKeywords !== undefined) data.search_keywords = input.searchKeywords;
    if (input.alternativeNames !== undefined) data.alternative_names = input.alternativeNames;
    if (input.boostScore !== undefined) {
      if (input.boostScore < 0 || input.boostScore > 100) {
        throw createError(400, 'INVALID_BOOST', 'Boost score must be between 0 and 100');
      }
      data.boost_score = input.boostScore;
    }
    if (input.searchVisible !== undefined) data.search_visible = input.searchVisible;

    return p.productSearchMetadata.upsert({
      where: { product_id: productId },
      update: { ...data, last_indexed_at: new Date() },
      create: { product_id: productId, ...data } as any,
    });
  });
}

// ---- Get search metadata ----

export async function getSearchMetadata(productId: number) {
  return withTenantContext(searchMetadataPlatformContext(), async (dbtx) => {
    const p = dbtx;
    return p.productSearchMetadata.findUnique({ where: { product_id: productId } });
  });
}

// ---- Apply search metadata to search query (boost/inject keywords) ----

export async function applySearchBoosts(
  query: string,
  baseProducts: any[],
  limit: number = 50
): Promise<{ products: any[]; boosted: boolean }> {
  if (!query.trim()) return { products: baseProducts, boosted: false };

  return withTenantContext(searchMetadataPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const q = query.toLowerCase().trim();

    // Find products with matching keywords or alternative names
    const boosted = await p.productSearchMetadata.findMany({
      where: {
        search_visible: true,
        OR: [
          { search_keywords: { has: q } },
          { search_keywords: { hasSome: q.split(/\s+/) } },
          { alternative_names: { has: q } },
        ],
      },
      select: { product_id: true, boost_score: true },
      take: limit,
    });

    if (boosted.length === 0) return { products: baseProducts, boosted: false };

    const boostMap = new Map(boosted.map((b) => [b.product_id, b.boost_score]));
    const baseIds = new Set(baseProducts.map((p: any) => p.id));

    // Mark boosted products in the result set
    const enriched = baseProducts.map((product: any) => ({
      ...product,
      searchBoost: boostMap.get(product.id) ?? 0,
      keywordMatch: boostMap.has(product.id),
    }));

    // Sort: boosted products first, then by boost score
    enriched.sort((a: any, b: any) => {
      if ((b.searchBoost || 0) !== (a.searchBoost || 0)) {
        return (b.searchBoost || 0) - (a.searchBoost || 0);
      }
      return 0;
    });

    return { products: enriched, boosted: true };
  });
}