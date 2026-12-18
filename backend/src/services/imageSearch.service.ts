import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, onPostCommit } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import sharp from 'sharp';
import { createError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import { normalizeImageReference, resolveImageReference } from '../utils/imageReference.js';
import { prepareSearchImage } from '../utils/searchUploads.js';
import { fetchImageBufferSafely } from '../utils/safeImageFetch.js';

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
// The old cutoff (12 bits) was too strict for the “find a similar product”
// use case: small framing, lighting, or background differences can flip more
// than 12 bits even when the subject is the same. Keep ranking by distance,
// but accept moderate differences so nearby visual matches are not discarded.
export const DEFAULT_MAX_HAMMING_DISTANCE = 20;

/** Resolve catalogue image references before fetching them from Node. */
export function resolveProductImageUrl(imageUrl: unknown): string | null {
  return resolveImageReference(imageUrl, {
    publicBaseUrl: env.PUBLIC_BASE_URL,
    frontendBaseUrl: env.FRONTEND_URL,
  });
}

type ProductImageIndexSource = {
  images: unknown;
  media?: Array<{ url: string }>;
};

function currentProductCoverReferences(product: ProductImageIndexSource | null | undefined): string[] {
  if (!product) return [];
  const images = (product.images as { images?: unknown[] } | null)?.images;
  const candidates = [...(product.media ?? []).map((media) => media.url), images?.[0]];
  return [...new Set(candidates.map(normalizeImageReference).filter((value): value is string => Boolean(value)))];
}

function productHasCoverReference(product: ProductImageIndexSource | null | undefined, imageReference: unknown): boolean {
  const normalized = normalizeImageReference(imageReference);
  return Boolean(normalized && currentProductCoverReferences(product).includes(normalized));
}

async function clearVisualIndexIfStillCurrent(productId: number, expectedCover?: unknown): Promise<void> {
  await withTenantContext(imageSearchPlatformContext(), async (dbtx) => {
    const product = await dbtx.product.findUnique({
      where: { id: productId },
      select: {
        images: true,
        media: { where: { type: 'image', is_primary: true }, select: { url: true } },
      },
    });
    const coverReferences = currentProductCoverReferences(product);
    if (expectedCover === undefined) {
      if (coverReferences.length > 0) return;
    } else if (coverReferences.length > 0 && !productHasCoverReference(product, expectedCover)) {
      // A different valid cover may already have been indexed by a newer hook.
      return;
    }
    await dbtx.productVisualIndex.deleteMany({ where: { product_id: productId } });
  });
}

async function fetchAndPrepareProductImage(imageReference: unknown): Promise<Buffer> {
  const fetchUrl = resolveProductImageUrl(imageReference);
  if (!fetchUrl) throw createError(400, 'INVALID_IMAGE_URL', 'Use an uploaded image, a platform image or an absolute HTTP(S) image URL');

  const normalized = normalizeImageReference(imageReference);
  const isPlatformPath = Boolean(normalized?.startsWith('/'));
  let downloaded: Buffer;
  try {
    downloaded = await fetchImageBufferSafely(fetchUrl, {
      maxBytes: env.SEARCH_IMAGE_MAX_BYTES,
      timeoutMs: 10_000,
      // Real-DB integration tests use an ephemeral loopback image fixture;
      // production always requires a public remote origin or a configured
      // first-party relative path.
      allowPrivateInitialUrl: process.env.NODE_ENV === 'test',
      // First-party relative uploads/static assets do not need redirects. This
      // permits local development origins without trusting a caller-supplied
      // absolute localhost URL.
      maxRedirects: isPlatformPath ? 0 : 3,
      ...(isPlatformPath ? { trustedInitialOrigin: new URL(fetchUrl).origin } : {}),
    });
  } catch {
    throw createError(502, 'IMAGE_FETCH_FAILED', 'The product image could not be fetched safely');
  }

  // Reuse the exact container, byte, dimension and metadata protections used
  // by shopper uploads before the image reaches sharp's perceptual hasher.
  return (await prepareSearchImage(downloaded, { maxBytes: env.SEARCH_IMAGE_MAX_BYTES })).buffer;
}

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

/** Score a catalog hash and reject only differences beyond the search tolerance. */
export function scoreVisualHash(
  queryHash: string,
  indexedHash: string,
  maxDistance = DEFAULT_MAX_HAMMING_DISTANCE,
): { distance: number; similarity: number } | null {
  const distance = hammingDistance(queryHash, indexedHash);
  if (distance > maxDistance) return null;
  return {
    distance,
    similarity: Math.max(0, Math.round((1 - distance / HASH_BITS) * 100)),
  };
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
      select: {
        id: true,
        vendor_id: true,
        tenant_id: true,
        images: true,
        media: { where: { type: 'image', is_primary: true }, select: { url: true } },
      },
    }));
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  if (!productHasCoverReference(product, imageUrl)) {
    throw createError(409, 'IMAGE_REFERENCE_STALE', 'Only the current primary product image can be indexed');
  }

  // Network + sharp CPU work stays OUTSIDE any transaction window. Remote
  // hosts are resolved/checked on every hop, redirects are validated manually,
  // downloads are bounded, and decoded bytes are re-encoded before hashing.
  const buffer = await fetchAndPrepareProductImage(imageUrl);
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
  return withTenantContext(writeContext, async (dbtx) => {
    const currentProduct = await dbtx.product.findUnique({
      where: { id: productId },
      select: {
        images: true,
        media: { where: { type: 'image', is_primary: true }, select: { url: true } },
      },
    });
    if (!productHasCoverReference(currentProduct, imageUrl)) {
      throw createError(409, 'IMAGE_REFERENCE_STALE', 'The product image changed before it could be indexed');
    }
    return dbtx.productVisualIndex.upsert({
      where: { product_id: productId },
      update: { hash },
      create: { product_id: productId, hash, hash_bits: HASH_BITS, tenant_id: product.tenant_id },
    });
  });}

