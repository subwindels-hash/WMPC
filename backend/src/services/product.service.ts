import { PrismaClient, ProductStatus, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext, onPostCommit, getCurrentTenantId } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { enrichWithFlashSales, catalogPlatformContext } from './storefront.service.js';
import { shapeProductMedia } from '../utils/productMedia.js';
import { scheduleVisualIndex } from './imageSearch.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';
import { recordListingPrice, normalizeCurrency, getPricingConfig } from './listingPricing.service.js';
import type { VariantOptions } from '../utils/variantOptions.js';
import { CACHE_NAMESPACE, cacheDelete, cacheInvalidatePrefix, cacheKeys, remember } from './cache.service.js';
import { categoryKey, humaniseCategoryName, resolveCategoryNames } from './categoryNaming.service.js';
import { notifyWebsiteContentChanged } from './websiteContentIndex.service.js';
import { applyDepartmentWhere, departmentCategoryIds, invalidateDepartmentCategoryCache, normalizeDepartment, productDepartmentFilter } from './department.service.js';

// Public catalog display caches. Short TTLs keep flash-sale prices and
// inventory approximately fresh; checkout and payment never consult this
// cache and always read authoritative rows inside their transactions.
const CATEGORIES_TTL_SECONDS = 300;
const PRODUCT_DETAIL_TTL_SECONDS = 30;
const PRODUCT_LIST_TTL_SECONDS = 30;

