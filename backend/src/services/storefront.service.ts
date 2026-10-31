import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { CACHE_NAMESPACE, cacheInvalidatePrefix, remember } from './cache.service.js';
import { validateHomepagePromotionalCarousel } from './promotionalCarousel.schema.js';
import {
  applyDepartmentWhere,
  classifyProductDepartment,
  departmentCategoryIds,
  normalizeDepartment,
  productDepartmentFilter,
  type Department,
} from './department.service.js';

// Shared (Redis/memory) L2 for the expensive candidate-pool build. Same TTL
// as the process-local shuffle cache so display prices stay approximately
// fresh; checkout/payment never read cached display data.
const FEED_POOL_TTL_SECONDS = 30;

const prisma = new PrismaClient(prismaClientOptions());

/**
 * Platform context for the homepage-template surface (classification decision
 * 2026-08-12 — see docs/ops/embedded-pg-evidence-2026-08-12.md §4 finding 2):
 *
 * `homepages` are PLATFORM-admin-managed marketplace templates, NOT
 * tenant-owned rows. The seed row ('WMPC Premium Marketplace') is
 * NULL-tenant, the read endpoints are public, and the admin switches ONE
 * active template platform-wide. The context is constructed EXPLICITLY —
 * not via `getServiceContext(…, { overrides })` — because the ambient
 * request context (set from the X-Tenant-ID header on every route) always
 * wins inside getServiceContext, and a tenant-scoped GUC would hide the
 * NULL-tenant platform row from tenant sessions (verified: tenant-scoped
 * sessions read 0 homepages; the premium homepage vanished for logged-in
 * tenants even before FORCE).
 */
export function homepagePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'storefront.homepages',
    requestId: undefined,
  };
}

/**
 * Module 13 (2026-08-12) — catalog read posture.
 *
 * The marketplace catalog is a CROSS-TENANT mall: the public feed,
 * product detail, and recommendation endpoints have always shown every
 * tenant's ACTIVE products / views / flash sales (owner-bypass base
 * reads). Under a tenant or NULL GUC the tenant_isolation policy hides
 * other tenants' rows — post-FORCE those reads would return zero rows
 * and break the marketplace. All catalog READS run under this explicit
 * SUPER_ADMIN context (constructed directly — the ambient request
 * context always wins inside getServiceContext). Personalized
 * recommendations/recently-viewed still filter by the caller's OWN
 * userId/session inside the platform scope, so no cross-tenant
 * disclosure happens.
 */
export function catalogPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'storefront.catalog',
    requestId: undefined,
  };
}

/**
 * Module 13 — per-row tenant scope for catalog WRITES (views, feedback).
 * Record-derived from the row's parent (product.tenant_id) per the
 * phase-5a doctrine; platform-owned products (tenant NULL) get the
 * SUPER_ADMIN bypass for their own rows.
 */
export function catalogWriteContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'storefront.catalog',
    requestId: undefined,
  };
}

// ============================================================
// Session 4 — Storefront service
// Steps 27/29-30: multi-homepage template system (admin-controlled
// switching), weighted-random storefront product shuffle, and product
// recommendations. All read against the existing Product model; nothing
// new is invented for catalog/search.
// ============================================================

// ---- Weighted-random product shuffle ----
// Spec (Session 4): "products randomly shuffle on every reload … cached
// shuffle, weighted randomization boosting high-rated/high-conversion
// products while preserving randomness."
//
// Weight combines a quality signal (rating + conversion/sales) with a flat
// random multiplier so high-quality products surface more often WITHOUT
// ever becoming deterministic. A cached shuffle (short TTL) avoids hammering
// Postgres while still re-shuffling on every page load.

export interface WeightableProduct {
  id: number;
  average_rating: number | string;
  sales_count: number;
  rating_count?: number;
}

/**
 * Compute a non-negative weight for a product. Higher rating and more sales
 * → higher weight. Pure function (unit-tested).
 */
export function computeWeight(product: WeightableProduct): number {
  const rating = Math.max(0, Math.min(5, Number(product.average_rating) || 0)); // 0..5
  const sales = Math.max(0, Number(product.sales_count) || 0); // unbounded → log-scale
  const reviews = Math.max(0, Number(product.rating_count) || 0);

  // Rating contributes up to ~5, sales on a log scale so a blockbuster doesn't
  // fully dominate, and a tiny base keeps brand-new products discoverable.
  const quality = rating + Math.log10(1 + sales) + Math.log10(1 + reviews) * 0.5;
  return Math.max(0.05, quality); // floor so every product has a non-zero chance
}

