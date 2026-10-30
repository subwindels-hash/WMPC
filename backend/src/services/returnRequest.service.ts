import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 26 (2026-08-12) — Orders/checkout read posture.
// listReturns with a userId is the customer's OWN RMAs (record-derived
// tenant). Without a userId it is the admin console (platform).
// ------------------------------------------------------------------
export function returnPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'returnRequest.admin',
    requestId: undefined,
  };
}

export function returnUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'returnRequest.user',
    requestId: undefined,
  };
}

export async function resolveReturnUserTenant(userId: number): Promise<number | null> {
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
// Session 15 Step 133 — Returns, Refunds & Dispute Resolution (RMA)
// RMA, exchanges, partial/full refunds, return labels/tracking, inspection workflow, buyer/seller disputes, admin mediation, AI dispute assistant, evidence upload, escalation, audit history.
// Reuses Refund/Dispute/Escrow refund path via resolveRefundSource.
// ============================================================

export const RETURN_TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ['APPROVED', 'REJECTED'],
  APPROVED: ['RECEIVED', 'CANCELLED'],
  RECEIVED: ['INSPECTED', 'REJECTED'],
  INSPECTED: ['REFUNDED', 'EXCHANGED', 'REJECTED'],
  REFUNDED: [],
  EXCHANGED: [],
  REJECTED: ['REQUESTED'],
  CANCELLED: [],
};

export function canTransitionReturn(from: string, to: string): boolean {
  if (from === to) return true;
  return (RETURN_TRANSITIONS[from] ?? []).includes(to);
}

export function auditEntry(action: string, actor: string, note?: string) {
  return { action, actor, timestamp: new Date().toISOString(), note };
}

export async function createReturnRequest(input: { orderId: number; userId: number; type?: string; reason: string; items: Array<{ productId: number; quantity: number; orderItemId?: number; reason?: string }> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('returnRequest.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.order.findUnique({ where: { id: input.orderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Order not found');
  if (order.customer_id !== input.userId) throw createError(403, 'FORBIDDEN', 'Not your order');

  const ret = await prisma.returnRequest.create({
    data: withTenantId({
      order_id: input.orderId,
      user_id: input.userId,
      type: input.type ?? 'RETURN',
      reason: input.reason,
      status: 'REQUESTED',
      audit_history: [auditEntry('REQUESTED', `user:${input.userId}`, input.reason)] as any,
    }),
  });

  for (const it of input.items) {
    await prisma.returnItem.create({
    data: withTenantId({
        return_id: ret.id,
        order_item_id: it.orderItemId,
        product_id: it.productId,
        quantity: it.quantity,
        reason: it.reason ?? input.reason,
      }),
    });
  }

  return ret;
  });}

export async function transitionReturn(returnId: number, toStatus: string, actor: string, note?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('returnRequest.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.returnRequest.findUnique({ where: { id: returnId } });
  if (!existing) throw createError(404, 'NOT_FOUND', 'Return not found');
  if (!canTransitionReturn(existing.status, toStatus)) throw createError(400, 'INVALID_TRANSITION', `Cannot transition ${existing.status} → ${toStatus}`);
  const history = (existing.audit_history as Array<Record<string, unknown>>) ?? [];
  history.push(auditEntry(toStatus, actor, note));
  return prisma.returnRequest.update({
    where: { id: returnId },
    data: { status: toStatus, audit_history: history as any },
  });
  });}

export async function inspectReturn(returnId: number, inspectorId: number, input: { condition: string; notes?: string; images?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('returnRequest.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.returnRequest.findUnique({ where: { id: returnId } });
  if (!existing) throw createError(404, 'NOT_FOUND', 'Return not found');
  await prisma.returnInspection.create({
    data: withTenantId({
      return_id: returnId,
      inspector_id: inspectorId,
      condition: input.condition,
      notes: input.notes,
      images: (input.images ?? []) as any,
    }),
  });
  return transitionReturn(returnId, 'INSPECTED', `inspector:${inspectorId}`, `${input.condition}: ${input.notes ?? ''}`);
  });}

export async function generateReturnLabel(returnId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('returnRequest.service'), async (dbtx) => {
  const prisma = dbtx;

  const ret = await prisma.returnRequest.findUnique({ where: { id: returnId } });
  if (!ret) throw createError(404, 'NOT_FOUND', 'Return not found');
  const labelUrl = `/labels/return-${returnId}-${Date.now()}.pdf`;
  const tracking = `RTN-${returnId}-${Date.now().toString(36).toUpperCase()}`;
  return prisma.returnRequest.update({
    where: { id: returnId },
    data: { return_label_url: labelUrl, tracking_number: tracking },
  });
  });}

export async function listReturns(userId?: number, status?: string) {
  // Module 26 — user-scoped vs admin console.
  const ctx = userId
    ? returnUserContext(await resolveReturnUserTenant(userId))
    : returnPlatformContext();
  return withTenantContext(ctx, async (dbtx) => {
    const prisma = dbtx;
    return prisma.returnRequest.findMany({
      where: { ...(userId ? { user_id: userId } : {}), ...(status ? { status } : {}) },
      orderBy: { created_at: 'desc' },
      take: 100,
      include: { items: true },
    });
  });
}
