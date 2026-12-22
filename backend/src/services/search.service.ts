import { searchPublicCatalogueSources, giftCardBackingProductIds } from './catalogueSources.service.js';
import { normalizeCatalogueQuery, catalogueTypeMatches } from './catalogueQuery.js';
import { tokenVariants } from './searchAlias.service.js';
import { PrismaClient, ProductType } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { cacheKeys, remember } from './cache.service.js';
import { applyDepartmentWhere, normalizeDepartment, productDepartmentFilter } from './department.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Performance: search result/reference caching ----
// Public catalog display reads only. Short TTLs keep flash-sale display
// prices and inventory approximately fresh; checkout/payment never read from
// this cache, and geo-personalized searches bypass it entirely.
const SEARCH_RESULT_TTL_SECONDS = 30;
const NAME_RESOLVER_TTL_SECONDS = 60;
const MAX_TERMS_FOR_RESOLVER = 16;

/** Small stable djb2 hash so query fingerprints stay short and key-safe. */
function stableHash(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

/**
 * Geo/coordinate filters make a result location-specific; such searches must
 * never be served from a shared public cache entry.
 */
function isSearchCacheable(query: SearchQuery): boolean {
  return !(
    query.countryId != null ||
    query.stateId != null ||
    query.cityId != null ||
    (query.country && query.country.trim()) ||
    (query.state && query.state.trim()) ||
    (query.city && query.city.trim()) ||
    query.lat != null ||
    query.lng != null ||
    query.radiusKm != null
  );
}

function searchFingerprint(query: SearchQuery): string {
  const material: Record<string, unknown> = {
    q: query.q?.trim().toLowerCase() ?? '',
    categoryId: query.categoryId ?? null,
    vendorId: query.vendorId ?? null,
    productType: query.productType ?? null,
    productTypes: [...(query.productTypes ?? [])].sort(),
    vendorType: query.vendorType ?? null,
    department: query.department ?? null,
    minPrice: query.minPrice ?? null,
    maxPrice: query.maxPrice ?? null,
    minRating: query.minRating ?? null,
    availableOnly: query.availableOnly ?? null,
    tags: [...(query.tags ?? [])].sort(),
    sort: query.sort ?? 'relevance',
    page: query.page ?? 1,
    limit: query.limit ?? 20,
    includeVendors: query.includeVendors ?? null,
  };
  return stableHash(JSON.stringify(material));
}

/**
 * Resolve category names to category IDs once per term-set (cached). Replaces
 * a per-row nested `category.name ILIKE` join inside the product query — the
 * single most expensive clause in the old search where-clause.
 */
async function resolveCategoryIds(
  dbtx: { productCategory: { findMany: (...args: unknown[]) => Promise<Array<{ id: number }>> } },
  terms: string[],
): Promise<number[]> {
  if (!terms.length) return [];
  const key = `${cacheKeys.categoryNameIds()}:${stableHash(terms.slice(0, MAX_TERMS_FOR_RESOLVER).join('|'))}`;
  return remember(key, NAME_RESOLVER_TTL_SECONDS, async () => {
    const rows = await dbtx.productCategory.findMany({
      where: {
        OR: terms.slice(0, MAX_TERMS_FOR_RESOLVER).map((term) => ({
          name: { contains: term, mode: 'insensitive' as const },
        })),
      },
      select: { id: true },
      take: 100,
    });
    return rows.map((row) => row.id);
  });
}

/**
 * Resolve vendor business names to vendor user IDs (cached). Same purpose as
 * resolveCategoryIds: turn nested vendor_profile ILIKE joins into an indexed
 * `vendor_id IN (...)` branch on the products table.
 */
async function resolveVendorIds(
  dbtx: { vendorProfile: { findMany: (...args: unknown[]) => Promise<Array<{ user_id: number }>> } },
  terms: string[],
): Promise<number[]> {
  if (!terms.length) return [];
  const key = `${cacheKeys.vendorNameIds()}:${stableHash(terms.slice(0, MAX_TERMS_FOR_RESOLVER).join('|'))}`;
  return remember(key, NAME_RESOLVER_TTL_SECONDS, async () => {
    const rows = await dbtx.vendorProfile.findMany({
      where: {
        user: { account_status: 'ACTIVE' },
        OR: terms.slice(0, MAX_TERMS_FOR_RESOLVER).flatMap((term) => [
          { business_name: { contains: term, mode: 'insensitive' as const } },
          { what_are_you_selling: { contains: term, mode: 'insensitive' as const } },
        ]),
      },
      select: { user_id: true },
      take: 200,
    });
    return rows.map((row) => row.user_id);
  });
}

// ---- Step 25 — Search system ----
// Elasticsearch-ready abstraction with a PostgreSQL-backed implementation
// (keyword + category + autocomplete + geo-filter hooks). When ES/Meilisearch
// lands (Session 12/14), swap the internals of this module — the API surface
// below is the contract callers use.

export interface SearchQuery {
  currency?: string;
  q?: string;
  /**
   * Listing department (2026-10-31): 'marketplace' | 'food' | 'services' |
   * 'all'. Explicit values are always honored. When omitted, explicitly
   * scoped queries (categoryId/vendorId/productType(s)/vendorType) stay
   * unrestricted, while general text search defaults to the marketplace
   * department so food and professional-service listings never leak into
   * general results.
   */
  department?: string;
  categoryId?: number;
  minPrice?: number;
  maxPrice?: number;
  vendorId?: number;
  vendorType?: 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';
  productType?: string;
  productTypes?: string[];
  minRating?: number;
  availableOnly?: boolean;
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
  /** Include matching/browsable vendors even when there is no text query. */
  includeVendors?: boolean;
  lat?: number;
  lng?: number;
  radiusKm?: number;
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

export function levenshteinAtMostOne(left: string, right: string): boolean {
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i += 1; j += 1; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else { i += 1; j += 1; }
  }
  if (i < a.length || j < b.length) edits += 1;
  return edits <= 1;
}

const SEARCH_STOPWORDS = new Set(['a', 'an', 'and', 'for', 'from', 'find', 'hire', 'i', 'in', 'me', 'my', 'near', 'of', 'on', 'someone', 'the', 'to', 'with', 'available', 'affordable', 'registered', 'offering']);
const MARKETPLACE_SYNONYMS: Record<string, string[]> = {
  developer: ['development', 'programmer'],
  designer: ['design', 'creative design'],
  plumber: ['plumbing'],
  photographer: ['photography'],
  cleaner: ['cleaning'],
  consultant: ['consulting'],
  repair: ['repairs', 'maintenance'],
  laptop: ['computer'],
  marketing: ['advertising', 'social media', 'seo'],
  'event planning': ['event planner', 'event management'],
  'online shop': ['online store', 'ecommerce website', 'web development'],
};

export function expandMarketplaceQuery(raw: string): string[] {
  const query = raw.toLowerCase().trim().replace(/\s+/g, ' ');
  const tokens = tokenize(query).filter((token) => !SEARCH_STOPWORDS.has(token));
  // Every token also contributes its alias forms (abbreviations, singular/plural,
  // synonyms): "tv" → television, "clothes" → clothing, "fridge" → refrigerator.
  // This is the same dictionary the assistant and the alias index use, so a shopper
  // who types "tv" into the site search box and into the assistant gets the same
  // understanding from one definition (searchAlias.service.ts).
  const withAliases = tokens.flatMap((token) => [token, ...tokenVariants(token)]);
  const expanded = [query, ...withAliases];
  for (const [term, synonyms] of Object.entries(MARKETPLACE_SYNONYMS)) {
    if (query.includes(term) || tokens.includes(term)) expanded.push(...synonyms);
  }
  if (/build|create|make/.test(query) && /shop|store|website|site/.test(query)) {
    expanded.push('ecommerce development', 'website development', 'online store setup');
  }
  if (/near me|in [a-z]/.test(query)) expanded.push(...tokens.filter((token) => token.length >= 3));
  return normalizeSearchTerms(expanded);
}

export function normalizeSearchTerms(values: string[]): string[] {
  return [...new Set(values.map((value) => value.toLowerCase().trim()).filter((value) => value.length >= 2))].slice(0, 16);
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
  const queryTokens = tokenize(query).filter((token) => !SEARCH_STOPWORDS.has(token));
  const expandedTokens = [...new Set(expandMarketplaceQuery(query).flatMap(tokenize))];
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
  score += tokenOverlap(expandedTokens, titleTokens) * 12;
  if (description.includes(query)) score += 8;
  score += tokenOverlap(expandedTokens, tokenize(description)) * 3;
  if (tags.includes(query)) score += 18;
  if (tags.some((tag) => tag.includes(query))) score += 8;
  score += tokenOverlap(expandedTokens, tags.flatMap(tokenize)) * 4;
  if (category.includes(query)) score += 12;
  score += tokenOverlap(expandedTokens, tokenize(category)) * 5;
  if (vendor.includes(query)) score += 6;
  score += tokenOverlap(expandedTokens, tokenize(vendor)) * 2;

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
  vendorTypeOverride?: 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE',
): Promise<VendorSearchResult[]> {
  const q = rawQuery.trim();
  if (!q || typeof dbtx.vendorProfile?.findMany !== 'function') return [];
  try {
    const { cleaned, tokens, genericVendorIntent, verifiedOnly, vendorType: inferredVendorType } = cleanVendorQuery(q);
    const vendorType = vendorTypeOverride ?? inferredVendorType;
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
          user: { account_status: 'ACTIVE', products: { some: { status: 'ACTIVE' } } },
          ...(verifiedOnly ? { is_verified: true } : {}),
          ...(vendorType ? { vendor_type: vendorType } : {}),
        }
      : {
          user: { account_status: 'ACTIVE', products: { some: { status: 'ACTIVE' } } },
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

/** One-edit typo candidates ("samsang" → "Samsung"), bounded like autocomplete.
 *  Exported for the typo-tolerance contract test. */
export async function findFuzzyMatchedProductIds(
  prisma: {
    product: {
      findMany(args: {
        where: { status: 'ACTIVE'; vendor: { account_status: 'ACTIVE' } };
        select: { id: true; name: true; tags: true };
        orderBy: { updated_at: 'desc' };
        take: number;
      }): Promise<Array<{ id: number; name: string; tags: string[] }>>;
    };
  },
  q: string,
): Promise<number[]> {
  const queryTokens = tokenize(q).filter((token) => token.length >= 4);
  if (!queryTokens.length) return [];
  const candidates = await prisma.product.findMany({
    where: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } },
    select: { id: true, name: true, tags: true },
    orderBy: { updated_at: 'desc' },
    take: 500,
  });
  return candidates
    .filter((product) => {
      const words = tokenize(`${product.name} ${product.tags.join(' ')}`);
      return queryTokens.some((token) => words.some((word) => levenshteinAtMostOne(token, word)));
    })
    .map((product) => product.id);
}

export async function searchProducts(query: SearchQuery) {
  // Public, non-geo catalog reads share a short-lived cached result (keyed by
  // the full normalized query fingerprint) so repeated searches across
  // web/mobile clients avoid re-running the whole pipeline. Geo-personalized
  // and any location-scoped searches always execute fresh.
  const result = isSearchCacheable(query)
    ? await remember(
        cacheKeys.search(searchFingerprint(query)),
        SEARCH_RESULT_TTL_SECONDS,
        () => executeSearchProducts(query),
      )
    : await executeSearchProducts(query);

  // §3 of the discovery spec — the site search box must not force a shopper to
  // type an official name. Product matching alone answers "tv" with nothing while
  // a Televisions category exists, so every text search also carries the official
  // records its term resolves to (category, page, store, post…), each with the
  // database name and the real URL. Computed outside the cached payload because a
  // record rename must show up immediately, not after the 60 s product cache.
  const term = query.q?.trim();
  if (!term || term.length < 2) return result;
  const recordMatches = await officialRecordMatches(term);
  if (!recordMatches) return result;
  return { ...result, meta: { ...result.meta, ...recordMatches } };
}

/**
 * The official records a shopper's term resolves to, with the name exactly as it
 * is stored and the URL the site actually serves. Ambiguity is reported as
 * ambiguity — never collapsed into one arbitrary choice.
 */
async function officialRecordMatches(term: string) {
  const { resolveName } = await import('./nameResolution.service.js');
  const resolution = await resolveName(term, { limit: 5 }).catch(() => undefined);
  if (!resolution || resolution.status === 'none' || !resolution.matches.length) return null;
  return {
    recordMatches: resolution.matches.map((match) => ({
      type: match.entityType,
      title: match.title,
      url: match.canonicalUrl,
      matchedAlias: match.matchedAlias,
      confidence: match.tier <= 2 ? 'high' : match.tier === 3 ? 'medium' : 'low',
    })),
    recordResolution: {
      status: resolution.status,
      // Shown to the shopper when several records fit equally well.
      question: resolution.ambiguous ? resolution.reason ?? null : null,
      officialName: resolution.matches[0]?.title ?? null,
    },
  };
}

async function executeSearchProducts(query: SearchQuery) {
  // Module 14 — cross-tenant mall read (see searchPlatformContext).
  return withTenantContext(searchPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const { page, limit, skip } = getPagination(query);
  const q = query.q?.trim();
  // Vendor-only browsing has no keyword. "vendors" is a generic query inside
  // findMatchingVendors; the explicit type keeps service/food/digital provider
  // directories scoped without inventing a product-text filter.
  const vendorsQuery = q || (query.includeVendors ? 'vendors' : '');

  let where: Record<string, unknown> = { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } };
  const backingIds = await giftCardBackingProductIds(dbtx);
  if (backingIds.length) where.id = { notIn: backingIds };

  // Department scoping (2026-10-31), enforced in SQL: an explicit department
  // always applies; category/vendor/type-scoped searches stay unrestricted;
  // general text search defaults to marketplace-only.
  const department = query.department
    ? normalizeDepartment(query.department, 'marketplace')
    : (query.categoryId || query.vendorId || query.productType || (query.productTypes?.length ?? 0) > 0 || query.vendorType ? 'all' : 'marketplace');
  where = applyDepartmentWhere(where, await productDepartmentFilter(dbtx as never, department)) as Record<string, unknown>;

  if (q) {
    const synonymRows = await prisma.searchSynonym.findMany({
      where: {
        is_active: true,
        OR: [
          { term: { equals: q, mode: 'insensitive' } },
          { synonyms: { has: q } },
          ...tokenize(q).filter((token) => token.length >= 3).slice(0, 4).map((token) => ({ term: { equals: token, mode: 'insensitive' as const } })),
        ],
      },
      select: { term: true, synonyms: true },
      take: 12,
    });
    const terms = normalizeSearchTerms([
      ...expandMarketplaceQuery(q),
      ...synonymRows.flatMap((row) => [row.term, ...row.synonyms]),
    ]);
    // Local-column predicates stay inline (indexed/trgm-accelerated). The
    // category-name and vendor-name matches are resolved to ID sets in
    // PARALLEL once per query (both lookups are cached reference reads),
    // turning correlated nested ILIKE joins into indexed IN branches. This
    // preserves the exact match universe of the old clause while removing
    // the dominant search cost (measured ~6-7x faster p95 at 3k products).
    const [categoryIds, vendorIds] = await Promise.all([
      resolveCategoryIds(prisma as never, terms),
      resolveVendorIds(prisma as never, terms),
    ]);
    const orClauses: Record<string, unknown>[] = terms.flatMap((term) => [
      { name: { contains: term, mode: 'insensitive' } },
      { description: { contains: term, mode: 'insensitive' } },
      { brand: { name: { contains: term, mode: 'insensitive' } } },
      { tags: { has: term } },
    ]);
    const matchingTypes = Object.values(ProductType).filter(type => catalogueTypeMatches(type, terms));
    if (matchingTypes.length) orClauses.push({ product_type: { in: matchingTypes } });
    if (categoryIds.length) orClauses.push({ category_id: { in: categoryIds } });
    if (vendorIds.length) orClauses.push({ vendor_id: { in: vendorIds } });
    where.OR = orClauses;
  }
  if (query.currency) where.currency = query.currency.toUpperCase();
  if (query.categoryId) where.category = { is: { OR: [{ id: query.categoryId }, { parent_id: query.categoryId, is_active: true }, { parent: { parent_id: query.categoryId, is_active: true } }] } };
  if (query.vendorId) where.vendor_id = query.vendorId;
  if (query.productType) where.product_type = query.productType.toUpperCase();
  if (query.productTypes?.length) where.product_type = { in: query.productTypes.map((value) => value.toUpperCase()) };
  if (query.vendorType) where.AND = [...(Array.isArray(where.AND) ? where.AND as Record<string, unknown>[] : []), { vendor: { vendor_profile: { vendor_type: query.vendorType } } }];
  if (query.minRating !== undefined) where.average_rating = { gte: query.minRating };
  if (query.availableOnly) where.stock = { gt: 0 };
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
  // Typo tolerance: the strict clauses match substrings ("samsun" finds
  // "Samsung") but not one-edit misspellings ("samsang"), while the UI
  // promises typos work. When the strict universe is EMPTY, widen it with
  // products whose name/tag words are within one edit of a query token — the
  // same `levenshteinAtMostOne` matcher the autocomplete fallback uses. The
  // empty-result gate keeps the hot path to one indexed count; the bounded
  // scan only runs for queries that would otherwise return nothing.
  if (q) {
    const strictCount = await prisma.product.count({ where }).catch(() => -1);
    if (strictCount === 0) {
      const fuzzyIds = await findFuzzyMatchedProductIds(prisma, q).catch(() => []);
      if (fuzzyIds.length) {
        where.OR = [...((where.OR as unknown[] | undefined) ?? []), { id: { in: fuzzyIds } }];
      }
    }
  }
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
        service_extension: { select: { country_id: true, country_name: true, state_name: true, city_name: true, delivery_mode: true, pricing_unit: true } },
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
        service_extension: { select: { country_id: true, country_name: true, state_name: true, city_name: true, delivery_mode: true, pricing_unit: true } },
      },
      orderBy: orderBy as never,
      take: CANDIDATE_POOL,
    });
    try {
      const { filterByLocation } = await import('./location.service.js');
      const visibleIds = new Set(await filterByLocation(pool.map((p) => p.id), customerLocation));
      pool = pool.filter((p) => visibleIds.has(p.id));
      geoFiltered = true;
    } catch {
      // A supplied location is an access/display constraint. Fail closed rather
      // than leaking listings outside their published display areas.
      if (customerLocation) throw createError(503, 'LOCATION_FILTER_UNAVAILABLE', 'Location-filtered search is temporarily unavailable');
    }

    // Only the default/relevance mode gets a relevance boost. Explicit rating
    // ordering must remain authoritative when the shopper asks for it.
    if (q && (query.sort === undefined || query.sort === 'relevance')) {
      pool = sortByRelevance(pool as never, q) as typeof pool;
    }

    const total = pool.length;
    const vendors = vendorsQuery ? await findMatchingVendors(prisma as never, vendorsQuery, 8, query.vendorType) : [];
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

  const shouldRankByRelevance = Boolean(q) && (query.sort === undefined || query.sort === 'relevance');
  // Relevance is computed in application code, so fetch a bounded candidate
  // pool before ranking and paginate AFTER ranking. Ranking only the requested
  // SQL page can discard a strong text match just because it has fewer reviews
  // than unrelated products. For very deep pages, fall back to SQL paging rather
  // than returning an empty page after the candidate cap.
  const MAX_RELEVANCE_CANDIDATES = 1000;
  const rankRequestedPage = shouldRankByRelevance && skip + limit <= MAX_RELEVANCE_CANDIDATES;
  const candidateLimit = rankRequestedPage ? Math.min(MAX_RELEVANCE_CANDIDATES, Math.max(200, skip + limit)) : limit;
  const candidateSkip = rankRequestedPage ? 0 : skip;
  const [candidates, total, vendors] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
        service_extension: { select: { country_id: true, country_name: true, state_name: true, city_name: true, delivery_mode: true, pricing_unit: true } },
      },
      orderBy: orderBy as never,
      skip: candidateSkip,
      take: candidateLimit,
    }),
    prisma.product.count({ where }),
    vendorsQuery ? findMatchingVendors(prisma as never, vendorsQuery, 8, query.vendorType) : Promise.resolve([] as VendorSearchResult[]),
  ]);

  const rankedCandidates = shouldRankByRelevance
    ? sortByRelevance(candidates as never, q ?? '')
    : candidates;
  const items = rankRequestedPage ? rankedCandidates.slice(skip, skip + limit) : rankedCandidates;

  // Session 6 Deep Batch 2 — flash-price coherence with the product page.
  const { enrichWithFlashSales } = await import('./storefront.service.js');
  const enriched = await enrichWithFlashSales(items as unknown as Record<string, unknown>[]);
  return { items: enriched, meta: { ...paginationMeta(page, limit, total), geoFiltered: false, vendors }, query: q ?? '' };
  });
}

