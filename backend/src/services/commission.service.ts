import { PrismaClient, CommissionScope, CommissionStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { appendWalletInvalidation } from './wallet.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Step 22 — Multi-vendor commission engine ----
// Rules: GLOBAL (fallback) → CATEGORY → VENDOR (highest priority wins).
// Real-time calculation at checkout; CommissionRecord per order;
// settlement on escrow release (PENDING → PAID) with wallet credit.


// ------------------------------------------------------------------
// Module 23 — commission-rate resolution (checkout seam) reads rules
// across the whole mall (platform scope); the vendor's OWN commission
// summary resolves the vendor's OWN tenant (record-derived); admin
// listing + rules are platform-wide consoles.
// ------------------------------------------------------------------
export function commissionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'commission.admin',
    requestId: undefined,
  };
}

export function commissionUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'commission.user',
    requestId: undefined,
  };
}

export async function resolveCommissionUserTenant(userId: number): Promise<number | null> {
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

export interface CommissionResult {
  rate: number;
  amount: number;
  ruleId: number | null;
  scope: CommissionScope | null;
}

// ---- Rule resolution ----

/** Specificity: vendor beats category beats global; within scope lowest priority number wins. Pure (unit-tested). */
export function pickCommissionRule(
  vendorRules: Array<{ id: number; rate: unknown; scope: string }>,
  categoryRules: Array<{ id: number; rate: unknown; scope: string }>,
  globalRules: Array<{ id: number; rate: unknown; scope: string }>,
  orderAmount: number
): CommissionResult {
  const rule = vendorRules[0] ?? categoryRules[0] ?? globalRules[0] ?? null;
  const rate = rule ? Number(rule.rate) : 5; // default 5% platform commission
  const amount = Math.round(rate * orderAmount) / 100;
  return { rate, amount, ruleId: rule?.id ?? null, scope: (rule?.scope as CommissionResult['scope']) ?? null };
}

export async function resolveCommissionRate(input: { vendorId: number; categoryId?: number | null; orderAmount: number }): Promise<CommissionResult> {
  // Module 23 — checkout seam: rule resolution spans tenants (platform scope).
  return withTenantContext(commissionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const [globalRules, categoryRules, vendorRules] = await Promise.all([
    prisma.commissionRule.findMany({ where: { scope: 'GLOBAL', is_active: true }, orderBy: { priority: 'asc' } }),
    input.categoryId
      ? prisma.commissionRule.findMany({ where: { scope: 'CATEGORY', category_id: input.categoryId, is_active: true }, orderBy: { priority: 'asc' } })
      : [],
    prisma.commissionRule.findMany({ where: { scope: 'VENDOR', vendor_id: input.vendorId, is_active: true }, orderBy: { priority: 'asc' } }),
  ]);
    return pickCommissionRule(vendorRules as never, categoryRules as never, globalRules as never, input.orderAmount);
  });
}

// ---- Record at checkout ----

export async function recordCommission(input: { orderId: number; vendorId: number; orderAmount: number; categoryId?: number | null }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commission.service'), async (dbtx) => {
  const prisma = dbtx;

  const result = await resolveCommissionRate({
    vendorId: input.vendorId,
    categoryId: input.categoryId,
    orderAmount: input.orderAmount,
  });

  return prisma.commissionRecord.create({
    data: withTenantId({
      order_id: input.orderId,
      vendor_id: input.vendorId,
      rule_id: result.ruleId,
      order_amount: input.orderAmount,
      commission_rate: result.rate,
      commission_amount: result.amount,
      status: 'PENDING',
    }),
  });
  });}

// ---- Settlement (called when escrow releases a vendor payment) — Deep Batch 2 hardened ----
// Double-settle is structurally impossible: each record is first claimed
// with a conditional PENDING→PAID flip inside the transaction; the loser of
// a concurrent race gets count=0 and skips the wallet movement.

export async function settleCommissionForOrder(orderId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commission.service'), async (dbtx) => {
  const prisma = dbtx;

  const records = await prisma.commissionRecord.findMany({ where: { order_id: orderId, status: 'PENDING' } });
  const settled: number[] = [];

  for (const record of records) {
    const result = await (async (tx) => {
      // 1. Conditional claim (atomic) — concurrent settles lose here.
      const claim = await tx.commissionRecord.updateMany({
        where: { id: record.id, status: 'PENDING' },
        data: { status: 'PAID', paid_at: new Date() },
      });
      if (claim.count === 0) return false;

      // 2. Debit the vendor wallet (atomic decrement) via the TX client.
      const wallet = await tx.wallet.upsert({
        where: { user_id: record.vendor_id },
        update: {},
        create: { user_id: record.vendor_id },
      });
      const updated = await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: { decrement: record.commission_amount } },
      });
      const balanceAfter = Number(updated.balance);

      await tx.walletLedger.create({
        data: withTenantId({
          wallet_id: wallet.id,
          type: 'DEBIT',
          category: 'COMMISSION',
          amount: record.commission_amount,
          balance_before: Math.round((balanceAfter + Number(record.commission_amount)) * 100) / 100,
          balance_after: balanceAfter,
          reference: `COMM-${record.id}-${orderId}`,
          description: `Platform commission on order #${orderId} (${record.commission_rate}%)`,
          related_entity: 'order',
          related_entity_id: orderId,
          status: 'COMPLETED',
          metadata: { contra: 'platform_commission_revenue' },
        }),
      });
      await appendWalletInvalidation(tx, wallet.id);
      return true;
    })(dbtx);
    if (result) settled.push(record.id);
  }

  return { settled };
  });}

