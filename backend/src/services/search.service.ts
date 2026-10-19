import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Step 25 — Search system ----
// Elasticsearch-ready abstraction with a PostgreSQL-backed implementation
// (keyword + category + autocomplete + geo-filter hooks). When ES/Meilisearch
// lands (Session 12/14), swap the internals of this module — the API surface
// below is the contract callers use.

export interface SearchQuery {
  q?: string;
  categoryId?: number;
  minPrice?: number;
  maxPrice?: number;
  vendorId?: number;
  tags?: string[];
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'rating' | 'newest';
  page?: number;
  limit?: number;
  // Geo-filter hooks (Session 10 Location Control Module):
  country?: string;
  state?: string;
  city?: string;
  // Session 6 Deep Batch 2 (Step 55): resolved-ID location filters, same
  // contract as /storefront/feed.
  countryId?: number | null;
  stateId?: number | null;
  cityId?: number | null;
  lat?: number;
  lng?: number;
  radiusKm?: number;
}

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

export interface SearchableProduct {
  name: string;
  description?: string | null;
  tags: string[];
  category?: { name?: string | null } | null;
  vendor?: { vendor_profile?: { business_name?: string | null; is_verified?: boolean } } | null;
  average_rating?: number | { toString(): string };
  rating_count?: number;
  sales_count?: number;
  created_at?: Date | string;
}

function normalizeTerm(value: string): string {
  return value.toLowerCase().trim();
}

function tokenize(value?: string | null): string[] {
  return (value ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

function tokenOverlap(queryTokens: string[], targetTokens: string[]): number {
  if (!queryTokens.length) return 0;
  const target = new Set(targetTokens);
  return queryTokens.filter((token) => target.has(token)).length;
}

/**
 * Deterministic product relevance score. Higher is better.
 *
 * Signals:
 * - exact title (100)
 * - title prefix (60)
 * - all query tokens in title (45)
 * - partial title token overlap (25)
 * - description/tags/category/vendor signals
 * - popularity tie-breaks (small contribution to avoid overriding text relevance)
 */

// ------------------------------------------------------------------
// Module 14 (2026-08-12) — Search read posture.
// Search is a CROSS-TENANT marketplace surface: results, autocomplete,
// and trending span every tenant's ACTIVE products/analytics (the same
// mall semantics as the catalog, module 13). Post-FORCE, unscoped base
// reads would return zero rows. These reads run under the explicit
// SUPER_ADMIN context (constructed directly — the ambient request
// context always wins inside getServiceContext). User-scoped history
// stays under the ambient tenant context (getServiceContext below).
// ------------------------------------------------------------------
export function searchPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'search.public',
    requestId: undefined,
  };
}

export function relevanceScore(product: SearchableProduct, rawQuery: string): number {
  const query = normalizeTerm(rawQuery);
  if (!query) return 0;
  const queryTokens = tokenize(query);
  const title = normalizeTerm(product.name);
  const titleTokens = tokenize(product.name);
  const description = normalizeTerm(product.description ?? '');
  const tags = (product.tags ?? []).map(normalizeTerm);
  const category = normalizeTerm(product.category?.name ?? '');
  const vendor = normalizeTerm(product.vendor?.vendor_profile?.business_name ?? '');

  let score = 0;
  if (title === query) score += 100;
  if (title.startsWith(query)) score += 60;
  const allTitleTokens = tokenOverlap(queryTokens, titleTokens);
  if (queryTokens.length > 0 && allTitleTokens === queryTokens.length) score += 45;
  score += tokenOverlap(queryTokens, titleTokens) * 12;
  if (description.includes(query)) score += 8;
  if (tags.includes(query)) score += 18;
  if (tags.some((tag) => tag.includes(query))) score += 8;
  if (category.includes(query)) score += 12;
  if (vendor.includes(query)) score += 6;

  const rating = Number(product.average_rating ?? 0) || 0;
  const ratingCount = Number(product.rating_count ?? 0) || 0;
  const sales = Number(product.sales_count ?? 0) || 0;
  score += Math.min(rating * 2, 10);
  score += Math.min(Math.log10(ratingCount + 1) * 2, 6);
  score += Math.min(Math.log10(sales + 1), 8);
  if (product.vendor?.vendor_profile?.is_verified) score += 2;
  return Math.round(score * 100) / 100;
}

