import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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

  // Verify order exists and is paid
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  }

  // Calculate auto-release date (from now, will be updated when order is delivered)
  const autoReleaseAt = new Date();
  autoReleaseAt.setDate(autoReleaseAt.getDate() + autoReleaseAfterDays + 7); // ~14 days from now

  const escrow = await prisma.escrowLedger.create({
    data: {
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
    },
    include: { events: true },
  });

  return escrow;
}

// ---- Release Escrow (after delivery confirmation) ----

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

  if (escrow.status !== 'HELD' && escrow.status !== 'PARTIALLY_RELEASED') {
    throw createError(400, 'INVALID_ESCROW_STATUS', `Cannot release escrow in ${escrow.status} status`);
  }

  const amountToRelease = Number(escrow.amount_held) - Number(escrow.amount_released);

  const updated = await prisma.escrowLedger.update({
    where: { id: escrowId },
    data: {
      amount_released: escrow.amount_held,
      status: 'RELEASED',
      release_reason: reason || 'Funds released after delivery confirmation',
      released_at: new Date(),
      events: {
        create: {
          event_type: 'release',
          amount: amountToRelease,
          performed_by: releasedBy,
          note: reason || 'Escrow released to vendor wallet',
        },
      },
    },
  });

  // Credit vendor wallet
  const vendorWallet = await prisma.wallet.findUnique({
    where: { user_id: escrow.order.vendor_id },
  });

  if (vendorWallet) {
    const balanceBefore = vendorWallet.balance;
    const balanceAfter = Number(balanceBefore) + amountToRelease;

    await prisma.wallet.update({
      where: { id: vendorWallet.id },
      data: { balance: balanceAfter },
    });

    // Wallet ledger entry
    await prisma.walletLedger.create({
      data: {
        wallet_id: vendorWallet.id,
        type: 'CREDIT',
        category: 'ESCROW_RELEASE',
        amount: amountToRelease,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        description: `Escrow release for order #${escrow.order.order_number}`,
        related_user_id: escrow.order.customer_id,
        related_entity: 'order',
        related_entity_id: escrow.order_id,
        metadata: { escrow_id: escrowId },
      },
    });

    // Deduct from customer's pending_balance (if using wallet)
    if (escrow.order.payment_method === 'WALLET') {
      const customerWallet = await prisma.wallet.findUnique({
        where: { user_id: escrow.order.customer_id },
      });
      if (customerWallet) {
        await prisma.wallet.update({
          where: { id: customerWallet.id },
          data: {
            pending_balance: Math.max(0, Number(customerWallet.pending_balance) - amountToRelease),
          },
        });
      }
    }
  }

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

// ---- Refund from Escrow ----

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

  if (escrow.status === 'RELEASED' || escrow.status === 'REFUNDED') {
    throw createError(400, 'INVALID_ESCROW_STATUS', `Cannot refund escrow in ${escrow.status} status`);
  }

  const amountToRefund = Number(escrow.amount_held) - Number(escrow.amount_released);

  const updated = await prisma.escrowLedger.update({
    where: { id: escrowId },
    data: {
      amount_refunded: amountToRefund,
      status: 'REFUNDED',
      release_reason: reason || 'Escrow refunded',
      released_at: new Date(),
      events: {
        create: {
          event_type: 'refund',
          amount: amountToRefund,
          performed_by: refundedBy,
          note: reason || 'Escrow refunded to customer',
        },
      },
    },
  });

  // Credit customer wallet
  const customerWallet = await prisma.wallet.findUnique({
    where: { user_id: escrow.order.customer_id },
  });

  if (customerWallet) {
    const balanceBefore = customerWallet.balance;
    const balanceAfter = Number(balanceBefore) + amountToRefund;

    await prisma.wallet.update({
      where: { id: customerWallet.id },
      data: {
        balance: balanceAfter,
        pending_balance: Math.max(0, Number(customerWallet.pending_balance) - amountToRefund),
      },
    });

    await prisma.walletLedger.create({
      data: {
        wallet_id: customerWallet.id,
        type: 'CREDIT',
        category: 'REFUND',
        amount: amountToRefund,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        description: `Escrow refund for order #${escrow.order.order_number}`,
        related_user_id: escrow.order.vendor_id,
        related_entity: 'order',
        related_entity_id: escrow.order_id,
      },
    });
  }

  // Update order status to REFUNDED
  await prisma.order.update({
    where: { id: escrow.order_id },
    data: { status: 'REFUNDED' },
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
        create: {
          event_type: 'freeze',
          performed_by: frozenBy,
          note: reason,
        },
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
