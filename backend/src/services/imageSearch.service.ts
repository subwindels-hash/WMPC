import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, onPostCommit } from '../config/database.js';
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
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped transaction.
  //
  // The PRODUCT read uses the same cross-tenant posture as every other read in
  // this module. It used to run under an ambient service context, whose
  // `tenant_id` GUC is NULL: under FORCE RLS a NULL-GUC read of a tenant-owned
  // row returns nothing, so this threw 404 PRODUCT_NOT_FOUND for products that
  // exist and the post-commit `scheduleVisualIndex` hook silently swallowed it
  // (`.catch(() => null)`). The visual index therefore never filled in on a
  // FORCE-RLS database, and image search truthfully reported zero coverage.
  const product = await withTenantContext(imageSearchPlatformContext(), async (dbtx) =>
    dbtx.product.findUnique({
      where: { id: productId },
      select: { id: true, vendor_id: true, tenant_id: true },
    }));
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  // Network + sharp CPU work stays OUTSIDE any transaction window.
  const res = await fetch(imageUrl);
  if (!res.ok) throw createError(502, 'IMAGE_FETCH_FAILED', 'Could not download the product image');
  const buffer = Buffer.from(await res.arrayBuffer());
  const hash = await averageHash(buffer);

  // Module 36: the visual-index row inherits the PRODUCT's tenant (never the
  // caller's) — under FORCE RLS the WITH CHECK on `tenant_isolation` rejects
  // an unstamped create, and a NULL-tenant row would be invisible to every
  // tenant. The write therefore runs under the product's own tenant GUC, with
  // the vendor as the acting identity (same shape as `productVendorContext`).
  const writeContext: RequestContext = product.tenant_id !== null
    ? {
        tenantId: product.tenant_id,
        userId: product.vendor_id,
        platformRole: null,
        tenantRole: null,
        serviceIdentity: 'imageSearch.index',
        requestId: undefined,
      }
    : imageSearchPlatformContext();
  return withTenantContext(writeContext, async (dbtx) => dbtx.productVisualIndex.upsert({
    where: { product_id: productId },
    update: { hash },
    create: { product_id: productId, hash, hash_bits: HASH_BITS, tenant_id: product.tenant_id },
  }));}

/**
 * Module 36 — post-commit cover-image indexing hook (same best-effort,
 * fire-and-forget contract as the search-index hooks in product.service).
 * NEVER runs inside the tenant transaction: hashing is sharp CPU work and the
 * cover fetch is network I/O — both must stay outside the PG tx window.
 * When there is no ambient transaction the hook is dropped silently.
 */
export function scheduleVisualIndex(productId: number, images: string[] | undefined | null): void {
  const cover = Array.isArray(images) ? images[0] : undefined;
  if (!cover) return;
  try {
    onPostCommit(() => {
      void indexProductImage(productId, cover).catch(() => null);
    });
  } catch {
    /* post-commit hook unavailable (e.g. no ambient tx) — best-effort */
  }
}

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

  // Module 45 — public visual-search mall (any tenant's indexed product must
  // match). Module 36 — only ACTIVE products are ever surfaced: the AI
  // surfaces return REAL, purchasable products, never drafts/inactive rows.
  return withTenantContext(imageSearchPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const indexed = await prisma.productVisualIndex.findMany({
    where: { product: { status: 'ACTIVE' } },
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
  // transaction. Module 36: the FULL-MALL reindex is a platform (SUPER_ADMIN)
  // operation — the previous `getServiceContext` with a NULL platform role
  // returned ZERO products under FORCE RLS. Index rows still inherit each
  // product's OWN tenant_id so tenant isolation is preserved.
  return withTenantContext(imageSearchPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const products = await prisma.product.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, images: true, tenant_id: true },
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
        create: { product_id: product.id, hash, hash_bits: HASH_BITS, tenant_id: product.tenant_id },
      });
      indexed += 1;
    } catch {
      // skip unindexable images
    }
  }
  return { indexed };
  });}

/**
 * Unified search — visual index coverage probe.
 *
 * Reported by `GET /search/capabilities` and by every `/search/image` response
 * so the UI can say "no product images are indexed yet" instead of showing an
 * empty grid that looks like a working feature. Runs under the same public
 * mall read posture as the visual search itself.
 */
export async function visualIndexStats(): Promise<{ indexedProducts: number; activeProducts: number }> {
  return withTenantContext(imageSearchPlatformContext(), async (dbtx) => {
    const [indexedProducts, activeProducts] = await Promise.all([
      dbtx.productVisualIndex.count({ where: { product: { status: 'ACTIVE' } } }),
      dbtx.product.count({ where: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } } }),
    ]);
    return { indexedProducts, activeProducts };
  });
}