/** Small stable djb2 hash so query fingerprints stay short and key-safe. */
function stableHash(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

/** Drop cached catalog read models after a catalog mutation commits.
 * Exported for the order-lifecycle stock hooks (productInventory.service):
 * a paid order's stock decrement — and a cancel/refund restock — are catalog
 * mutations too, and without this the 30s product-detail cache kept telling
 * shoppers the pre-order stock after checkout. */
export function invalidateCatalogCaches(productId?: number): void {
  // Category-tree-dependent department filters share the category cache
  // lifetime; drop the in-memory tree whenever catalog caches are invalidated.
  invalidateDepartmentCategoryCache();
  onPostCommit(() => {
    const keys = [
      cacheKeys.categories(),
      ...(productId != null ? [cacheKeys.productDetail(productId)] : []),
    ];
    void cacheDelete(...keys)
      .then(() =>
        Promise.all([
          cacheInvalidatePrefix(`${CACHE_NAMESPACE}:search:`),
          cacheInvalidatePrefix(`${CACHE_NAMESPACE}:storefront:feed:`),
          cacheInvalidatePrefix(`${CACHE_NAMESPACE}:catalog:products:`),
        ]),
      )
      .catch(() => undefined);
  });
}

const prisma = new PrismaClient(prismaClientOptions());
// ---- Search-backend indexing hooks (best-effort, post-commit) ----
// When a relevance backend (Meilisearch/ES) is enabled, product mutations are
// mirrored into the index AFTER the transaction commits — never inside the
// tx (no HTTP during a PG transaction) and never blocking the commerce flow.
/**
 * Knowledge-index synchronization for a marketplace record (Phase 2).
 *
 * Post-commit and best-effort, exactly like the search/visual index hooks above:
 * a knowledge-sync failure must never fail or roll back a listing write. The
 * change is still recorded by the sweep's reconciliation, so nothing is lost —
 * it is re-indexed on the next pass. This is the hook that makes a price, stock
 * or description edit visible to the website AI without any manual retraining.
 */
function scheduleKnowledgeSync(entityType: 'PRODUCT', entityId: number, action: 'UPSERT' | 'DELETE' | 'UNPUBLISH'): void {
  scheduleSearchIndex(() => notifyWebsiteContentChanged({
    entityType,
    entityId,
    action,
    tenantId: getCurrentTenantId(),
  }));
}

function scheduleSearchIndex(fn: () => Promise<unknown>): void {
  try {
    onPostCommit(() => {
      fn().catch(() => null);
    });
  } catch {
    /* post-commit hook unavailable (e.g. no ambient tx) — best-effort */
  }
}

function productIndexDoc(product: {
  id: number; vendor_id: number; name: string; description: string | null;
  price: unknown; category_id: number | null; stock: number;
  tags: string[]; status: string; average_rating?: unknown; rating_count?: number; sales_count?: number;
}): Record<string, unknown> {
  return {
    id: product.id,
    vendorId: product.vendor_id,
    name: product.name,
    description: product.description ?? '',
    price: Number(product.price ?? 0),
    categoryId: product.category_id,
    tags: product.tags ?? [],
    status: product.status,
    rating: Number(product.average_rating ?? 0),
    salesCount: Number(product.sales_count ?? 0),
  };
}

async function reindexProduct(product: Record<string, unknown>): Promise<void> {
  const { getSearchBackend } = await import('./searchBackends/router.js');
  const backend = getSearchBackend();
  if (!backend) return;
  await backend.indexProducts([product as never]);
}

/** Best-effort search re-index after a status change made elsewhere. */
export async function reindexProducts(productIds: number[]): Promise<void> {
  const products = await withFreshTenantContext(catalogPlatformContext(), (tx) => tx.product.findMany({ where: { id: { in: productIds } } }));
  for (const product of products) scheduleSearchIndex(() => reindexProduct(productIndexDoc(product as never)));
}

async function unindexProduct(productId: number): Promise<void> {
  const { getSearchBackend } = await import('./searchBackends/router.js');
  const backend = getSearchBackend();
  if (!backend) return;
  await backend.deleteProduct(productId);
}


// ---- Core product foundation ----
// Minimal but production-grade product CRUD. Session 14 (Step 129) extends this
// into the polymorphic Unified Commerce Product Engine; this session's features
// (reviews, wishlist, affiliate, events, analytics, search) all hang off it.

/**
 * Product Management Engine — `cost_price` is private to the owning vendor
 * and authorized administrators. Public catalogue reads return full product
 * rows, so strip it before anything leaves these read paths.
 */
export function stripPrivateProductFields<T extends Record<string, unknown>>(product: T): T {
  if (!product || typeof product !== 'object') return product;
  const { cost_price: _cost, ...safe } = product as Record<string, unknown>;
  return safe as T;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

async function uniqueSlug(name: string, entity: 'product' | 'category' = 'product'): Promise<string> {
  const base = slugify(name) || 'product';
  let slug = base;
  let i = 1;
  while (await withFreshTenantContext(catalogPlatformContext(), async (dbtx) =>
    entity === 'product'
      ? dbtx.product.findUnique({ where: { slug }, select: { id: true } })
      : dbtx.productCategory.findUnique({ where: { slug }, select: { id: true } }),
  )) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

export function productVendorContext(tenantId: number | null, vendorId: number): RequestContext {
  if (!Number.isInteger(vendorId) || vendorId <= 0) {
    throw createError(403, 'NOT_VENDOR', 'Only vendors can manage products');
  }
  if (!Number.isInteger(tenantId) || tenantId === null || tenantId <= 0) {
    // A null tenant must never be converted into SUPER_ADMIN context. Vendors
    // need a real tenant GUC so FORCE RLS can enforce their own-row boundary.
    throw createError(403, 'VENDOR_TENANT_REQUIRED', 'Vendor account is not associated with a tenant');
  }
  return {
    tenantId,
    userId: vendorId,
    platformRole: null,
    tenantRole: null,
    serviceIdentity: 'product.vendor',
    requestId: undefined,
  };
}

export async function resolveProductVendor(vendorId: number) {
  const vendor = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findUnique({ where: { id: vendorId }, select: { tenant_id: true, role: { select: { name: true } } } }),
  );
  if (!vendor || vendor.role.name !== 'VENDOR') {
    throw createError(403, 'NOT_VENDOR', 'Only vendors can manage products');
  }
  return vendor;
}

export interface CreateProductInput {
  vendorId: number;
  name: string;
  description?: string;
  price: number;
  /** Seller's pricing currency (ISO 4217). Defaults to the platform default. */
  currency?: string;
  categoryId?: number;
  stock?: number;
  images?: string[];
  videos?: string[];
  tags?: string[];
  variantOptions?: VariantOptions | null;
  status?: ProductStatus;
  productType?: 'PHYSICAL' | 'DIGITAL' | 'EVENT_TICKET' | 'SUBSCRIPTION' | 'SERVICE' | 'COURSE' | 'BOOKING' | 'BUNDLE' | 'MEMBERSHIP' | 'STREAM' | 'INSTALLMENT' | 'COMMUNITY' | 'ANIMAL';
}

export async function createProduct(input: CreateProductInput, opts: { skipCacheInvalidation?: boolean } = {}) {
  // Vendor product writes must use the tenant recorded on the vendor account,
  // not the optional X-Tenant-ID header. Real vendor forms do not send that
  // header, and NULL-GUC inserts are rejected by FORCE RLS.
  const vendor = await resolveProductVendor(input.vendorId);
  return withTenantContext(productVendorContext(vendor.tenant_id, input.vendorId), async (dbtx) => {
  const prisma = dbtx;

  if (input.categoryId) {
    // Product categories are PLATFORM-GLOBAL (tenant_id NULL). Reading them
    // under the caller's tenant GUC makes RLS hide every row, so a valid
    // category was rejected with 400 "Category does not exist" and no vendor
    // in any tenant could create a categorised product. Verified against real
    // PostgreSQL. `withFreshTenantContext` is required because a plain
    // `withTenantContext` reuses the enclosing tenant transaction.
    const category = await withFreshTenantContext(catalogPlatformContext(), async (ctx) =>
      ctx.productCategory.findUnique({ where: { id: input.categoryId } }),
    );
    if (!category) throw createError(400, 'INVALID_CATEGORY', 'Category does not exist');
  }

  // A supplier's new product cannot go on sale before the marketplace approves it.
  const requestedStatus = input.status ?? (input.productType === 'ANIMAL' ? 'DRAFT' : 'ACTIVE');
  const { supplierNeedsReview } = await import('./supplier.service.js');
  const initialStatus = await supplierNeedsReview(prisma, input.vendorId, 'DRAFT', requestedStatus) ? 'PENDING_REVIEW' : requestedStatus;

  const created = await prisma.product.create({
    data: withTenantId({
      vendor_id: input.vendorId,
      name: input.name,
      slug: await uniqueSlug(input.name),
      description: input.description,
      price: input.price,
      // Seller's own currency (validated against the enabled listing
      // currencies). The platform-default equivalent is recorded below —
      // the seller-entered price is never overwritten by a conversion.
      currency: input.currency ? normalizeCurrency(input.currency) : (await getPricingConfig()).defaultCurrency,
      category_id: input.categoryId,
      stock: input.stock ?? 0,
      images: input.images || input.videos ? { images: input.images ?? [], videos: input.videos ?? [] } : undefined,
      tags: input.tags ?? [],
      ...(input.variantOptions ? { variant_options: input.variantOptions } : {}),
      ...(input.productType ? { product_type: input.productType } : {}),
      status: initialStatus,
    }),
  });
  // Server-side conversion + audit (same transaction). A missing/stale FX rate
  // is recorded as UNAVAILABLE — never fabricated — and never blocks selling.
  await recordListingPrice(prisma, {
    entityType: 'PRODUCT',
    entityId: created.id,
    amount: input.price,
    currency: created.currency,
    actorId: input.vendorId,
    reason: 'product.created',
  });
  await appendRealtimeEvent(prisma, {
    eventType: 'product.created', entityType: 'product', entityId: created.id,
    userIds: [input.vendorId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'], publicAudience: created.status === 'ACTIVE',
    payload: { version: created.updated_at.toISOString() },
  });
  scheduleSearchIndex(() => reindexProduct(productIndexDoc(created as never)));
  scheduleKnowledgeSync('PRODUCT', created.id, 'UPSERT');
  // Session 36 Module 3 (§18) — keep the visual-search index warm on create
  // (post-commit, best-effort, same contract as the search-index hooks).
  scheduleVisualIndex(created.id, input.images);
  // Bulk callers invalidate once after their whole batch instead of paying
  // a prefix scan per inserted row.
  if (!opts.skipCacheInvalidation) {
    invalidateCatalogCaches(created.id);
  }
  return created;
  });}

export async function updateProduct(productId: number, vendorId: number, data: Partial<CreateProductInput>) {
  const vendor = await resolveProductVendor(vendorId);
  return withTenantContext(productVendorContext(vendor.tenant_id, vendorId), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only manage your own products');
  }
    if (data.status !== undefined) {
      const current = await prisma.product.findUniqueOrThrow({ where: { id: productId }, select: { status: true } });
      const { needsReview } = await import('./mobility.service.js');
      if (await needsReview(prisma, productId, current.status, data.status)) throw createError(409, 'REVIEW_REQUIRED', 'This listing must be approved by the marketplace first');
    }
  const updated = await prisma.product.update({
    where: { id: productId },
    data: {
      ...(data.name ? { name: data.name, slug: await uniqueSlug(data.name) } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.price !== undefined ? { price: data.price } : {}),
      ...(data.currency !== undefined ? { currency: normalizeCurrency(data.currency) } : {}),
      ...(data.categoryId !== undefined ? { category_id: data.categoryId } : {}),
      ...(data.stock !== undefined ? { stock: data.stock } : {}),
      ...(data.tags !== undefined ? { tags: data.tags } : {}),
      ...(data.images !== undefined || data.videos !== undefined
        ? {
            images: {
              images: data.images ?? ((product.images as { images?: string[] } | null)?.images ?? []),
              videos: data.videos ?? ((product.images as { videos?: string[] } | null)?.videos ?? []),
            },
          }
        : {}),
      // null clears the options (stored as SQL NULL, so the product buys as a plain item).
      ...(data.variantOptions !== undefined
        ? { variant_options: data.variantOptions === null ? Prisma.DbNull : data.variantOptions }
        : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
    },
  });
  // Price/currency changes re-run the conversion and append a new audited
  // version; previous versions are preserved (never rewritten).
  if (data.price !== undefined || data.currency !== undefined) {
    await recordListingPrice(prisma, {
      entityType: 'PRODUCT',
      entityId: productId,
      amount: data.price !== undefined ? data.price : updated.price,
      currency: updated.currency,
      actorId: vendorId,
      reason: 'product.updated',
    });
  }
  await appendRealtimeEvent(prisma, {
    eventType: 'product.updated', entityType: 'product', entityId: updated.id,
    userIds: [vendorId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'], publicAudience: product.status === 'ACTIVE' || updated.status === 'ACTIVE',
    payload: { version: updated.updated_at.toISOString() },
  });
  scheduleSearchIndex(() => reindexProduct(productIndexDoc(updated as never)));
  scheduleKnowledgeSync('PRODUCT', updated.id, 'UPSERT');
  invalidateCatalogCaches(productId);
  // Replacing the whole images JSON (not adding a media row) must also refresh
  // the VISUAL index, or image search would keep matching the previous cover.
  // Same post-commit, best-effort contract as the create path above.
  if (data.images !== undefined) {
    scheduleVisualIndex(updated.id, data.images);
  }
  if (data.stock !== undefined || data.price !== undefined) {
    const prevStock = product.stock;
    const nextStock = updated.stock;
    const prevPrice = Number(product.price);
    const nextPrice = Number(updated.price);
    onPostCommit(() => {
      void import('./wishlist.service.js')
        .then((m) => m.dispatchProductAlerts(updated.id, {
          previousStock: prevStock,
          newStock: nextStock,
          previousPrice: prevPrice,
          newPrice: nextPrice,
        }))
        .catch(() => undefined);
    });
  }
  return updated;
  });}

export async function deleteProduct(productId: number, vendorId: number) {
  const vendor = await resolveProductVendor(vendorId);
  return withTenantContext(productVendorContext(vendor.tenant_id, vendorId), async (dbtx) => {
    const product = await dbtx.product.findUnique({ where: { id: productId } });
    if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
    if (product.vendor_id !== vendorId) {
      throw createError(403, 'FORBIDDEN', 'You can only manage your own products');
    }
    const updated = await dbtx.product.update({ where: { id: productId }, data: { status: 'INACTIVE' } });
    await appendRealtimeEvent(dbtx, {
      eventType: 'product.deleted', entityType: 'product', entityId: productId,
      userIds: [vendorId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'], publicAudience: product.status === 'ACTIVE',
      payload: { version: updated.updated_at.toISOString() },
    });
    scheduleSearchIndex(() => unindexProduct(productId));
    scheduleKnowledgeSync('PRODUCT', productId, 'DELETE');
    invalidateCatalogCaches(productId);
    return { deleted: true };
  });
}

export async function getProduct(productId: number, includeInactive = false, customerLocation?: { countryId?: number | null; stateId?: number | null; cityId?: number | null } | null) {
  // Only the public, non-location product page is cacheable. Admin/inactive
  // reads and region-priced requests always execute fresh so no private or
  // location-specific payload can be shared across callers.
  if (!includeInactive && !customerLocation) {
    return remember(cacheKeys.productDetail(productId), PRODUCT_DETAIL_TTL_SECONDS, () =>
      executeGetProduct(productId, includeInactive, customerLocation),
    );
  }
  return executeGetProduct(productId, includeInactive, customerLocation);
}

async function executeGetProduct(productId: number, includeInactive: boolean, customerLocation?: { countryId?: number | null; stateId?: number | null; cityId?: number | null } | null) {
  // Module 16 — cross-tenant mall read (public product page + WINDELS
  // gateway). When called inside an active tenant tx the tx's GUCs are
  // reused (withTenantContext nesting) — the caller's tenant view.
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findFirst({
    where: { id: productId, ...(includeInactive ? {} : { status: 'ACTIVE' }) },
    include: {
      vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, is_verified: true, logo_url: true } } } },
      animal_extension: true,
      brand: true,
      category: { select: { id: true, name: true, slug: true, parent_id: true, parent: { select: { id: true, name: true, slug: true, parent_id: true } } } },
      variations: { where: { is_active: true }, orderBy: { id: 'asc' } },
      attributes: { orderBy: { name: 'asc' } },
      // Every media type comes back so videos reach the gallery; shapeProductMedia
      // splits them into `media` (images only, unchanged contract) and `videos`.
      media: { orderBy: { position: 'asc' } },
      videos: { orderBy: { id: 'asc' } },
      images_360: { orderBy: { position: 'asc' } },
      inventory: true,
      shipping_profile: true,
      shipping_rules: { where: { is_active: true }, orderBy: { zone: 'asc' } },
      pricing_rules: { where: { is_active: true }, orderBy: { min_qty: 'asc' } },
      service_extension: true,
      course_extension: true,
      membership_extension: true,
      digital_product: { select: { managed_licensing: true, version: true, file_size_bytes: true, content_type: true, max_downloads: true, expiry_days: true, license_enabled: true } },
      demo_metadata: true,
      dishes: { include: { menu_category: true } },
    },
  });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  // Session 6 Deep Batch 2 — additive live flash-sale fields (display_price is
  // exactly what checkout charges; base `price` untouched for existing UIs).
  const [enriched] = await enrichWithFlashSales([shapeProductMedia(product as unknown as Record<string, unknown>)]);
  // Session 11 — additive region-price field on the product detail (location-
  // based pricing display). Null when no region price applies / location
  // unknown; base `price` untouched.
  if (customerLocation && customerLocation.countryId != null) {
    const { enrichWithRegionPricing } = await import('./location.service.js');
    const [regionEnriched] = await enrichWithRegionPricing([enriched as unknown as { id: number; price: unknown }], customerLocation);
    const { enrichDemoPresentation } = await import('./storefront.service.js');
    const [presented] = await enrichDemoPresentation([stripPrivateProductFields(regionEnriched as Record<string, unknown>)]);
    return presented;
  }
  const { enrichDemoPresentation } = await import('./storefront.service.js');
  const [presented] = await enrichDemoPresentation([stripPrivateProductFields(enriched as Record<string, unknown>)]);
  return { ...presented, region_price: null };
  });
}

