import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Customer Marketplace Experience §8 (vendor discovery) and §9 (nearby).
//
// The storefront previously had no way to BROWSE vendors — only to open one
// by id. This adds the directory on top of the existing VendorProfile,
// Review and VendorDefaultLocation tables. No new vendor record is created.
//
// Privacy (§9): vendors are matched against their own declared display
// locations (country/state/city ids). Precise coordinates are never read
// and never returned — the customer sees a named place, not a point.
// ============================================================

export const VENDOR_SORTS = ['RATING', 'REVIEWS', 'NEWEST', 'NAME'] as const;
export type VendorSort = (typeof VENDOR_SORTS)[number];

function discoveryContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'vendorDiscovery.public',
    requestId: undefined,
  };
}

export interface VendorRatingInput {
  ratings: number[];
}

/**
 * Average rating rounded to 1dp, plus the count. Pure (unit-tested).
 * A vendor with no reviews has a null average — NOT a zero, which would
 * rank them below genuinely badly-reviewed vendors and misinform customers.
 */
export function summarizeRatings(ratings: number[]): { average: number | null; count: number } {
  if (!ratings.length) return { average: null, count: 0 };
  const total = ratings.reduce((sum, value) => sum + value, 0);
  return { average: Math.round((total / ratings.length) * 10) / 10, count: ratings.length };
}

/**
 * Does the vendor's declared display scope cover this customer location?
 * Pure (unit-tested).
 *
 * `display_worldwide` wins outright. Otherwise an id must appear in the
 * matching list. An EXCLUDE rule inverts the membership test. A customer
 * with no location is only matched by worldwide vendors, so a location-
 * restricted vendor is never leaked to an unknown location.
 */
export function vendorServesLocation(
  scope: {
    display_worldwide: boolean;
    display_rule_type: string;
    display_countries: number[];
    display_states: number[];
    display_cities: number[];
  } | null,
  location: { countryId?: number | null; stateId?: number | null; cityId?: number | null }
): boolean {
  // No declared scope at all → the vendor has not restricted themselves.
  if (!scope) return true;
  if (scope.display_worldwide) return true;

  const hasLocation = Boolean(location.countryId || location.stateId || location.cityId);
  if (!hasLocation) return false;

  const listed =
    (location.cityId != null && scope.display_cities.includes(location.cityId)) ||
    (location.stateId != null && scope.display_states.includes(location.stateId)) ||
    (location.countryId != null && scope.display_countries.includes(location.countryId));

  return scope.display_rule_type === 'EXCLUDE' ? !listed : listed;
}

/** Ordering for the vendor directory. Pure (unit-tested). */
export function sortVendorCards<
  T extends { rating: number | null; reviewCount: number; createdAt: Date; name: string; isFeatured: boolean }
>(cards: T[], sort: VendorSort): T[] {
  const ranked = [...cards];
  ranked.sort((a, b) => {
    // Promoted vendors lead every ordering (§8 featured/promoted status),
    // but never silently replace the customer's chosen sort within a tier.
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    switch (sort) {
      case 'REVIEWS':
        return b.reviewCount - a.reviewCount;
      case 'NEWEST':
        return b.createdAt.getTime() - a.createdAt.getTime();
      case 'NAME':
        return a.name.localeCompare(b.name);
      case 'RATING':
      default:
        // Unrated vendors sort last rather than as zero.
        return (b.rating ?? -1) - (a.rating ?? -1) || b.reviewCount - a.reviewCount;
    }
  });
  return ranked;
}

export interface VendorDiscoveryQuery {
  q?: string;
  countryId?: number;
  stateId?: number;
  cityId?: number;
  verifiedOnly?: boolean;
  sort?: VendorSort;
  page?: number;
  limit?: number;
}

/**
 * Browse the vendor directory (§8), optionally narrowed to vendors that
 * serve the customer's location (§9).
 */