/**
 * Seasonal templates (e.g. the Christmas homepage) pass `template` to the
 * feed. Products that match the season's keywords get a bounded boost so
 * festive inventory surfaces first, WITHOUT hiding anything else — the
 * boost is a multiplier on the existing quality weight, so ranking still
 * respects rating and sales and every product keeps a non-zero chance.
 */
export const TEMPLATE_SEASON_KEYWORDS: Record<string, string[]> = {
  CHRISTMAS: [
    'christmas', 'xmas', 'santa', 'festive', 'holiday', 'yuletide', 'noel',
    'gift', 'hamper', 'ornament', 'tinsel', 'wreath', 'stocking', 'advent',
    'fairy light', 'new year',
  ],
};

/** Bounded multiplier applied to a product's weight for a seasonal template. */
export const SEASONAL_BOOST = 2.5;

export function seasonalMultiplier(
  product: { name?: string; tags?: string[] | null; category?: { name?: string } | null },
  template?: string,
): number {
  if (!template) return 1;
  const keywords = TEMPLATE_SEASON_KEYWORDS[template.toUpperCase()];
  if (!keywords) return 1;
  const haystack = [
    product.name ?? '',
    (product.tags ?? []).join(' '),
    product.category?.name ?? '',
  ].join(' ').toLowerCase();
  return keywords.some((keyword) => haystack.includes(keyword)) ? SEASONAL_BOOST : 1;
}

/**
 * Weighted shuffle (sample-without-replacement by weight). Produces a fresh
 * order each call while favouring high-weight items near the top. Pure,
 * deterministic given a PRNG — the default Math.random makes it fresh per
 * reload (the cache layer handles the "cached" requirement).
 *
 * Algorithm: repeatedly pick an item with probability proportional to its
 * weight, remove it, repeat (O(n^2) — fine for storefront page sizes).
 */
export function weightedShuffle<T extends WeightableProduct>(
  products: T[],
  rng: () => number = Math.random,
  multiplier: (product: T) => number = () => 1
): T[] {
  const remaining = products.map((p) => ({ p, w: computeWeight(p) * Math.max(0, multiplier(p)) }));
  const out: T[] = [];
  while (remaining.length > 0) {
    const total = remaining.reduce((sum, item) => sum + item.w, 0);
    if (total <= 0) {
      // Degenerate — fall back to plain shuffle for the tail.
      for (let i = remaining.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [remaining[i], remaining[j]] = [remaining[j], remaining[i]];
      }
      out.push(...remaining.map((r) => r.p));
      break;
    }
    let r = rng() * total;
    let idx = 0;
    for (let i = 0; i < remaining.length; i++) {
      r -= remaining[i].w;
      if (r <= 0) {
        idx = i;
        break;
      }
    }
    out.push(remaining[idx].p);
    remaining.splice(idx, 1);
  }
  return out;
}

// ---- In-memory cached shuffle (keyed by page size + seed window) ----
// Keeps a stable order for a short window so paginated rendering and
// concurrent requests see the same shuffle, then re-rolls. Honours the spec's
// "cached shuffle" requirement without adding Redis as a hard dependency.

interface CachedShuffle {
  orderedIds: number[];
  byId: Map<number, WeightableProduct & Record<string, unknown>>;
  expiresAt: number;
}
const shuffleCache = new Map<string, CachedShuffle>();
const SHUFFLE_CACHE_TTL_MS = 30_000; // 30s — fresh on every meaningful reload

function cacheKey(limit: number, categoryId?: number, template?: string, department?: string): string {
  return `feed:${template || 'all'}:${categoryId || 'all'}:${department || 'marketplace'}:${limit}`;
}

/**
 * Return up to `limit` products in a freshly weighted-shuffled order.
 * Caches the ordered id list briefly so a single page render (and concurrent
 * reads) are stable, but each new visit re-shuffles.
 *
 * Department scoping (2026-10-31): the storefront feed defaults to the
 * GENERAL MARKETPLACE department — food listings and professional service
 * listings are excluded at the query level (see department.service.ts), so
 * they never reach homepage product sections. `department: 'food' |
 * 'services' | 'all'` feeds the dedicated department pages instead.
 */
