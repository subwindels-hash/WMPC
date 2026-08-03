import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Session 9 — Creator analytics (Step 105) + leaderboard (Step 110).
// Digital sales/revenue derived from existing Order + DigitalProduct + Subscription.

export async function creatorStats(vendorId: number) {
  const digitalProductIds = (await prisma.digitalProduct.findMany({
    where: { product: { vendor_id: vendorId } }, select: { id: true, product_id: true },
  })).map((d) => d.product_id);

  const [salesAgg, orderCount, downloads, accessCount, revenueAgg] = await Promise.all([
    prisma.orderItem.aggregate({
      _sum: { total_price: true },
      _count: true,
      where: { product_id: { in: digitalProductIds } },
    }),
    prisma.orderItem.count({ where: { product_id: { in: digitalProductIds } } }),
    prisma.digitalProduct.aggregate({ _sum: { download_count: true }, where: { product: { vendor_id: vendorId } } }),
    prisma.digitalAccess.count({ where: { digital_product: { product: { vendor_id: vendorId } } } }),
    prisma.order.aggregate({
      _sum: { total_amount: true },
      where: { vendor_id: vendorId, status: { notIn: ['CANCELLED', 'REFUNDED'] } },
    }),
  ]);

  return {
    digitalSalesCount: orderCount,
    digitalRevenue: Number(salesAgg._sum.total_price ?? 0),
    totalRevenue: Number(revenueAgg._sum.total_amount ?? 0),
    totalDownloads: Number(downloads._sum.download_count ?? 0),
    totalAccess: accessCount,
  };
}

/** Top creators by digital revenue (leaderboard). */
export async function creatorLeaderboard(limit = 10) {
  const top = await prisma.orderItem.groupBy({
    by: ['product_id'],
    _sum: { total_price: true },
    _count: true,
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
    entry.revenue += Number(t._sum.total_price ?? 0);
    entry.sales += t._count;
    byVendor.set(p.vendor_id, entry);
  }
  return Array.from(byVendor.values()).sort((a, b) => b.revenue - a.revenue).slice(0, limit);
}