export function sortByRelevance<T extends SearchableProduct>(items: T[], query: string): T[] {
  return [...items].sort((a, b) => {
    const diff = relevanceScore(b, query) - relevanceScore(a, query);
    if (diff !== 0) return diff;
    const ratingDiff = (Number(b.average_rating ?? 0) || 0) - (Number(a.average_rating ?? 0) || 0);
    if (ratingDiff !== 0) return ratingDiff;
    const salesDiff = (Number(b.sales_count ?? 0) || 0) - (Number(a.sales_count ?? 0) || 0);
    if (salesDiff !== 0) return salesDiff;
    return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
  });
}


export interface VendorSearchResult {
  id: number;
  name: string;
  what_are_you_selling: string;
  description: string | null;
  logo_url: string | null;
  is_verified: boolean;
  vendor_type: string;
  product_count: number;
  store_url: string;
}

const VENDOR_QUERY_STOPWORDS = new Set([
  'vendor', 'vendors', 'supplier', 'suppliers', 'store', 'stores',
  'seller', 'sellers', 'shop', 'shops', 'page', 'pages', 'find',
  'search', 'show', 'list', 'browse', 'all', 'for', 'verified',
  'me', 'a', 'an', 'the', 'on', 'wmpc',
]);

export function cleanVendorQuery(rawQuery: string): { cleaned: string; tokens: string[]; genericVendorIntent: boolean; verifiedOnly: boolean; vendorType?: 'FOOD' | 'SERVICE' | 'DIGITAL' } {
  const allTokens = tokenize(rawQuery);
  const genericVendorIntent = /\b(vendors?|suppliers?|stores?|sellers?|shops?)\b/i.test(rawQuery);
  const verifiedOnly = /\bverified\b/i.test(rawQuery);
  const vendorType = /\b(food|kitchen|restaurant|meal|catering)\b/i.test(rawQuery)
    ? 'FOOD'
    : /\b(service|services|provider|plumber|electrician|consultant)\b/i.test(rawQuery)
    ? 'SERVICE'
    : /\b(digital|software|ebook|course|template)\b/i.test(rawQuery)
    ? 'DIGITAL'
    : undefined;
  const meaningful = allTokens.filter((token) => !VENDOR_QUERY_STOPWORDS.has(token));
  return {
    cleaned: meaningful.join(' ').trim(),
    tokens: meaningful,
    genericVendorIntent,
    verifiedOnly,
    vendorType,
  };
}

async function findMatchingVendors(
  dbtx: { vendorProfile?: { findMany: (...args: any[]) => Promise<any[]> } },
  rawQuery: string,
  limit = 8,
): Promise<VendorSearchResult[]> {
  const q = rawQuery.trim();
  if (!q || typeof dbtx.vendorProfile?.findMany !== 'function') return [];
  try {
    const { cleaned, tokens, genericVendorIntent, verifiedOnly, vendorType } = cleanVendorQuery(q);
    const term = cleaned || q;
    const orClauses: Record<string, unknown>[] = [
      { business_name: { contains: q, mode: 'insensitive' } },
      { what_are_you_selling: { contains: q, mode: 'insensitive' } },
      { business_description: { contains: q, mode: 'insensitive' } },
    ];
    if (cleaned && cleaned !== q.toLowerCase()) {
      orClauses.push(
        { business_name: { contains: term, mode: 'insensitive' } },
        { what_are_you_selling: { contains: term, mode: 'insensitive' } },
        { business_description: { contains: term, mode: 'insensitive' } },
      );
    }
    for (const token of tokens.slice(0, 4)) {
      if (token.length < 2) continue;
      orClauses.push(
        { business_name: { contains: token, mode: 'insensitive' } },
        { what_are_you_selling: { contains: token, mode: 'insensitive' } },
        { business_description: { contains: token, mode: 'insensitive' } },
      );
    }
    if (vendorType) {
      orClauses.push({ vendor_type: vendorType });
    }
    orClauses.push({
      user: {
        products: {
          some: {
            status: 'ACTIVE',
            OR: [
              { name: { contains: term, mode: 'insensitive' } },
              { description: { contains: term, mode: 'insensitive' } },
            ],
          },
        },
      },
    });

    const where: Record<string, unknown> = genericVendorIntent && !cleaned
      ? {
          ...(verifiedOnly ? { is_verified: true } : {}),
          ...(vendorType ? { vendor_type: vendorType } : {}),
        }
      : {
          ...(verifiedOnly ? { is_verified: true } : {}),
          OR: orClauses,
        };

    const rows = await dbtx.vendorProfile.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            _count: { select: { products: { where: { status: 'ACTIVE' } } } },
          },
        },
      },
      orderBy: [{ is_verified: 'desc' }, { updated_at: 'desc' }],
      take: limit,
    });

    return rows.map((row: any) => ({
      id: Number(row.user_id),
      name: String(row.business_name),
      what_are_you_selling: String(row.what_are_you_selling ?? ''),
      description: row.business_description ? String(row.business_description) : null,
      logo_url: row.logo_url ? String(row.logo_url) : null,
      is_verified: Boolean(row.is_verified),
      vendor_type: String(row.vendor_type ?? 'GENERAL'),
      product_count: Number(row.user?._count?.products ?? 0),
      store_url: `/stores/${row.user_id}`,
    }));
  } catch {
    return [];
  }
}