export async function getStorefrontFeed(opts: {
  limit?: number;
  categoryId?: number;
  template?: string;
  department?: string;
  customerLocation?: { countryId?: number | null; stateId?: number | null; cityId?: number | null } | null;
} = {}): Promise<{ items: (WeightableProduct & Record<string, unknown>)[]; shuffled: boolean }> {
  // Module 13 — cross-tenant mall read (see catalogPlatformContext).
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const limit = Math.min(48, Math.max(1, opts.limit || 16));
  const department = normalizeDepartment(opts.department, 'marketplace');
  // Geo-filter cache key includes the customer country so different regions get different shuffles.
  const key = cacheKey(limit, opts.categoryId, opts.template, department) + `:loc:${opts.customerLocation?.countryId ?? 'all'}`;

  const cached = shuffleCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    const pool = cached.orderedIds.map((id) => cached.byId.get(id)!).filter(Boolean);
    const reshuffled = weightedShuffle(
      pool,
      Math.random,
      (product) => seasonalMultiplier(product as never, opts.template),
    ).slice(0, limit);
    return { items: reshuffled, shuffled: true };
  }

  // The expensive part — 200-row candidate fetch, geo filtering and live
  // price enrichment — is cached in the shared L2 (Redis when available) so
  // every API instance and every client avoids re-running it inside the TTL.
  // The weighted re-shuffle below still runs per request, preserving the
  // "fresh order on every reload" behavior.
  const sharedKey = `${CACHE_NAMESPACE}:storefront:feed:${key}`;
  const products = await remember(
    sharedKey,
    FEED_POOL_TTL_SECONDS,
    async () => {
      // Department filter resolved inside the platform tx (category tree read).
      const departmentFilter = await productDepartmentFilter(prisma as never, department);
      let rows = await prisma.product.findMany({
        where: applyDepartmentWhere(
          { status: 'ACTIVE', ...(opts.categoryId ? { category: { is: { OR: [{ id: opts.categoryId }, { parent_id: opts.categoryId, is_active: true }, { parent: { parent_id: opts.categoryId, is_active: true } }] } } } : {}) },
          departmentFilter,
        ) as never,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
          variations: { where: { is_active: true }, orderBy: { id: 'asc' } },
        },
        take: 200, // candidate pool
        orderBy: { created_at: 'desc' },
      });

      // Session 10 — geo-filter the candidate pool before shuffle.
      if (opts.customerLocation && opts.customerLocation.countryId != null && rows.length > 0) {
        try {
          const { filterByLocation } = await import('./location.service.js');
          const visibleIds = new Set(await filterByLocation(rows.map((p) => p.id), opts.customerLocation));
          rows = rows.filter((p) => visibleIds.has(p.id));
        } catch { /* geo-filter is best-effort; never break the feed */ }
      }

      if (rows.length === 0) return [];

      // Session 6 Deep Batch 2 — live flash-sale pricing on the feed. Additive
      // fields only: `flash_sale` (price/ends_at/stock_remaining) + `display_price`
      // (what checkout will actually charge — the same effective price the order
      // engine computes). Base `price` is preserved untouched for existing UIs.
      rows = await enrichWithFlashSales(rows as unknown as Array<Record<string, unknown>>) as unknown as typeof rows;

      // Session 11 — region-based pricing display on the feed. Additive
      // `region_price` field (effective region price at the customer location, or
      // null when none applies) so storefront cards can show location pricing.
      if (opts.customerLocation && opts.customerLocation.countryId != null) {
        const { enrichWithRegionPricing } = await import('./location.service.js');
        rows = await enrichWithRegionPricing(rows as unknown as Array<{ id: number; price: unknown }>, opts.customerLocation) as unknown as typeof rows;
      }
      return rows as unknown as Array<Record<string, unknown>>;
    },
  ) as unknown as Array<WeightableProduct & Record<string, unknown>>;

  if (products.length === 0) return { items: [], shuffled: false };

  // Seasonal templates weight matching inventory to the top of the feed.
  const pool = products;
  const byId = new Map<number, WeightableProduct & Record<string, unknown>>();
  for (const p of pool) byId.set((p as { id: number }).id, p);

  shuffleCache.set(key, {
    orderedIds: pool.map((p) => (p as { id: number }).id),
    byId,
    expiresAt: Date.now() + SHUFFLE_CACHE_TTL_MS,
  });

  const shuffled = weightedShuffle(
    pool,
    Math.random,
    (product) => seasonalMultiplier(product as never, opts.template),
  ).slice(0, limit);

  return { items: shuffled as (WeightableProduct & Record<string, unknown>)[], shuffled: true };
  });
}

/**
 * Invalidate the cached shuffle (e.g. after a product status change or for
 * admin "re-shuffle now").
 */
export function invalidateShuffleCache(): void {
  shuffleCache.clear();
  // Best-effort sweep of the shared L2 feed entries. Fire-and-forget: the
  // 30s TTL bounds staleness even if Redis is momentarily unavailable.
  void cacheInvalidatePrefix(`${CACHE_NAMESPACE}:storefront:feed:`).catch(() => undefined);
}

// ---- Deep Batch 2 (Session 6): flash-sale display enrichment ----

