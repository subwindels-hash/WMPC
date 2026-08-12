import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 2 (Steps 6–7) — Escrow system + payment protection.
// Deep Batch 2 hardening:
//  • holdInEscrow verifies the order is actually PAID (comment always
//    claimed it; Deep Batch 2 made it true).
//  • release/refund are single guarded $transactions: the status flip is
//    a conditional updateMany inside the transaction — concurrent calls
//    cannot double-pay or double-refund; mid-sequence crashes roll back.
//  • unfreezeEscrow restores FROZEN → HELD (release recovery path).
// ============================================================

/** Escrow action → allowed source states. Pure (unit-tested). */
export const ESCROW_ACTIONS: Record<string, string[]> = {
  release: ['HELD', 'PARTIALLY_RELEASED'],
  refund: ['HELD', 'PARTIALLY_RELEASED', 'FROZEN'],
  freeze: ['HELD'],
  unfreeze: ['FROZEN'],
};

export function escrowActionAllowed(action: keyof typeof ESCROW_ACTIONS, status: string): boolean {
  return (ESCROW_ACTIONS[action] ?? []).includes(status);
}

/** Order states that prove funds were actually received. Pure (unit-tested). */
export const ESCROW_PAID_ORDER_STATES = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'];

export function orderPaidForEscrow(status: string): boolean {
  return ESCROW_PAID_ORDER_STATES.includes(status);
}

// Default: auto-release escrow 7 days after delivery confirmation
const DEFAULT_AUTO_RELEASE_DAYS = 7;

// ---- Hold Funds in Escrow ----

export async function holdInEscrow(
  orderId: number,
  amount: number,
  holdReason?: string,
  autoReleaseAfterDays = DEFAULT_AUTO_RELEASE_DAYS
) {
  // Check if escrow already exists for this order
  const existing = await prisma.escrowLedger.findUnique({ where: { order_id: orderId } });
  if (existing) {
    throw createError(409, 'ESCROW_EXISTS', 'Escrow already held for this order');
  }

  // Verify order exists AND is paid (Deep Batch 2: was only a comment before)
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }
  if (!orderPaidForEscrow(order.status)) {
    throw createError(422, 'ORDER_NOT_PAID', `Cannot hold escrow for an order in ${order.status} status — payment must be confirmed first`);
  }

  // Calculate auto-release date (from now, will be updated when order is delivered)
  const autoReleaseAt = new Date();
  autoReleaseAt.setDate(autoReleaseAt.getDate() + autoReleaseAfterDays + 7); // ~14 days from now

  const escrow = await prisma.escrowLedger.create({
    data: withTenantId({
      order_id: orderId,
      amount_held: amount,
      status: 'HELD',
      hold_reason: holdReason || 'Payment received, funds held until delivery confirmation',
      auto_release_at: autoReleaseAt,
      events: {
        create: {
          event_type: 'hold',
          amount,
          performed_by: 0, // System
          note: `₦${amount} held in escrow for order ${orderId}`,
          metadata: { autoReleaseAfterDays },
        },
      },
    }),
    include: { events: true },
  });

  return escrow;
}

// ---- Release Escrow (after delivery confirmation) — atomic, race-proof ----

