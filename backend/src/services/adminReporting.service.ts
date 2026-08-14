import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 17 — Admin financial reports are PLATFORM-wide (admin:manage
// routes): revenue time-series, payout/tax summaries, retention cohorts
// span all tenants. Post-FORCE an unscoped base read returns zero rows;
// these run under the explicit SUPER_ADMIN context (constructed directly
// — the ambient request context always wins inside getServiceContext).
// ------------------------------------------------------------------
export function adminReportingPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'adminReporting.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 6 — Admin financial reporting (Step 54)
// Revenue time-series, payout tracking, tax summary. Pure aggregation over
// existing Order / WalletLedger / CommissionRecord models. The full tax
// engine is Session 18 (Step 161) — here we report, not calculate.
// ============================================================

/**
 * Bucket a date into a YYYY-MM-DD key. Pure (unit-tested).
 */
export function dayBucket(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Fill missing days between start and end with zeros. Pure (unit-tested). */
export function fillDayRange(start: string, end: string, known: Record<string, number>): Array<{ day: string; value: number }> {
  const out: Array<{ day: string; value: number }> = [];
  const cur = new Date(start + 'T00:00:00Z');
  const stop = new Date(end + 'T00:00:00Z');
  if (isNaN(cur.getTime()) || isNaN(stop.getTime()) || cur > stop) return [];
  while (cur <= stop) {
    const key = cur.toISOString().slice(0, 10);
    out.push({ day: key, value: known[key] ?? 0 });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

export async function revenueTimeSeries(days = 30) {
  // Module 17 — platform-wide admin report (see adminReportingPlatformContext).
  return withTenantContext(adminReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  from.setUTCHours(0, 0, 0, 0);

  const orders = await prisma.order.findMany({
    where: { created_at: { gte: from, lte: to }, status: { notIn: ['CANCELLED'] } },
    select: { total_amount: true, created_at: true },
  });

  const byDay: Record<string, number> = {};
  for (const o of orders) {
    const key = dayBucket(o.created_at);
    byDay[key] = (byDay[key] ?? 0) + Number(o.total_amount);
  }
  const series = fillDayRange(dayBucket(from), dayBucket(to), byDay);
  const total = series.reduce((s, p) => s + p.value, 0);
  return { series, total, orderCount: orders.length };
  });
}

export async function payoutSummary() {
  // Module 17 — platform-wide admin report (see adminReportingPlatformContext).
  return withTenantContext(adminReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  // Payouts = WITHDRAWAL debits (vendor/customer cash-out). Reuses the wallet ledger.
  const withdrawals = await prisma.walletLedger.aggregate({
    _sum: { amount: true },
    _count: true,
    where: { category: 'WITHDRAWAL', status: 'COMPLETED' },
  });
  const pending = await prisma.walletLedger.aggregate({
    _sum: { amount: true },
    _count: true,
    where: { category: 'WITHDRAWAL', status: 'PENDING' },
  });
  return {
    completedAmount: Number(withdrawals._sum.amount ?? 0),
    completedCount: withdrawals._count,
    pendingAmount: Number(pending._sum.amount ?? 0),
    pendingCount: pending._count,
  };
  });
}

/**
 * Tax summary (report, not engine). Aggregates taxable gross + applies an
 * indicative flat VAT rate from platform settings (default 7.5% NGN). The real
 * multi-jurisdiction tax engine is Session 18 (Step 161).
 */
export async function taxSummary(ratePct = 7.5, days = 30) {
  // Module 17 — platform-wide admin report (see adminReportingPlatformContext).
  return withTenantContext(adminReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const agg = await prisma.order.aggregate({
    _sum: { total_amount: true },
    _count: true,
    where: { created_at: { gte: from, lte: to }, status: { notIn: ['CANCELLED', 'REFUNDED'] } },
  });
  const gross = Number(agg._sum.total_amount ?? 0);
  const tax = Math.round(((gross * ratePct) / 100) * 100) / 100;
  return { gross, tax, ratePct, orderCount: agg._count, note: 'Indicative flat-rate estimate; full tax engine lands in Session 18 (Step 161).' };
  });
}

export function assertAdmin(roleName: string): void {
  if (roleName !== 'ADMIN' && roleName !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Admin reporting is admin-only');
  }
}

// ============================================================
// Session 7 follow-up — Retention cohort analytics (Step 77)
// Cohort = customers grouped by first-order month; retention = % who placed
// another order in month N after their first. Pure helper + DB reader.
// ============================================================

export function monthBucket(date: Date): string {
  return date.toISOString().slice(0, 7); // YYYY-MM
}

export function monthsBetween(a: string, b: string): number {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
}

/**
 * Build a cohort retention table from per-customer first-order months and
 * repeat-order months. Pure (unit-tested).
 * Returns [{ cohort, size, retention: { 0: 100, 1: pct, ... } }]
 */
export function buildRetentionCohorts(
  customers: Array<{ firstMonth: string; repeatMonths: string[] }>
): Array<{ cohort: string; size: number; retention: Record<number, number> }> {
  const cohorts = new Map<string, Set<string>>();
  for (const c of customers) {
    if (!cohorts.has(c.firstMonth)) cohorts.set(c.firstMonth, new Set());
    cohorts.get(c.firstMonth)!.add(c.firstMonth);
    for (const m of c.repeatMonths) cohorts.get(c.firstMonth)!.add(m);
  }
  const out: Array<{ cohort: string; size: number; retention: Record<number, number> }> = [];
  for (const [cohort, months] of cohorts) {
    const size = customers.filter((c) => c.firstMonth === cohort).length;
    const retention: Record<number, number> = {};
    const maxOffset = Math.max(...Array.from(months).map((m) => monthsBetween(cohort, m)), 0);
    for (let offset = 0; offset <= maxOffset; offset++) {
      const month = addMonths(cohort, offset);
      const active = customers.filter((c) => c.firstMonth === cohort && (c.firstMonth === month || c.repeatMonths.includes(month))).length;
      retention[offset] = size > 0 ? Math.round((active / size) * 100) : 0;
    }
    out.push({ cohort, size, retention });
  }
  return out.sort((a, b) => a.cohort.localeCompare(b.cohort));
}

function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export async function getRetentionCohorts(months = 6) {
  // Module 17 — platform-wide admin report (see adminReportingPlatformContext).
  return withTenantContext(adminReportingPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - months);
  const orders = await prisma.order.findMany({
    where: { created_at: { gte: since }, status: { notIn: ['CANCELLED'] } },
    select: { customer_id: true, created_at: true },
    orderBy: { created_at: 'asc' },
  });

  const firstByCustomer = new Map<number, string>();
  const monthsByCustomer = new Map<number, Set<string>>();
  for (const o of orders) {
    const m = monthBucket(o.created_at);
    if (!firstByCustomer.has(o.customer_id)) firstByCustomer.set(o.customer_id, m);
    if (!monthsByCustomer.has(o.customer_id)) monthsByCustomer.set(o.customer_id, new Set());
    monthsByCustomer.get(o.customer_id)!.add(m);
  }

  const customers = Array.from(firstByCustomer.entries()).map(([customerId, firstMonth]) => ({
    firstMonth,
    repeatMonths: Array.from(monthsByCustomer.get(customerId)!).filter((m) => m !== firstMonth),
  }));

  return buildRetentionCohorts(customers);
  });
}