export interface ListProductsQuery {
  page?: number;
  limit?: number;
  categoryId?: number;
  vendorId?: number;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  tags?: string[];
  productType?: string;
  /**
   * Listing department (2026-10-31): 'marketplace' | 'food' | 'services' |
   * 'all'. Explicit values are always honored. When omitted, vendor-scoped
   * and category-scoped browsing (vendorId/categoryId/productType) stays
   * unrestricted so storefronts and category trees keep showing everything
   * they own, while the general catalog defaults to the marketplace
   * department (no food or professional-service listings).
   */
  department?: string;
  animalCategory?: string;
  species?: string;
  breed?: string;
  sex?: string;
}

export async function listProducts(query: ListProductsQuery) {
  const { page, limit, skip } = getPagination(query);
  // The catalog list is the marketplace's hottest read: public ACTIVE
  // products only, identical for every viewer (no per-user fields), so a
  // short-lived shared entry keyed by the full normalized query is safe.
  // Catalog writes invalidate the whole prefix via
  // invalidateCatalogCaches(), and checkout/payment never read this path.
  const fingerprint = stableHash(JSON.stringify({
    page,
    limit,
    categoryId: query.categoryId ?? null,
    vendorId: query.vendorId ?? null,
    // Exact value, not normalized: the OR branch `tags: { has: search }` is
    // case-sensitive even though the name/description branches are not.
    search: query.search ? query.search : null,
    minPrice: query.minPrice ?? null,
    maxPrice: query.maxPrice ?? null,
    tags: [...(query.tags ?? [])].sort(),
    productType: query.productType?.toUpperCase() ?? null,
    department: query.department ?? null,
    animalCategory: query.animalCategory?.toUpperCase() ?? null,
    species: query.species?.trim().toLowerCase() ?? null,
    breed: query.breed?.trim().toLowerCase() ?? null,
    sex: query.sex?.toUpperCase() ?? null,
  }));
  return remember(cacheKeys.productList(fingerprint), PRODUCT_LIST_TTL_SECONDS, () =>
    executeListProducts(query, page, limit, skip),
  );
}

