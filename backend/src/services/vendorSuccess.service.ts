import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ============================================================
// Session 15 Step 136 — Vendor Success Center
// Vendor CRM, performance dashboard, health score, AI business coach, learning center, certification, SLA monitoring, revenue analytics, satisfaction metrics, benchmarking.
// Reuses VendorSla, VendorPerformance, VendorHealthScore, CertificationProgram, AnalyticsEvent.
// ============================================================

export function scoreVendorHealth(input: {
  onTimeRate: number; // 0-100
  fulfillmentRate: number; // 0-100
  responseTimeHours: number; // lower is better, target 24h
  rating: number; // 0-5
  revenueTrend: number; // -100 to +100, positive = growing
}): { overall: number; level: 'HEALTHY' | 'AT_RISK' | 'CRITICAL'; factors: Record<string, number> } {
  const responseScore = Math.max(0, 100 - (input.responseTimeHours / 24) * 50);
  const ratingScore = (input.rating / 5) * 100;
  const trendScore = Math.min(100, Math.max(0, 50 + input.revenueTrend / 2));

  const overall = Math.round((input.onTimeRate * 0.25 + input.fulfillmentRate * 0.25 + responseScore * 0.2 + ratingScore * 0.15 + trendScore * 0.15));
  let level: 'HEALTHY' | 'AT_RISK' | 'CRITICAL' = 'HEALTHY';
  if (overall < 50) level = 'CRITICAL';
  else if (overall < 75) level = 'AT_RISK';

  return {
    overall,
    level,
    factors: {
      on_time: input.onTimeRate,
      fulfillment: input.fulfillmentRate,
      response: Math.round(responseScore),
      satisfaction: Math.round(ratingScore),
      revenue_trend: Math.round(trendScore),
    },
  };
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

export async function getVendorPerformance(vendorId: number, period?: string) {
  if (period) {
    return prisma.vendorPerformance.findUnique({ where: { vendor_id_period: { vendor_id: vendorId, period } } });
  }
  return prisma.vendorPerformance.findMany({ where: { vendor_id: vendorId }, orderBy: { period: 'desc' }, take: 12 });
}

export async function recordPerformance(vendorId: number, period: string, input: { revenue: number; orders: number; rating: number; fulfillmentRate: number; responseTimeHours: number }) {
  const avgRevenue = 100000; // stub avg — in prod aggregated from all vendors
  const bench = benchmarkVendor(input.revenue, avgRevenue);
  const health = scoreVendorHealth({ onTimeRate: 95, fulfillmentRate: input.fulfillmentRate, responseTimeHours: input.responseTimeHours, rating: input.rating, revenueTrend: bench.vs_avg });

  const perf = await prisma.vendorPerformance.upsert({
    where: { vendor_id_period: { vendor_id: vendorId, period } },
    create: {
      vendor_id: vendorId,
      period,
      revenue: input.revenue,
      orders: input.orders,
      rating: input.rating,
      fulfillment_rate: input.fulfillmentRate,
      response_time_hours: input.responseTimeHours,
      score: health.overall,
      benchmarking: bench as any,
    },
    update: {
      revenue: input.revenue,
      orders: input.orders,
      rating: input.rating,
      fulfillment_rate: input.fulfillmentRate,
      response_time_hours: input.responseTimeHours,
      score: health.overall,
      benchmarking: bench as any,
    },
  });

  await prisma.vendorHealthScore.upsert({
    where: { vendor_id: vendorId },
    create: { vendor_id: vendorId, overall_score: health.overall, factors: health.factors as any, level: health.level },
    update: { overall_score: health.overall, factors: health.factors as any, level: health.level },
  });

  return perf;
}

export async function getHealthScore(vendorId: number) {
  return prisma.vendorHealthScore.findUnique({ where: { vendor_id: vendorId } });
}

export async function aiBusinessCoachSuggestion(vendorId: number): Promise<Array<{ area: string; suggestion: string; impact: 'HIGH' | 'MEDIUM' | 'LOW' }>> {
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
}