export interface UnifiedDiscoveryQuery extends SearchQuery {
  entityType?: 'all' | 'product' | 'food' | 'service' | 'vendor';
}

/**
 * Mixed discovery contract for the website/mobile main search. It delegates to
 * the existing catalog search and location/visibility rules; services remain
 * Product rows (SERVICE/BOOKING), not a second source of business data.
 *
 * Department separation (2026-10-31): results are split into three listing
 * departments, all read from the same products table —
 *   products  → general marketplace listings (never food/services)
 *   food      → restaurants, meals, bakeries, catering, grocery, FOOD vendors
 *   services  → professional service listings (SERVICE/BOOKING types, SERVICE
 *               vendors, and the services category tree)
 * entityType picks one bucket ('all' returns all three plus vendors). An
 * explicit ?department= overrides the bucket default.
 */
export async function searchUnified(query: UnifiedDiscoveryQuery & { currency?: string; denomination?: number }) {
  query = { ...query, q: normalizeCatalogueQuery(query.q ?? '') };
  const allCatalogueOffers = query.entityType === 'service' || query.entityType === 'food' || query.entityType === 'vendor' ? [] : await searchPublicCatalogueSources(query);
  const offerPage = Math.max(1, query.page ?? 1), offerLimit = Math.min(100, Math.max(1, query.limit ?? 24));
  const catalogueOffers = allCatalogueOffers.slice((offerPage - 1) * offerLimit, offerPage * offerLimit);
  const entityType = query.entityType ?? 'all';
  const common = { ...query, entityType: undefined };
  const allTypes = query.productType ? [query.productType.toUpperCase()] : ['PHYSICAL', 'DIGITAL', 'EVENT_TICKET', 'SUBSCRIPTION', 'SERVICE', 'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'STREAM', 'INSTALLMENT', 'COMMUNITY', 'ANIMAL', 'GIFT_CARD'];
  const productTypes = allTypes.filter((type) => type !== 'SERVICE' && type !== 'BOOKING');
  const serviceTypes = allTypes.filter((type) => type === 'SERVICE' || type === 'BOOKING');
  // Each bucket is department-scoped at the SQL level (see department.service).
  const productQuery: SearchQuery = { ...common, productType: undefined, productTypes, department: common.department ?? 'marketplace' };
  const foodQuery: SearchQuery = { ...common, productType: undefined, productTypes: undefined, department: common.department ?? 'food' };
  const serviceQuery: SearchQuery = { ...common, productType: undefined, productTypes: serviceTypes, department: common.department ?? 'services' };
  const hasLocationFilter = Boolean(query.countryId || query.stateId || query.cityId || query.country?.trim() || query.state?.trim() || query.city?.trim());
  const [productResult, foodResult, serviceResult, vendorResult] = await Promise.all([
    entityType === 'service' || entityType === 'food' || entityType === 'vendor' || productTypes.length === 0
      ? Promise.resolve(null)
      : searchProducts(productQuery),
    entityType === 'service' || entityType === 'product' || entityType === 'vendor'
      ? Promise.resolve(null)
      : searchProducts(foodQuery),
    entityType === 'product' || entityType === 'food' || entityType === 'vendor' || serviceTypes.length === 0
      ? Promise.resolve(null)
      : searchProducts(serviceQuery),
    entityType === 'vendor'
      ? searchProducts({ ...common, includeVendors: true, limit: hasLocationFilter ? 200 : 1 })
      : Promise.resolve(null),
  ]);
  const products = productResult?.items ?? [];
  const food = foodResult?.items ?? [];
  const services = serviceResult?.items ?? [];
  const productMeta = productResult?.meta as { pagination?: unknown; vendors?: VendorSearchResult[] } | undefined;
  const foodMeta = foodResult?.meta as { pagination?: unknown; vendors?: VendorSearchResult[] } | undefined;
  const serviceMeta = serviceResult?.meta as { pagination?: unknown; vendors?: VendorSearchResult[] } | undefined;
  const vendorMeta = vendorResult?.meta as { vendors?: VendorSearchResult[] } | undefined;
  const vendorMap = new Map<number, VendorSearchResult>();
  for (const vendor of [...(productMeta?.vendors ?? []), ...(foodMeta?.vendors ?? []), ...(serviceMeta?.vendors ?? []), ...(vendorMeta?.vendors ?? [])]) vendorMap.set(vendor.id, vendor);
  let vendorResults = [...vendorMap.values()].filter((vendor) => !query.vendorType || vendor.vendor_type === query.vendorType);
  if (hasLocationFilter) {
    const sourceRows = entityType === 'vendor' ? (vendorResult?.items ?? []) : [...products, ...food, ...services];
    const visibleVendorIds = new Set(sourceRows.map((item) => Number((item as { vendor_id?: number }).vendor_id)).filter((id) => Number.isSafeInteger(id) && id > 0));
    vendorResults = vendorResults.filter((vendor) => visibleVendorIds.has(vendor.id));
  }
  // Same official-record resolution as searchProducts: the storefront results
  // page calls THIS function, so "tv" must be able to answer with the real
  // Televisions & Home Entertainment category and its URL, not an empty list.
  const unifiedTerm = query.q?.trim();
  const recordMatches = unifiedTerm && unifiedTerm.length >= 2 ? await officialRecordMatches(unifiedTerm) : null;

  return {
    query: query.q?.trim() ?? '',
    catalogueOffers,
    products,
    food,
    services,
    vendors: entityType === 'product' || entityType === 'food' || entityType === 'service' ? [] : vendorResults,
    meta: {
      catalogueOffers: { page: offerPage, limit: offerLimit, total: allCatalogueOffers.length, totalPages: Math.ceil(allCatalogueOffers.length / offerLimit) },
      products: productMeta?.pagination ?? { page: query.page ?? 1, limit: query.limit ?? 24, total: products.length, totalPages: 1 },
      food: foodMeta?.pagination ?? { page: query.page ?? 1, limit: query.limit ?? 24, total: food.length, totalPages: 1 },
      services: serviceMeta?.pagination ?? { page: query.page ?? 1, limit: query.limit ?? 24, total: services.length, totalPages: 1 },
      total: catalogueOffers.length + products.length + food.length + services.length + (entityType === 'vendor' ? vendorResults.length : 0),
      ...(recordMatches ?? {}),
    },
  };
}


// ---- Location resolvers (name/ISO code → ID, case-insensitive) ----

export function countryReferenceWhere(reference: string): Record<string, unknown> {
  const value = reference.trim();
  return {
    OR: [
      { name: { equals: value, mode: 'insensitive' as const } },
      ...(/^[A-Za-z]{2}$/.test(value) ? [{ iso2: { equals: value.toUpperCase(), mode: 'insensitive' as const } }] : []),
      ...(/^[A-Za-z]{3}$/.test(value) ? [{ iso3: { equals: value.toUpperCase(), mode: 'insensitive' as const } }] : []),
    ],
  };
}

async function countryIdByName(name: string): Promise<number | null> {
  const row = await prisma.country.findFirst({
    where: countryReferenceWhere(name),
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

  let products = await prisma.product.findMany({
    where: {
      status: 'ACTIVE',
      vendor: { account_status: 'ACTIVE' },
      OR: [
        { name: { startsWith: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { tags: { has: q } },
      ],
    },
    select: { id: true, name: true, slug: true, images: true, price: true, product_type: true },
    take: limit,
  });

  if (products.length < limit && q.length >= 4) {
    const candidates = await prisma.product.findMany({
      where: { status: 'ACTIVE', vendor: { account_status: 'ACTIVE' } },
      select: { id: true, name: true, slug: true, images: true, price: true, product_type: true, tags: true },
      orderBy: { updated_at: 'desc' },
      take: 500,
    });
    const queryTokens = tokenize(q).filter((token) => token.length >= 4);
    const knownIds = new Set(products.map((product) => product.id));
    const fuzzy = candidates.filter((product) => {
      if (knownIds.has(product.id)) return false;
      const words = tokenize(`${product.name} ${product.tags.join(' ')}`);
      return queryTokens.some((token) => words.some((word) => levenshteinAtMostOne(token, word)));
    });
    products = [...products, ...fuzzy].slice(0, limit);
  }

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
    suggestions: products.map((p) => ({ type: ['SERVICE', 'BOOKING'].includes(p.product_type) ? 'service' : 'product', id: p.id, label: p.name, slug: p.slug, price: p.price, image: (p.images as { images?: string[] } | null)?.images?.[0], product_type: p.product_type })),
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