async function executeListProducts(query: ListProductsQuery, page: number, limit: number, skip: number) {
  return withTenantContext(catalogPlatformContext(), async (prisma) => {

  // Department scoping (2026-10-31), enforced in SQL: an explicit department
  // always applies; vendor/category/type-scoped reads stay unrestricted;
  // the general catalog defaults to marketplace-only.
  const department = query.department
    ? normalizeDepartment(query.department, 'marketplace')
    : (query.vendorId || query.categoryId || query.productType ? 'all' : 'marketplace');
  const departmentFilter = await productDepartmentFilter(prisma as never, department);

  const where: Record<string, unknown> = applyDepartmentWhere({ status: 'ACTIVE' }, departmentFilter) as Record<string, unknown>;
  if (query.categoryId) where.category = { is: { OR: [{ id: query.categoryId }, { parent_id: query.categoryId, is_active: true }, { parent: { parent_id: query.categoryId, is_active: true } }] } };
  if (query.vendorId) where.vendor_id = query.vendorId;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.price = {
      ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
    };
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { tags: { has: query.search } },
    ];
  }
  if (query.tags?.length) {
    where.tags = { hasEvery: query.tags };
  }
  if (query.productType) where.product_type = query.productType.toUpperCase();
  if (query.animalCategory || query.species || query.breed || query.sex) {
    where.animal_extension = {
      ...(query.animalCategory ? { animal_category: query.animalCategory.toUpperCase() } : {}),
      ...(query.species ? { species: { contains: query.species, mode: 'insensitive' } } : {}),
      ...(query.breed ? { breed: { contains: query.breed, mode: 'insensitive' } } : {}),
      ...(query.sex ? { sex: query.sex.toUpperCase() } : {}),
    };
  }

  const [rawItems, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
        animal_extension: true,
      },
      orderBy: [{ average_rating: 'desc' }, { sales_count: 'desc' }, { created_at: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);

  // Session 6 Deep Batch 2 — flash-price coherence across list pages.
  const items = (await enrichWithFlashSales(rawItems as unknown as Record<string, unknown>[]))
    .map(stripPrivateProductFields);
  return { items, meta: paginationMeta(page, limit, total) };
  });
}

