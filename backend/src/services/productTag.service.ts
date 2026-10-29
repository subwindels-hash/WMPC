import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { catalogPlatformContext } from './storefront.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 14 Step 129 — Product Tags + Collections
// Global tag library + product-tag many-to-many + trending.
// Pure helpers: slugify, trending score.
// ============================================================

export function slugifyTag(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60);
}

export async function createTag(name: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productTag.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!name?.trim()) throw createError(400, 'VALIDATION_ERROR', 'Tag name required');
  const slug = slugifyTag(name);
  const existing = await prisma.productTag.findFirst({ where: { OR: [{ slug }, { name: name.trim() }] } });
  if (existing) return existing;
  return prisma.productTag.create({ data: withTenantId({ name: name.trim(), slug }) });
  });}

export async function listTags(search?: string) {
  return withTenantContext(catalogPlatformContext(), (tx) =>
    tx.productTag.findMany({
      where: search ? { name: { contains: search, mode: 'insensitive' } } : {},
      orderBy: { name: 'asc' },
      take: 100,
    }),
  );
}

export async function tagProduct(productId: number, tagId: number, vendorId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productTag.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.productTagMap.upsert({
    where: { product_id_tag_id: { product_id: productId, tag_id: tagId } },
    create: { product_id: productId, tag_id: tagId },
    update: {},
  });
  });}

export async function untagProduct(productId: number, tagId: number, vendorId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productTag.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  await prisma.productTagMap.delete({ where: { product_id_tag_id: { product_id: productId, tag_id: tagId } } });
  return { removed: true };
  });}

export async function trendingTags(limit = 20) {
  // Trending by count of product mappings in last 30 days — approximated via groupBy
  return withTenantContext(catalogPlatformContext(), async (tx) => {
    const grouped = await tx.productTagMap.groupBy({
      by: ['tag_id'],
      _count: { tag_id: true },
      orderBy: { _count: { tag_id: 'desc' } },
      take: limit,
    });
    const tagIds = grouped.map(g => g.tag_id);
    const tags = await tx.productTag.findMany({ where: { id: { in: tagIds } } });
    const countMap = new Map(grouped.map(g => [g.tag_id, g._count.tag_id]));
    return tags.map(t => ({ ...t, usage_count: countMap.get(t.id) ?? 0 })).sort((a, b) => b.usage_count - a.usage_count);
  });
}

// ---- Collections ----

export async function createCollection(input: { name: string; description?: string; isFeatured?: boolean }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productTag.service'), async (dbtx) => {
  const prisma = dbtx;

  const slug = slugifyTag(input.name);
  return prisma.productCollection.create({
    data: withTenantId({ name: input.name.trim(), slug: `${slug}-${Date.now().toString(36)}`, description: input.description, is_featured: input.isFeatured ?? false }),
  });
  });}

export async function listCollections() {
  return withTenantContext(catalogPlatformContext(), (tx) =>
    tx.productCollection.findMany({
      orderBy: { name: 'asc' },
      include: { products: { include: { product: { select: { id: true, name: true } } } } },
    }),
  );
}

export async function addToCollection(collectionId: number, productId: number, position = 0) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productTag.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.productCollectionMap.upsert({
    where: { collection_id_product_id: { collection_id: collectionId, product_id: productId } },
    create: { collection_id: collectionId, product_id: productId, position },
    update: { position },
  });
  });}
