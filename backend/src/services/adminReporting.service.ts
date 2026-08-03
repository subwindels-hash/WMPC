import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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
}

export async function payoutSummary() {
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
}

/**
 * Tax summary (report, not engine). Aggregates taxable gross + applies an
 * indicative flat VAT rate from platform settings (default 7.5% NGN). The real
 * multi-jurisdiction tax engine is Session 18 (Step 161).
 */
export async function taxSummary(ratePct = 7.5, days = 30) {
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
}

export function assertAdmin(roleName: string): void {
  if (roleName !== 'ADMIN' && roleName !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Admin reporting is admin-only');
  }
}
