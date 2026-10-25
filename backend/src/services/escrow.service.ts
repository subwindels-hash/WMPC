import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { appendWalletInvalidation } from './wallet.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 25 (2026-08-12) — Wallet/escrow/payments read posture.
// Admin escrow listing + stats are PLATFORM-wide (the control center
// spans every tenant's holds). Post-FORCE an unscoped base read
// returns zero rows and the escrow console would empty.
// ------------------------------------------------------------------
export function escrowPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'escrow.admin',
    requestId: undefined,
  };
}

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
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below shadows the module-level base client,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers land here without an ALS context; getServiceContext
  // then attributes via service identity instead of the request tenant.
  return withTenantContext(getServiceContext('escrow.service'), async (dbtx) => {
  const prisma = dbtx;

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
        create: withTenantId({
          event_type: 'hold',
          amount,
          performed_by: 0, // System
          note: `₦${amount} held in escrow for order ${orderId}`,
          metadata: { autoReleaseAfterDays },
        }) as any,
      },
    }),
    include: { events: true },
  });

  return escrow;
  });}

// ---- Release Escrow (after delivery confirmation) — atomic, race-proof ----

export async function releaseEscrow(
  escrowId: number,
  releasedBy: number,
  reason?: string
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below shadows the module-level base client,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers land here without an ALS context; getServiceContext
  // then attributes via service identity instead of the request tenant.
  return withTenantContext(getServiceContext('escrow.service'), async (dbtx) => {
  const prisma = dbtx;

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
  const updated = await (async (tx) => {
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
      // Session 36 Module 5 (§31 matrix) — ledger creates were UNSTAMPED:
      // under FORCE RLS the insert was rejected ("new row violates row-level
      // security policy for wallet_ledger") so escrow release/refund failed
      // even though the wallet balance moved. Stamped like every ledger leg.
      data: withTenantId({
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
      }),
    });
    await appendWalletInvalidation(tx, vendorWallet.id);

    // Deduct from customer's pending_balance (if using wallet)
    if (escrow.order.payment_method === 'WALLET') {
      const pending = await tx.wallet.updateMany({
        where: { user_id: escrow.order.customer_id, pending_balance: { gte: amountToRelease } },
        data: { pending_balance: { decrement: amountToRelease } },
      });
      if (pending.count) {
        const customerWallet = await tx.wallet.findUnique({ where: { user_id: escrow.order.customer_id }, select: { id: true } });
        if (customerWallet) await appendWalletInvalidation(tx, customerWallet.id);
      }
    }

    return tx.escrowLedger.findUniqueOrThrow({ where: { id: escrowId } });
  })(dbtx);

  // Audit log
  await recordAdminAudit(releasedBy, 'escrow_release', 'escrow', escrowId, { orderId: escrow.order_id});

  return updated;
  });}

// ---- Refund Escrow (disputes) — atomic, race-proof ----

export async function refundEscrow(
  escrowId: number,
  refundedBy: number,
  reason?: string
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below shadows the module-level base client,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers land here without an ALS context; getServiceContext
  // then attributes via service identity instead of the request tenant.
  return withTenantContext(getServiceContext('escrow.service'), async (dbtx) => {
  const prisma = dbtx;

  const escrow = await prisma.escrowLedger.findUnique({
    where: { id: escrowId },
    include: { order: true },
  });

  if (!escrow) {
    throw createError(404, 'ESCROW_NOT_FOUND', 'Escrow record not found');
  }

  // Idempotent recovery: a previous refund already landed (replay via
  // refund.service.ts) — treat as success, not an error.
  if (escrow.status === 'REFUNDED') {
    return escrow;
  }

  if (!escrowActionAllowed('refund', escrow.status)) {
    throw createError(400, 'INVALID_ESCROW_STATUS', `Cannot refund escrow in ${escrow.status} status`);
  }

  const amountToRefund = Number(escrow.amount_held) - Number(escrow.amount_released);

  // ONE guarded transaction mirroring releaseEscrow: conditional status flip,
  // refund event, customer wallet credit + ledger row, order status flip.
  const updated = await (async (tx) => {
    const guard = await tx.escrowLedger.updateMany({
      where: { id: escrowId, status: { in: ESCROW_ACTIONS.refund as never } },
      data: {
        amount_refunded: amountToRefund,
        status: 'REFUNDED',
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
        note: reason || 'Escrow refunded to customer wallet',
      }),
    });

    // Credit customer wallet (atomic increment)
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
        data: withTenantId({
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
        }),
      });
      await appendWalletInvalidation(tx, customerWallet.id);
    }

    // Update order status to REFUNDED
    await tx.order.update({
      where: { id: escrow.order_id },
      data: { status: 'REFUNDED' },
    });

    return tx.escrowLedger.findUniqueOrThrow({ where: { id: escrowId } });
  })(dbtx);

  await recordAdminAudit(refundedBy, 'escrow_refund', 'escrow', escrowId, { orderId: escrow.order_id});

  return updated;
  });}