export async function releaseEscrow(
  escrowId: number,
  releasedBy: number,
  reason?: string
) {
  const escrow = await prisma.escrowLedger.findUnique({
    where: { id: escrowId },
    include: { order: true },
  });

  if (!escrow) {
    throw createError(404, 'ESCROW_NOT_FOUND', 'Escrow record not found');
  }

  if (!escrowActionAllowed('release', escrow.status)) {
    throw createError(400, 'INVALID_ESCROW_STATUS', `Cannot release escrow in ${escrow.status} status`);
  }

  const amountToRelease = Number(escrow.amount_held) - Number(escrow.amount_released);
  const releasedAt = new Date();

  // ONE guarded transaction: status flip (conditional, atomic) + vendor credit
  // + ledger row + customer pending decrement. Concurrent calls lose the race
  // at the conditional update; mid-sequence crashes roll everything back —
  // the vendor can never be credited twice and never be skipped.
  const updated = await prisma.$transaction(async (tx) => {
    const guard = await tx.escrowLedger.updateMany({
      where: { id: escrowId, status: { in: ESCROW_ACTIONS.release as never } },
      data: {
        amount_released: escrow.amount_held,
        status: 'RELEASED',
        release_reason: reason || 'Funds released after delivery confirmation',
        released_at: releasedAt,
      },
    });
    if (guard.count === 0) {
      throw createError(409, 'ESCROW_STATE_CHANGED', 'Escrow state changed concurrently — no funds were moved; retry or review');
    }

    await tx.escrowEvent.create({
      data: withTenantId({
        escrow_id: escrowId,
        event_type: 'release',
        amount: amountToRelease,
        performed_by: releasedBy,
        note: reason || 'Escrow released to vendor wallet',
      }),
    });

    // Credit vendor wallet (atomic increment)
    const vendorWallet = await tx.wallet.findUnique({ where: { user_id: escrow.order.vendor_id } });
    if (!vendorWallet) {
      throw createError(422, 'ESCROW_VENDOR_WALLET_MISSING', 'Vendor wallet not found — release rolled back, funds remain held');
    }
    const updatedVendorWallet = await tx.wallet.update({
      where: { id: vendorWallet.id },
      data: { balance: { increment: amountToRelease } },
    });
    const balanceAfter = Number(updatedVendorWallet.balance);

    await tx.walletLedger.create({
      data: {
        wallet_id: vendorWallet.id,
        type: 'CREDIT',
        category: 'ESCROW_RELEASE',
        amount: amountToRelease,
        balance_before: Math.round((balanceAfter - amountToRelease) * 100) / 100,
        balance_after: balanceAfter,
        reference: `ESCR-${escrowId}-${amountToRelease}`,
        description: `Escrow release for order #${escrow.order.order_number}`,
        related_user_id: escrow.order.customer_id,
        related_entity: 'order',
        related_entity_id: escrow.order_id,
        metadata: { escrow_id: escrowId, contra: 'escrow_payable_settled' },
      },
    });

    // Deduct from customer's pending_balance (if using wallet)
    if (escrow.order.payment_method === 'WALLET') {
      await tx.wallet.updateMany({
        where: { user_id: escrow.order.customer_id, pending_balance: { gte: amountToRelease } },
        data: { pending_balance: { decrement: amountToRelease } },
      });
    }

    return tx.escrowLedger.findUniqueOrThrow({ where: { id: escrowId } });
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      user_id: releasedBy,
      action_type: 'escrow_release',
      entity_type: 'escrow',
      entity_id: escrowId,
      metadata: { orderId: escrow.order_id, amount: amountToRelease.toString() },
    },
  });

  // Step 22 — settle platform commission (PENDING → PAID, vendor wallet debit)
  try {
    const { settleCommissionForOrder } = await import('./commission.service.js');
    await settleCommissionForOrder(escrow.order_id);
  } catch (error) {
    console.error('[commission] settlement failed on escrow release:', error);
  }

  return updated;
}

// ---- Refund from Escrow — atomic, race-proof ----

export async function refundEscrow(
  escrowId: number,
  refundedBy: number,
  reason?: string
) {
  const escrow = await prisma.escrowLedger.findUnique({
    where: { id: escrowId },
    include: { order: true },
  });

  if (!escrow) {
    throw createError(404, 'ESCROW_NOT_FOUND', 'Escrow record not found');
  }

  if (!escrowActionAllowed('refund', escrow.status)) {
    throw createError(400, 'INVALID_ESCROW_STATUS', `Cannot refund escrow in ${escrow.status} status`);
  }

  const amountToRefund = Number(escrow.amount_held) - Number(escrow.amount_released);
  const refundedAt = new Date();

  // ONE guarded transaction — the customer can never be refunded twice,
  // and a mid-sequence crash cannot leave escrow REFUNDED without the credit.
  const updated = await prisma.$transaction(async (tx) => {
    const guard = await tx.escrowLedger.updateMany({
      where: { id: escrowId, status: { in: ESCROW_ACTIONS.refund as never } },
      data: {
        amount_refunded: amountToRefund,
        status: 'REFUNDED',
        release_reason: reason || 'Escrow refunded',
        released_at: refundedAt,
      },
    });
    if (guard.count === 0) {
      throw createError(409, 'ESCROW_STATE_CHANGED', 'Escrow state changed concurrently — no funds were moved; retry or review');
    }

    await tx.escrowEvent.create({
      data: withTenantId({
        escrow_id: escrowId,
        event_type: 'refund',
        amount: amountToRefund,
        performed_by: refundedBy,
        note: reason || 'Escrow refunded to customer',
      }),
    });

    // Credit customer wallet (atomic)
    const customerWallet = await tx.wallet.findUnique({ where: { user_id: escrow.order.customer_id } });
    if (customerWallet) {
      const updatedCustomerWallet = await tx.wallet.update({
        where: { id: customerWallet.id },
        data: {
          balance: { increment: amountToRefund },
          pending_balance: { decrement: Math.min(amountToRefund, Number(customerWallet.pending_balance)) },
        },
      });
      const balanceAfter = Number(updatedCustomerWallet.balance);
      await tx.walletLedger.create({
        data: {
          wallet_id: customerWallet.id,
          type: 'CREDIT',
          category: 'REFUND',
          amount: amountToRefund,
          balance_before: Math.round((balanceAfter - amountToRefund) * 100) / 100,
          balance_after: balanceAfter,
          reference: `ESCRF-${escrowId}-${amountToRefund}`,
          description: `Escrow refund for order #${escrow.order.order_number}`,
          related_user_id: escrow.order.vendor_id,
          related_entity: 'order',
          related_entity_id: escrow.order_id,
          metadata: { escrow_id: escrowId, contra: 'escrow_payable_voided' },
        },
      });
    }

    // Update order status to REFUNDED
    await tx.order.update({
      where: { id: escrow.order_id },
      data: { status: 'REFUNDED' },
    });

    return tx.escrowLedger.findUniqueOrThrow({ where: { id: escrowId } });
  });

  await prisma.auditLog.create({
    data: {
      user_id: refundedBy,
      action_type: 'escrow_refund',
      entity_type: 'escrow',
      entity_id: escrowId,
      metadata: { orderId: escrow.order_id, amount: amountToRefund.toString(), reason: reason ?? null },
    },
  });

  return updated;
}

