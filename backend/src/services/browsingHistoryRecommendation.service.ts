import { Prisma } from '@prisma/client';
import { withTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  catalogPlatformContext,
  enrichWithFlashSales,
} from './storefront.service.js';
import {
  applyDepartmentWhere,
  normalizeDepartment,
  productDepartmentFilter,
} from './department.service.js';

/**
 * Homepage "customers also viewed" recommendations.
 *
 * ProductView remains the single browsing-history store for authenticated
 * shoppers. Guests explicitly opt in on their device and send only their
 * bounded local id list; no guest history is persisted by this service.
 * Socket events never carry recommendations: clients re-read this endpoint
 * after a committed catalog/history change, so price and eligibility always
 * come from the authoritative catalog.
 */

const MAX_HISTORY_IDS = 24;
const MAX_RESULTS = 24;
const RECOMMENDATION_INCLUDE = {
  category: { select: { id: true, name: true, slug: true, parent_id: true } },
  vendor: {
    select: {
      id: true,
      vendor_profile: {
        select: { business_name: true, is_verified: true, logo_url: true },
      },
    },
  },
} satisfies Prisma.ProductInclude;

export interface RecommendationLocation {
  countryId?: number | null;
  stateId?: number | null;
  cityId?: number | null;
}

export interface RecommendationPreferences {
  categoryIds?: number[];
  minPrice?: number;
  maxPrice?: number;
}

export interface BrowsingHistoryRecommendationInput {
  userId?: number | null;
  viewedProductIds?: number[];
  excludeProductId?: number | null;
  limit?: number;
  /** Required before device-local guest ids are used. */
  consent?: boolean;
  /** Allows a privacy setting to request non-personalized popular results. */
  personalize?: boolean;
  preferences?: RecommendationPreferences;
  customerLocation?: RecommendationLocation | null;
  /**
   * Listing department for the rail (2026-10-31). Defaults to the general
   * marketplace department so the homepage rail never shows food or
   * professional-service listings; 'food' | 'services' | 'all' open it up.
   */
  department?: string;
}

export interface RecommendationCandidate {
  id: number;
  vendor_id: number;
  category_id: number | null;
  price: unknown;
  average_rating: unknown;
  rating_count: number;
  sales_count: number;
  created_at: Date | string;
  [key: string]: unknown;
}

/** Positive, unique, most-recent-first ids. Never trusts arbitrary array sizes. */
export function normalizeBrowsingHistoryIds(ids: unknown, limit = MAX_HISTORY_IDS): number[] {
  if (!Array.isArray(ids)) return [];
  const bounded = Math.min(MAX_HISTORY_IDS, Math.max(1, Math.floor(limit)));
  const seen = new Set<number>();
  const result: number[] = [];
  for (const value of ids) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    if (result.length >= bounded) break;
  }
  return result;
}

function finiteNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Pure ranking policy. Co-view evidence outranks category affinity, followed
 * by another-vendor similarity, stated preferences, then popularity. Every
 * input is a real catalog/history signal; no rating, sale or discount is made up.
 */
export function scoreBrowsingHistoryCandidate(
  product: Pick<RecommendationCandidate, 'vendor_id' | 'category_id' | 'price' | 'average_rating' | 'rating_count' | 'sales_count'>,
  signals: {
    coViewCount?: number;
    categoryAffinity?: number;
    viewedVendorIds?: ReadonlySet<number>;
    preferences?: RecommendationPreferences;
  },
): number {
  const coViews = Math.max(0, signals.coViewCount ?? 0);
  const affinity = Math.max(0, signals.categoryAffinity ?? 0);
  const preferences = signals.preferences;
  const price = finiteNumber(product.price);
  const preferredCategory = Boolean(
    product.category_id && preferences?.categoryIds?.includes(product.category_id),
  );
  const withinPrice = Boolean(
    preferences &&
      (preferences.minPrice !== undefined || preferences.maxPrice !== undefined) &&
      (preferences.minPrice === undefined || price >= preferences.minPrice) &&
      (preferences.maxPrice === undefined || price <= preferences.maxPrice),
  );

  // Popularity is also the deterministic tie-break inside more relevant tiers.
  const popularity =
    Math.log10(1 + Math.max(0, product.sales_count)) * 100 +
    Math.max(0, Math.min(5, finiteNumber(product.average_rating))) * 10 +
    Math.log10(1 + Math.max(0, product.rating_count)) * 5;

  if (coViews > 0) return 1_000_000 + coViews * 1_000 + popularity;
  if (affinity > 0) {
    const otherVendor = !signals.viewedVendorIds?.has(product.vendor_id);
    // Another vendor is a small boost, not a replacement for category relevance.
    return 100_000 + affinity * 100 + (otherVendor ? 25 : 0) + popularity;
  }
  if (preferredCategory || withinPrice) return 10_000 + (preferredCategory ? 100 : 0) + popularity;
  return popularity;
}

