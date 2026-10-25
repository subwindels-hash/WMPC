import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 15 Step 138 — BI & Executive Dashboard
// Revenue forecasting, profit analysis, CLV, churn prediction, vendor profitability/health scoring, inventory & sales forecasting, marketplace health score, sales heatmaps, regional/geo analytics, fraud analytics, operational KPIs, AI executive summaries, board-level reports, scheduled daily/weekly/monthly report generation and delivery (v4.7 merge).
// Reuses AnalyticsEvent, adminReporting service aggregation.
// Pure helpers for CLV, churn, forecast, health score, heatmap aggregation.
// ============================================================


// ------------------------------------------------------------------
// Module 17 — BI reports / scheduled reports / executive summary are
// PLATFORM-wide (admin:manage routes) and run under this explicit
// SUPER_ADMIN context (constructed directly — the ambient request
// context always wins inside getServiceContext).
// ------------------------------------------------------------------
export function biReportingPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'biReporting.admin',
    requestId: undefined,
  };
}

export function calculateCLV(avgOrderValue: number, purchaseFrequencyPerMonth: number, customerLifespanMonths: number): number {
  return Math.round(avgOrderValue * purchaseFrequencyPerMonth * customerLifespanMonths * 100) / 100;
}

export function predictChurn(daysSinceLastOrder: number, avgDaysBetweenOrders: number): { churnRisk: number; level: 'LOW' | 'MEDIUM' | 'HIGH' } {
  if (avgDaysBetweenOrders === 0) return { churnRisk: 100, level: 'HIGH' };
  const ratio = daysSinceLastOrder / avgDaysBetweenOrders;
  const risk = Math.min(100, Math.round(ratio * 50));
  let level: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  if (risk > 70) level = 'HIGH';
  else if (risk > 40) level = 'MEDIUM';
  return { churnRisk: risk, level };
}

export function revenueForecastConfidence(historicalAccuracy: number, dataPoints: number): number {
  // More data + higher historical accuracy = higher confidence
  const dataFactor = Math.min(100, dataPoints * 2);
  return Math.round((historicalAccuracy * 0.7 + dataFactor * 0.3) * 100) / 100;
}

export function marketplaceHealthScore(input: { vendorHealthAvg: number; inventoryHealth: number; orderFulfillmentRate: number; fraudRate: number; uptime: number }): number {
  // fraudRate is negative contribution
  const fraudScore = Math.max(0, 100 - input.fraudRate * 10);
  return Math.round((input.vendorHealthAvg * 0.25 + input.inventoryHealth * 0.2 + input.orderFulfillmentRate * 0.25 + fraudScore * 0.15 + input.uptime * 0.15));
}

export function aggregateHeatmap(orders: Array<{ region: string; revenue: number; lat?: number; lng?: number }>): Array<{ region: string; revenue: number; sales_count: number; lat?: number; lng?: number }> {
  const map = new Map<string, { region: string; revenue: number; sales_count: number; lat?: number; lng?: number }>();
  for (const o of orders) {
    const existing = map.get(o.region) ?? { region: o.region, revenue: 0, sales_count: 0, lat: o.lat, lng: o.lng };
    existing.revenue += o.revenue;
    existing.sales_count += 1;
    map.set(o.region, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
}

export function nextRunAt(schedule: string, lastRun?: Date): Date {
  const base = lastRun ?? new Date();
  const next = new Date(base);
  switch (schedule) {
    case 'DAILY': next.setDate(next.getDate() + 1); break;
    case 'WEEKLY': next.setDate(next.getDate() + 7); break;
    case 'MONTHLY': next.setMonth(next.getMonth() + 1); break;
    default: next.setDate(next.getDate() + 1);
  }
  return next;
}

export async function createBiReport(name: string, type: string, data: Record<string, unknown>, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(biReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const report = await prisma.biReport.create({ data: withTenantId({ name, type, data: data as any, created_by: createdBy }) });
  // Enterprise report registry (previously writer-less): every generated BI
  // report is also recorded in enterprise_reports so the executive console
  // has a real history. Same tenant scope, same tx.
  await prisma.enterpriseReport.create({ data: withTenantId({ name, type, data: data as any, created_by: createdBy }) });
  return report;
  });}

export async function listBiReports(type?: string) {
  // Module 17 — platform-wide admin listing.
  return withTenantContext(biReportingPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.biReport.findMany({ where: type ? { type } : {}, orderBy: { generated_at: 'desc' }, take: 50 });
  });
}

export async function generateRevenueForecast(period: string, predictedRevenue: number, confidence: number, factors?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(biReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  return prisma.revenueForecast.upsert({
    where: { period },
    create: withTenantId({ period, predicted_revenue: predictedRevenue, confidence, factors: factors as any }),
    update: { predicted_revenue: predictedRevenue, confidence, factors: factors as any },
  });
  });}

export async function recordMarketplaceHealth(date: Date, input: { overallScore: number; vendorHealthAvg: number; inventoryHealth: number; orderFulfillmentRate: number; fraudRate: number; operationalKpi?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(biReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const dateOnly = new Date(date.toISOString().slice(0, 10));
  return prisma.marketplaceHealth.upsert({
    where: { date: dateOnly },
    create: {
      date: dateOnly,
      overall_score: input.overallScore,
      vendor_health_avg: input.vendorHealthAvg,
      inventory_health: input.inventoryHealth,
      order_fulfillment_rate: input.orderFulfillmentRate,
      fraud_rate: input.fraudRate,
      operational_kpi: input.operationalKpi as any,
    },
    update: {
      overall_score: input.overallScore,
      vendor_health_avg: input.vendorHealthAvg,
      inventory_health: input.inventoryHealth,
      order_fulfillment_rate: input.orderFulfillmentRate,
      fraud_rate: input.fraudRate,
      operational_kpi: input.operationalKpi as any,
    },
  });
  });}