// ---- Categories ----

export async function listCategories(department?: string) {
  // Platform-global, rarely-changing reference data read on virtually every
  // catalog/search screen (web and mobile). Cached for 5 minutes; category
  // writes invalidate explicitly via invalidateCatalogCaches().
  // Department scoping (2026-10-31): department=food|services returns only
  // that department's category tree (used by the dedicated department pages);
  // the default returns the full tree.
  const dept = department ? normalizeDepartment(department, 'all') : 'all';
  return remember(cacheKeys.categories() + (dept === 'all' ? '' : `:dept:${dept}`), CATEGORIES_TTL_SECONDS, async () => {
    const rows = await withTenantContext(catalogPlatformContext(), async (tx) => {
      if (dept !== 'all') {
        const ids = await departmentCategoryIds(tx as never, dept as 'food' | 'services');
        return tx.productCategory.findMany({
          where: { is_active: true, id: { in: ids } },
          orderBy: { name: 'asc' },
          include: { children: { where: { is_active: true }, orderBy: { name: 'asc' } } },
        });
      }
      return tx.productCategory.findMany({
        where: { is_active: true, OR: [{ parent_id: null }, { parent: { is_active: true } }] },
        orderBy: { name: 'asc' },
        include: { children: { where: { is_active: true }, orderBy: { name: 'asc' } } },
      });
    });
    // Category NAMES are customer-facing copy. A bulk upload once created
    // categories named after a supplier's sheet value ("Solar Agro Equipment
    // mvukofbc"), which then rendered as if they were database keys. Every
    // name the storefront serves is resolved against the rest of the catalogue
    // so a generated suffix is dropped where there is evidence of a duplicate,
    // and every other name is left exactly as the merchant wrote it.
    const flat = rows.flatMap(row => [row, ...(row.children ?? [])]);
    const resolutions = resolveCategoryNames(flat.map(row => row.name));
    const displayName = new Map<number, string>();
    flat.forEach((row, index) => displayName.set(row.id, row.slug.includes('--') ? row.name : (resolutions[index]?.display ?? row.name)));
    return rows.map(row => ({
      ...row,
      name: displayName.get(row.id) ?? row.name,
      children: (row.children ?? []).map(child => ({ ...child, name: displayName.get(child.id) ?? child.name })),
    }));
  });
}

export async function createCategory(name: string, parentId?: number, icon?: string | null) {
  // Categories are platform-global reference data, not tenant-owned product
  // data. A fresh platform transaction avoids inheriting a vendor GUC if this
  // helper is ever called from inside a tenant-owned workflow.
  // Preserve the administrator’s label; the public read model handles legacy import noise.
  const label = name.trim();
  return withFreshTenantContext(catalogPlatformContext(), async (dbtx) => {
    if (parentId) {
      const parent = await dbtx.productCategory.findUnique({ where: { id: parentId } });
      if (!parent || !parent.is_active || parent.parent_id) throw createError(400, 'INVALID_PARENT', 'Choose an active department');
    }
    const duplicate = await dbtx.productCategory.findFirst({ where: { parent_id: parentId ?? null, name: { equals: label, mode: 'insensitive' } } });
    if (duplicate) throw createError(409, 'DUPLICATE_CATEGORY', 'A category with this name already exists in that department');
    const slug = await uniqueSlug(label, 'category');
    const created = await dbtx.productCategory.create({
      data: withTenantId({ name: label, slug, parent_id: parentId, icon: icon ?? null }),
    });
    invalidateCatalogCaches();
    return created;
  }).then(async (created) => {
    if (created?.id) {
      await notifyWebsiteContentChanged({
        entityType: 'PRODUCT_CATEGORY',
        entityId: created.id,
        action: 'UPSERT',
        tenantId: created.tenant_id ?? null,
      });
    }
    return created;
  });
}

/** Management reads include inactive rows so administrators can restore them. */
export async function listManagedCategories() {
  return withFreshTenantContext(catalogPlatformContext(), db => db.productCategory.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { children: true, products: true } } } }));
}

export async function updateCategory(id: number, input: { name?: string; parentId?: number | null; isActive?: boolean; icon?: string | null }) {
  return withFreshTenantContext(catalogPlatformContext(), async db => {
    const current = await db.productCategory.findUnique({ where: { id }, include: { _count: { select: { children: true } } } });
    if (!current) throw createError(404, 'NOT_FOUND', 'Category not found');
    const parentId = input.parentId === undefined ? current.parent_id : input.parentId;
    if (parentId !== null) {
      if (parentId === id || current._count.children > 0) throw createError(400, 'INVALID_PARENT', 'A department with children cannot become a subcategory');
      const parent = await db.productCategory.findUnique({ where: { id: parentId } });
      if (!parent || parent.parent_id !== null || (!parent.is_active && (parentId !== current.parent_id || input.isActive === true))) throw createError(400, 'INVALID_PARENT', 'Choose an active department');
    }
    if ((input.name !== undefined && input.name.trim() !== current.name) || parentId !== current.parent_id) {
      const duplicate = await db.productCategory.findFirst({ where: { id: { not: id }, parent_id: parentId, name: { equals: input.name?.trim() ?? current.name, mode: 'insensitive' } } });
      if (duplicate) throw createError(409, 'DUPLICATE_CATEGORY', 'A category with this name already exists in that department');
    }
    const updated = await db.productCategory.update({ where: { id }, data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.parentId !== undefined ? { parent_id: input.parentId } : {}),
      ...(input.isActive !== undefined ? { is_active: input.isActive } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
    } });
    invalidateCatalogCaches();
    return updated;
  }).then(async updated => {
    await notifyWebsiteContentChanged({ entityType: 'PRODUCT_CATEGORY', entityId: updated.id, action: 'UPSERT', tenantId: updated.tenant_id ?? null });
    return updated;
  });
}