function coViewCounts(rows: Array<{ product_id: number }>): Map<number, number> {
  const counts = new Map<number, number>();
  for (const row of rows) counts.set(row.product_id, (counts.get(row.product_id) ?? 0) + 1);
  return counts;
}

/**
 * Eligibility gate shared by every branch of the home "also viewed" rail.
 *
 * A listing may only be recommended when it is live, has stock, and the selling
 * vendor is an active, approved marketplace vendor (account status ACTIVE with a
 * vendor profile). Products from suspended or deactivated vendors, drafts and
 * out-of-stock rows never reach the shopper.
 */
export function recommendableProductWhere(): Prisma.ProductWhereInput {
  return {
    status: 'ACTIVE',
    stock: { gt: 0 },
    vendor: { is: { account_status: 'ACTIVE', vendor_profile: { isNot: null } } },
  };
}

function clampLimit(value: unknown): number {
  const parsed = Math.floor(Number(value) || 12);
  return Math.min(MAX_RESULTS, Math.max(1, parsed));
}

function validPreferences(input?: RecommendationPreferences): RecommendationPreferences {
  if (!input) return {};
  const categoryIds = normalizeBrowsingHistoryIds(input.categoryIds, 12);
  const minPrice = Number(input.minPrice);
  const maxPrice = Number(input.maxPrice);
  return {
    categoryIds,
    ...(Number.isFinite(minPrice) && minPrice >= 0 ? { minPrice } : {}),
    ...(Number.isFinite(maxPrice) && maxPrice >= 0 ? { maxPrice } : {}),
  };
}