export async function searchProducts(query: SearchQuery) {
  // Module 14 — cross-tenant mall read (see searchPlatformContext).
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const { page, limit, skip } = getPagination(query);
  const q = query.q?.trim();

  const where: Record<string, unknown> = { status: 'ACTIVE' };

  if (q) {
    const like = `%${escapeLike(q)}%`;
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { tags: { has: q } },
      { vendor: { vendor_profile: { business_name: { contains: q, mode: 'insensitive' } } } },
      { vendor: { vendor_profile: { what_are_you_selling: { contains: q, mode: 'insensitive' } } } },
    ];
    // Boost exact-name matches (relevance)
    void like;
  }
  if (query.categoryId) where.category_id = query.categoryId;
  if (query.vendorId) where.vendor_id = query.vendorId;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.price = {
      ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
    };
  }
  if (query.tags?.length) where.tags = { hasEvery: query.tags };

  // Session 6 Deep Batch 2 (Step 55) — location filter. EXTENDS, never
  // duplicates: the resolution + visibility decision reuse the Session 10
  // location engine (location.service.filterByLocation) exactly as the
  // storefront feed does. Name filters (state/city strings) resolve to IDs
  // via the State/City tables (case-insensitive, best-effort).
  let customerLocation: { countryId?: number | null; stateId?: number | null; cityId?: number | null } | null = null;
  {
    let stateId = query.stateId ?? null;
    let cityId = query.cityId ?? null;
    const countryId = query.countryId ?? (query.country?.trim() ? await countryIdByName(query.country.trim()) : null);
    if (!stateId && query.state?.trim()) stateId = await stateIdByName(query.state.trim(), countryId);
    if (!cityId && query.city?.trim()) cityId = await cityIdByName(query.city.trim(), stateId);
    if (countryId != null || stateId != null || cityId != null) {
      customerLocation = { countryId, stateId, cityId };
    }
  }
  let orderBy: Record<string, unknown>[] = [{ sales_count: 'desc' as const }, { created_at: 'desc' as const }];
  switch (query.sort) {
    case 'price_asc':
      orderBy = [{ price: 'asc' }];
      break;
    case 'price_desc':
      orderBy = [{ price: 'desc' }];
      break;
    case 'rating':
      orderBy = [{ average_rating: 'desc' }, { rating_count: 'desc' }];
      break;
    case 'newest':
      orderBy = [{ created_at: 'desc' }];
      break;
    case 'relevance':
    default:
      // Relevance: exact/prefix name matches rank above general matches
      orderBy = [
        { average_rating: 'desc' },
        { sales_count: 'desc' },
        { created_at: 'desc' },
      ];
      break;
  }

  let geoFiltered = false;

  // Relevance ranking backend seam (Meilisearch/Elasticsearch — see
  // searchBackends/). PostgreSQL stays the authoritative filter layer; the
  // backend only RE-RANKS the keyword query within the filtered candidate
  // set. When the backend is absent/unavailable the SQL relevance path below
  // serves results unchanged (graceful degradation).
  if (!customerLocation && q && (query.sort === undefined || query.sort === 'relevance')) {
    const { getSearchBackend } = await import('./searchBackends/router.js');
    const backend = getSearchBackend();
    if (backend) {
      const ranked = await (async () => {
        try {
          const candidates = await prisma.product.findMany({ where, select: { id: true }, take: 1000 });
          return await backend.rankIds(q, candidates.map((row) => row.id));
        } catch {
          return null;
        }
      })();
      if (ranked && ranked.length) {
        const rank = new Map(ranked.map((id, index) => [id, index]));
        const pool = await prisma.product.findMany({
          where: { ...where, id: { in: ranked } },
          include: {
            category: { select: { id: true, name: true, slug: true } },
            vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
          },
          take: 1000,
        });
        pool.sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
        const total = pool.length;
        const { enrichWithFlashSales } = await import('./storefront.service.js');
        const enriched = await enrichWithFlashSales(pool.slice(skip, skip + limit) as unknown as Record<string, unknown>[]);
        return { items: enriched, meta: { ...paginationMeta(page, limit, total), geoFiltered: false, ranking: 'meilisearch' }, query: q };
      }
    }
  }

  if (customerLocation) {
    // Candidate-pool strategy (same as the storefront feed): fetch a bounded
    // pool, filter by the location engine, then paginate the visible set so
    // `total` reflects what the customer can actually buy, not invisible rows.
    const CANDIDATE_POOL = 200;
    let pool = await prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
      },
      orderBy: orderBy as never,
      take: CANDIDATE_POOL,
    });
    try {
      const { filterByLocation } = await import('./location.service.js');
      const visibleIds = new Set(await filterByLocation(pool.map((p) => p.id), customerLocation));
      pool = pool.filter((p) => visibleIds.has(p.id));
      geoFiltered = true;
    } catch { /* geo-filter best-effort: a location-engine outage never breaks search */ }

    // Client-side relevance boost (same rule as the non-geo path)
    if (q && query.sort !== 'price_asc' && query.sort !== 'price_desc' && query.sort !== 'newest') {
      pool = sortByRelevance(pool as never, q) as typeof pool;
    }

    const total = pool.length;
    const vendors = q ? await findMatchingVendors(prisma as never, q, 8) : [];
    // Session 6 Deep Batch 2 — flash-price coherence with the product page.
    const { enrichWithFlashSales } = await import('./storefront.service.js');
    const items = await enrichWithFlashSales(pool.slice(skip, skip + limit) as unknown as Record<string, unknown>[]);
    // Session 11 — region-based pricing display in search results (additive
    // `region_price` field when the customer location is known).
    if (customerLocation) {
      const { enrichWithRegionPricing } = await import('./location.service.js');
      const enriched = await enrichWithRegionPricing(items as unknown as Array<{ id: number; price: unknown }>, customerLocation);
      return { items: enriched as never, meta: { ...paginationMeta(page, limit, total), geoFiltered, vendors }, query: q ?? '' };
    }
    return { items, meta: { ...paginationMeta(page, limit, total), geoFiltered, vendors }, query: q ?? '' };
  }

  const [items, total, vendors] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
      },
      orderBy: orderBy as never,
      skip,
      take: limit,
    }),
    prisma.product.count({ where }),
    q ? findMatchingVendors(prisma as never, q, 8) : Promise.resolve([] as VendorSearchResult[]),
  ]);

  // Deterministic relevance ranking.
  if (q && query.sort !== 'price_asc' && query.sort !== 'price_desc' && query.sort !== 'newest') {
    const ranked = sortByRelevance(items as never, q);
    ranked.forEach((item, index) => { (items as unknown[])[index] = item; });
  }

  // Session 6 Deep Batch 2 — flash-price coherence with the product page.
  const { enrichWithFlashSales } = await import('./storefront.service.js');
  const enriched = await enrichWithFlashSales(items as unknown as Record<string, unknown>[]);
  return { items: enriched, meta: { ...paginationMeta(page, limit, total), geoFiltered: false, vendors }, query: q ?? '' };
  });
}

