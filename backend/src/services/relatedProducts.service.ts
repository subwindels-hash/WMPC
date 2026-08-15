import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 192 — Related Products
// Manual and automatic product relationships: upsell, cross-sell,
// accessories, alternatives, and complementary products.
// ============================================================

export function relatedProductsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'relatedProducts.service',
    requestId: undefined,
  };
}

const RELATION_TYPES = ['UPSELL', 'CROSS_SELL', 'ACCESSORY', 'ALTERNATIVE', 'COMPLEMENT'] as const;
export type RelationType = typeof RELATION_TYPES[number];

export interface RelatedProductResult {
  id: number;
  name: string;
  slug: string;
  price: number;
  images: any;
  relationType: string;
  isManual: boolean;
  averageRating?: number;
  salesCount?: number;
}

// ---- Create a related product relationship ----

export async function createRelatedProduct(input: {
  productId: number;
  relatedProductId: number;
  relationType: RelationType;
  isManual?: boolean;
}) {
  if (input.productId === input.relatedProductId) {
    throw createError(400, 'SAME_PRODUCT', 'A product cannot be related to itself');
  }
  if (!RELATION_TYPES.includes(input.relationType)) {
    throw createError(400, 'INVALID_TYPE', `Relation type must be one of: ${RELATION_TYPES.join(', ')}`);
  }

  return withTenantContext(getServiceContext('relatedProducts.service'), async (dbtx) => {
    const p = dbtx;
    const existing = await p.relatedProduct.findUnique({
      where: {
        product_id_related_product_id_relation_type: {
          product_id: input.productId,
          related_product_id: input.relatedProductId,
          relation_type: input.relationType,
        },
      },
    });
    if (existing) throw createError(409, 'ALREADY_EXISTS', 'This relationship already exists');

    return p.relatedProduct.create({
      data: {
        product_id: input.productId,
        related_product_id: input.relatedProductId,
        relation_type: input.relationType,
        is_manual: input.isManual ?? true,
      } as any,
    });
  });
}

// ---- Remove a related product relationship ----

export async function removeRelatedProduct(id: number) {
  return withTenantContext(getServiceContext('relatedProducts.service'), async (dbtx) => {
    const p = dbtx;
    return p.relatedProduct.delete({ where: { id } });
  });
}

// ---- Get related products for a product ----

export async function getRelatedProducts(
  productId: number,
  opts: { limit?: number; relationType?: RelationType } = {}
): Promise<RelatedProductResult[]> {
  const limit = opts.limit ?? 10;

  return withTenantContext(relatedProductsPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const where: any = {
      product_id: productId,
      relatedProduct: { status: 'ACTIVE' },
    };
    if (opts.relationType) where.relation_type = opts.relationType;

    const results = await p.relatedProduct.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: limit,
      include: {
        relatedProduct: {
          include: {
            category: { select: { id: true, name: true } },
          },
        },
      },
    });

    return results.map((r) => ({
      id: r.relatedProduct.id,
      name: r.relatedProduct.name,
      slug: r.relatedProduct.slug,
      price: Number(r.relatedProduct.price),
      images: r.relatedProduct.images,
      relationType: r.relation_type,
      isManual: r.is_manual,
      averageRating: Number(r.relatedProduct.average_rating),
      salesCount: r.relatedProduct.sales_count,
    }));
  });
}

// ---- List all relation types for a product ----

export async function getAllRelatedByType(productId: number) {
  const results: Record<string, RelatedProductResult[]> = {};
  for (const type of RELATION_TYPES) {
    results[type] = await getRelatedProducts(productId, { relationType: type, limit: 5 });
  }
  return results;
}

// ---- Admin: list all relationships ----

export async function adminListRelated(query: { page?: number; limit?: number; productId?: number }) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  return withTenantContext(relatedProductsPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const where: any = {};
    if (query.productId) {
      where.OR = [
        { product_id: query.productId },
        { related_product_id: query.productId },
      ];
    }

    const [items, total] = await Promise.all([
      p.relatedProduct.findMany({
        where,
        include: {
          product: { select: { id: true, name: true, slug: true } },
          relatedProduct: { select: { id: true, name: true, slug: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      p.relatedProduct.count({ where }),
    ]);

    return { items, total, page, limit };
  });
}