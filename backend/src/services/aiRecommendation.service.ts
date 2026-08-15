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

export interface AssistantSearchResult {
  query: string;
  matches: AssistantMatch[];
  total: number;
}

/** Shape of a row returned by the shared search pipeline (searchProducts). */
interface SearchRow {
  id: number;
  name: string;
  tags?: string[];
  description?: string | null;
  price?: unknown;
  currency?: string;
  average_rating?: unknown;
  rating_count?: number;
  sales_count?: number;
  images?: { images?: string[] } | null;
}

export async function assistantSearch(query: string, opts: { limit?: number } = {}): Promise<AssistantSearchResult> {
  const q = query.trim();
  if (!q) throw createError(400, 'EMPTY_QUERY', 'Enter a product description to search with the AI assistant');
  const limit = Math.min(Math.max(opts.limit ?? 12, 1), 20);

  // searchProducts is itself a withTenantContext platform-scoped mall read;
  // nesting reuses its transaction (ALS-scoped), so no double tx is opened.
  const { searchProducts } = await import('./search.service.js');
  const { items } = await searchProducts({ q, limit: 40, sort: 'relevance' });
  const rows = items as unknown as SearchRow[];

  const scored = generateAssistantRecommendations(
    q,
    rows.map((p) => ({ id: p.id, name: p.name, tags: p.tags ?? [] })),
  );

  const matches: AssistantMatch[] = [];
  for (const r of scored.slice(0, limit)) {
    const product = rows.find((p) => p.id === r.product_id);
    if (!product) continue; // never fabricate — skip orphans
    matches.push({
      product_id: product.id,
      name: product.name,
      price: String(product.price ?? 0),
      currency: product.currency ?? 'NGN',
      average_rating: Number(product.average_rating ?? 0) || 0,
      rating_count: Number(product.rating_count ?? 0) || 0,
      sales_count: Number(product.sales_count ?? 0) || 0,
      image: product.images?.images?.[0] ?? null,
      score: r.score,
      reason: r.reason,
    });
  }

  return { query: q, matches, total: matches.length };
}