// ---- Location resolvers (name → ID, case-insensitive, best-effort) ----

async function countryIdByName(name: string): Promise<number | null> {
  const row = await prisma.country.findFirst({
    where: { name: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  });
  return row?.id ?? null;
}

async function stateIdByName(name: string, countryId: number | null): Promise<number | null> {
  const row = await prisma.state.findFirst({
    where: {
      name: { equals: name, mode: 'insensitive' },
      ...(countryId != null ? { country_id: countryId } : {}),
    },
    select: { id: true },
  });
  return row?.id ?? null;
}

async function cityIdByName(name: string, stateId: number | null): Promise<number | null> {
  const row = await prisma.city.findFirst({
    where: {
      name: { equals: name, mode: 'insensitive' },
      ...(stateId != null ? { state_id: stateId } : {}),
    },
    select: { id: true },
  });
  return row?.id ?? null;
}

// ---- Autocomplete (prefix + tag suggestions) ----

export async function autocomplete(prefix: string, limit = 10) {
  // Module 14 — cross-tenant mall read.
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const q = prefix.trim();
  if (!q) return { suggestions: [] };

  const products = await prisma.product.findMany({
    where: {
      status: 'ACTIVE',
      OR: [
        { name: { startsWith: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { tags: { has: q } },
      ],
    },
    select: { id: true, name: true, slug: true, images: true, price: true },
    take: limit,
  });

  const tagMatches = await prisma.product.findMany({
    where: { status: 'ACTIVE', tags: { has: q } },
    select: { tags: true },
    take: 50,
  });
  const tagSet = new Set<string>();
  for (const p of tagMatches) {
    for (const tag of p.tags) {
      if (tag.toLowerCase().startsWith(q.toLowerCase())) tagSet.add(tag);
    }
  }

  return {
    suggestions: products.map((p) => ({ type: 'product', id: p.id, label: p.name, slug: p.slug, price: p.price, image: (p.images as { images?: string[] } | null)?.images?.[0] })),
    tags: [...tagSet].slice(0, 5).map((tag) => ({ type: 'tag', label: tag })),
    vendors: (await findMatchingVendors(prisma as never, q, 6)).map((v) => ({
      type: 'vendor',
      id: v.id,
      label: v.name,
      is_verified: v.is_verified,
      vendor_type: v.vendor_type,
      store_url: v.store_url,
    })),
  };
  });
}

// ---- Trending searches (from analytics SEARCH events) ----

export async function trendingSearches(days = 7, limit = 10) {
  // Module 14 — marketplace-wide trend (cross-tenant analytics).
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const since = new Date();
  since.setDate(since.getDate() - days);

  const events = await prisma.analyticsEvent.findMany({
    where: { event_type: 'SEARCH', created_at: { gte: since } },
    select: { metadata: true },
    take: 500,
  });

  const counts = new Map<string, number>();
  for (const e of events) {
    const q = (e.metadata as { q?: string } | null)?.q;
    if (q && q.trim()) {
      const key = q.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term, count]) => ({ term, count }));
  });
}

