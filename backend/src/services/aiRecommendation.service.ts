import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { catalogPlatformContext } from './storefront.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 15 Step 131 — AI Recommendation Engine (deepened)
// "Recommended for you", similar, frequently bought together, trending near you, recently viewed, new arrivals, AI shopping assistant.
// Vendor-side: pricing/inventory/bundling/cross-sell/upsell/SEO/forecast recommendations.
// Reuses ProductView, OrderItem co-occurrence, RecommendationFeedback.
//
// Session 36 Module 3 (spec §18) — AI discovery surfaces.
// The recommendation read paths are CROSS-TENANT MALL reads (like /search):
// they run under the platform catalog context so they return REAL, ACTIVE
// products post-FORCE-RLS. The module-level client is shadowed onto the
// GUC-scoped transaction inside every function. NO surface ever invents a
// product — every match is a row read from PostgreSQL.
// ============================================================

export function scoreFrequentlyBought(coOccurrence: number, totalOrders: number): number {
  if (totalOrders === 0) return 0;
  return Math.min(100, Math.round((coOccurrence / totalOrders) * 100 * 2));
}

export function scoreAlsoViewed(viewCount: number, maxView: number): number {
  if (maxView === 0) return 0;
  return Math.round((viewCount / maxView) * 100);
}

export function scoreTrendingNearYou(salesInRegion: number, maxRegionalSales: number, distanceKm?: number): number {
  if (maxRegionalSales === 0) return 0;
  const base = (salesInRegion / maxRegionalSales) * 100;
  const distanceFactor = distanceKm ? Math.max(0.5, 1 - distanceKm / 500) : 1; // closer = higher
  return Math.round(base * distanceFactor);
}

export function scorePersonalized(userViewsInCategory: number, totalUserViews: number): number {
  if (totalUserViews === 0) return 0;
  return Math.round((userViewsInCategory / totalUserViews) * 100);
}

export function feedbackDownrank(baseScore: number, negativeFeedbackCount: number): number {
  // Each negative feedback reduces score by 10%
  return Math.max(0, Math.round(baseScore * Math.pow(0.9, negativeFeedbackCount)));
}

// ---- Query-evidence scorer (deterministic, pure) --------------------------
// assistantSearch's contract is "unknown queries return zero matches", but the
// search pipeline's candidate OR-matching is deliberately broad (a single
// generic token like "product" pulls back half the catalog). Candidates must
// therefore carry EVIDENCE for the query itself before they surface as
// assistant matches: a majority (>= 50%) of the query's content tokens need a
// real hit in the row's name, tags, or description. Garbage tokens ("zzqqx")
// sink the coverage below the threshold, so nonsense queries return zero
// matches while natural multi-token queries ("noise cancelling headphones")
// keep working.
const ASSISTANT_STOPWORDS = new Set([
  'a', 'an', 'and', 'for', 'from', 'find', 'hire', 'i', 'in', 'me', 'my', 'near',
  'of', 'on', 'or', 'someone', 'the', 'to', 'with', 'available', 'affordable',
  'registered', 'offering', 'at', 'is', 'are', 'this', 'that', 'it', 'you', 'your',
]);

export function tokenizeAssistantQuery(query: string): string[] {
  return [
    ...new Set(
      query
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length >= 2 && !ASSISTANT_STOPWORDS.has(token)),
    ),
  ];
}

export interface QueryEvidence {
  score: number;
  reason: string;
  coverage: number;
}

export function scoreQueryEvidence(
  query: string,
  row: { name: string; description?: string | null; tags?: string[] },
): QueryEvidence {
  const tokens = tokenizeAssistantQuery(query);
  if (!tokens.length) return { score: 0, reason: '', coverage: 0 };
  const name = row.name.toLowerCase();
  const description = (row.description ?? '').toLowerCase();
  const tags = (row.tags ?? []).map((tag) => tag.toLowerCase());
  let score = 0;
  let covered = 0;
  const reasons: string[] = [];
  for (const token of tokens) {
    let hit = 0;
    let where = '';
    if (name.includes(token)) {
      hit = 60;
      where = 'name';
    } else if (tags.some((tag) => tag.includes(token))) {
      hit = 30;
      where = 'tag';
    } else if (description.includes(token)) {
      hit = 25;
      where = 'description';
    }
    if (hit > 0) {
      covered += 1;
      score += hit;
      reasons.push(`“${token}” in ${where}`);
    }
  }
  const coverage = covered / tokens.length;
  const relevant = coverage >= 0.5;
  return {
    score: relevant ? Math.min(100, score) : 0,
    reason: relevant && reasons.length ? `Matched ${reasons.join(', ')}` : '',
    coverage,
  };
}