export async function getBrowsingHistoryRecommendations(input: BrowsingHistoryRecommendationInput) {
  const limit = clampLimit(input.limit);
  const userId = Number.isSafeInteger(input.userId) && Number(input.userId) > 0 ? Number(input.userId) : null;
  const personalize = input.personalize !== false;
  const preferences = validPreferences(input.preferences);
  const excludeProductId = Number.isSafeInteger(input.excludeProductId) && Number(input.excludeProductId) > 0
    ? Number(input.excludeProductId)
    : null;

  return withTenantContext(catalogPlatformContext(), async (db) => {
    let historyIds: number[] = [];
    if (personalize && userId) {
      // A bounded recent scan is deduplicated in memory so repeated product
      // opens do not push every other viewed product out of the history set.
      const accountViews = await db.productView.findMany({
        where: { user_id: userId },
        orderBy: { created_at: 'desc' },
        select: { product_id: true },
        take: 200,
      });
      historyIds = normalizeBrowsingHistoryIds(accountViews.map((view) => view.product_id));
    }
    if (personalize && input.consent === true) {
      // Consented device history supplements (never replaces) account history.
      historyIds = normalizeBrowsingHistoryIds([
        ...historyIds,
        ...normalizeBrowsingHistoryIds(input.viewedProductIds),
      ]);
    }

    const historyProducts = historyIds.length
      ? await db.product.findMany({
          where: { id: { in: historyIds } },
          select: { id: true, category_id: true, vendor_id: true, tags: true, category: { select: { parent_id: true } } },
        })
      : [];
    const viewedIds = historyProducts.map((product) => product.id);
    const viewedIdSet = new Set(viewedIds);
    const viewedVendorIds = new Set(historyProducts.map((product) => product.vendor_id));
    const categoryAffinity = new Map<number, number>();
    const parentCategoryIds = new Set<number>();
    const historyTags = new Set<string>();
    for (const product of historyProducts) {
      if (product.category_id) {
        categoryAffinity.set(product.category_id, (categoryAffinity.get(product.category_id) ?? 0) + 1);
      }
      if (product.category?.parent_id) parentCategoryIds.add(product.category.parent_id);
      for (const tag of product.tags) historyTags.add(tag);
    }

    // Parent, sibling and child categories are "closely related" using the
    // existing category tree rather than a second recommendation taxonomy.
    if (categoryAffinity.size || parentCategoryIds.size) {
      const relatedCategories = await db.productCategory.findMany({
        where: {
          is_active: true,
          OR: [
            ...(parentCategoryIds.size ? [{ id: { in: [...parentCategoryIds] } }] : []),
            { parent_id: { in: [...categoryAffinity.keys(), ...parentCategoryIds] } },
          ],
        },
        select: { id: true },
        take: 50,
      });
      for (const category of relatedCategories) {
        if (!categoryAffinity.has(category.id)) categoryAffinity.set(category.id, 0.5);
      }
    }

    const excludedIds = new Set<number>([...viewedIds, ...historyIds]);
    if (excludeProductId) excludedIds.add(excludeProductId);
    if (userId) {
      const rejected = await db.recommendationFeedback.findMany({
        where: { user_id: userId, helpful: false },
        select: { product_id: true },
        take: 200,
      });
      for (const row of rejected) excludedIds.add(row.product_id);
      const unliked = await db.productLike.findMany({
        where: { user_id: userId, reaction: 'UNLIKE' },
        select: { product_id: true },
        take: 200,
      });
      for (const row of unliked) excludedIds.add(row.product_id);
    }

    // Department scoping (2026-10-31): enforced at the query level — the
    // homepage rail is general-marketplace only unless a department is given.
    const departmentFilter = await productDepartmentFilter(db, normalizeDepartment(input.department, 'marketplace'));
    const eligibleProductWhere = applyDepartmentWhere(recommendableProductWhere(), departmentFilter);

    const eligibleWhere: Prisma.ProductWhereInput = {
      ...eligibleProductWhere,
      ...(excludedIds.size ? { id: { notIn: [...excludedIds] } } : {}),
    };

    const coCounts = new Map<number, number>();
    if (viewedIds.length) {
      const seedViews = await db.productView.findMany({
        where: { product_id: { in: viewedIds } },
        orderBy: { created_at: 'desc' },
        select: { user_id: true, session_id: true },
        take: 300,
      });
      const userIds = [...new Set(seedViews.map((view) => view.user_id).filter((id): id is number => id !== null))];
      const sessionIds = [...new Set(seedViews.map((view) => view.session_id).filter((id): id is string => Boolean(id)))];
      if (userIds.length || sessionIds.length) {
        const relatedViews = await db.productView.findMany({
          where: {
            product_id: { notIn: [...excludedIds] },
            OR: [
              ...(userIds.length ? [{ user_id: { in: userIds } }] : []),
              ...(sessionIds.length ? [{ session_id: { in: sessionIds } }] : []),
            ],
          },
          orderBy: { created_at: 'desc' },
          select: { product_id: true },
          take: 1_500,
        });
        for (const [id, count] of coViewCounts(relatedViews)) coCounts.set(id, count);
      }
    }

    const coViewIds = [...coCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 60)
      .map(([id]) => id);
    const preferredCategoryIds = preferences.categoryIds ?? [];
    const relatedCategoryIds = [...categoryAffinity.keys()];

    const [coViewProducts, relatedProducts, popularProducts] = await Promise.all([
      coViewIds.length
        ? db.product.findMany({
            where: { AND: [eligibleWhere, { id: { in: coViewIds } }] },
            include: RECOMMENDATION_INCLUDE,
            take: 60,
          })
        : Promise.resolve([]),
      relatedCategoryIds.length || preferredCategoryIds.length || historyTags.size
        ? db.product.findMany({
            where: {
              AND: [
                eligibleWhere,
                {
                  OR: [
                    ...(relatedCategoryIds.length ? [{ category_id: { in: relatedCategoryIds } }] : []),
                    ...(preferredCategoryIds.length ? [{ category_id: { in: preferredCategoryIds } }] : []),
                    ...(historyTags.size ? [{ tags: { hasSome: [...historyTags] } }] : []),
                  ],
                },
              ],
            },
            include: RECOMMENDATION_INCLUDE,
            orderBy: [{ sales_count: 'desc' }, { average_rating: 'desc' }, { created_at: 'desc' }],
            take: 100,
          })
        : Promise.resolve([]),
      // Always loaded as a bounded backfill: cold start and sparse history
      // still produce a useful rail without loading the entire catalogue.
      db.product.findMany({
        where: eligibleWhere,
        include: RECOMMENDATION_INCLUDE,
        orderBy: [{ sales_count: 'desc' }, { average_rating: 'desc' }, { rating_count: 'desc' }, { created_at: 'desc' }],
        take: Math.max(36, limit * 3),
      }),
    ]);

    const byId = new Map<number, RecommendationCandidate>();
    for (const product of [...coViewProducts, ...relatedProducts, ...popularProducts]) {
      byId.set(product.id, product as unknown as RecommendationCandidate);
    }
    let candidates = [...byId.values()];

    if (input.customerLocation?.countryId != null && candidates.length) {
      // Location restrictions are eligibility, not just presentation. Fail the
      // request rather than silently showing a restricted product if this check
      // cannot complete; the UI exposes its graceful retry state.
      const { filterByLocation } = await import('./location.service.js');
      let visibleIds: Set<number>;
      try {
        visibleIds = new Set(await filterByLocation(candidates.map((product) => product.id), input.customerLocation));
      } catch {
        throw createError(503, 'RECOMMENDATION_ELIGIBILITY_UNAVAILABLE', 'Product availability could not be verified. Please retry.');
      }
      candidates = candidates.filter((product) => visibleIds.has(product.id));
    }

    let ranked = candidates
      .map((product) => ({
        product,
        score: scoreBrowsingHistoryCandidate(product, {
          coViewCount: coCounts.get(product.id),
          categoryAffinity: product.category_id ? categoryAffinity.get(product.category_id) : 0,
          viewedVendorIds,
          preferences,
        }),
      }))
      .sort((a, b) =>
        b.score - a.score ||
        b.product.sales_count - a.product.sales_count ||
        finiteNumber(b.product.average_rating) - finiteNumber(a.product.average_rating) ||
        (Date.parse(String(b.product.created_at)) || 0) - (Date.parse(String(a.product.created_at)) || 0) ||
        a.product.id - b.product.id,
      )
      .slice(0, limit)
      .map(({ product }) => product);

    // Small catalogues can be fully covered by the shopper's own history, which
    // would leave the rail empty even though every one of those listings is
    // still sellable. As a last resort, re-surface those eligible items
    // (most popular first) instead of showing an empty rail.
    let backfilledFromHistory = false;
    if (!ranked.length && viewedIds.length) {
      const revisitIds = viewedIds.filter((id) => id !== excludeProductId);
      if (revisitIds.length) {
        const revisit = await db.product.findMany({
          where: { ...eligibleProductWhere, id: { in: revisitIds } },
          include: RECOMMENDATION_INCLUDE,
          orderBy: [{ sales_count: 'desc' }, { average_rating: 'desc' }, { rating_count: 'desc' }, { created_at: 'desc' }],
          take: limit,
        });
        if (revisit.length) {
          ranked = revisit as unknown as typeof ranked;
          backfilledFromHistory = true;
        }
      }
    }

    let items = await enrichWithFlashSales(ranked as unknown as Array<Record<string, unknown>>);
    if (input.customerLocation?.countryId != null && items.length) {
      const { enrichWithRegionPricing } = await import('./location.service.js');
      items = await enrichWithRegionPricing(items as unknown as Array<{ id: number; price: unknown }>, input.customerLocation);
    }

    return {
      items,
      meta: {
        source: viewedIds.length ? 'browsing_history' : Object.keys(preferences).length ? 'preferences' : 'popular',
        personalized: personalize && viewedIds.length > 0,
        historyCount: viewedIds.length,
        count: items.length,
        // True when the only eligible matches were items from the shopper's own
        // history (very small catalogues). Never set for cold-start/popular.
        backfilledFromHistory,
      },
    };
  });
}

/** Account history deletion is owner-scoped and never accepts a target user id. */
export async function clearAccountBrowsingHistory(userId: number): Promise<{ cleared: true }> {
  await withTenantContext(catalogPlatformContext(), async (db) => {
    await db.productView.deleteMany({ where: { user_id: userId } });
  });
  return { cleared: true };
}