export async function createScheduledReport(input: { name: string; reportType: string; schedule: string; recipients: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(biReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const next = nextRunAt(input.schedule);
  return prisma.scheduledReport.create({
    data: withTenantId({
      name: input.name,
      report_type: input.reportType,
      schedule: input.schedule,
      recipients: input.recipients,
      next_run_at: next,
      is_active: true,
    }),
  });
  });}

export async function listScheduledReports() {
  // Module 17 — platform-wide admin listing.
  return withTenantContext(biReportingPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.scheduledReport.findMany({ orderBy: { created_at: 'desc' } });
  });
}

/**
 * Session 15 Deep Batch 2 — scheduled-report dispatcher (Step 138 v4.7:
 * "scheduled daily/weekly/monthly report generation and delivery"). The
 * scheduled rows existed but nothing ever ran them. This finds due reports,
 * generates a summary via the existing executiveSummary/report surfaces,
 * delivers via the notification queue (notify per recipient, best-effort),
 * and advances last_run_at/next_run_at inside the same transaction as the
 * run claim (exactly-once: two concurrent dispatches can't double-run).
 */
export async function dispatchDueReports(now = new Date()) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(biReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const due = await prisma.scheduledReport.findMany({
    where: { is_active: true, next_run_at: { lte: now } },
    take: 100,
  });
  let dispatched = 0;
  const failedDeliveries: { reportId: number; recipients: string[] }[] = [];
  for (const report of due) {
    const claimed = await prisma.scheduledReport.updateMany({
      where: { id: report.id, next_run_at: report.next_run_at, is_active: true },
      data: { last_run_at: now },
    });
    if (claimed.count === 0) continue; // lost the race — another dispatcher ran it
    try {
      const summary = await executiveSummary();
      const { sendEmail } = await import('../utils/email.js');
      const { notify } = await import('./notification.service.js');
      const text = `Summary — revenue ₦${summary.totalRevenue}, marketplace health ${summary.marketplaceHealth}, top vendors ${summary.topVendors}, active promos ${summary.activePromotions}, fraud alerts ${summary.fraudAlerts}.`;
      // Delivery used to be `notify(0, { channels: ['EMAIL'] })`. The
      // notification worker resolves its recipient with
      // `user.findUnique({ where: { id: 0 } })` and returns early when that
      // misses, so every scheduled report was dropped — while the dispatcher
      // incremented `dispatched` and advanced next_run_at, so the evidence said
      // the report had been sent. Mail the configured addresses directly, and
      // additionally drop an in-app copy for any recipient who has an account.
      let delivered = 0;
      const undeliverable: string[] = [];
      for (const email of report.recipients) {
        const sent = await sendEmail({ to: email, subject: `Scheduled report: ${report.name}`, text }).catch(() => false);
        if (sent) delivered++;
        else undeliverable.push(email);
        const recipient = await prisma.user.findFirst({ where: { email }, select: { id: true } }).catch(() => null);
        if (recipient) {
          await notify(recipient.id, {
            type: 'PROMOTION',
            title: `Scheduled report: ${report.name}`,
            body: text,
            channels: ['IN_APP'],
            data: { reportId: report.id, reportType: report.report_type, recipient: email, eventKey: `scheduled-report-${report.id}-${report.last_run_at?.getTime() ?? ''}` },
          }).catch(() => undefined);
        }
      }
      if (undeliverable.length) {
        console.error(`[bi] scheduled report ${report.id} (${report.name}) could not be emailed to: ${undeliverable.join(', ')}`);
        failedDeliveries.push({ reportId: report.id, recipients: undeliverable });
      }
      if (delivered > 0) dispatched++;
    } finally {
      // Advance the next run (even on delivery failure — the summary is cheap
      // to regenerate next cycle; a failing recipient must not wedge the queue).
      const next = nextRunAt(report.schedule, now);
      await prisma.scheduledReport.updateMany({
        where: { id: report.id, next_run_at: report.next_run_at },
        data: { next_run_at: next },
      }).catch(() => undefined);
    }
  }
  return { due: due.length, dispatched, failedDeliveries };
  });}

export async function executiveSummary(): Promise<{ totalRevenue: number; marketplaceHealth: number; topVendors: number; activePromotions: number; fraudAlerts: number }> {
  // Module 17 — platform-wide executive summary under the admin context.
  return withTenantContext(biReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  // Live aggregation across orders, marketplace health, vendors, promotions
  // and fraud alerts. Each read is independently .catch()-guarded so one
  // unavailable source degrades that field rather than failing the summary.
  const [revenue, health, vendors, promos, fraud] = await Promise.all([
    prisma.order.aggregate({ _sum: { total_amount: true } }).then(r => Number(r._sum.total_amount ?? 0)).catch(() => 0),
    prisma.marketplaceHealth.findFirst({ orderBy: { date: 'desc' } }).then(r => r?.overall_score ?? 75).catch(() => 75),
    prisma.user.count({ where: { role: { name: 'VENDOR' } } }).catch(() => 0),
    prisma.promotion.count({ where: { is_active: true } }).catch(() => 0),
    prisma.fraudAlert.count({ where: { status: 'PENDING_REVIEW' } }).catch(() => 0),
  ]);
  return { totalRevenue: revenue, marketplaceHealth: health, topVendors: vendors, activePromotions: promos, fraudAlerts: fraud };
  });
}
