import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, onPostCommit, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { debitWalletInTx, creditWalletInTx } from './wallet.service.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 26 (2026-08-12) — Orders/checkout read posture.
// listRefunds with a userId is the customer's OWN refunds (record-
// derived tenant). Without a userId it is the admin console (platform).
// ------------------------------------------------------------------
export function refundPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'refund.admin',
    requestId: undefined,
  };
}

export function refundUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'refund.user',
    requestId: undefined,
  };
}

export async function resolveRefundUserTenant(userId: number): Promise<number | null> {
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

// Session 8 — Chargeback & refund (Step 90). Precursor to the full Returns,
// Refunds & Dispute Resolution system (Step 133). Reuses the escrow refund
// source logic (auto-selects escrow/vendor-wallet/gateway by order state).

export async function requestRefund(userId: number, orderId: number, reason: string) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('refund.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!reason.trim()) throw createError(400, 'INVALID_INPUT', 'A reason is required');
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (order.customer_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  const existing = await prisma.refund.findFirst({ where: { order_id: orderId, status: { in: ['PENDING', 'APPROVED'] } } });
  if (existing) throw createError(409, 'REFUND_EXISTS', 'A refund is already in progress for this order');
  // Session 36 Module 5 (§31 matrix) — the refund create was UNSTAMPED: under
  // FORCE RLS the insert was rejected ("new row violates row-level security
  // policy for refunds") so every customer refund request failed. Stamp the
  // ambient tenant like every other create path.
  return prisma.refund.create({ data: withTenantId({ order_id: orderId, amount: order.total_amount, reason: reason.trim() }) });
  });}

/**
 * Refund list scoping (pure).
 *
 * Customers see refunds raised against THEIR orders; vendors see refunds
 * raised against orders they sold. Previously every non-admin caller was
 * filtered on `order.customer_id`, so a vendor always received an empty list —
 * their own orders' refund requests were invisible in every surface that
 * reused this service (the admin console was unaffected because it reads
 * platform-wide).
 */
export function buildRefundListWhere(opts: { userId?: number; role?: string; status?: string } = {}) {
  const where: Record<string, unknown> = {};
  if (opts.status) where.status = opts.status;
  if (opts.userId && opts.role === 'VENDOR') {
    where.order = { vendor_id: opts.userId };
  } else if (opts.userId) {
    where.order = { customer_id: opts.userId };
  }
  return where;
}

