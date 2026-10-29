// ============================================================
// WMPC Delivery Service — delivery ↔ settlement integration
//
// Delivery confirmation does NOT pay anyone. What it does:
//
//   * flips the ORDER to DELIVERED once EVERY shipment in it is delivered or
//     collected (one group delivered out of two changes nothing);
//   * starts the existing escrow release clock from the VERIFIED delivery
//     instant (`escrow_ledger.auto_release_at`), using the platform's
//     `escrow_release_after_delivery_days` policy;
//   * records an escrow event so the money timeline is auditable.
//
// Releasing funds stays with the existing escrow/settlement engine
// (`releaseEscrow`, `escrowRelease.job`, vendor payout triggers). This module
// deliberately has no wallet-write path: there is exactly one settlement
// system, and delivery feeds it evidence.
// ============================================================

import { Prisma, PrismaClient, ShipmentStatus } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext } from '../../config/database.js';
import { deliveryPlatformContext } from './context.js';
import { isDelivered, normalizeStatus } from './status.js';
import { recordDeliveryAudit } from './audit.js';

const prisma = new PrismaClient(prismaClientOptions());

/** Pure: is the order fully delivered given its shipment statuses? */
export function allShipmentsDelivered(statuses: Array<string | ShipmentStatus>): boolean {
  if (statuses.length === 0) return false;
  return statuses.every((s) => isDelivered(normalizeStatus(s)));
}

/** Pure: escrow release instant for a verified delivery. */
export function releaseAtFromDelivery(deliveredAt: Date, windowDays: number): Date {
  const days = Number.isFinite(windowDays) && windowDays >= 0 ? windowDays : 7;
  return new Date(deliveredAt.getTime() + days * 24 * 60 * 60 * 1000);
}

export interface OrderDeliveryOutcome {
  orderDelivered: boolean;
  shipmentCount: number;
  deliveredCount: number;
  escrowScheduledFor: Date | null;
}

/**
 * Apply order/escrow effects after a shipment transition, inside the caller's
 * transaction. Safe to call for every transition: it only acts when the order
 * just became fully delivered.
 */
export async function markOrderDeliveredIfComplete(
  tx: Prisma.TransactionClient,
  orderId: number,
  input: { actorId?: number | null; at?: Date; reason?: string | null } = {},
): Promise<OrderDeliveryOutcome> {
  const at = input.at ?? new Date();
  const shipments = await tx.shipment.findMany({ where: { order_id: orderId }, select: { status: true } });
  const deliveredCount = shipments.filter((s) => isDelivered(normalizeStatus(s.status))).length;
  if (!allShipmentsDelivered(shipments.map((s) => s.status))) {
    return { orderDelivered: false, shipmentCount: shipments.length, deliveredCount, escrowScheduledFor: null };
  }

  const order = await tx.order.findUnique({ where: { id: orderId } });
  if (!order) return { orderDelivered: false, shipmentCount: shipments.length, deliveredCount, escrowScheduledFor: null };

  if (order.status !== 'DELIVERED' && order.status !== 'COMPLETED') {
    await tx.order.update({
      where: { id: orderId },
      data: { status: 'DELIVERED', delivered_at: order.delivered_at ?? at },
    });
    await tx.orderStatusHistory.create({
      data: withTenantId({
        order_id: orderId,
        status: 'DELIVERED',
        changed_by: input.actorId ?? 0,
        note: input.reason ?? 'All shipments verified delivered',
      }),
    });
  }

  // Escrow: start the release clock from verified delivery. Never release.
  let escrowScheduledFor: Date | null = null;
  const escrow = await tx.escrowLedger.findUnique({ where: { order_id: orderId } });
  if (escrow && ['HELD', 'PARTIALLY_RELEASED'].includes(String(escrow.status))) {
    const policy = await tx.deliveryPolicy.findUnique({ where: { policy_key: 'PLATFORM' } });
    const windowDays = policy?.escrow_release_after_delivery_days ?? 7;
    escrowScheduledFor = releaseAtFromDelivery(order.delivered_at ?? at, windowDays);
    await tx.escrowLedger.update({
      where: { id: escrow.id },
      data: {
        auto_release_at: escrowScheduledFor,
        hold_reason: escrow.hold_reason ?? 'Awaiting verified delivery confirmation',
      },
    });
    await tx.escrowEvent.create({
      data: withTenantId({
        escrow_id: escrow.id,
        event_type: 'delivery_confirmed',
        amount: null,
        performed_by: input.actorId ?? 0,
        note: `Verified delivery — release scheduled for ${escrowScheduledFor.toISOString()} under escrow policy (${windowDays} day(s))`,
        metadata: {
          source: 'delivery_service',
          orderId,
          deliveredAt: (order.delivered_at ?? at).toISOString(),
          releaseWindowDays: windowDays,
        } as never,
      }),
    });
  }

  await recordDeliveryAudit(tx, {
    actorId: input.actorId ?? null,
    action: 'order.delivered',
    entityType: 'order',
    entityId: orderId,
    metadata: {
      shipmentCount: shipments.length,
      deliveredCount,
      escrowScheduledFor: escrowScheduledFor?.toISOString() ?? null,
    },
  });

  return { orderDelivered: true, shipmentCount: shipments.length, deliveredCount, escrowScheduledFor };
}

/** Read-only settlement view for the delivery dashboards. */
export async function getOrderSettlementState(orderId: number) {
  return withTenantContext(deliveryPlatformContext('delivery.settlement.read'), async (dbtx) => {
    const [order, escrow, shipments] = await Promise.all([
      dbtx.order.findUnique({ where: { id: orderId }, select: { id: true, status: true, delivered_at: true, paid_at: true, total_amount: true, shipping_fee: true } }),
      dbtx.escrowLedger.findUnique({ where: { order_id: orderId } }),
      dbtx.shipment.findMany({ where: { order_id: orderId }, select: { id: true, status: true, delivered_at: true, delivery_verified_at: true, customer_charge: true, provider_cost: true } }),
    ]);
    if (!order) return null;
    return {
      order,
      shipments,
      escrow: escrow
        ? {
            status: escrow.status,
            amountHeld: Number(escrow.amount_held),
            amountReleased: Number(escrow.amount_released),
            autoReleaseAt: escrow.auto_release_at,
            releasedAt: escrow.released_at,
          }
        : null,
      // Delivery confirmation is evidence, not a payment instruction.
      fundsReleasedByDelivery: false,
    };
  });
}