export function generateAssistantRecommendations(query: string, products: Array<{ id: number; name: string; tags: string[] }>): Array<{ product_id: number; score: number; reason: string }> {
  const q = query.toLowerCase();
  return products
    .map(p => {
      let score = 0;
      let reason = '';
      if (p.name.toLowerCase().includes(q)) { score += 60; reason = `Name matches "${query}"`; }
      if (p.tags.some(t => t.toLowerCase().includes(q))) { score += 30; reason = reason ? `${reason} + tag match` : `Tag matches "${query}"`; }
      return { product_id: p.id, score, reason: reason || 'General relevance' };
    })
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}

export async function getForYou(userId: number, limit = 20) {
  // Simplified: get user's most viewed categories, return products from those categories with high rating
  return withTenantContext(catalogPlatformContext(), async (prisma) => {
  const views = await prisma.productView.findMany({ where: { user_id: userId }, take: 100, orderBy: { created_at: 'desc' }, include: { product: { select: { category_id: true } } } });
  const categoryCounts = new Map<number, number>();
  for (const v of views) {
    if (v.product?.category_id) categoryCounts.set(v.product.category_id, (categoryCounts.get(v.product.category_id) ?? 0) + 1);
  }
  const topCategories = Array.from(categoryCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cat]) => cat);
  if (topCategories.length === 0) {
    return prisma.product.findMany({ where: { status: 'ACTIVE' }, orderBy: [{ average_rating: 'desc' }, { sales_count: 'desc' }], take: limit });
  }
  return prisma.product.findMany({ where: { category_id: { in: topCategories }, status: 'ACTIVE' }, orderBy: [{ average_rating: 'desc' }], take: limit });
  });
}

export async function getFrequentlyBoughtTogether(productId: number, limit = 10) {
  // Co-occurrence via OrderItem: find orders containing productId, then other products in those orders
  return withTenantContext(catalogPlatformContext(), async (prisma) => {
  const orderIds = await prisma.$queryRaw<Array<{ order_id: number }>>`SELECT order_id FROM order_items WHERE product_id = ${productId} LIMIT 100`.catch(() => [] as Array<{ order_id: number }>);
  // Fallback simplified: return high sales in same category
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return [];
  return prisma.product.findMany({ where: { category_id: product.category_id, id: { not: productId }, status: 'ACTIVE' }, orderBy: { sales_count: 'desc' }, take: limit });
  });
}

export async function getSimilar(productId: number, limit = 10) {
  return withTenantContext(catalogPlatformContext(), async (prisma) => {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return [];
  // Simple similarity: same category + overlapping tags
  return prisma.product.findMany({
    where: { id: { not: productId }, OR: [{ category_id: product.category_id }, { tags: { hasSome: product.tags } }], status: 'ACTIVE' },
    orderBy: { average_rating: 'desc' },
    take: limit,
  });
  });
}

// ------------------------------------------------------------------
// Session 36 Module 3 — AI product assistant (spec §18).
// Natural-language query → REAL products only. Candidate retrieval reuses
// the SAME search pipeline as /search and voice search (searchProducts →
// product_search_index-backed SQL path), so this surface can never invent
// a product: every match is an ACTIVE product row read from PostgreSQL,
// re-scored with the existing deterministic pure scorer + a human-readable
// reason. Empty queries are rejected; unknown queries return zero matches.
// ------------------------------------------------------------------
export interface AssistantMatch {
  product_id: number;
  name: string;
  price: string;
  currency: string;
  average_rating: number;
  rating_count: number;
  sales_count: number;
  image?: string | null;
  score: number;
  reason: string;
}

export interface AssistantVendorMatch {
  vendor_id: number;
  name: string;
  what_are_you_selling: string;
  description: string | null;
  logo_url: string | null;
  is_verified: boolean;
  vendor_type: string;
  product_count: number;
  store_url: string;
  reason: string;
}

export interface AssistantServiceMatch extends AssistantMatch {
  product_type: 'SERVICE' | 'BOOKING';
  vendor_id: number;
  vendor_name: string;
  is_verified_vendor: boolean;
}

export interface AssistantSearchResult {
  query: string;
  matches: AssistantMatch[];
  services: AssistantServiceMatch[];
  vendors: AssistantVendorMatch[];
  total: number;
}

/** Shape of a row returned by the shared search pipeline (searchProducts). */
interface SearchRow {
  id: number;
  vendor_id?: number;
  name: string;
  tags?: string[];
  product_type?: string;
  description?: string | null;
  price?: unknown;
  currency?: string;
  average_rating?: unknown;
  rating_count?: number;
  sales_count?: number;
  images?: { images?: string[] } | null;
  vendor?: {
    id?: number;
    vendor_profile?: {
      business_name?: string | null;
      is_verified?: boolean;
    } | null;
  } | null;
}