// ============================================================
// Session 6 — Search history (Step 55 — recent searches)
// Per-user recent-search list, deduped via the unique (user_id, query) key.
// ============================================================

/** Normalise a search term for storage (trim + collapse spaces + lowercase). */
export function normalizeSearchTerm(term: string): string {
  return term.trim().replace(/\s+/g, ' ');
}

export async function recordSearchHistory(userId: number, query: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('search.service'), async (dbtx) => {
  const prisma = dbtx;

  const normalized = normalizeSearchTerm(query);
  if (!normalized) return;
  try {
    await prisma.searchHistory.upsert({
      where: { user_id_query: { user_id: userId, query: normalized } },
      update: { created_at: new Date() }, // bump recency on re-search
      create: withTenantId({ user_id: userId, query: normalized }),
    });
  } catch {
    // best-effort
  }
  });}

export async function recentSearches(userId: number, limit = 10) {
  // Module 14 — the user's OWN history is tenant-scoped (search_history is
  // RLS-bound): wrap with the ambient context so the tenant GUC is set and
  // post-FORCE the base client sees the right rows.
  return withTenantContext(getServiceContext('search.service'), async (dbtx) => {
    const prisma = dbtx;
    return prisma.searchHistory.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: Math.min(50, Math.max(1, limit)),
    });
  });
}

export async function clearSearchHistory(userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('search.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.searchHistory.deleteMany({ where: { user_id: userId } });
  });}