// ============================================================
// Session 6 follow-up — Bulk CSV product upload (Step 52)
// ============================================================

export interface ParsedProductRow {
  name: string;
  description?: string;
  price: number;
  /** Optional per-row ISO currency (e.g. NGN, USD). Defaults to platform default. */
  currency?: string;
  stock?: number;
  categorySlug?: string;
  tags?: string[];
  imageUrl?: string;
}

/**
 * Parse a CSV product sheet into rows. Pure (unit-tested). Expects a header
 * row with columns: name, price, (stock), (description), (category), (tags),
 * (image_url). Quotes are honoured; tags are pipe- or comma-separated within
 * a cell. Invalid rows are returned separately with an error message so the
 * caller can report partial success.
 */
export function parseProductCsv(
  csv: string
): { rows: ParsedProductRow[]; errors: Array<{ row: number; error: string }> } {
  const lines = splitCsvLines(csv);
  if (lines.length === 0) return { rows: [], errors: [] };
  const header = lines[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.findIndex((h) => h === name);

  const nameI = idx('name');
  const priceI = idx('price');
  const currencyI = idx('currency');
  const stockI = idx('stock');
  const descI = idx('description');
  const catI = idx('category');
  const tagsI = idx('tags');
  const imgI = idx('image_url');

  const rows: ParsedProductRow[] = [];
  const errors: Array<{ row: number; error: string }> = [];

  if (nameI === -1 || priceI === -1) {
    return { rows: [], errors: [{ row: 0, error: 'CSV must include "name" and "price" columns' }] };
  }

  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i];
    // skip fully-empty rows
    if (cells.every((c) => c.trim() === '')) continue;
    const name = cells[nameI]?.trim();
    const priceStr = cells[priceI]?.trim();
    const price = Number(priceStr);
    if (!name) {
      errors.push({ row: i + 1, error: 'Missing name' });
      continue;
    }
    if (!Number.isFinite(price) || price <= 0) {
      errors.push({ row: i + 1, error: `Invalid price "${priceStr}"` });
      continue;
    }
    const stock = stockI !== -1 && cells[stockI] ? Number(cells[stockI]) : undefined;
    if (stock !== undefined && (!Number.isFinite(stock) || stock < 0)) {
      errors.push({ row: i + 1, error: `Invalid stock "${cells[stockI]}"` });
      continue;
    }
    const currency = currencyI !== -1 && cells[currencyI]?.trim() ? cells[currencyI].trim().toUpperCase() : undefined;
    if (currency !== undefined && !/^[A-Z]{3}$/.test(currency)) {
      errors.push({ row: i + 1, error: `Invalid currency "${cells[currencyI]}"` });
      continue;
    }
    rows.push({
      name,
      price,
      currency,
      stock,
      description: descI !== -1 ? cells[descI]?.trim() || undefined : undefined,
      categorySlug: catI !== -1 ? cells[catI]?.trim() || undefined : undefined,
      tags: tagsI !== -1 && cells[tagsI] ? cells[tagsI].split(/[|,]/).map((t) => t.trim()).filter(Boolean) : undefined,
      imageUrl: imgI !== -1 ? cells[imgI]?.trim() || undefined : undefined,
    });
  }

  return { rows, errors };
}

/** Minimal RFC-4180-ish CSV line splitter that honours quoted fields. */
export function splitCsvLines(csv: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      out.push(row);
      row = [];
      field = '';
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  // flush trailing field/row
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    out.push(row);
  }
  return out.filter((r) => !(r.length === 1 && r[0] === ''));
}

/**
 * Bulk-create products from parsed rows for a vendor. Resolves categories by
 * slug (creating them if missing). Returns per-row outcomes. Best-effort: a
 * failure on one row does not abort the rest.
 */
/**
 * Resolve the category an imported row belongs to.
 *
 * The CSV column is a LABEL, not an identity: "Solar Agro Equipment" and
 * "solar-agro-equipment-mvukofbc" are the same category written badly. The
 * import therefore:
 *   1. humanises the value into a readable name (never a slug, never a raw id),
 *   2. matches an existing category by its resolved key — including duplicates
 *      the sheet has already created — and reuses it, and
 *   3. creates one row only when nothing matches.
 *
 * Before this, every distinct spelling in the file became its own category,
 * which is how five "Solar Agro Equipment <token>" rows appeared.
 */
export async function resolveCategoryIdForImport(rawCategory: string): Promise<number> {
  const label = humaniseCategoryName(rawCategory);
  const wanted = categoryKey(label);
  return withFreshTenantContext(catalogPlatformContext(), async (dbtx) => {
    const existing = await dbtx.productCategory.findMany({
      where: { is_active: true },
      select: { id: true, name: true, slug: true, created_at: true },
      orderBy: { id: 'asc' },
    });
    // Compare with the whole catalogue in view so suffixed duplicates collapse
    // onto the same key they collapse onto on the storefront.
    const keys = resolveCategoryNames(existing.map(row => row.name));
    const match = existing.find((row, index) => keys[index]?.key === wanted);
    if (match) return match.id;
    const slug = await uniqueSlug(label, 'category');
    const created = await dbtx.productCategory.create({ data: withTenantId({ name: label, slug }) });
    invalidateCatalogCaches();
    return created.id;
  });
}