// ---- Freeze Escrow (admin override) ----

export async function freezeEscrow(
  escrowId: number,
  frozenBy: number,
  reason: string
) {
  const escrow = await prisma.escrowLedger.findUnique({ where: { id: escrowId } });
  if (!escrow) {
    throw createError(404, 'ESCROW_NOT_FOUND', 'Escrow record not found');
  }

  if (escrow.status !== 'HELD') {
    throw createError(400, 'INVALID_ESCROW_STATUS', 'Can only freeze escrow that is currently held');
  }

  const updated = await prisma.escrowLedger.update({
    where: { id: escrowId },
    data: {
      status: 'FROZEN',
      frozen_by: frozenBy,
      frozen_at: new Date(),
      events: {
        create: withTenantId({
          event_type: 'freeze',
          performed_by: frozenBy,
          note: reason,
        }) as any,
      },
    },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      user_id: frozenBy,
      action_type: 'escrow_freeze',
      entity_type: 'escrow',
      entity_id: escrowId,
      metadata: { reason },
    },
  });

  return updated;
}

// ---- Unfreeze Escrow (admin recovery) — Deep Batch 2 ----
// FROZEN → HELD so a reviewed escrow can be released again; full audit trail.

export async function unfreezeEscrow(
  escrowId: number,
  unfrozenBy: number,
  reason: string
) {
  const escrow = await prisma.escrowLedger.findUnique({ where: { id: escrowId } });
  if (!escrow) {
    throw createError(404, 'ESCROW_NOT_FOUND', 'Escrow record not found');
  }
  if (!escrowActionAllowed('unfreeze', escrow.status)) {
    throw createError(400, 'INVALID_ESCROW_STATUS', 'Can only unfreeze escrow that is currently frozen');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const guard = await tx.escrowLedger.updateMany({
      where: { id: escrowId, status: 'FROZEN' as never },
      data: { status: 'HELD', frozen_by: null, frozen_at: null },
    });
    if (guard.count === 0) {
      throw createError(409, 'ESCROW_STATE_CHANGED', 'Escrow state changed concurrently — no changes applied');
    }
    await tx.escrowEvent.create({
      data: withTenantId({
        escrow_id: escrowId,
        event_type: 'unfreeze',
        performed_by: unfrozenBy,
        note: reason,
      }),
    });
    return tx.escrowLedger.findUniqueOrThrow({ where: { id: escrowId } });
  });

  await prisma.auditLog.create({
    data: {
      user_id: unfrozenBy,
      action_type: 'escrow_unfreeze',
      entity_type: 'escrow',
      entity_id: escrowId,
      metadata: { reason },
    },
  });

  return updated;
}

// ---- List Escrow Records (admin) ----

export async function listEscrow(page = 1, limit = 20, status?: string) {
  const skip = (page - 1) * limit;
  const where: any = {};
  if (status) where.status = status;

  const [records, total] = await Promise.all([
    prisma.escrowLedger.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: 'desc' },
      include: {
        order: {
          select: {
            id: true,
            order_number: true,
            customer: { select: { id: true, first_name: true, last_name: true } },
            vendor: { select: { id: true, first_name: true, last_name: true } },
          },
        },
      },
    }),
    prisma.escrowLedger.count({ where }),
  ]);

  return {
    records,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// ---- Get Escrow Stats ----

export async function getEscrowStats() {
  const [totalHeld, totalReleased, totalRefunded, countHeld, countFrozen] = await Promise.all([
    prisma.escrowLedger.aggregate({
      where: { status: 'HELD' },
      _sum: { amount_held: true },
    }),
    prisma.escrowLedger.aggregate({
      where: { status: 'RELEASED' },
      _sum: { amount_released: true },
    }),
    prisma.escrowLedger.aggregate({
      where: { status: 'REFUNDED' },
      _sum: { amount_refunded: true },
    }),
    prisma.escrowLedger.count({ where: { status: 'HELD' } }),
    prisma.escrowLedger.count({ where: { status: 'FROZEN' } }),
  ]);

  return {
    totalHeld: totalHeld._sum.amount_held || 0,
    totalReleased: totalReleased._sum.amount_released || 0,
    totalRefunded: totalRefunded._sum.amount_refunded || 0,
    countHeld,
    countFrozen,
  };
}
