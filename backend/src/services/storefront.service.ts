import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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
  rng: () => number = Math.random
): T[] {
  const remaining = products.map((p) => ({ p, w: computeWeight(p) }));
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

function cacheKey(limit: number, categoryId?: number, template?: string): string {
  return `feed:${template || 'all'}:${categoryId || 'all'}:${limit}`;
}

/**
 * Return up to `limit` products in a freshly weighted-shuffled order.
 * Caches the ordered id list briefly so a single page render (and concurrent
 * reads) are stable, but each new visit re-shuffles.
 */
export async function getStorefrontFeed(opts: {
  limit?: number;
  categoryId?: number;
  template?: string;
} = {}): Promise<{ items: (WeightableProduct & Record<string, unknown>)[]; shuffled: boolean }> {
  const limit = Math.min(48, Math.max(1, opts.limit || 16));
  const key = cacheKey(limit, opts.categoryId, opts.template);

  const cached = shuffleCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { items: cached.orderedIds.map((id) => cached.byId.get(id)!).slice(0, limit), shuffled: true };
  }

  const products = await prisma.product.findMany({
    where: { status: 'ACTIVE', ...(opts.categoryId ? { category_id: opts.categoryId } : {}) },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
    },
    take: 200, // candidate pool, then shuffle + slice
    orderBy: { created_at: 'desc' },
  });

  if (products.length === 0) return { items: [], shuffled: false };

  const shuffled = weightedShuffle(products as unknown as WeightableProduct[]).slice(0, limit);
  const byId = new Map<number, WeightableProduct & Record<string, unknown>>();
  for (const p of shuffled) byId.set((p as { id: number }).id, p as WeightableProduct & Record<string, unknown>);

  shuffleCache.set(key, {
    orderedIds: shuffled.map((p) => (p as { id: number }).id),
    byId,
    expiresAt: Date.now() + SHUFFLE_CACHE_TTL_MS,
  });

  return { items: shuffled as (WeightableProduct & Record<string, unknown>)[], shuffled: true };
}

/**
 * Invalidate the cached shuffle (e.g. after a product status change or for
 * admin "re-shuffle now").
 */
export function invalidateShuffleCache(): void {
  shuffleCache.clear();
}

// ---- Product recommendations (Step 30 — product detail page) ----
// "customers also viewed" style: same category → same vendor → shared tags,
// excluding the current product. Reuses the existing Product model only.

export async function getRecommendations(productId: number, limit = 6) {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, category_id: true, vendor_id: true, tags: true },
  });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');

  const take = Math.min(12, Math.max(1, limit));

  // Score candidates: 3 pts same category, 2 pts same vendor, 1 pt per shared tag.
  // Done in app over a bounded candidate set to stay DB-portable (no PG-specific SQL).
  const candidates = await prisma.product.findMany({
    where: {
      status: 'ACTIVE',
      id: { not: productId },
      OR: [
      ...(product.category_id ? [{ category_id: product.category_id }] : []),
        { vendor_id: product.vendor_id },
        ...(product.tags.length ? [{ tags: { hasSome: product.tags } }] : []),
      ],
    },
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
}

// ---- Multi-homepage template system (admin-controlled switching) ----

export async function listHomepages(includeArchived = false) {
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
}

/**
 * Resolve the active homepage. Resolution order: the row flagged is_active →
 * the is_default row → the first non-archived row. Never throws if the table
 * is empty (storefront falls back to a sensible default client-side).
 */
export async function getActiveHomepage() {
  const active = await prisma.homepage.findFirst({
    where: { is_active: true, is_archived: false },
  });
  if (active) return active;

  const def = await prisma.homepage.findFirst({
    where: { is_default: true, is_archived: false },
  });
  if (def) return def;

  return prisma.homepage.findFirst({ where: { is_archived: false }, orderBy: { id: 'asc' } });
}

/**
 * Admin-controlled template switch: exactly one homepage is active at a time.
 * Implemented as a single transaction that clears the previous active flag
 * (and its activator link) and sets the chosen one. Audit-logged by the
 * controller.
 */
export async function activateHomepage(homepageId: number, adminId: number) {
  const target = await prisma.homepage.findUnique({ where: { id: homepageId } });
  if (!target) throw createError(404, 'NOT_FOUND', 'Homepage not found');
  if (target.is_archived) throw createError(400, 'HOMEPAGE_ARCHIVED', 'Archived homepages cannot be activated');

  await prisma.$transaction([
    // Clear any existing active/activator links
    prisma.homepage.updateMany({ where: { is_active: true }, data: { is_active: false } }),
    prisma.homepage.updateMany({ where: { activated_by: { not: null } }, data: { activated_by: null } }),
    // Activate the target
    prisma.homepage.update({ where: { id: homepageId }, data: { is_active: true, activated_by: adminId } }),
  ]);

  return prisma.homepage.findUnique({ where: { id: homepageId } });
}

/** Guard helper used by controllers to validate a config patch payload. */
export function validateHomepageConfig(input: unknown): Prisma.InputJsonValue {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw createError(400, 'INVALID_CONFIG', 'Homepage config must be a JSON object');
  }
  return input as Prisma.InputJsonValue;
}