/**
 * Module 36 — post-commit cover-image indexing hook (same best-effort,
 * fire-and-forget contract as the search-index hooks in product.service).
 * NEVER runs inside the tenant transaction: hashing is sharp CPU work and the
 * cover fetch is network I/O — both must stay outside the PG tx window.
 * When there is no ambient transaction the hook is dropped silently.
 */
export function scheduleVisualIndex(productId: number, images: string[] | undefined | null): void {
  const cover = Array.isArray(images) ? images[0] : undefined;
  try {
    onPostCommit(() => {
      if (!cover) {
        // Clearing a product's final cover must also clear its old perceptual
        // hash. Re-check after commit so a concurrent replacement is not
        // deleted by a delayed removal callback.
        void clearVisualIndexIfStillCurrent(productId).catch(() => null);
        return;
      }
      void indexProductImage(productId, cover)
        .catch(() => clearVisualIndexIfStillCurrent(productId, cover).catch(() => null));
    });
  } catch {
    /* post-commit hook unavailable (e.g. no ambient tx) — best-effort */
  }
}

// ---- Search by image (uploaded query photo) ----

export async function searchByImage(imageBuffer: Buffer, opts: { limit?: number; maxDistance?: number } = {}) {
  const limit = opts.limit ?? 12;
  const maxDistance = opts.maxDistance ?? DEFAULT_MAX_HAMMING_DISTANCE;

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
    // Match the public text/barcode visibility contract; an ACTIVE product
    // owned by a suspended/disabled vendor is not a searchable listing.
    where: { product: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } } },
    include: { product: { include: { category: { select: { id: true, name: true } }, vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } } } } },
    take: 500,
  });

  const scored = indexed
    .flatMap((row) => {
      const score = scoreVisualHash(queryHash, row.hash, maxDistance);
      return score ? [{ product: row.product, ...score }] : [];
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);

  return {
    queryHash,
    matches: scored.map(({ product, similarity }) => ({ product, similarity })),
  };
  });
}

// ---- Reindex all products (background job hook) ----