/**
 * Attach live flash-sale info to product-shaped rows. Load once per pool,
 * never N+1. A product with no live sale keeps `flash_sale: null` and
 * `display_price: null` (callers fall back to `price`).
 */
export async function enrichWithFlashSales<T extends Record<string, unknown>>(
  rows: T[]
): Promise<T[]> {
  return enrichDemoPresentation(await enrichFlashOnly(rows));
}

export async function enrichDemoPresentation<T extends Record<string, unknown>>(rows: T[]): Promise<T[]> {
  const ids = rows.filter(r => r.is_demo).map(r => Number(r.id));
  if (!ids.length) return rows;
  return withTenantContext(catalogPlatformContext(), async tx => {
    const demos = await tx.productDemo.findMany({ where: { product_id: { in: ids } } });
    const byId = new Map(demos.map(d => [d.product_id, d]));
    return rows.map(row => {
      const d = byId.get(Number(row.id));
      if (!d) return row;
      const original = d.original_data as { canonical?: { sampleRating?: number; sampleRatingCount?: number; shipping?: unknown } };
      return { ...row, demo: { source_key: d.source_key, sample_rating: original.canonical?.sampleRating ?? null, sample_rating_count: original.canonical?.sampleRatingCount ?? 0, promoted_at: d.promoted_at, label: `Demo listing — sample price, stock and review; not a verified offer`, shipping: original.canonical?.shipping ?? null } };
    });
  });
}

async function enrichFlashOnly<T extends Record<string, unknown>>(rows: T[]): Promise<T[]> {
  if (rows.length === 0) return rows;
  const ids = rows.map((r) => Number(r.id)).filter((n) => Number.isFinite(n));
  if (ids.length === 0) return rows;
  // Module 13 — flash-sale enrichment reads the live sales pool across the
  // whole mall (platform context); when called inside an outer tenant tx
  // (product/search services) the active tx is reused instead.
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  try {
    const { liveFlashBadge } = await import('./flashSale.service.js');
    const sales = await prisma.flashSale.findMany({
      where: { product_id: { in: ids }, is_active: true },
    });
    const byProduct = new Map(sales.map((s) => [s.product_id, s]));
    const now = new Date();
    return rows.map((row) => {
      const badge = liveFlashBadge(byProduct.get(Number(row.id)) as never, now);
      if (!badge) return { ...row, flash_sale: null, display_price: null };
      const base = Number(row.price);
      return {
        ...row,
        flash_sale: badge.price < base ? badge : null,
        display_price: badge.price < base ? badge.price : null,
      };
    });
  } catch {
    return rows; // flash enrich is best-effort; never break the feed
  }
  });
}

// ---- Product recommendations (Step 30 — product detail page) ----
// "customers also viewed" style: same category → same vendor → shared tags,
// excluding the current product. Reuses the existing Product model only.
//
// Department scoping (2026-10-31): recommendations stay inside the source
// product's department by default (a food dish recommends food, a service
// recommends services, a general product never leaks food/service listings),
// so general homepage/product sections only ever see marketplace items.
// `department` in opts overrides explicitly ('all' allowed).

interface RecommendationScope {
  department?: string;
}

/** Resolve the department a product-scoped rail should draw from. */
async function resolveProductDepartmentScope(
  prisma: { product: { findUnique: (...args: unknown[]) => Promise<any> } } & Parameters<typeof departmentCategoryIds>[0],
  productId: number,
  explicit?: string,
): Promise<Department> {
  if (explicit) return normalizeDepartment(explicit, 'marketplace');
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      product_type: true,
      food_attributes: true,
      category_id: true,
      vendor: { select: { vendor_profile: { select: { vendor_type: true } } } },
    },
  });
  if (!product) return 'marketplace';
  return classifyProductDepartment(
    {
      product_type: product.product_type,
      food_attributes: product.food_attributes,
      category_id: product.category_id,
      vendor_type: product.vendor?.vendor_profile?.vendor_type ?? null,
    },
    await departmentCategoryIds(prisma as never, 'food'),
    await departmentCategoryIds(prisma as never, 'services'),
  );
}