// ---- Freeze Escrow (fraud/dispute hold) ----

export async function freezeEscrow(
  escrowId: number,
  frozenBy: number,
  reason?: string
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below shadows the module-level base client,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers land here without an ALS context; getServiceContext
  // then attributes via service identity instead of the request tenant.
  return withTenantContext(getServiceContext('escrow.service'), async (dbtx) => {
  const prisma = dbtx;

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
  await recordAdminAudit(frozenBy, 'escrow_freeze', 'escrow', escrowId, { reason});

  return updated;
  });}

// ---- Unfreeze Escrow (FROZEN → HELD, release recovery path) ----

export async function unfreezeEscrow(
  escrowId: number,
  unfrozenBy: number,
  reason?: string
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below shadows the module-level base client,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers land here without an ALS context; getServiceContext
  // then attributes via service identity instead of the request tenant.
  return withTenantContext(getServiceContext('escrow.service'), async (dbtx) => {
  const prisma = dbtx;

  const escrow = await prisma.escrowLedger.findUnique({ where: { id: escrowId } });

  if (!escrow) {
    throw createError(404, 'ESCROW_NOT_FOUND', 'Escrow record not found');
  }
  if (!escrowActionAllowed('unfreeze', escrow.status)) {
    throw createError(400, 'INVALID_ESCROW_STATUS', 'Can only unfreeze escrow that is currently frozen');
  }

  const updated = await (async (tx) => {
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
  })(dbtx);

  await prisma.auditLog.create({
    data: withTenantId({
      user_id: unfrozenBy,
      action_type: 'escrow_unfreeze',
      entity_type: 'escrow',
      entity_id: escrowId,
      metadata: { reason },
    }),
  });

  return updated;
  });}

// ---- List Escrow Records (admin) ----

export async function listEscrow(page = 1, limit = 20, status?: string) {
  // Module 25 — admin escrow console spans ALL tenants.
  return withTenantContext(escrowPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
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
  });
}

// ---- Get Escrow Stats ----

export async function getEscrowStats() {
  // Module 25 — admin escrow totals span ALL tenants.
  return withTenantContext(escrowPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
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
  });
}

// ============================================================
// Session 38 — settlement-funded partial escrow release
//
// The automatic payout engine pays the vendor's NET settlement amount while the
// escrow hold covers the customer's full payment (product value + fees + tax +
// shipping). These two helpers let the engine move only the vendor's earnings
// out of escrow (idempotently, keyed by the settlement) and then retain the
// platform's share as an audited event — instead of the legacy full-release
// path crediting the entire customer payment to the vendor's wallet.
// ============================================================

export interface EscrowFundingResult {
  released: boolean;
  amountReleased: number;
  escrowStatus: string;
  reason: string;
}

/**
 * Release exactly `amount` from an order's escrow hold to the vendor wallet.
 *
 * Idempotency: the caller supplies a deterministic ledger `reference`
 * (unique on wallet_ledger); a replay returns `released: false` with
 * `reason: 'already_funded'` instead of crediting twice. The status claim is a
 * conditional `updateMany` on the observed `amount_released`, so two concurrent
 * workers cannot both move the same naira.
 */
