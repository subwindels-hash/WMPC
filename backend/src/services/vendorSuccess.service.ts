import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 40 (2026-08-12) — Vendor Store / SLA / Success read posture.
// getVendorPerformance / getHealthScore are the VENDOR's OWN success
// console (record-derived tenant). getAverageVendorRevenue is a
// marketplace-wide benchmark (platform scope). Nested average from
// recordPerformance reuses the outer tenant tx. getStoreSettings /
// getSlaConfig stay get-or-CREATE writers.
// ------------------------------------------------------------------
export function vendorSuccessPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'vendorSuccess.public',
    requestId: undefined,
  };
}

export function vendorSuccessUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'vendorSuccess.user',
    requestId: undefined,
  };
}

export async function resolveVendorSuccessUserTenant(userId: number): Promise<number | null> {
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

// ============================================================
// Session 15 Step 136 — Vendor Success Center
// ============================================================

export function scoreVendorHealth(input: {
  onTimeRate: number;
  fulfillmentRate: number;
  responseTimeHours: number;
  rating: number;
  revenueTrend: number;
}): { overall: number; level: 'HEALTHY' | 'AT_RISK' | 'CRITICAL'; factors: Record<string, number> } {
  const responseScore = Math.max(0, 100 - (input.responseTimeHours / 24) * 50);
  const ratingScore = (input.rating / 5) * 100;
  const trendScore = Math.min(100, Math.max(0, 50 + input.revenueTrend / 2));

  const overall = Math.round((input.onTimeRate * 0.25 + input.fulfillmentRate * 0.25 + responseScore * 0.2 + ratingScore * 0.15 + trendScore * 0.15));
  let level: 'HEALTHY' | 'AT_RISK' | 'CRITICAL' = 'HEALTHY';
  if (overall < 50) level = 'CRITICAL';
  else if (overall < 75) level = 'AT_RISK';

  return { overall, level, factors: { on_time: input.onTimeRate, fulfillment: input.fulfillmentRate, response: Math.round(responseScore), satisfaction: Math.round(ratingScore), revenue_trend: Math.round(trendScore) } };
}

export function benchmarkVendor(vendorRevenue: number, avgRevenue: number): { percentile: number; vs_avg: number; rank: 'TOP_10' | 'ABOVE_AVG' | 'AVG' | 'BELOW_AVG' } {
  const vs_avg = avgRevenue ? ((vendorRevenue - avgRevenue) / avgRevenue) * 100 : 0;
  let percentile = 50;
  if (vs_avg > 50) percentile = 90;
  else if (vs_avg > 10) percentile = 70;
  else if (vs_avg < -20) percentile = 30;
  else if (vs_avg < -50) percentile = 10;

  let rank: 'TOP_10' | 'ABOVE_AVG' | 'AVG' | 'BELOW_AVG' = 'AVG';
  if (percentile >= 90) rank = 'TOP_10';
  else if (percentile >= 60) rank = 'ABOVE_AVG';
  else if (percentile < 40) rank = 'BELOW_AVG';

  return { percentile, vs_avg: Math.round(vs_avg * 100) / 100, rank };
}

function periodRange(period: string): { gte: Date; lt: Date } {
  const now = new Date();
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [year, month] = period.split('-').map(Number);
    const start = new Date(year, month - 1, 1);
    return { gte: start, lt: new Date(year, month, 1) };
  }
  if (/^\d{4}-Q[1-4]$/.test(period)) {
    const quarter = Number(period.slice(-1));
    const year = Number(period.slice(0, 4));
    const startMonth = (quarter - 1) * 3;
    return { gte: new Date(year, startMonth, 1), lt: new Date(year, startMonth + 3, 1) };
  }
  if (/^\d{4}$/.test(period)) {
    const year = Number(period);
    return { gte: new Date(year, 0, 1), lt: new Date(year + 1, 0, 1) };
  }
  return { gte: new Date(now.getFullYear(), now.getMonth(), 1), lt: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
}

export async function getAverageVendorRevenue(period?: string): Promise<{ avgRevenue: number; vendorCount: number; totalRevenue: number; period: string }> {
  // Module 40 — marketplace-wide vendor revenue average (benchmark).
  return withTenantContext(vendorSuccessPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const effectivePeriod = period ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const range = periodRange(effectivePeriod);
  const rows = await prisma.order.groupBy({
    by: ['vendor_id'],
    where: {
      created_at: range,
      status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] },
    },
    _sum: { total_amount: true },
  });
  const revenues = rows.map((r) => Number(r._sum.total_amount ?? 0)).filter((v) => v > 0);
  const totalRevenue = Math.round(revenues.reduce((sum, v) => sum + v, 0) * 100) / 100;
  const avgRevenue = revenues.length ? Math.round((totalRevenue / revenues.length) * 100) / 100 : 0;
  return { avgRevenue, vendorCount: revenues.length, totalRevenue, period: effectivePeriod };
  });
}