export async function getRecommendations(productId: number, limit = 6, scope: RecommendationScope = {}) {
  // Module 13 — cross-tenant mall read (recommendations span the catalog).
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, category_id: true, vendor_id: true, tags: true },
  });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');

  const department = await resolveProductDepartmentScope(prisma as never, productId, scope.department);
  const departmentFilter = await productDepartmentFilter(prisma as never, department);

  const take = Math.min(12, Math.max(1, limit));

  // Score candidates: 3 pts same category, 2 pts same vendor, 1 pt per shared tag.
  // Done in app over a bounded candidate set to stay DB-portable (no PG-specific SQL).
  const candidates = await prisma.product.findMany({
    where: applyDepartmentWhere({
      status: 'ACTIVE',
      id: { not: productId },
      OR: [
      ...(product.category_id ? [{ category_id: product.category_id }] : []),
        { vendor_id: product.vendor_id },
        ...(product.tags.length ? [{ tags: { hasSome: product.tags } }] : []),
      ],
    }, departmentFilter) as never,
    include: {
      category: { select: { id: true, name: true, slug: true } },
      vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
    },
    take: 60,
  });

  const scored = candidates
    .map((p) => {
      let score = 0;
      if (product.category_id && p.category_id === product.category_id) score += 3;
      if (p.vendor_id === product.vendor_id) score += 2;
      const sharedTags = p.tags.filter((t) => product.tags.includes(t)).length;
      score += sharedTags;
      // Light rating boost so better-rated related items surface.
      score += Number(p.average_rating) / 5;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score || Number(b.p.sales_count) - Number(a.p.sales_count))
    .slice(0, take)
    .map((s) => s.p);

  return scored;
  });
}

// ---- Multi-homepage template system (admin-controlled switching) ----

export async function listHomepages(includeArchived = false) {
  // Platform-global discovery read (SUPER_ADMIN GUC) — public endpoint.
  return withTenantContext(homepagePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.homepage.findMany({
      where: includeArchived ? {} : { is_archived: false },
      orderBy: [{ is_default: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        template: true,
        config: true,
        is_active: true,
        is_default: true,
        is_archived: true,
        updated_at: true,
      },
    });
  });
}

/**
 * Resolve the active homepage. Resolution order: the row flagged is_active →
 * the is_default row → the first non-archived row. Never throws if the table
 * is empty (storefront falls back to a sensible default client-side).
 * Platform-global read (SUPER_ADMIN GUC) — the active template is a
 * platform-wide setting, not a tenant-owned row.
 */
export async function getActiveHomepage() {
  return withTenantContext(homepagePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const active = await prisma.homepage.findFirst({
      where: { is_active: true, is_archived: false },
    });
    if (active) return active;

    const def = await prisma.homepage.findFirst({
      where: { is_default: true, is_archived: false },
    });
    if (def) return def;

    return prisma.homepage.findFirst({ where: { is_archived: false }, orderBy: { id: 'asc' } });
  });
}

/**
 * Admin-controlled template switch: exactly one homepage is active at a time.
 * Implemented as a single transaction that clears the previous active flag
 * (and its activator link) and sets the chosen one. Audit-logged by the
 * controller.
 */
export async function activateHomepage(homepageId: number, adminId: number) {
  // Module 10 (2026-08-12) — homepages platform-global classification:
  // the previous tenant-ambient wrapper hid the NULL-tenant seed row from
  // tenant admins (404). `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(homepagePlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const target = await prisma.homepage.findUnique({ where: { id: homepageId } });
  if (!target) throw createError(404, 'NOT_FOUND', 'Homepage not found');
  if (target.is_archived) throw createError(400, 'HOMEPAGE_ARCHIVED', 'Archived homepages cannot be activated');

  // Sequential on the tenant-scoped tx (was array-form $transaction).
  // Clear any existing active/activator links
  await prisma.homepage.updateMany({ where: { is_active: true }, data: { is_active: false } });
  await prisma.homepage.updateMany({ where: { activated_by: { not: null } }, data: { activated_by: null } });
  // Activate the target
  await prisma.homepage.update({ where: { id: homepageId }, data: { is_active: true, activated_by: adminId } });

  return prisma.homepage.findUnique({ where: { id: homepageId } });
  });}

export async function updateHomepageConfig(homepageId: number, config: unknown) {
  // Module 10 (2026-08-12) — homepages platform-global classification
  // (same rationale as activateHomepage).
  return withTenantContext(homepagePlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.homepage.findUnique({ where: { id: homepageId } });
  if (!existing) throw createError(404, 'NOT_FOUND', 'Homepage not found');
  if (existing.is_archived) throw createError(400, 'HOMEPAGE_ARCHIVED', 'Archived homepages cannot be configured');
  return prisma.homepage.update({
    where: { id: homepageId },
    data: { config: validateHomepageConfig(config) },
  });
  });}

/** Guard helper used by controllers to validate a config patch payload. */
export function validateHomepageConfig(input: unknown): Prisma.InputJsonValue {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw createError(400, 'INVALID_CONFIG', 'Homepage config must be a JSON object');
  }
  try {
    // The mixed-media carousel is stored in this existing config blob.
    // Validate its cards, destinations, dates and playback invariants on
    // every admin write while leaving unrelated template config untouched.
    return validateHomepagePromotionalCarousel(input as Record<string, unknown>) as Prisma.InputJsonValue;
  } catch (error) {
    throw createError(400, 'INVALID_CONFIG', (error as Error).message);
  }
}

