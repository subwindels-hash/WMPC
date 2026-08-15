import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 192 — Personalized Search
// Boosts search results based on user's browsing history,
// purchase history, category preferences, and vendor affinity.
// ============================================================

export function personalizedSearchPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'personalizedSearch.service',
    requestId: undefined,
  };
}

export interface UserProfile {
  preferredCategories: Map<number, number>;  // categoryId → score
  preferredVendors: Map<number, number>;     // vendorId → score
  viewedProductIds: Set<number>;
  purchasedProductIds: Set<number>;
  searchHistory: string[];
}

// ---- Build user profile from history ----

export async function buildUserProfile(userId: number): Promise<UserProfile> {
  const preferredCategories = new Map<number, number>();
  const preferredVendors = new Map<number, number>();
  const viewedProductIds = new Set<number>();
  const purchasedProductIds = new Set<number>();
  const searchHistory: string[] = [];

  await withTenantContext(personalizedSearchPlatformContext(), async (dbtx) => {
    const p = dbtx;

    // Get product views (last 90 days)
    const views = await p.productView.findMany({
      where: { user_id: userId, created_at: { gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } },
      include: { product: { select: { category_id: true, vendor_id: true } } },
      orderBy: { created_at: 'desc' },
      take: 200,
    });

    for (const view of views) {
      viewedProductIds.add(view.product_id);
      if (view.product.category_id) {
        preferredCategories.set(view.product.category_id, (preferredCategories.get(view.product.category_id) ?? 0) + 1);
      }
      if (view.product.vendor_id) {
        preferredVendors.set(view.product.vendor_id, (preferredVendors.get(view.product.vendor_id) ?? 0) + 1);
      }
    }

    // Get purchase history
    const orders = await p.order.findMany({
      where: { customer_id: userId },
      select: { id: true },
      take: 100,
    });
    const orderIds = orders.map((o) => o.id);

    if (orderIds.length > 0) {
      const items = await p.orderItem.findMany({
        where: { order_id: { in: orderIds } },
        include: { product: { select: { category_id: true, vendor_id: true } } },
        take: 500,
      });

      for (const item of items) {
        purchasedProductIds.add(item.product_id);
        if (item.product.category_id) {
          const current = preferredCategories.get(item.product.category_id) ?? 0;
          preferredCategories.set(item.product.category_id, current + 3); // purchase = 3x weight
        }
        if (item.product.vendor_id) {
          const current = preferredVendors.get(item.product.vendor_id) ?? 0;
          preferredVendors.set(item.product.vendor_id, current + 2);
        }
      }
    }

    // Get search history
    const searches = await p.searchHistory.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: 20,
    });
    searchHistory.push(...searches.map((s) => s.query));
  });

  return { preferredCategories, preferredVendors, viewedProductIds, purchasedProductIds, searchHistory };
}

// ---- Apply personalization to search results ----

export async function personalizeResults(
  userId: number,
  results: any[],
  query: string
): Promise<{ items: any[]; personalized: boolean }> {
  if (!userId || results.length === 0) {
    return { items: results, personalized: false };
  }

  const profile = await buildUserProfile(userId);
  if (profile.preferredCategories.size === 0 && profile.preferredVendors.size === 0) {
    return { items: results, personalized: false };
  }

  const enriched = results.map((product: any) => {
    let personalizationScore = 0;

    // Category affinity boost
    if (product.category?.id && profile.preferredCategories.has(product.category.id)) {
      const affinity = profile.preferredCategories.get(product.category.id) ?? 0;
      personalizationScore += Math.min(affinity * 5, 30);
    }

    // Vendor affinity boost
    if (product.vendor?.id && profile.preferredVendors.has(product.vendor.id)) {
      const affinity = profile.preferredVendors.get(product.vendor.id) ?? 0;
      personalizationScore += Math.min(affinity * 3, 15);
    }

    // Previously viewed = slight boost
    if (profile.viewedProductIds.has(product.id)) {
      personalizationScore += 5;
    }

    // Previously purchased = avoid re-suggesting (negative boost)
    if (profile.purchasedProductIds.has(product.id)) {
      personalizationScore -= 10;
    }

    return {
      ...product,
      personalizationScore,
    };
  });

  // Sort: keep relevance order but boost personalized results within same relevance tier
  enriched.sort((a: any, b: any) => {
    const scoreDiff = (b.personalizationScore || 0) - (a.personalizationScore || 0);
    if (Math.abs(scoreDiff) > 10) return scoreDiff;
    return 0; // keep original order for similar scores
  });

  return { items: enriched, personalized: true };
}