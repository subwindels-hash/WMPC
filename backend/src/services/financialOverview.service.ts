import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 50 (2026-08-12) — Tax / AML / Financial Crime read posture.
// getFinancialOverview is an AUTH ADMIN+ console (GET /admin/financial-
// overview). Aggregates orders/escrow/commissions across tenants —
// constructed directly (ambient ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function financialOverviewPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'financialOverview.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 4 — Financial overview (Steps 34–35)
// Enriches the existing Admin / Super Admin dashboards (Session 1, Step 1.7)
// with a financial-overview widget. Pure aggregation over the existing
// Order / EscrowLedger / WalletLedger / CommissionRecord models — no new
// financial tables, no parallel ledger (extend-don't-rebuild, per Session 2).
// ============================================================

export interface FinancialOverviewInput {
  grossVolume: number;       // sum of order totals (paid/completed scope)
  escrowHeld: number;        // currently held in escrow
  escrowReleased: number;    // released to vendors
  refunds: number;           // refunded amount
  commissionsAccrued: number;// platform commission accrued
  commissionsPaid: number;   // commission settled to platform wallet
  orderCount: number;        // orders in scope
  paidOrderCount: number;    // orders that reached PAID+
}

/**
 * Derive display metrics from raw aggregates. Pure function (unit-tested).
 */
export function deriveFinancialMetrics(input: FinancialOverviewInput) {
  const netRevenue = input.commissionsAccrued; // platform take
  const aov = input.paidOrderCount > 0 ? input.grossVolume / input.paidOrderCount : 0;
  const refundRate = input.grossVolume > 0 ? input.refunds / input.grossVolume : 0;
  return {
    grossVolume: round2(input.grossVolume),
    escrowHeld: round2(input.escrowHeld),
    escrowReleased: round2(input.escrowReleased),
    refunds: round2(input.refunds),
    commissionsAccrued: round2(input.commissionsAccrued),
    commissionsPaid: round2(input.commissionsPaid),
    netRevenue: round2(netRevenue),
    orderCount: input.orderCount,
    paidOrderCount: input.paidOrderCount,
    averageOrderValue: round2(aov),
    refundRate: round4(refundRate),
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

/**
 * Build the financial overview for the admin dashboards. Accepts an optional
 * date window (defaults to last 30 days for volume/order metrics; escrow &
 * commission balances are point-in-time snapshots).
 */
export async function getFinancialOverview(opts: { from?: Date; to?: Date } = {}) {
  // Module 50 — AUTH admin financial-overview console (spans tenants).
  return withTenantContext(financialOverviewPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const to = opts.to ?? new Date();
  const from = opts.from ?? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [grossAgg, paidOrderCount, refundAgg, escrowHeldAgg, escrowReleasedAgg, commAccruedAgg, commPaidAgg] =
    await Promise.all([
      prisma.order.aggregate({
        _sum: { total_amount: true },
        where: { created_at: { gte: from, lte: to }, status: { notIn: ['CANCELLED'] } },
      }),
      prisma.order.count({
        where: { created_at: { gte: from, lte: to }, status: { notIn: ['PENDING', 'CANCELLED'] } },
      }),
      prisma.order.aggregate({
        _sum: { total_amount: true },
        where: { status: 'REFUNDED', updated_at: { gte: from, lte: to } },
      }),
      prisma.escrowLedger.aggregate({
        _sum: { amount_held: true },
        where: { status: { in: ['HELD', 'PARTIALLY_RELEASED', 'FROZEN', 'DISPUTED'] } },
      }),
      prisma.escrowLedger.aggregate({
        _sum: { amount_released: true },
        where: { status: { in: ['RELEASED', 'PARTIALLY_RELEASED'] } },
      }),
      prisma.commissionRecord.aggregate({
        _sum: { commission_amount: true },
        where: { created_at: { gte: from, lte: to } },
      }),
      prisma.commissionRecord.aggregate({
        _sum: { commission_amount: true },
        where: { status: 'PAID' },
      }),
    ]);

  return deriveFinancialMetrics({
    grossVolume: Number(grossAgg._sum.total_amount ?? 0),
    escrowHeld: Number(escrowHeldAgg._sum.amount_held ?? 0),
    escrowReleased: Number(escrowReleasedAgg._sum.amount_released ?? 0),
    refunds: Number(refundAgg._sum.total_amount ?? 0),
    commissionsAccrued: Number(commAccruedAgg._sum.commission_amount ?? 0),
    commissionsPaid: Number(commPaidAgg._sum.commission_amount ?? 0),
    orderCount: paidOrderCount, // scope consistent with grossVolume (paid+)
    paidOrderCount,
  });
  });
}

/** RBAC guard helper for the controller. */
export function assertAdmin(roleName: string): void {
  if (roleName !== 'ADMIN' && roleName !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Financial overview is admin-only');
  }
}