// ============================================================
// Session 5 — Advanced AI recommendations (Steps 41–45)
// Extends the Session 4 getRecommendations with: frequently-bought-together
// (OrderItem co-occurrence), customers-also-viewed (ProductView), personalized
// (user's viewed categories/vendors), and a feedback loop.
// ============================================================

/**
 * Score product ids by co-occurrence frequency. Pure (unit-tested).
 * Returns [{ productId, score }] sorted desc by frequency.
 */
export function scoreCoOccurrences(productIds: number[]): Array<{ productId: number; score: number }> {
  const counts = new Map<number, number>();
  for (const id of productIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return Array.from(counts.entries())
    .map(([productId, score]) => ({ productId, score }))
    .sort((a, b) => b.score - a.score);
}

/**
 * "Frequently bought together" — products most often co-purchased with the
 * given product. Derived from OrderItem co-occurrence (no extra table).
 */
export async function getFrequentlyBoughtTogether(productId: number, limit = 4, scope: RecommendationScope = {}) {
  // Module 13 — cross-tenant mall read (co-purchase spans the catalog).
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const department = await resolveProductDepartmentScope(prisma as never, productId, scope.department);
  const departmentFilter = await productDepartmentFilter(prisma as never, department);

  const items = await prisma.orderItem.findMany({
    where: { product_id: productId },
    select: { order_id: true },
    take: 500,
  });
  if (items.length === 0) return [];

  const orderIds = items.map((i) => i.order_id);
  const coItems = await prisma.orderItem.findMany({
    where: { order_id: { in: orderIds }, product_id: { not: productId } },
    select: { product_id: true },
    take: 1000,
  });

  const scored = scoreCoOccurrences(coItems.map((c) => c.product_id));
  const topIds = scored.slice(0, limit).map((s) => s.productId);
  if (topIds.length === 0) return [];

  const products = await prisma.product.findMany({
    where: applyDepartmentWhere({ id: { in: topIds }, status: 'ACTIVE' }, departmentFilter) as never,
    include: {
      category: { select: { id: true, name: true, slug: true } },
      vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
    },
  });
  return topIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  });
}

/**
 * "Customers also viewed" — products viewed (ProductView) by users who also
 * viewed the given product, with a same-category/vendor backfill.
 */
export async function getCustomersAlsoViewed(productId: number, limit = 6, scope: RecommendationScope = {}) {
  // Module 13 — cross-tenant mall read.
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, category_id: true, vendor_id: true },
  });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');

  const department = await resolveProductDepartmentScope(prisma as never, productId, scope.department);
  const departmentFilter = await productDepartmentFilter(prisma as never, department);

  const views = await prisma.productView.findMany({
    where: { product_id: productId },
    select: { user_id: true, session_id: true },
    take: 200,
  });
  const userIds = views.map((v) => v.user_id).filter((u): u is number => u !== null);
  const sessionIds = views.map((v) => v.session_id).filter((s): s is string => Boolean(s));

  const relatedViews = await prisma.productView.findMany({
    where: {
      product_id: { not: productId },
      OR: [
        ...(userIds.length ? [{ user_id: { in: userIds } }] : []),
        ...(sessionIds.length ? [{ session_id: { in: sessionIds } }] : []),
      ],
    },
    select: { product_id: true },
    take: 1000,
  });

  let ranked = scoreCoOccurrences(relatedViews.map((v) => v.product_id));

  if (ranked.length < limit) {
    const fallback = await prisma.product.findMany({
      where: applyDepartmentWhere({
        status: 'ACTIVE',
        id: { not: productId, notIn: ranked.map((r) => r.productId) },
        OR: [
          ...(product.category_id ? [{ category_id: product.category_id }] : []),
          { vendor_id: product.vendor_id },
        ],
      }, departmentFilter) as never,
      select: { id: true },
      take: limit * 2,
    });
    ranked = ranked.concat(fallback.map((f, idx) => ({ productId: f.id, score: 0.1 - idx * 0.001 })));
  }

  const topIds = ranked.slice(0, limit).map((r) => r.productId);
  if (topIds.length === 0) return [];
  const products = await prisma.product.findMany({
    where: applyDepartmentWhere({ id: { in: topIds } }, departmentFilter) as never,
    include: {
      category: { select: { id: true, name: true, slug: true } },
      vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
    },
  });
  return topIds.map((id) => products.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  });
}