export async function bulkCreateProducts(
  vendorId: number,
  rows: ParsedProductRow[]
): Promise<{ created: number; failed: Array<{ row: ParsedProductRow; error: string }> }> {
  // Validate identity up front, but keep each row in its own transaction so a
  // bad CSV row cannot poison the transaction for all subsequent rows.
  const vendor = await resolveProductVendor(vendorId);
  productVendorContext(vendor.tenant_id, vendorId); // fail closed on null tenant

  let created = 0;
  const failed: Array<{ row: ParsedProductRow; error: string }> = [];

  for (const row of rows) {
    try {
      let categoryId: number | undefined;
      if (row.categorySlug) {
        categoryId = await resolveCategoryIdForImport(row.categorySlug);
      }
      await createProduct({
        vendorId,
        name: row.name,
        description: row.description,
        price: row.price,
        currency: row.currency,
        categoryId,
        stock: row.stock ?? 0,
        tags: row.tags,
        images: row.imageUrl ? [row.imageUrl] : undefined,
        status: 'ACTIVE',
      }, { skipCacheInvalidation: true });
      created++;
    } catch (err) {
      failed.push({ row, error: (err as Error)?.message || 'failed' });
    }
  }

  // One catalog cache sweep for the whole batch (per-row invalidation was
  // suppressed through skipCacheInvalidation).
  if (created > 0) invalidateCatalogCaches();
  return { created, failed };
}

// ============================================================
// Visual Side-by-Side Product Comparison & Saved Tray
// ============================================================

function customerProductEngagementContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'product.engagement',
    requestId: undefined,
  };
}

async function resolveEngagementUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true, first_name: true, last_name: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function compareProducts(productIds: number[]) {
  const uniqueIds = Array.from(new Set(productIds.filter((id) => Number.isSafeInteger(id) && id > 0))).slice(0, 4);
  if (uniqueIds.length === 0) return [];

  return withFreshTenantContext(catalogPlatformContext(), async (dbtx) => {
    const rows = await dbtx.product.findMany({
      where: {
        id: { in: uniqueIds },
        status: { in: ['ACTIVE', 'PUBLISHED', 'FEATURED', 'OUT_OF_STOCK'] },
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, slug: true } },
        vendor: {
          select: {
            id: true,
            first_name: true,
            last_name: true,
            vendor_profile: {
              select: { business_name: true, is_verified: true, logo_url: true },
            },
          },
        },
        attributes: { select: { name: true, value: true } },
        variations: {
          where: { is_active: true },
          select: { id: true, name: true, sku: true, stock: true, regular_price: true, sale_price: true },
        },
      },
    });

    const enriched = await enrichWithFlashSales(rows as never);
    const byId = new Map(enriched.map((p: any) => [p.id, p]));
    return uniqueIds
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((p: any) => {
        const media = shapeProductMedia(p.images);
        const attributes: Record<string, string> = {};
        for (const attr of p.attributes ?? []) {
          if (attr.name && attr.value) {
            attributes[attr.name] = attr.value;
          }
        }
        return {
          id: p.id,
          name: p.name,
          slug: p.slug,
          price: Number(p.effectivePrice ?? p.price),
          originalPrice: Number(p.price),
          compareAtPrice: p.compare_at_price != null ? Number(p.compare_at_price) : null,
          currency: p.currency || 'NGN',
          stock: p.stock ?? 0,
          inStock: (p.stock ?? 0) > 0 && p.status !== 'OUT_OF_STOCK',
          status: p.status,
          productType: p.product_type,
          sku: p.sku ?? null,
          averageRating: Number(p.average_rating ?? 0),
          ratingCount: p.rating_count ?? 0,
          images: media.images,
          description: p.description ?? '',
          tags: p.tags ?? [],
          category: p.category ? { id: p.category.id, name: p.category.name } : null,
          brand: p.brand ? { id: p.brand.id, name: p.brand.name } : null,
          vendor: {
            id: p.vendor.id,
            name:
              p.vendor.vendor_profile?.business_name ||
              `${p.vendor.first_name ?? ''} ${p.vendor.last_name ?? ''}`.trim() ||
              'Marketplace Seller',
            isVerified: Boolean(p.vendor.vendor_profile?.is_verified),
            logoUrl: p.vendor.vendor_profile?.logo_url ?? null,
          },
          variantOptions: p.variant_options ?? null,
          variationCount: (p.variations ?? []).length,
          attributes,
        };
      });
  });
}

export async function getSavedComparison(userId: number) {
  const tenantId = await resolveEngagementUserTenant(userId);
  const saved = await withTenantContext(customerProductEngagementContext(tenantId), async (dbtx) =>
    dbtx.productCompare.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'asc' },
      take: 4,
      select: { product_id: true },
    }),
  );
  const ids = saved.map((row) => row.product_id);
  return { productIds: ids, products: await compareProducts(ids) };
}

export async function addSavedComparison(userId: number, productId: number) {
  const product = await withFreshTenantContext(catalogPlatformContext(), async (dbtx) =>
    dbtx.product.findUnique({ where: { id: productId }, select: { id: true } }),
  );
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  const tenantId = await resolveEngagementUserTenant(userId);
  await withTenantContext(customerProductEngagementContext(tenantId), async (dbtx) => {
    const existing = await dbtx.productCompare.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'asc' },
    });
    if (!existing.some((r) => r.product_id === productId) && existing.length >= 4) {
      await dbtx.productCompare.delete({ where: { id: existing[0].id } });
    }
    await dbtx.productCompare.upsert({
      where: { product_id_user_id: { product_id: productId, user_id: userId } },
      update: {},
      create: {
        tenant_id: tenantId,
        product_id: productId,
        user_id: userId,
      },
    });
  });
  return getSavedComparison(userId);
}

export async function removeSavedComparison(userId: number, productId: number) {
  const tenantId = await resolveEngagementUserTenant(userId);
  await withTenantContext(customerProductEngagementContext(tenantId), async (dbtx) => {
    await dbtx.productCompare.deleteMany({
      where: { user_id: userId, product_id: productId },
    });
  });
  return getSavedComparison(userId);
}

// ============================================================
// Public Product Q&A ("Ask the Seller")
// ============================================================