export async function listRefunds(opts: { userId?: number; status?: string; role?: string } = {}) {
  // Module 26 — user-scoped vs admin console.
  const ctx = opts.userId
    ? refundUserContext(await resolveRefundUserTenant(opts.userId))
    : refundPlatformContext();
  return withTenantContext(ctx, async (dbtx) => {
    const prisma = dbtx;
    const where = buildRefundListWhere(opts);
    return prisma.refund.findMany({ where, include: { order: { select: { id: true, order_number: true, customer_id: true, vendor_id: true } } }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

/** Determine the refund source by order state. Pure (unit-tested). */
export function resolveRefundSource(orderStatus: string, escrowStatus: string): 'escrow' | 'vendor_wallet' | 'gateway' {
  if (escrowStatus === 'HELD' || escrowStatus === 'PARTIALLY_RELEASED') return 'escrow';
  if (orderStatus === 'COMPLETED' || orderStatus === 'DELIVERED') return 'vendor_wallet';
  return 'gateway';
}

/** A refund row can be claimed for approval only from PENDING. Pure (unit-tested). */
export function canClaimRefund(status: string): boolean {
  return status === 'PENDING';
}

/**
 * Approve a refund — exactly-once money movement.
 *
 * Deep Batch 2 (Session 8): the previous implementation (a) checked PENDING
 * outside any claim (two concurrent approves could both proceed), (b) silently
 * "completed" COMPLETED/DELIVERED orders WITHOUT refunding anyone (the
 * vendor_wallet source resolveRefundSource returned was never implemented),
 * and (c) updated order/refund rows unconditionally. Now:
 *   1. claim  PENDING → PROCESSING via updateMany (409 REFUND_STATE_CHANGED on a lost race)
 *   2. escrow source       → existing guarded refundEscrow (idempotent recovery if already REFUNDED)
 *   3. vendor_wallet source → ONE transaction: guarded vendor debit + atomic customer
 *      credit + REFUND ledger legs + conditional order claim + restock + COMPLETED
 *   4. gateway source      → FAILS CLOSED (400 GATEWAY_REFUND_REQUIRED) — no gateway-refund
 *      adapter exists, so never silently "complete"; claim is reverted (no money moved)
 */
export async function approveRefund(refundId: number, adminId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('refund.service'), async (dbtx) => {
  const prisma = dbtx;

  const refund = await prisma.refund.findUnique({
    where: { id: refundId },
    include: { order: { include: { escrow: true } } },
  });
  if (!refund) throw createError(404, 'REFUND_NOT_FOUND', 'Refund not found');
  if (!canClaimRefund(refund.status)) throw createError(400, 'INVALID_STATUS', `Refund is ${refund.status}`);

  const order = refund.order;

  // 1. Claim — exactly one winner across concurrent approvals.
  const claimed = await prisma.refund.updateMany({
    where: { id: refundId, status: 'PENDING' },
    data: { status: 'PROCESSING', processed_by: adminId },
  });
  if (claimed.count === 0) {
    throw createError(409, 'REFUND_STATE_CHANGED', 'Refund was already processed — refresh and retry');
  }

  const source = resolveRefundSource(order.status, order.escrow?.status ?? 'RELEASED');

  // 2. Route by source. Fail-closed gateway first (before any money mutation).
  if (source === 'gateway') {
    await prisma.refund.updateMany({
      where: { id: refundId, status: 'PROCESSING' },
      data: { status: 'PENDING' },
    });
    throw createError(400, 'GATEWAY_REFUND_REQUIRED', 'This order was paid via a gateway after escrow release — a gateway refund must be initiated externally; no funds were moved');
  }

  try {
    if (source === 'escrow' && order.escrow) {
      await approveFromEscrow(order, refund, adminId);
    } else {
      await approveFromVendorWallet(order, refund, adminId);
    }
  } catch (err) {
    // Money moved → keep PROCESSING for admin review (recovery path re-completes
    // idempotently); no money moved (vendor-wallet tx rolled back) → revert claim.
    if (source === 'vendor_wallet') {
      const mayRevert = await prisma.refund.updateMany({
        where: { id: refundId, status: 'PROCESSING' },
        data: { status: 'PENDING' },
      });
      if (mayRevert.count > 0) throw err;
    }
    throw err;
  }

  const completedRefund = await prisma.refund.findUniqueOrThrow({ where: { id: refundId } });
  // Session 38 — a refund reduces the vendor payable (or cancels it when the
  // whole order is refunded); re-derive the payout schedule idempotently.
  onPostCommit(async () => {
    const { onOrderRiskChanged } = await import('./vendorPayout.service.js');
    await onOrderRiskChanged(order.id);
  });
  return completedRefund;
  });}

async function approveFromEscrow(
  order: { id: number; status: string; customer_id: number },
  refund: { id: number; amount: unknown; order_id: number },
  adminId: number
) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('refund.service'), async (dbtx) => {
  const prisma = dbtx;

  // Existing guarded escrow refund (its own transaction; escrow status claim
  // makes double-refund impossible). Idempotent recovery: an earlier attempt
  // that refunded escrow but crashed before completing → escrow already
  // REFUNDED → continue to complete the refund row.
  const escrow = await prisma.escrowLedger.findUnique({ where: { order_id: order.id } });
  if (escrow && escrow.status !== 'REFUNDED') {
    const { refundEscrow } = await import('./escrow.service.js');
    await refundEscrow(escrow.id, adminId, `Approved refund #${refund.id}`);
  }
  await completeRefundRecord(order.id, refund.id);
  });}

async function approveFromVendorWallet(
  order: { id: number; status: string; customer_id: number; vendor_id: number },
  refund: { id: number; amount: unknown; order_id: number },
  adminId: number
) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('refund.service'), async (dbtx) => {
  const prisma = dbtx;

  // ONE transaction: guarded vendor debit + atomic customer credit + REFUND
  // ledger legs + conditional order claim + restock. Any failure rolls back —
  // the caller reverts the PROCESSING claim so the admin can retry.
  const amount = Number(refund.amount);
  const reference = `RFND-${refund.id}`;
  await (async (tx) => {
    const vendorWallet = await tx.wallet.upsert({
      where: { user_id: order.vendor_id },
      update: {},
      create: { user_id: order.vendor_id },
    });
    await debitWalletInTx(tx, vendorWallet.id, amount, reference, {
      category: 'REFUND',
      description: `Refund #${refund.id} to customer for order #${order.id}`,
      relatedUserId: order.customer_id,
      relatedEntity: 'order',
      relatedEntityId: order.id,
      metadata: { contra: 'refund_payable', approved_by: adminId },
    });
    const customerWallet = await tx.wallet.upsert({
      where: { user_id: order.customer_id },
      update: {},
      create: { user_id: order.customer_id },
    });
    await creditWalletInTx(tx, customerWallet.id, amount, `${reference}-in`, {
      category: 'REFUND',
      description: `Refund #${refund.id} for order #${order.id}`,
      relatedUserId: order.vendor_id,
      relatedEntity: 'order',
      relatedEntityId: order.id,
      metadata: { contra: 'refund_receivable', approved_by: adminId },
    });
    // Conditional order claim — the order must not already be REFUNDED/CANCELLED.
    const orderClaim = await tx.order.updateMany({
      where: { id: order.id, status: { notIn: ['REFUNDED', 'CANCELLED'] } },
      data: { status: 'REFUNDED' },
    });
    if (orderClaim.count === 0) {
      throw createError(409, 'ORDER_STATE_CHANGED', 'Order is already refunded or cancelled — no funds were moved');
    }
    // Restock PHYSICAL items (order was paid; refund returns inventory).
    const { restockOrder } = await import('./productInventory.service.js');
    await restockOrder(tx as never, order.id);
    const done = await tx.refund.updateMany({
      where: { id: refund.id, status: 'PROCESSING' },
      data: { status: 'COMPLETED', processed_by: adminId },
    });
    if (done.count === 0) throw createError(409, 'REFUND_STATE_CHANGED', 'Refund state changed concurrently');
  })(dbtx);
  });}