/** Personalized recommendations from the user's view history; cold-start falls back to top-rated. */
export async function getPersonalizedRecommendations(userId: number, limit = 8, scope: RecommendationScope = {}) {
  // Module 13 — cross-tenant mall read; results still filtered by the
  // caller's OWN userId (no cross-tenant disclosure).
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  // Department scoping (2026-10-31): the general rail never mixes in food or
  // service listings; pass department=food|services|all to open a rail up.
  const department = normalizeDepartment(scope.department, 'marketplace');
  const departmentFilter = await productDepartmentFilter(prisma as never, department);

  const history = await prisma.productView.findMany({
    where: { user_id: userId },
    select: { product: { select: { category_id: true, vendor_id: true } } },
    take: 200,
  });

  if (history.length === 0) {
    return prisma.product.findMany({
      where: applyDepartmentWhere({ status: 'ACTIVE' }, departmentFilter) as never,
      orderBy: [{ average_rating: 'desc' }, { sales_count: 'desc' }],
      take: limit,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
      },
    });
  }

  const categoryCounts = new Map<number, number>();
  const vendorCounts = new Map<number, number>();
  for (const h of history) {
    if (h.product.category_id) categoryCounts.set(h.product.category_id, (categoryCounts.get(h.product.category_id) ?? 0) + 1);
    vendorCounts.set(h.product.vendor_id, (vendorCounts.get(h.product.vendor_id) ?? 0) + 1);
  }
  const favCategories = Array.from(categoryCounts.entries()).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const favVendors = Array.from(vendorCounts.entries()).sort((a, b) => b[1] - a[1]).map(([id]) => id);

  return prisma.product.findMany({
    where: applyDepartmentWhere({
      status: 'ACTIVE',
      OR: [
        ...(favCategories.length ? [{ category_id: { in: favCategories } }] : []),
        ...(favVendors.length ? [{ vendor_id: { in: favVendors } }] : []),
      ],
    }, departmentFilter) as never,
    orderBy: [{ average_rating: 'desc' }, { sales_count: 'desc' }],
    take: limit,
    include: {
      category: { select: { id: true, name: true, slug: true } },
      vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
    },
  });
  });
}

/** Record a product view ("customers also viewed" + personalization signal). Best-effort. */
export async function recordProductView(productId: number, userId: number | null, sessionId?: string | null) {
  // Anonymous, session-less hits carry no lawful/useful history identity.
  // Guests use an explicitly consented local id list instead of accumulating
  // unattributable server rows.
  if (!userId && !sessionId) return;
  // Module 13 — views are attributed to the PRODUCT's own tenant
  // (record-derived, phase-5a doctrine). Under the previous ambient
  // context the create stamped tenant_id NULL, and the tenant_isolation
  // WITH CHECK denies NULL-tenant creates under a NULL GUC — so
  // header-less view tracking silently dropped EVERY event (the
  // best-effort catch hid it). Now: resolve the product under the
  // platform catalog context, then write under its tenant.
  try {
    const product = await withTenantContext(catalogPlatformContext(), async (dbtx) =>
      dbtx.product.findUnique({ where: { id: productId }, select: { id: true, tenant_id: true } }),
    );
    if (!product) return;
    await withTenantContext(catalogWriteContext(product.tenant_id ?? null), async (dbtx) => {
      const prisma = dbtx;
      await prisma.productView.create({
        data: withTenantId({ product_id: productId, user_id: userId ?? undefined, session_id: sessionId ?? undefined }),
      });
      // Product analytics aggregation (views) — same tenant scope, best-effort.
      const { incrementProductAnalytics } = await import('./productAnalytics.service.js');
      await incrementProductAnalytics(prisma as never, productId, { views: 1 });
    });
  } catch {
    // Views are best-effort; never break a page render on a view failure.
  }
}

/** Feedback loop: up/down-rank a recommendation. Idempotent per (user, product, source). */
export const RECOMMENDATION_SOURCES = ['related', 'frequently_bought', 'also_viewed', 'personalized'] as const;
export type RecommendationSource = (typeof RECOMMENDATION_SOURCES)[number];

export async function recordRecommendationFeedback(
  userId: number,
  productId: number,
  source: string,
  helpful: boolean
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('storefront.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!(RECOMMENDATION_SOURCES as readonly string[]).includes(source)) {
    throw createError(400, 'INVALID_SOURCE', `source must be one of ${RECOMMENDATION_SOURCES.join(', ')}`);
  }
  return prisma.recommendationFeedback.upsert({
    where: { user_id_product_id_source: { user_id: userId, product_id: productId, source } },
    update: { helpful },
    create: { user_id: userId, product_id: productId, source, helpful },
  });
  });}

