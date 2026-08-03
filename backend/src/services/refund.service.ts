import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// Session 8 — Chargeback & refund (Step 90). Precursor to the full Returns,
// Refunds & Dispute Resolution system (Step 133). Reuses the escrow refund
// source logic (auto-selects escrow/vendor-wallet/gateway by order state).

export async function requestRefund(userId: number, orderId: number, reason: string) {
  if (!reason.trim()) throw createError(400, 'INVALID_INPUT', 'A reason is required');
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (order.customer_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  const existing = await prisma.refund.findFirst({ where: { order_id: orderId, status: { in: ['PENDING', 'APPROVED'] } } });
  if (existing) throw createError(409, 'REFUND_EXISTS', 'A refund is already in progress for this order');
  return prisma.refund.create({ data: { order_id: orderId, amount: order.total_amount, reason: reason.trim() } });
}

export async function listRefunds(opts: { userId?: number; status?: string } = {}) {
  const where: Record<string, unknown> = {};
  if (opts.status) where.status = opts.status;
  if (opts.userId) where.order = { customer_id: opts.userId };
  return prisma.refund.findMany({ where, include: { order: { select: { id: true, order_number: true, customer_id: true, vendor_id: true } } }, orderBy: { created_at: 'desc' }, take: 100 });
}

/** Determine the refund source by order state. Pure (unit-tested). */
export function resolveRefundSource(orderStatus: string, escrowStatus: string): 'escrow' | 'vendor_wallet' | 'gateway' {
  if (escrowStatus === 'HELD' || escrowStatus === 'PARTIALLY_RELEASED') return 'escrow';
  if (orderStatus === 'COMPLETED' || orderStatus === 'DELIVERED') return 'vendor_wallet';
  return 'gateway';
}

export async function approveRefund(refundId: number, adminId: number) {
  const refund = await prisma.refund.findUnique({ where: { id: refundId }, include: { order: { include: { escrow: true } } } });
  if (!refund) throw createError(404, 'REFUND_NOT_FOUND', 'Refund not found');
  if (refund.status !== 'PENDING') throw createError(400, 'INVALID_STATUS', `Refund is ${refund.status}`);
  const order = refund.order;
  // Route the refund through the existing escrow refund path when funds are held.
  if (order.escrow && (order.escrow.status === 'HELD' || order.escrow.status === 'PARTIALLY_RELEASED')) {
    const { refundEscrow } = await import('./escrow.service.js');
    await refundEscrow(order.escrow.id, adminId, `Approved refund #${refund.id}`);
  }
  // Update order status to REFUNDED.
  await prisma.order.update({ where: { id: order.id }, data: { status: 'REFUNDED' } });
  return prisma.refund.update({ where: { id: refundId }, data: { status: 'COMPLETED', processed_by: adminId } });
}

export async function rejectRefund(refundId: number, adminId: number) {
  const refund = await prisma.refund.findUnique({ where: { id: refundId } });
  if (!refund) throw createError(404, 'REFUND_NOT_FOUND', 'Refund not found');
  if (refund.status !== 'PENDING') throw createError(400, 'INVALID_STATUS', `Refund is ${refund.status}`);
  return prisma.refund.update({ where: { id: refundId }, data: { status: 'REJECTED', processed_by: adminId } });
}
