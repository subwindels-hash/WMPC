import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 192 — Advanced Product Discovery (Part XVI proper
// implementation, 2026-08-15). Similar-product and
// frequently-purchased-with discovery:
//   - persisted pair tables (similar_products,
//     frequently_purchased_withs) rebuilt from REAL order history by
//     recomputeDiscovery() — never invented;
//   - read paths fall back to deterministic on-the-fly computation
//     (same-category tag overlap / live order-item co-occurrence) when
//     the tables are empty, so the endpoints always answer from data.
// Tenant-scoped: reads run under the caller's tenant context; the
// recompute writer stamps every pair with its product's tenant.
// ============================================================

export function discoveryPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'productDiscovery.platform',
    requestId: undefined,
  };
}

/* ------------------------------------------------------------------ *
 * Pure core (unit-testable).
 * ------------------------------------------------------------------ */

/** Jaccard-style tag-overlap score between two products' tag sets. */
export function tagOverlapScore(tagsA: string[], tagsB: string[]): number {
  if (!tagsA.length || !tagsB.length) return 0;
  const setB = new Set(tagsB);
  const common = tagsA.filter((t) => setB.has(t)).length;
  const union = new Set([...tagsA, ...tagsB]).size;
  return union ? common / union : 0;
}

export interface DiscoveryProduct {
  id: number;
  category_id?: number | null;
  tags?: string[];
  name?: string;
  price?: number | null;
}

/**
 * Deterministic similar-product ranking: same category first (boost 1.0),
 * then tag overlap; tie-break by id for stable output.
 */