export async function releaseEscrowAmountToVendor(input: {
  escrowId: number;
  amount: number;
  releasedBy: number;
  reason: string;
  reference: string;
}): Promise<EscrowFundingResult> {
  const amount = Math.round(Math.max(0, Number(input.amount)) * 100) / 100;
  if (amount <= 0) return { released: false, amountReleased: 0, escrowStatus: 'UNCHANGED', reason: 'amount_not_positive' };

  return withTenantContext(getServiceContext('escrow.service'), async (dbtx) => {
    const prisma = dbtx;
    const escrow = await prisma.escrowLedger.findUnique({ where: { id: input.escrowId }, include: { order: true } });
    if (!escrow) throw createError(404, 'ESCROW_NOT_FOUND', 'Escrow record not found');
    if (escrow.status === 'REFUNDED' || escrow.status === 'FROZEN') {
      return { released: false, amountReleased: 0, escrowStatus: escrow.status, reason: `escrow_${escrow.status.toLowerCase()}` };
    }

    const already = await prisma.walletLedger.findUnique({ where: { reference: input.reference }, select: { id: true } });
    if (already) {
      return { released: false, amountReleased: amount, escrowStatus: escrow.status, reason: 'already_funded' };
    }

    const remaining = Math.round((Number(escrow.amount_held) - Number(escrow.amount_released)) * 100) / 100;
    if (remaining < amount) {
      return { released: false, amountReleased: 0, escrowStatus: escrow.status, reason: `insufficient_escrow_hold (remaining ${remaining})` };
    }

    return (async (tx) => {
      const observedReleased = Number(escrow.amount_released);
      const newReleased = Math.round((observedReleased + amount) * 100) / 100;
      const fullyReleased = newReleased >= Number(escrow.amount_held);
      const claim = await tx.escrowLedger.updateMany({
        where: { id: input.escrowId, amount_released: escrow.amount_released },
        data: {
          amount_released: newReleased,
          status: fullyReleased ? 'RELEASED' : 'PARTIALLY_RELEASED',
          ...(fullyReleased ? { released_at: new Date(), release_reason: input.reason } : {}),
        },
      });
      if (claim.count === 0) {
        // Lost the race: the other worker's release is authoritative.
        return { released: false, amountReleased: 0, escrowStatus: 'RACE_LOST', reason: 'escrow_state_changed' };
      }

      // Credit the vendor wallet through the canonical primitive (immutable row).
      const vendorWallet = await tx.wallet.findUnique({ where: { user_id: escrow.order.vendor_id } });
      if (!vendorWallet) throw createError(422, 'ESCROW_VENDOR_WALLET_MISSING', 'Vendor wallet not found — funding rolled back');
      const updated = await tx.wallet.update({ where: { id: vendorWallet.id }, data: { balance: { increment: amount } } });
      const balanceAfter = Number(updated.balance);
      await tx.walletLedger.create({
        data: withTenantId({
          wallet_id: vendorWallet.id,
          type: 'CREDIT',
          category: 'ESCROW_RELEASE',
          amount,
          balance_before: Math.round((balanceAfter - amount) * 100) / 100,
          balance_after: balanceAfter,
          reference: input.reference,
          description: input.reason,
          related_user_id: escrow.order.customer_id,
          related_entity: 'order',
          related_entity_id: escrow.order_id,
          metadata: { escrow_id: input.escrowId, contra: 'escrow_payable_settled', partial: !fullyReleased },
        }),
      });
      await appendWalletInvalidation(tx, vendorWallet.id);

      await tx.escrowEvent.create({
        data: withTenantId({
          escrow_id: input.escrowId,
          event_type: 'partial_release',
          amount,
          performed_by: input.releasedBy,
          note: input.reason,
          metadata: { reference: input.reference, remaining_after: Math.round((Number(escrow.amount_held) - newReleased) * 100) / 100 },
        }),
      });

      // Customer wallet payments also carry a pending_balance sub-account.
      if (escrow.order.payment_method === 'WALLET') {
        const pending = await tx.wallet.updateMany({
          where: { user_id: escrow.order.customer_id, pending_balance: { gte: amount } },
          data: { pending_balance: { decrement: amount } },
        });
        if (pending.count) {
          const customerWallet = await tx.wallet.findUnique({ where: { user_id: escrow.order.customer_id }, select: { id: true } });
          if (customerWallet) await appendWalletInvalidation(tx, customerWallet.id);
        }
      }

      return { released: true, amountReleased: amount, escrowStatus: fullyReleased ? 'RELEASED' : 'PARTIALLY_RELEASED', reason: 'released' };
    })(dbtx);
  });
}

/**
 * Retain the remaining escrow balance (platform fees, tax withholding, reserve)
 * once a payout has been confirmed by the provider. No vendor wallet movement:
 * the retained amount is recorded as an escrow event + fully released hold.
 */
export async function retainEscrowPlatformShare(input: {
  escrowId: number;
  actorId: number;
  reason: string;
  metadata?: Record<string, unknown>;
}): Promise<{ retained: number; escrowStatus: string; reason: string }> {
  return withTenantContext(getServiceContext('escrow.service'), async (dbtx) => {
    const prisma = dbtx;
    const escrow = await prisma.escrowLedger.findUnique({ where: { id: input.escrowId } });
    if (!escrow) throw createError(404, 'ESCROW_NOT_FOUND', 'Escrow record not found');
    const remaining = Math.round((Number(escrow.amount_held) - Number(escrow.amount_released)) * 100) / 100;
    if (remaining <= 0 || escrow.status === 'RELEASED' || escrow.status === 'REFUNDED') {
      return { retained: 0, escrowStatus: escrow.status, reason: 'nothing_to_retain' };
    }
    const claim = await prisma.escrowLedger.updateMany({
      where: { id: input.escrowId, amount_released: escrow.amount_released },
      data: {
        amount_released: escrow.amount_held,
        status: 'RELEASED',
        released_at: new Date(),
        release_reason: input.reason,
      },
    });
    if (claim.count === 0) return { retained: 0, escrowStatus: 'RACE_LOST', reason: 'escrow_state_changed' };
    await prisma.escrowEvent.create({
      data: withTenantId({
        escrow_id: input.escrowId,
        event_type: 'platform_fee_retained',
        amount: remaining,
        performed_by: input.actorId,
        note: input.reason,
        metadata: (input.metadata ?? {}) as never,
      }),
    });
    return { retained: remaining, escrowStatus: 'RELEASED', reason: 'retained' };
  });
}
