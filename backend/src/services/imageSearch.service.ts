import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import sharp from 'sharp';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Step 25 — AI image search (perceptual hashing) ----
// "Find similar products": an uploaded photo is resized to 8×8 grayscale,
// averaged, and hashed (64 bits). Products are matched by Hamming distance
// on their cover-image hash — robust to resizing/compression, fast to scan.

// ------------------------------------------------------------------
// Module 45 (2026-08-12) — Image / Voice Search read posture.
// searchByImage is a PUBLIC mall surface (POST /search/image).
// Visual-index rows + included products span tenants — constructed
// directly (ambient ALS always wins inside getServiceContext).
// Voice STT has no Prisma; it feeds searchProducts (module 14).
// ------------------------------------------------------------------
export function imageSearchPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'imageSearch.public',
    requestId: undefined,
  };
}

const HASH_BITS = 64;
const MAX_HAMMING_DISTANCE = 12; // 0 = identical, 12 = fairly tolerant

export async function averageHash(buffer: Buffer): Promise<string> {
  const size = 8; // 8x8 = 64 bits
  const data = await sharp(buffer)
    .resize(size, size, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer();

  const pixels = [...data];
  const mean = pixels.reduce((s, p) => s + p, 0) / pixels.length;

  let hash = '';
  for (const p of pixels) {
    hash += p >= mean ? '1' : '0';
  }
  return BigInt(`0b${hash}`).toString(16).padStart(HASH_BITS / 4, '0');
}

export function hammingDistance(aHex: string, bHex: string): number {
  const a = BigInt(`0x${aHex}`);
  const b = BigInt(`0x${bHex}`);
  let d = a ^ b;
  let count = 0;
  while (d) {
    count += Number(d & 1n);
    d >>= 1n;
  }
  return count;
}

// ---- Index a product's cover image ----

export async function indexProductImage(productId: number, imageUrl: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('imageSearch.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  const res = await fetch(imageUrl);
  if (!res.ok) throw createError(502, 'IMAGE_FETCH_FAILED', 'Could not download the product image');
  const buffer = Buffer.from(await res.arrayBuffer());
  const hash = await averageHash(buffer);

  return prisma.productVisualIndex.upsert({
    where: { product_id: productId },
    update: { hash },
    create: { product_id: productId, hash, hash_bits: HASH_BITS },
  });
  });}

// ---- Search by image (uploaded query photo) ----

export async function searchByImage(imageBuffer: Buffer, opts: { limit?: number; maxDistance?: number } = {}) {
  const limit = opts.limit ?? 12;
  const maxDistance = opts.maxDistance ?? MAX_HAMMING_DISTANCE;

  // Hash is CPU/sharp — stay OUTSIDE the tenant tx (same hoist as
  // payment-provider I/O). The visual-index scan is the FORCE-sensitive read.
  let queryHash: string;
  try {
    queryHash = await averageHash(imageBuffer);
  } catch {
    throw createError(400, 'INVALID_IMAGE', 'Could not process the image');
  }

  // Module 45 — public visual-search mall (any tenant's indexed product must match).
  return withTenantContext(imageSearchPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const indexed = await prisma.productVisualIndex.findMany({
    include: { product: { include: { category: { select: { id: true, name: true } }, vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } } } } },
    take: 500,
  });

  const scored = indexed
    .map((row) => ({
      product: row.product,
      distance: hammingDistance(queryHash, row.hash),
    }))
    .filter((r) => r.distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);

  return {
    queryHash,
    matches: scored.map((r) => ({ product: r.product, similarity: Math.max(0, Math.round((1 - r.distance / HASH_BITS) * 100)) })),
  };
  });
}

// ---- Reindex all products (background job hook) ----

export async function reindexAllProductImages() {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('imageSearch.service'), async (dbtx) => {
  const prisma = dbtx;

  const products = await prisma.product.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, images: true },
  });

  let indexed = 0;
  for (const product of products) {
    const images = (product.images as { images?: string[] } | null)?.images;
    const cover = images?.[0];
    if (!cover) continue;
    try {
      const res = await fetch(cover);
      if (!res.ok) continue;
      const buffer = Buffer.from(await res.arrayBuffer());
      const hash = await averageHash(buffer);
      await prisma.productVisualIndex.upsert({
        where: { product_id: product.id },
        update: { hash },
        create: { product_id: product.id, hash, hash_bits: HASH_BITS },
      });
      indexed += 1;
    } catch {
      // skip unindexable images
    }
  }
  return { indexed };
  });}
