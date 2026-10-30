import { withTenantContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, OrderStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 35 (2026-08-12) — Creator analytics read posture.
// creatorStats is the vendor's OWN digital revenue (record-derived
// tenant). creatorLeaderboard is a PLATFORM marketplace ranking
// (any tenant's digital sales must appear).
// ------------------------------------------------------------------
export function creatorAnalyticsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'creatorAnalytics.public',
    requestId: undefined,
  };
}

export function creatorAnalyticsUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'creatorAnalytics.user',
    requestId: undefined,
  };
}

export async function resolveCreatorAnalyticsUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// Session 9 — Creator analytics (Step 105) + leaderboard (Step 110).
// Digital sales/revenue derived from existing Order + DigitalProduct + Subscription.
// Deep Batch 2: revenue/leaderboard exclude CANCELLED/REFUNDED orders and (for
// the leaderboard) non-digital products — "digital revenue" must mean paid,
// completed digital sales.

/** Order statuses that represent money that did NOT stay with the creator. Pure (unit-tested). */
export const NON_REVENUE_STATUSES = ['CANCELLED', 'REFUNDED'] as const;
const NON_REVENUE_ORDER_STATUSES = NON_REVENUE_STATUSES as unknown as OrderStatus[];

/** An order's money counts toward creator revenue unless it was cancelled/refunded. Pure (unit-tested). */
export function revenueEligible(status: string): boolean {
  return !(NON_REVENUE_STATUSES as readonly string[]).includes(status);
}

export async function creatorStats(vendorId: number) {
  // Module 35 — the vendor's OWN digital revenue under the vendor's OWN tenant.
  return withTenantContext(creatorAnalyticsUserContext(await resolveCreatorAnalyticsUserTenant(vendorId)), async (dbtx) => {
  const prisma = dbtx;
  const digitalProductIds = (await prisma.digitalProduct.findMany({
    where: { product: { vendor_id: vendorId } }, select: { id: true, product_id: true },
  })).map((d) => d.product_id);

  const [salesAgg, orderCount, downloads, accessCount, revenueAgg] = await Promise.all([
    prisma.orderItem.aggregate({
      _sum: { total_price: true },
      _count: true,
      where: { product_id: { in: digitalProductIds }, order: { status: { notIn: NON_REVENUE_ORDER_STATUSES } } },
    }),
    prisma.orderItem.count({ where: { product_id: { in: digitalProductIds }, order: { status: { notIn: NON_REVENUE_ORDER_STATUSES } } } }),
    prisma.digitalProduct.aggregate({ _sum: { download_count: true }, where: { product: { vendor_id: vendorId } } }),
    prisma.digitalAccess.count({ where: { digital_product: { product: { vendor_id: vendorId } } } }),
    prisma.order.aggregate({
      _sum: { total_amount: true },
      where: { vendor_id: vendorId, status: { notIn: NON_REVENUE_ORDER_STATUSES } },
    }),
  ]);

  return {
    digitalSalesCount: orderCount,
    digitalRevenue: Number(salesAgg._sum.total_price ?? 0),
    totalRevenue: Number(revenueAgg._sum.total_amount ?? 0),
    totalDownloads: Number(downloads._sum.download_count ?? 0),
    totalAccess: accessCount,
  };
  });
}

/** Top creators by digital revenue (leaderboard). Deep Batch 2: restricted to
 * DIGITAL products and to orders whose money stayed (not CANCELLED/REFUNDED),
 * so the leaderboard ranks what the spec claims ("top creators by digital
 * revenue") rather than total marketplace GMV. */
export async function creatorLeaderboard(limit = 10) {
  // Module 35 — public marketplace leaderboard spans every tenant's digital sales.
  return withTenantContext(creatorAnalyticsPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const digitalProductIds = (await prisma.digitalProduct.findMany({ select: { product_id: true } })).map((d) => d.product_id);
  const top = await prisma.orderItem.groupBy({
    by: ['product_id'],
    _sum: { total_price: true },
    _count: true,
    where: digitalProductIds.length > 0
      ? { product_id: { in: digitalProductIds }, order: { status: { notIn: NON_REVENUE_ORDER_STATUSES } } }
      : { product_id: { in: [-1] } }, // no digital products → empty result, never all products
    orderBy: { _sum: { total_price: 'desc' } },
    take: limit * 4, // over-fetch then resolve vendors
  });
  const productIds = top.map((t) => t.product_id);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, vendor_id: true, vendor: { select: { vendor_profile: { select: { business_name: true } } } } },
  });
  const byVendor = new Map<number, { vendorId: number; name: string; revenue: number; sales: number }>();
  for (const t of top) {
    const p = products.find((pr) => pr.id === t.product_id);
    if (!p) continue;
    const entry = byVendor.get(p.vendor_id) ?? { vendorId: p.vendor_id, name: p.vendor?.vendor_profile?.business_name || 'Creator', revenue: 0, sales: 0 };
    entry.revenue += Number(t._sum?.total_price ?? 0);
    entry.sales += (t._count ?? 0);
    byVendor.set(p.vendor_id, entry);
  }
  return Array.from(byVendor.values()).sort((a, b) => b.revenue - a.revenue).slice(0, limit);
  });
}