export async function listProductQuestions(productId: number, search?: string) {
  return withFreshTenantContext(catalogPlatformContext(), async (dbtx) => {
    const trimmed = search?.trim();
    const questions = await dbtx.productQuestion.findMany({
      where: {
        product_id: productId,
        ...(trimmed ? { question: { contains: trimmed, mode: 'insensitive' } } : {}),
      },
      include: {
        answers: {
          orderBy: [{ is_vendor: 'desc' }, { created_at: 'asc' }],
        },
      },
      orderBy: [{ is_answered: 'desc' }, { created_at: 'desc' }],
      take: 50,
    });

    const userIds = Array.from(
      new Set([
        ...questions.map((q) => q.user_id),
        ...questions.flatMap((q) => q.answers.map((a) => a.user_id)),
      ]),
    );
    const users = userIds.length
      ? await withFreshTenantContext(authIdentityContext(), (utx) =>
          utx.user.findMany({
            where: { id: { in: userIds } },
            select: {
              id: true,
              first_name: true,
              last_name: true,
              vendor_profile: { select: { business_name: true, is_verified: true } },
            },
          }),
        )
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    return questions.map((q) => {
      const author = userMap.get(q.user_id);
      return {
        id: q.id,
        productId: q.product_id,
        userId: q.user_id,
        question: q.question,
        isAnswered: q.is_answered,
        createdAt: q.created_at,
        authorName: author
          ? `${author.first_name} ${author.last_name ? `${author.last_name[0]}.` : ''}`.trim()
          : 'WMPC Shopper',
        answers: q.answers.map((a) => {
          const ansAuthor = userMap.get(a.user_id);
          const sellerName = ansAuthor?.vendor_profile?.business_name;
          return {
            id: a.id,
            questionId: a.question_id,
            userId: a.user_id,
            answer: a.answer,
            isVendor: a.is_vendor,
            isVerifiedVendor: Boolean(a.is_vendor && ansAuthor?.vendor_profile?.is_verified),
            authorName: a.is_vendor && sellerName
              ? sellerName
              : ansAuthor
                ? `${ansAuthor.first_name} ${ansAuthor.last_name ? `${ansAuthor.last_name[0]}.` : ''}`.trim()
                : 'Community Member',
            createdAt: a.created_at,
          };
        }),
      };
    });
  });
}

export async function askProductQuestion(productId: number, userId: number, questionText: string) {
  const clean = questionText.trim();
  if (clean.length < 5) {
    throw createError(400, 'INVALID_QUESTION', 'Question must be at least 5 characters');
  }
  const product = await withFreshTenantContext(catalogPlatformContext(), async (dbtx) =>
    dbtx.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, vendor_id: true, tenant_id: true },
    }),
  );
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

  const created = await withTenantContext(
    customerProductEngagementContext(product.tenant_id ?? null),
    async (dbtx) =>
      dbtx.productQuestion.create({
        data: {
          tenant_id: product.tenant_id ?? null,
          product_id: productId,
          user_id: userId,
          question: clean,
          is_answered: false,
        },
      }),
  );

  if (product.vendor_id !== userId) {
    try {
      const { notify } = await import('./notification.service.js');
      await notify(product.vendor_id, {
        type: 'MARKETPLACE',
        title: `New shopper question on "${product.name}"`,
        body: clean.slice(0, 180),
        data: { productId, questionId: created.id, entityType: 'Product', entityId: productId },
        channels: ['IN_APP', 'PUSH'],
      });
    } catch {
      /* best-effort */
    }
  }

  const all = await listProductQuestions(productId);
  return all.find((q) => q.id === created.id) ?? created;
}

export async function answerProductQuestion(
  productId: number,
  questionId: number,
  userId: number,
  userRole: string,
  answerText: string,
) {
  const clean = answerText.trim();
  if (clean.length < 2) {
    throw createError(400, 'INVALID_ANSWER', 'Answer must be at least 2 characters');
  }

  const { product, question } = await withFreshTenantContext(catalogPlatformContext(), async (dbtx) => {
    const [p, q] = await Promise.all([
      dbtx.product.findUnique({
        where: { id: productId },
        select: { id: true, name: true, vendor_id: true, tenant_id: true },
      }),
      dbtx.productQuestion.findFirst({
        where: { id: questionId, product_id: productId },
      }),
    ]);
    return { product: p, question: q };
  });

  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  if (!question) throw createError(404, 'QUESTION_NOT_FOUND', 'Question not found for this product');

  const isSellerOrStaff =
    userId === product.vendor_id || ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(userRole);

  // If not the seller or staff, require the user to be a verified buyer of the product
  // (or allow helpful community answers from verified buyers only so answers stay trustworthy).
  if (!isSellerOrStaff) {
    const verifiedOrder = await withFreshTenantContext(catalogPlatformContext(), async (dbtx) =>
      dbtx.order.findFirst({
        where: {
          customer_id: userId,
          status: { in: ['DELIVERED', 'COMPLETED'] },
          items: { some: { product_id: productId } },
        },
        select: { id: true },
      }),
    );
    if (!verifiedOrder) {
      throw createError(
        403,
        'NOT_AUTHORIZED_TO_ANSWER',
        'Only the verified seller, platform staff, or verified purchasers of this product can post answers',
      );
    }
  }

  await withTenantContext(
    customerProductEngagementContext(product.tenant_id ?? null),
    async (dbtx) => {
      await dbtx.productAnswer.create({
        data: {
          tenant_id: product.tenant_id ?? null,
          question_id: questionId,
          user_id: userId,
          answer: clean,
          is_vendor: userId === product.vendor_id,
        },
      });
      await dbtx.productQuestion.update({
        where: { id: questionId },
        data: { is_answered: true },
      });
    },
  );

  if (question.user_id !== userId) {
    try {
      const { notify } = await import('./notification.service.js');
      await notify(question.user_id, {
        type: 'MARKETPLACE',
        title: userId === product.vendor_id
          ? `Seller answered your question on "${product.name}"`
          : `New answer to your question on "${product.name}"`,
        body: clean.slice(0, 180),
        data: { productId, questionId, entityType: 'Product', entityId: productId },
        channels: ['IN_APP', 'PUSH'],
      });
    } catch {
      /* best-effort */
    }
  }

  const all = await listProductQuestions(productId);
  return all.find((q) => q.id === questionId);
}