export async function discoverVendors(query: VendorDiscoveryQuery = {}) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(60, Math.max(1, query.limit ?? 20));

  return withTenantContext(discoveryContext(), async (dbtx) => {
    const where: Prisma.VendorProfileWhereInput = {
      ...(query.verifiedOnly ? { is_verified: true } : {}),
      ...(query.q
        ? {
            OR: [
              { business_name: { contains: query.q, mode: 'insensitive' as const } },
              { business_description: { contains: query.q, mode: 'insensitive' as const } },
              { what_are_you_selling: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      user: { account_status: 'ACTIVE' },
    };

    const profiles = await dbtx.vendorProfile.findMany({
      where,
      include: { user: { select: { id: true, created_at: true, account_status: true } } },
      // Over-fetch modestly so location filtering below still fills a page.
      take: limit * 5,
      skip: (page - 1) * limit,
      orderBy: { id: 'desc' },
    });

    const vendorIds = profiles.map((profile) => profile.user_id);
    if (vendorIds.length === 0) return { vendors: [], page, limit, total: 0 };

    const [scopes, reviews, productCounts, featured] = await Promise.all([
      dbtx.vendorDefaultLocation.findMany({ where: { vendor_id: { in: vendorIds } } }),
      dbtx.review.findMany({
        where: { product: { vendor_id: { in: vendorIds } } },
        select: { rating: true, product: { select: { vendor_id: true } } },
      }),
      dbtx.product.groupBy({
        by: ['vendor_id'],
        where: { vendor_id: { in: vendorIds }, status: 'ACTIVE' },
        _count: { vendor_id: true },
      }),
      dbtx.featuredPlacement.findMany({
        where: { vendor_id: { in: vendorIds }, is_active: true, start_at: { lte: new Date() }, end_at: { gte: new Date() } },
        select: { vendor_id: true },
      }),
    ]);

    const scopeByVendor = new Map(scopes.map((scope) => [scope.vendor_id, scope]));
    const featuredVendors = new Set(featured.map((item) => item.vendor_id));
    const countByVendor = new Map(productCounts.map((row) => [row.vendor_id, row._count.vendor_id]));
    const ratingsByVendor = new Map<number, number[]>();
    for (const review of reviews) {
      const vendorId = review.product?.vendor_id;
      if (vendorId == null) continue;
      const bucket = ratingsByVendor.get(vendorId) ?? [];
      bucket.push(Number(review.rating));
      ratingsByVendor.set(vendorId, bucket);
    }

    const locationFilterRequested = Boolean(query.countryId || query.stateId || query.cityId);

    const cards = profiles
      .filter((profile) =>
        locationFilterRequested
          ? vendorServesLocation(scopeByVendor.get(profile.user_id) ?? null, {
              countryId: query.countryId,
              stateId: query.stateId,
              cityId: query.cityId,
            })
          : true
      )
      .map((profile) => {
        const summary = summarizeRatings(ratingsByVendor.get(profile.user_id) ?? []);
        const scope = scopeByVendor.get(profile.user_id) ?? null;
        return {
          vendorId: profile.user_id,
          name: profile.business_name,
          description: profile.business_description,
          sells: profile.what_are_you_selling,
          logoUrl: profile.logo_url,
          vendorType: profile.vendor_type,
          isVerified: profile.is_verified,
          isFeatured: featuredVendors.has(profile.user_id),
          rating: summary.average,
          reviewCount: summary.count,
          productCount: countByVendor.get(profile.user_id) ?? 0,
          // §9 — coarse availability only; no coordinates are exposed.
          deliversWorldwide: scope?.shipping_worldwide ?? true,
          createdAt: profile.user.created_at,
        };
      });

    const sorted = sortVendorCards(cards, query.sort ?? 'RATING');
    return { vendors: sorted.slice(0, limit), page, limit, total: sorted.length };
  });
}

export { prisma as vendorDiscoveryPrisma };
