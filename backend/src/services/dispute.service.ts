import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, getTenantContext, onPostCommit, type RequestContext } from '../config/database.js';
import { authIdentityContext } from './authContext.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

function disputePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'dispute.platform',
    requestId: undefined,
  };
}

function disputeUserContext(tenantId: number | null, userId: number): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'dispute.user',
    requestId: undefined,
  };
}

// ============================================================
// Session 7 — Customer disputes / trust & safety (Step 74)
// Precursor to the full Returns, Refunds & Dispute Resolution system
// (Step 133, Session 15). Pure workflow helper + thin Prisma layer.
// ============================================================

export const DISPUTE_TRANSITIONS: Record<string, string[]> = {
  OPEN: ['UNDER_REVIEW', 'RESOLVED', 'ESCALATED', 'CLOSED'],
  UNDER_REVIEW: ['RESOLVED', 'ESCALATED', 'CLOSED'],
  RESOLVED: ['CLOSED'],
  ESCALATED: ['RESOLVED', 'CLOSED'],
  CLOSED: [],
};

/** Can a dispute move from one status to another? Pure (unit-tested). */
export function canTransitionDispute(from: string, to: string): boolean {
  return (DISPUTE_TRANSITIONS[from] ?? []).includes(to);
}

export async function openDispute(userId: number, orderId: number, reason: string, details?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dispute.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!reason.trim()) throw createError(400, 'INVALID_INPUT', 'A reason is required');
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (order.customer_id !== userId && order.vendor_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'Only the order customer or vendor can open a dispute');
  }
  const existing = await prisma.dispute.findUnique({ where: { order_id: orderId } });
  if (existing) throw createError(409, 'DISPUTE_EXISTS', 'A dispute already exists for this order');
  const dispute = await prisma.dispute.create({ data: withTenantId({ order_id: orderId, opened_by: userId, reason: reason.trim(), details }) });
  // Session 38 — an open dispute pauses the vendor payout immediately.
  onPostCommit(async () => {
    const { onOrderRiskChanged } = await import('./vendorPayout.service.js');
    await onOrderRiskChanged(orderId);
  });
  return dispute;
  });}

export async function listDisputes(opts: { status?: string; userId?: number } = {}) {
  const where: Record<string, unknown> = {};
  if (opts.status) where.status = opts.status;
  if (opts.userId) where.OR = [{ opened_by: opts.userId }, { order: { customer_id: opts.userId } }, { order: { vendor_id: opts.userId } }];
  let ctx: RequestContext;
  if (opts.userId) {
    const u = await withTenantContext(authIdentityContext(), (tx) =>
      tx.user.findUnique({ where: { id: opts.userId }, select: { tenant_id: true } }),
    );
    ctx = disputeUserContext(u?.tenant_id ?? null, opts.userId);
  } else {
    const reqCtx = getTenantContext();
    ctx = reqCtx && reqCtx.tenantId != null ? reqCtx : disputePlatformContext();
  }
  return withTenantContext(ctx, (tx) =>
    tx.dispute.findMany({
      where,
      include: { order: { select: { id: true, order_number: true, customer_id: true, vendor_id: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    }),
  );
}

export async function resolveDispute(disputeId: number, resolverId: number, roleName: string, to: string, resolution?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dispute.service'), async (dbtx) => {
  const prisma = dbtx;

  const dispute = await prisma.dispute.findUnique({ where: { id: disputeId } });
  if (!dispute) throw createError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found');
  // Customers can only close their own; admins can move freely.
  const isAdmin = roleName === 'ADMIN' || roleName === 'SUPER_ADMIN';
  if (!isAdmin && dispute.opened_by !== resolverId) {
    throw createError(403, 'FORBIDDEN', 'Only an admin or the opener can advance this dispute');
  }
  if (!canTransitionDispute(dispute.status, to)) {
    throw createError(400, 'INVALID_TRANSITION', `Cannot go from ${dispute.status} to ${to}`);
  }
  const updated = await prisma.dispute.update({
    where: { id: disputeId },
    data: { status: to as never, resolution: resolution ?? dispute.resolution, resolved_by: ['RESOLVED', 'ESCALATED', 'CLOSED'].includes(to) ? resolverId : dispute.resolved_by },
  });
  // Session 38 — a resolved/closed dispute releases the payout hold.
  onPostCommit(async () => {
    const { onOrderRiskChanged } = await import('./vendorPayout.service.js');
    await onOrderRiskChanged(dispute.order_id);
  });
  return updated;
  });}