export function rankSimilar(anchor: DiscoveryProduct, candidates: DiscoveryProduct[], limit = 10): Array<{ product_id: number; score: number }> {
  return candidates
    .filter((c) => c.id !== anchor.id)
    .map((c) => {
      const sameCategory = anchor.category_id != null && c.category_id === anchor.category_id ? 1 : 0;
      const overlap = tagOverlapScore(anchor.tags ?? [], c.tags ?? []);
      return { product_id: c.id, score: sameCategory * 0.5 + overlap * 0.5 };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.product_id - b.product_id)
    .slice(0, limit);
}

/**
 * Order-item co-occurrence: count how often each pair of distinct products
 * appears in the same order. `orders` is an array of arrays of product ids.
 */
export function cooccurrence(orders: Array<Array<number>>): Array<{ product_id: number; paired_product_id: number; frequency: number }> {
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const items of orders) {
    const uniq = [...new Set(items)].sort((a, b) => a - b);
    for (let i = 0; i < uniq.length; i++) {
      for (let j = i + 1; j < uniq.length; j++) {
        const a = uniq[i];
        const b = uniq[j];
        const key = `${a}:${b}`;
        const rev = `${b}:${a}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
        seen.add(rev);
      }
    }
  }
  const out: Array<{ product_id: number; paired_product_id: number; frequency: number }> = [];
  for (const [key, frequency] of counts) {
    const [a, b] = key.split(':').map(Number);
    out.push({ product_id: a, paired_product_id: b, frequency });
  }
  return out.sort((x, y) => y.frequency - x.frequency || x.product_id - y.product_id || x.paired_product_id - y.paired_product_id);
}

/* ------------------------------------------------------------------ *
 * Reads.
 * ------------------------------------------------------------------ */

/** All ACTIVE products (for fallback ranking) — platform-scoped mall read. */
async function allActiveProducts(): Promise<Array<{ id: number; category_id: number | null; tags: string[] }>> {
  return withTenantContext(discoveryPlatformContext(), async (dbtx) =>
    dbtx.product.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, category_id: true, tags: true },
      take: 500,
    }),
  );
}

/** Orders → product-id lists (platform-scoped; recompute/fallback use). */
async function recentOrderItems(limit = 500): Promise<Array<Array<number>>> {
  return withTenantContext(discoveryPlatformContext(), async (dbtx) => {
    const orders = await dbtx.order.findMany({
      where: { status: { notIn: ['CANCELLED'] } },
      orderBy: { created_at: 'desc' },
      take: limit,
      select: { items: { select: { product_id: true } } },
    });
    return orders.map((o) => o.items.map((i) => i.product_id));
  });
}

export async function similarProducts(productId: number, limit = 10) {
  const rows = await withTenantContext(discoveryPlatformContext(), async (dbtx) =>
    dbtx.similarProduct.findMany({
      where: { product_id: productId },
      orderBy: { score: 'desc' },
      take: limit,
    }),
  );
  if (rows.length) {
    return { source: 'persisted' as const, pairs: rows.map((r) => ({ product_id: r.similar_product_id, score: r.score })) };
  }
  const [anchor, candidates] = await Promise.all([
    withTenantContext(discoveryPlatformContext(), async (dbtx) =>
      dbtx.product.findUnique({ where: { id: productId }, select: { id: true, category_id: true, tags: true, status: true } }),
    ),
    allActiveProducts(),
  ]);
  if (!anchor || anchor.status !== 'ACTIVE') throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found or not active');
  const pairs = rankSimilar(anchor as DiscoveryProduct, candidates as DiscoveryProduct[], limit);
  return { source: 'computed' as const, pairs };
}

export async function frequentlyPurchasedWith(productId: number, limit = 10) {
  const rows = await withTenantContext(discoveryPlatformContext(), async (dbtx) =>
    dbtx.frequentlyPurchasedWith.findMany({
      where: { product_id: productId },
      orderBy: { frequency: 'desc' },
      take: limit,
    }),
  );
  if (rows.length) {
    return { source: 'persisted' as const, pairs: rows.map((r) => ({ product_id: r.paired_product_id, frequency: r.frequency })) };
  }
  const orders = await recentOrderItems();
  const pairs = cooccurrence(orders).filter((p) => p.product_id === productId || p.paired_product_id === productId).slice(0, limit);
  return {
    source: 'computed' as const,
    pairs: pairs.map((p) => ({ product_id: p.product_id === productId ? p.paired_product_id : p.product_id, frequency: p.frequency })),
  };
}

/* ------------------------------------------------------------------ *
 * Recompute (admin maintenance writer) — rebuilds both pair tables from
 * REAL order history + the live catalog. Idempotent: upserts pairs,
 * stamps each row with its product's tenant.
 * ------------------------------------------------------------------ */
export async function recomputeDiscovery(limitOrders = 1000) {
  const [orders, products] = await Promise.all([
    recentOrderItems(limitOrders),
    allActiveProducts(),
  ]);

  const tenantOf = new Map<number, number | null>();
  await withTenantContext(discoveryPlatformContext(), async (dbtx) => {
    const rows = await dbtx.product.findMany({ select: { id: true, tenant_id: true } });
    for (const r of rows) tenantOf.set(r.id, r.tenant_id ?? null);
  });

  const pairs = cooccurrence(orders);
  const similar = new Map<string, number>();
  for (const p of products) {
    for (const s of rankSimilar(p as DiscoveryProduct, products as DiscoveryProduct[], 20)) {
      const key = `${p.id}:${s.product_id}`;
      similar.set(key, s.score);
    }
  }

  const result = await withTenantContext(discoveryPlatformContext(), async (dbtx) => {
    let upserted = 0;
    for (const pair of pairs.slice(0, 2000)) {
      const tenant = tenantOf.get(pair.product_id) ?? null;
      await dbtx.frequentlyPurchasedWith.upsert({
        where: { product_id_paired_product_id: { product_id: pair.product_id, paired_product_id: pair.paired_product_id } },
        create: { tenant_id: tenant, product_id: pair.product_id, paired_product_id: pair.paired_product_id, frequency: pair.frequency },
        update: { frequency: pair.frequency, tenant_id: tenant },
      });
      upserted += 1;
    }
    let similarUpserted = 0;
    for (const [key, score] of similar) {
      const [a, b] = key.split(':').map(Number);
      const tenant = tenantOf.get(a) ?? null;
      await dbtx.similarProduct.upsert({
        where: { product_id_similar_product_id: { product_id: a, similar_product_id: b } },
        create: { tenant_id: tenant, product_id: a, similar_product_id: b, score },
        update: { score, tenant_id: tenant },
      });
      similarUpserted += 1;
    }
    return { similar: similarUpserted, frequently_purchased: upserted };
  });

  return { source_orders: orders.length, ...result };
}