// Session 6 — Recently viewed products for a user (reuses ProductView).
export async function getRecentlyViewed(userId: number, limit = 10, scope: RecommendationScope = {}) {
  // Module 13 — cross-tenant mall read; results filtered by the caller's
  // OWN userId (no cross-tenant disclosure).
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  // Department scoping (2026-10-31): default rail is general marketplace only.
  const department = normalizeDepartment(scope.department, 'marketplace');
  const departmentFilter = await productDepartmentFilter(prisma as never, department);

  const views = await prisma.productView.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    take: Math.min(50, Math.max(1, limit)),
    select: { product_id: true },
  });
  const ids = views.map((v) => v.product_id);
  if (ids.length === 0) return [];
  const products = await prisma.product.findMany({
    where: applyDepartmentWhere({ id: { in: ids } }, departmentFilter) as never,
    include: {
      category: { select: { id: true, name: true, slug: true } },
      vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
    },
  });
  // Preserve recency order.
  return ids
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  });
}

/**
 * Top Selling Products — homepage section + `/products/top-selling` page.
 *
 * Ranking is derived from REAL sales: OrderItem rows aggregated per product
 * across orders in the paid/fulfilled lifecycle (same status set the revenue
 * analytics use — PAID, PROCESSING, SHIPPED, OUT_FOR_DELIVERY, DELIVERED,
 * COMPLETED). Draft/pending carts, cancelled and refunded orders never count.
 * This is the source of truth for best sellers: `products.sales_count` exists
 * but is never incremented by any code path, so ranking on it would return
 * zeros. Ties break on product_id for deterministic pagination.
 *
 * Same cross-tenant catalog posture as the public feed: explicit
 * catalogPlatformContext() (platform GUC) + ACTIVE products only — delisted
 * products drop out of the ranking and the remaining items re-number so ranks
 * are always contiguous.
 *
 * Memoized for 60s: the homepage section and the Show-all page hit this on
 * every load, the groupBy aggregation is the heaviest storefront query, and a
 * one-minute freshness lag is invisible to shoppers (matching the feed's
 * shuffle-cache convention).
 */
const TOP_SELLING_CACHE_TTL_MS = 60_000;
const TOP_SELLING_MAX_RANKED = 200;
// Memoized per department: the homepage rail defaults to the general
// marketplace department (2026-10-31) while department pages can rank
// food / services separately.
const topSellingCache = new Map<Department, { at: number; items: Array<Record<string, unknown>> }>();

export interface TopSellingProductsParams {
  limit?: number;
  offset?: number;
  department?: string;
}

/** Paginated slice of the ranked top-selling items (rank order preserved). */
export async function getTopSellingProducts(params: TopSellingProductsParams = {}) {
  const limit = Math.min(48, Math.max(1, Math.trunc(params.limit ?? 10)));
  const offset = Math.max(0, Math.trunc(params.offset ?? 0));
  const department = normalizeDepartment(params.department, 'marketplace');
  const cached = topSellingCache.get(department);
  if (!cached || Date.now() - cached.at > TOP_SELLING_CACHE_TTL_MS) {
    const items = await withTenantContext(catalogPlatformContext(), async (dbtx) => {
      const departmentFilter = await productDepartmentFilter(dbtx as never, department);
      const grouped = await dbtx.orderItem.groupBy({
        by: ['product_id'],
        where: { order: { status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] } } },
        _sum: { quantity: true },
        orderBy: [{ _sum: { quantity: 'desc' } }, { product_id: 'asc' }],
        take: TOP_SELLING_MAX_RANKED,
      });
      if (grouped.length === 0) return [];
      const unitsByProductId = new Map(grouped.map((g) => [g.product_id, g._sum.quantity ?? 0]));
      const products = await dbtx.product.findMany({
        where: applyDepartmentWhere({ id: { in: Array.from(unitsByProductId.keys()) }, status: 'ACTIVE' }, departmentFilter) as never,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
        },
      });
      const productById = new Map(products.map((p) => [p.id, p]));
      const ranked: Array<Record<string, unknown>> = [];
      for (const g of grouped) {
        const product = productById.get(g.product_id);
        if (!product) continue; // delisted/inactive or out-of-department: drop out, ranks stay contiguous
        ranked.push({ ...product, units_sold: unitsByProductId.get(g.product_id) ?? 0, rank: ranked.length + 1 });
      }
      return ranked;
    });
    topSellingCache.set(department, { at: Date.now(), items });
  }
  const active = topSellingCache.get(department)!;
  return {
    items: active.items.slice(offset, offset + limit),
    total: active.items.length,
  };
}

/** Test/ops hook — drop the memoized ranking so the next read re-aggregates. */
export function invalidateTopSellingCache(): void {
  topSellingCache.clear();
}