const now = new Date();

export async function getVendorPerformance(vendorId: number, period?: string) {
  // Module 40 — the vendor's OWN performance rows under the vendor's OWN tenant.
  return withTenantContext(vendorSuccessUserContext(await resolveVendorSuccessUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    if (period) return prisma.vendorPerformance.findUnique({ where: { vendor_id_period: { vendor_id: vendorId, period } } });
    return prisma.vendorPerformance.findMany({ where: { vendor_id: vendorId }, orderBy: { period: 'desc' }, take: 12 });
  });
}

export async function recordPerformance(vendorId: number, period: string, input: { revenue: number; orders: number; rating: number; fulfillmentRate: number; responseTimeHours: number }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('vendorSuccess.service'), async (dbtx) => {
  const prisma = dbtx;

  const benchmarkData = await getAverageVendorRevenue(period);
  const bench = benchmarkVendor(input.revenue, benchmarkData.avgRevenue);
  const health = scoreVendorHealth({ onTimeRate: 95, fulfillmentRate: input.fulfillmentRate, responseTimeHours: input.responseTimeHours, rating: input.rating, revenueTrend: bench.vs_avg });

  const perf = await prisma.vendorPerformance.upsert({
    where: { vendor_id_period: { vendor_id: vendorId, period } },
    create: { vendor_id: vendorId, period, revenue: input.revenue, orders: input.orders, rating: input.rating, fulfillment_rate: input.fulfillmentRate, response_time_hours: input.responseTimeHours, score: health.overall, benchmarking: { ...bench, marketplaceAvgRevenue: benchmarkData.avgRevenue, marketplaceVendorCount: benchmarkData.vendorCount } as any },
    update: { revenue: input.revenue, orders: input.orders, rating: input.rating, fulfillment_rate: input.fulfillmentRate, response_time_hours: input.responseTimeHours, score: health.overall, benchmarking: { ...bench, marketplaceAvgRevenue: benchmarkData.avgRevenue, marketplaceVendorCount: benchmarkData.vendorCount } as any },
  });

  await prisma.vendorHealthScore.upsert({ where: { vendor_id: vendorId }, create: { vendor_id: vendorId, overall_score: health.overall, factors: health.factors as any, level: health.level }, update: { overall_score: health.overall, factors: health.factors as any, level: health.level } });
  return perf;
  });}

export async function getHealthScore(vendorId: number) {
  // Module 40 — the vendor's OWN health score under the vendor's OWN tenant.
  return withTenantContext(vendorSuccessUserContext(await resolveVendorSuccessUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.vendorHealthScore.findUnique({ where: { vendor_id: vendorId } });
  });
}

export async function getVendorBenchmark(vendorId: number, period?: string) {
  const effectivePeriod = period ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [perf, avg] = await Promise.all([getVendorPerformance(vendorId, effectivePeriod), getAverageVendorRevenue(effectivePeriod)]);
  if (Array.isArray(perf) || !perf) return { period: effectivePeriod, benchmark: Array.isArray(perf) ? perf[0]?.benchmarking ?? null : null, marketplace: avg };
  return { period: effectivePeriod, benchmark: perf.benchmarking, marketplace: avg };
}

export async function aiBusinessCoachSuggestion(vendorId: number): Promise<Array<{ area: string; suggestion: string; impact: 'HIGH' | 'MEDIUM' | 'LOW' }>> {
  // Module 40 — coach reads the vendor's OWN health under the vendor's OWN tenant.
  // Nested getHealthScore reuses this tx (no new SET LOCAL).
  return withTenantContext(vendorSuccessUserContext(await resolveVendorSuccessUserTenant(vendorId)), async () => {
  const health = await getHealthScore(vendorId);
  const suggestions: Array<{ area: string; suggestion: string; impact: 'HIGH' | 'MEDIUM' | 'LOW' }> = [];
  if (!health) {
    suggestions.push({ area: 'general', suggestion: 'Complete your vendor profile and add at least 5 products to get personalized coaching', impact: 'HIGH' });
    return suggestions;
  }
  const factors = health.factors as any;
  if (factors.response < 70) suggestions.push({ area: 'response_time', suggestion: 'Respond to customer inquiries within 12h to improve satisfaction and conversion', impact: 'HIGH' });
  if (factors.fulfillment < 80) suggestions.push({ area: 'fulfillment', suggestion: 'Improve fulfillment rate — consider safety stock and batch tracking from inventory engine', impact: 'HIGH' });
  if (factors.on_time < 85) suggestions.push({ area: 'delivery', suggestion: 'On-time delivery below target — review logistics network and shipping zones', impact: 'MEDIUM' });
  if (suggestions.length === 0) suggestions.push({ area: 'growth', suggestion: 'You are performing well! Consider launching a promotion or bundle to increase AOV', impact: 'MEDIUM' });
  return suggestions;
  });
}