export async function reindexAllProductImages() {
  // Module 8/phase 4 (FORCE-RLS adoption): read and write through the explicit
  // platform context. Index rows inherit each product's OWN tenant_id so
  // tenant isolation is preserved.
  const products = await withTenantContext(imageSearchPlatformContext(), (dbtx) =>
    dbtx.product.findMany({
      where: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } },
      select: {
        id: true,
        images: true,
        tenant_id: true,
        media: { where: { type: 'image', is_primary: true }, select: { url: true } },
      },
    }),
  );

  // Keep network and sharp work outside database transactions. Each image
  // fetch is SSRF-checked, time/size bounded and decoded through the same
  // container/pixel checks as interactive search uploads.
  const hashes: Array<{ productId: number; tenantId: number | null; coverReference: string; hash: string }> = [];
  for (const product of products) {
    const images = (product.images as { images?: unknown[] } | null)?.images;
    const cover = images?.[0] ?? product.media?.[0]?.url;
    if (typeof cover !== 'string' || !cover.trim()) continue;
    try {
      const buffer = await fetchAndPrepareProductImage(cover);
      hashes.push({ productId: product.id, tenantId: product.tenant_id, coverReference: cover, hash: await averageHash(buffer) });
    } catch {
      // Skip unindexable images; one bad cover must not stop the full sweep.
    }
  }

  await withTenantContext(imageSearchPlatformContext(), async (dbtx) => {
    for (const entry of hashes) {
      const currentProduct = await dbtx.product.findUnique({
        where: { id: entry.productId },
        select: {
          images: true,
          media: { where: { type: 'image', is_primary: true }, select: { url: true } },
        },
      });
      if (!productHasCoverReference(currentProduct, entry.coverReference)) continue;
      await dbtx.productVisualIndex.upsert({
        where: { product_id: entry.productId },
        update: { hash: entry.hash },
        create: {
          product_id: entry.productId,
          hash: entry.hash,
          hash_bits: HASH_BITS,
          tenant_id: entry.tenantId,
        },
      });
    }
  });

  return { indexed: hashes.length };
}

// ---- Self-healing backfill (sweep hook) ----

/**
 * Hash the covers of ACTIVE products that are missing from the visual index.
 *
 * Index rows normally appear through the post-commit hook on product
 * create/update and through the admin reindex endpoint, but catalogue rows
 * written outside the service layer (seeds, fixtures, bulk imports) never fire
 * that hook, and a cover fetch that failed once used to leave a permanent
 * hole. Either case made every image-search surface report "no product images
 * are indexed yet" until somebody ran POST /search/image/reindex. The sweep
 * scheduler calls this on a cadence so coverage converges on its own: each
 * pass indexes at most `limit` covers (network + sharp work per image) and
 * reports how many are still missing.
 */
export async function backfillMissingProductImages(
  options: { limit?: number } = {},
): Promise<{ indexed: number; remaining: number }> {
  const limit = options.limit ?? 40;
  const missing = await withTenantContext(imageSearchPlatformContext(), (dbtx) =>
    dbtx.product.findMany({
      where: {
        status: 'ACTIVE',
        vendor: { account_status: 'ACTIVE' },
        visual_index: null,
      },
      select: {
        id: true,
        images: true,
        media: { where: { type: 'image', is_primary: true }, select: { url: true } },
      },
      take: limit,
    }),
  );

  let indexed = 0;
  for (const product of missing) {
    const images = (product.images as { images?: unknown[] } | null)?.images;
    const cover = images?.[0] ?? product.media?.[0]?.url;
    if (typeof cover !== 'string' || !cover.trim()) continue;
    try {
      // Reuses the single-product indexer: cover-currency re-check, SSRF-safe
      // fetch, perceptual hash and the tenant-stamped write — identical
      // semantics to the post-commit hook.
      await indexProductImage(product.id, cover);
      indexed += 1;
    } catch {
      // Unfetchable or stale covers stay unindexed and are retried next pass.
    }
  }

  const remaining = await withTenantContext(imageSearchPlatformContext(), (dbtx) =>
    dbtx.product.count({
      where: {
        status: 'ACTIVE',
        vendor: { account_status: 'ACTIVE' },
        visual_index: null,
      },
    }),
  );
  return { indexed, remaining };
}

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
      dbtx.productVisualIndex.count({ where: { product: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } } } }),
      dbtx.product.count({ where: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } } }),
    ]);
    return { indexedProducts, activeProducts };
  });
}