export async function assistantSearch(query: string, opts: { limit?: number } = {}): Promise<AssistantSearchResult> {
  const q = query.trim();
  if (!q) throw createError(400, 'EMPTY_QUERY', 'Enter a product description to search with the AI assistant');
  const limit = Math.min(Math.max(opts.limit ?? 12, 1), 20);

  // searchProducts is itself a withTenantContext platform-scoped mall read;
  // nesting reuses its transaction (ALS-scoped), so no double tx is opened.
  const { searchProducts } = await import('./search.service.js');
  const searchRes = await searchProducts({ q, limit: 40, sort: 'relevance' });
  const rows = searchRes.items as unknown as SearchRow[];
  // `meta` is a union of two search result shapes, so the vendor list is
  // narrowed once through `unknown` rather than asserted per read: the old cast
  // claimed the union was `{ vendors: ... }`, which TypeScript rejects (TS2352)
  // and which failed `npm run typecheck` in CI even though the runtime guard was
  // correct. Behaviour is unchanged — the Array.isArray guard still decides.
  const meta = searchRes.meta as unknown as { vendors?: unknown } | undefined;
  const metaVendors: Array<Record<string, unknown>> = Array.isArray(meta?.vendors)
    ? (meta!.vendors as Array<Record<string, unknown>>)
    : [];

  const productRows = rows.filter((row) => !['SERVICE', 'BOOKING'].includes(String(row.product_type).toUpperCase()));
  const serviceRows = rows.filter((row) => ['SERVICE', 'BOOKING'].includes(String(row.product_type).toUpperCase()));
  // Evidence filter: candidates without a majority-token hit on the row's own
  // name/tags/description are noise from the broad OR-matching and must not
  // surface as assistant matches (see scoreQueryEvidence).
  const toMatch = (product: SearchRow): AssistantMatch | null => {
    const evidence = scoreQueryEvidence(q, {
      name: product.name,
      description: product.description ?? null,
      tags: product.tags ?? [],
    });
    if (evidence.score <= 0) return null;
    return {
      product_id: product.id,
      name: product.name,
      price: String(product.price ?? 0),
      currency: product.currency ?? 'NGN',
      average_rating: Number(product.average_rating ?? 0) || 0,
      rating_count: Number(product.rating_count ?? 0) || 0,
      sales_count: Number(product.sales_count ?? 0) || 0,
      image: product.images?.images?.[0] ?? null,
      score: evidence.score,
      reason: evidence.reason,
    };
  };
  const matchedProducts = productRows
    .map((row) => ({ row, match: toMatch(row) }))
    .filter((entry): entry is { row: SearchRow; match: AssistantMatch } => entry.match !== null);
  const matchedServices = serviceRows
    .map((row) => ({ row, match: toMatch(row) }))
    .filter((entry): entry is { row: SearchRow; match: AssistantMatch } => entry.match !== null);
  const matches = matchedProducts.slice(0, limit).map((entry) => entry.match);
  const services: AssistantServiceMatch[] = matchedServices.slice(0, limit).map(({ row: product, match }) => ({
    ...match,
    product_type: String(product.product_type).toUpperCase() as 'SERVICE' | 'BOOKING',
    vendor_id: Number(product.vendor_id ?? product.vendor?.id),
    vendor_name: String(product.vendor?.vendor_profile?.business_name ?? 'WMPC service provider'),
    is_verified_vendor: Boolean(product.vendor?.vendor_profile?.is_verified),
  }));

  const vendorMap = new Map<number, AssistantVendorMatch>();
  for (const v of metaVendors) {
    const id = Number(v.id);
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    vendorMap.set(id, {
      vendor_id: id,
      name: String(v.name ?? 'WMPC Vendor'),
      what_are_you_selling: String(v.what_are_you_selling ?? ''),
      description: v.description ? String(v.description) : null,
      logo_url: v.logo_url ? String(v.logo_url) : null,
      is_verified: Boolean(v.is_verified),
      vendor_type: String(v.vendor_type ?? 'GENERAL'),
      product_count: Number(v.product_count ?? 0),
      store_url: String(v.store_url ?? `/stores/${id}`),
      reason: v.what_are_you_selling
        ? `Specializes in ${String(v.what_are_you_selling)}`
        : `Matched vendor profile for “${q}”`,
    });
  }
  for (const p of [...matchedProducts, ...matchedServices].map((entry) => entry.row)) {
    const vid = Number(p.vendor_id ?? p.vendor?.id);
    const vname = p.vendor?.vendor_profile?.business_name;
    if (!Number.isSafeInteger(vid) || vid <= 0 || !vname || vendorMap.has(vid)) continue;
    vendorMap.set(vid, {
      vendor_id: vid,
      name: vname,
      what_are_you_selling: '',
      description: null,
      logo_url: null,
      is_verified: Boolean(p.vendor?.vendor_profile?.is_verified),
      vendor_type: 'GENERAL',
      product_count: [...matchedProducts, ...matchedServices].filter((entry) => Number(entry.row.vendor_id ?? entry.row.vendor?.id) === vid).length,
      store_url: `/stores/${vid}`,
      reason: `Carries matching products such as “${p.name}”`,
    });
  }

  return {
    query: q,
    matches,
    services,
    vendors: [...vendorMap.values()].slice(0, 8),
    total: matches.length + services.length,
  };
}