// ---- Queries ----

export async function vendorCommissionSummary(vendorId: number) {
  // Module 23 — the vendor's OWN commissions under the vendor's OWN tenant.
  return withTenantContext(commissionUserContext(await resolveCommissionUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    const [records, pendingAgg, paidAgg] = await Promise.all([
    prisma.commissionRecord.findMany({
      where: { vendor_id: vendorId },
      include: { order: { select: { order_number: true, created_at: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    }),
    prisma.commissionRecord.aggregate({
      where: { vendor_id: vendorId, status: 'PENDING' },
      _sum: { commission_amount: true },
      _count: true,
    }),
    prisma.commissionRecord.aggregate({
      where: { vendor_id: vendorId, status: 'PAID' },
      _sum: { commission_amount: true },
      _count: true,
    }),
  ]);

    return {
      records,
      totals: {
        pending: pendingAgg._sum.commission_amount ?? 0,
        pendingCount: pendingAgg._count,
        paid: paidAgg._sum.commission_amount ?? 0,
        paidCount: paidAgg._count,
      },
    };
  });
}

export async function adminListCommissions(query: { page?: number; limit?: number; status?: CommissionStatus; vendorId?: number }) {
  // Module 23 — platform-wide admin commission console.
  return withTenantContext(commissionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.vendorId) where.vendor_id = query.vendorId;

    const [items, total] = await Promise.all([
      prisma.commissionRecord.findMany({
        where,
        include: {
          vendor: { select: { id: true, email: true, vendor_profile: { select: { business_name: true } } } },
          order: { select: { order_number: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.commissionRecord.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

// ---- Rules (admin CRUD) ----

export async function createRule(input: {
  name: string;
  scope: CommissionScope;
  categoryId?: number;
  vendorId?: number;
  rate: number;
  priority?: number;
}) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commission.service'), async (dbtx) => {
  const prisma = dbtx;

  if (input.rate < 0 || input.rate > 100) throw createError(400, 'INVALID_RATE', 'Rate must be between 0 and 100');
  if (input.scope === 'CATEGORY' && !input.categoryId) throw createError(400, 'CATEGORY_REQUIRED', 'Category rules need a categoryId');
  if (input.scope === 'VENDOR' && !input.vendorId) throw createError(400, 'VENDOR_REQUIRED', 'Vendor rules need a vendorId');
  return prisma.commissionRule.create({
    data: withTenantId({
      name: input.name,
      scope: input.scope,
      category_id: input.categoryId,
      vendor_id: input.vendorId,
      rate: input.rate,
      priority: input.priority ?? 10,
    }),
  });
  });}

export async function updateRule(ruleId: number, data: { name?: string; rate?: number; isActive?: boolean; priority?: number }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commission.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.commissionRule.update({
    where: { id: ruleId },
    data: {
      ...(data.name ? { name: data.name } : {}),
      ...(data.rate !== undefined ? { rate: data.rate } : {}),
      ...(data.isActive !== undefined ? { is_active: data.isActive } : {}),
      ...(data.priority !== undefined ? { priority: data.priority } : {}),
    },
  });
  });}

export async function listRules() {
  // Module 23 — platform-wide admin rule catalog (admin:manage route).
  return withTenantContext(commissionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const rules = await prisma.commissionRule.findMany({
      orderBy: [{ scope: 'asc' }, { priority: 'asc' }],
    });
    // Attach vendor business names for VENDOR-scope rules (no FK relation on the rule)
    const vendorIds = [...new Set(rules.map((r) => r.vendor_id).filter((v): v is number => v != null))];
    const vendors = vendorIds.length
      ? await prisma.user.findMany({
          where: { id: { in: vendorIds } },
          select: { id: true, vendor_profile: { select: { business_name: true } } },
        })
      : [];
    const vendorMap = new Map(vendors.map((v) => [v.id, v.vendor_profile?.business_name ?? null]));
    return rules.map((r) => ({ ...r, vendorName: r.vendor_id ? vendorMap.get(r.vendor_id) ?? null : null }));
  });
}
