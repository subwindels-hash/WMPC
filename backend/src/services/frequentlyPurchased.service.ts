import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 192 — Frequently Purchased Together
// Analytics-driven cross-sell: finds products frequently bought
// together with a given product based on order history.
// ============================================================

export function frequentlyPurchasedPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'frequentlyPurchased.service',
    requestId: undefined,
  };
}

export interface FrequentlyPurchasedResult {
  id: number;
  name: string;
  slug: string;
  price: number;
  images: any;
  frequency: number;
  confidence: number;
  averageRating?: number;
  salesCount?: number;
}

// ---- Find frequently purchased together ----

export async function findFrequentlyPurchasedWith(
  productId: number,
  opts: { limit?: number } = {}
): Promise<FrequentlyPurchasedResult[]> {
  const limit = opts.limit ?? 6;

  return withTenantContext(frequentlyPurchasedPlatformContext(), async (dbtx) => {
    const p = dbtx;

    // Check cached results first
    const cached = await p.frequentlyPurchasedWith.findMany({
      where: { product_id: productId },
      orderBy: { frequency: 'desc' },
      take: limit,
      include: {
        purchasedWith: {
          include: {
            category: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (cached.length > 0) {
      return cached.map((c) => ({
        id: c.purchasedWith.id,
        name: c.purchasedWith.name,
        slug: c.purchasedWith.slug,
        price: Number(c.purchasedWith.price),
        images: c.purchasedWith.images,
        frequency: c.frequency,
        confidence: Number(c.confidence),
        averageRating: Number(c.purchasedWith.average_rating),
        salesCount: c.purchasedWith.sales_count,
      }));
    }

    // Compute on-the-fly: find orders containing this product, then find other products in those orders
    const orderItems = await p.orderItem.findMany({
      where: { product_id: productId },
      select: { order_id: true },
      take: 500,
    });

    const orderIds = [...new Set(orderItems.map((o) => o.order_id))];
    if (orderIds.length === 0) return [];

    const otherItems = await p.orderItem.findMany({
      where: {
        order_id: { in: orderIds },
        product_id: { not: productId },
      },
      include: {
        product: {
          include: {
            category: { select: { id: true, name: true } },
          },
        },
      },
      take: 1000,
    });

    // Count co-occurrence frequency
    const freqMap = new Map<number, { count: number; product: typeof otherItems[0]['product'] }>();
    for (const item of otherItems) {
      const existing = freqMap.get(item.product_id);
      if (existing) {
        existing.count += 1;
      } else if (item.product.status === 'ACTIVE') {
        freqMap.set(item.product_id, { count: 1, product: item.product });
      }
    }

    const results = [...freqMap.entries()]
      .map(([id, data]) => ({
        id,
        count: data.count,
        confidence: Math.round((data.count / orderIds.length) * 100) / 100,
        product: data.product,
      }))
      .filter((r) => r.product && r.product.status === 'ACTIVE')
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);

    // Cache results
    for (const result of results) {
      try {
        await p.frequentlyPurchasedWith.upsert({
          where: {
            product_id_purchased_with_product_id: {
              product_id: productId,
              purchased_with_product_id: result.id,
            },
          },
          update: { frequency: result.count, confidence: result.confidence, calculated_at: new Date() },
          create: {
            product_id: productId,
            purchased_with_product_id: result.id,
            frequency: result.count,
            confidence: result.confidence,
          },
        });
      } catch {
        // best-effort
      }
    }

    return results.map((r) => ({
      id: r.product.id,
      name: r.product.name,
      slug: r.product.slug,
      price: Number(r.product.price),
      images: r.product.images,
      frequency: r.count,
      confidence: r.confidence,
      averageRating: Number(r.product.average_rating),
      salesCount: r.product.sales_count,
    }));
  });
}

// ---- Recompute all frequently-purchased pairs (background job) ----

export async function recalcAllFrequentlyPurchased() {
  return withTenantContext(frequentlyPurchasedPlatformContext(), async (dbtx) => {
    const p = dbtx;
    const products = await p.product.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true },
    });

    let computed = 0;
    for (const product of products) {
      try {
        await findFrequentlyPurchasedWith(product.id, { limit: 6 });
        computed += 1;
      } catch {
        // skip
      }
    }
    return { computed, total: products.length };
  });
}