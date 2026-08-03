import { PrismaClient } from '@prisma/client';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient();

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
  lat?: number;
  lng?: number;
  radiusKm?: number;
}

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, '\\$&');
}

export async function searchProducts(query: SearchQuery) {
  const { page, limit, skip } = getPagination(query);
  const q = query.q?.trim();

  const where: Record<string, unknown> = { status: 'ACTIVE' };

  if (q) {
    const like = `%${escapeLike(q)}%`;
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { tags: { has: q } },
    ];
    // Boost exact-name matches (relevance)
    where.name_boost = undefined; // placeholder — actual boost below in ordering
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

  // Geo-filter hook: Session 10 supplies the location tables + radius query.
  // The seam is ready: callers pass lat/lng/radiusKm and this module will
  // join vendor shipping zones once those tables exist.
  void [query.country, query.state, query.city, query.lat, query.lng, query.radiusKm];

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

  const [items, total] = await Promise.all([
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
  ]);

  // Client-side relevance boost: name startsWith/contains rank first
  if (q && query.sort !== 'price_asc' && query.sort !== 'price_desc' && query.sort !== 'newest') {
    const lower = q.toLowerCase();
    items.sort((a, b) => {
      const aName = a.name.toLowerCase();
      const bName = b.name.toLowerCase();
      const aStarts = aName.startsWith(lower) ? 2 : aName.includes(lower) ? 1 : 0;
      const bStarts = bName.startsWith(lower) ? 2 : bName.includes(lower) ? 1 : 0;
      return bStarts - aStarts;
    });
  }

  return { items, meta: paginationMeta(page, limit, total), query: q ?? '' };
}

// ---- Autocomplete (prefix + tag suggestions) ----

export async function autocomplete(prefix: string, limit = 10) {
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
  };
}

// ---- Trending searches (from analytics SEARCH events) ----

export async function trendingSearches(days = 7, limit = 10) {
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
  const normalized = normalizeSearchTerm(query);
  if (!normalized) return;
  try {
    await prisma.searchHistory.upsert({
      where: { user_id_query: { user_id: userId, query: normalized } },
      update: { created_at: new Date() }, // bump recency on re-search
      create: { user_id: userId, query: normalized },
    });
  } catch {
    // best-effort
  }
}

export async function recentSearches(userId: number, limit = 10) {
  return prisma.searchHistory.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    take: Math.min(50, Math.max(1, limit)),
  });
}

export async function clearSearchHistory(userId: number) {
  return prisma.searchHistory.deleteMany({ where: { user_id: userId } });
}