async function completeRefundRecord(orderId: number, refundId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('refund.service'), async (dbtx) => {
  const prisma = dbtx;

  // Completion tx for the escrow path (money already moved via refundEscrow):
  // conditional order claim + restock + refund COMPLETED. If this fails the
  // refund stays PROCESSING and the recovery path re-completes idempotently.
  await (async (tx) => {
    await tx.order.updateMany({
      where: { id: orderId, status: { notIn: ['REFUNDED', 'CANCELLED'] } },
      data: { status: 'REFUNDED' },
    });
    const { restockOrder } = await import('./productInventory.service.js');
    await restockOrder(tx as never, orderId);
    const done = await tx.refund.updateMany({
      where: { id: refundId, status: 'PROCESSING' },
      data: { status: 'COMPLETED' },
    });
    if (done.count === 0) throw createError(409, 'REFUND_STATE_CHANGED', 'Refund state changed concurrently');
  })(dbtx);
  });}

export async function rejectRefund(refundId: number, adminId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('refund.service'), async (dbtx) => {
  const prisma = dbtx;

  const refund = await prisma.refund.findUnique({ where: { id: refundId } });
  if (!refund) throw createError(404, 'REFUND_NOT_FOUND', 'Refund not found');
  if (!canClaimRefund(refund.status)) throw createError(400, 'INVALID_STATUS', `Refund is ${refund.status}`);
  const rejected = await prisma.refund.updateMany({
    where: { id: refundId, status: 'PENDING' },
    data: { status: 'REJECTED', processed_by: adminId },
  });
  if (rejected.count === 0) throw createError(409, 'REFUND_STATE_CHANGED', 'Refund state changed concurrently');
  const rejectedRefund = await prisma.refund.findUniqueOrThrow({ where: { id: refundId } });
  // Session 38 — a rejected refund no longer blocks the payout.
  onPostCommit(async () => {
    const { onOrderRiskChanged } = await import('./vendorPayout.service.js');
    await onOrderRiskChanged(rejectedRefund.order_id);
  });
  return rejectedRefund;
  });}
