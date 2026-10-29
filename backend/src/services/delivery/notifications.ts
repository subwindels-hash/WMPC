// ============================================================
// WMPC Delivery Service — delivery event → notification mapping
//
// Reuses the platform's existing notification infrastructure
// (`notify()` → BullMQ → in-app/email/SMS). Nothing here creates a second
// notification system.
//
// Deduplication: every delivery notification carries a `dedupeKey` derived
// from (shipment, status, event). `notify()` uses it as the BullMQ jobId
// (`notify-<userId>-<key>`), so a duplicate provider webhook or a retried
// transition cannot message the customer twice.
//
// Only REAL events notify: the caller passes the event that was just
// recorded. Nothing is scheduled from an assumed delivery date.
// ============================================================

import { ShipmentStatus } from '@prisma/client';
import { env } from '../../config/env.js';
import { notify } from '../notification.service.js';
import { STATUS_LABELS } from './status.js';

export interface DeliveryNotificationContext {
  shipmentId: number;
  trackingNumber: string;
  orderNumber?: string | null;
  orderId?: number | null;
  /** Unique per recorded event — makes notifications idempotent. */
  eventKey: string;
  status: ShipmentStatus;
  customerId?: number | null;
  vendorId?: number | null;
  pickupLocationName?: string | null;
  etaText?: string | null;
  reason?: string | null;
}

/**
 * Secure tracking URL for the customer.
 *
 * Points at the public tracking page, where the tracking number IS the
 * credential: no order id, account id or internal record id travels in the
 * link, so a forwarded notification cannot expose anything else.
 */
export function trackingUrl(trackingNumber: string): string {
  return `${env.FRONTEND_URL.replace(/\/$/, '')}/track/${encodeURIComponent(trackingNumber)}`;
}

interface Copy {
  title: string;
  body: string;
  channels: Array<'IN_APP' | 'EMAIL' | 'SMS'>;
  notifyCustomer: boolean;
  notifyVendor: boolean;
}

/** Customer/vendor copy per normalized status. Exported for tests. */
export function deliveryNotificationCopy(ctx: DeliveryNotificationContext): Copy | null {
  const order = ctx.orderNumber ? `#${ctx.orderNumber}` : `#${ctx.orderId ?? ''}`;
  switch (ctx.status) {
    case 'AWAITING_VENDOR_ACCEPTANCE':
    case 'PENDING':
      return {
        title: 'Order confirmed ✅',
        body: `Order ${order} is confirmed and waiting for the vendor to accept it. We'll update you as it moves.`,
        channels: ['IN_APP', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: false,
      };
    case 'PREPARING':
      return {
        title: 'Your order is being prepared 📦',
        body: `The vendor has accepted order ${order} and is preparing it for dispatch.`,
        channels: ['IN_APP'],
        notifyCustomer: true,
        notifyVendor: false,
      };
    case 'READY_FOR_DISPATCH':
      return {
        title: 'Order ready for dispatch',
        body: `Order ${order} is packed and ready for courier pickup.`,
        channels: ['IN_APP'],
        notifyCustomer: true,
        notifyVendor: false,
      };
    case 'ASSIGNED':
    case 'AWAITING_COURIER_PICKUP':
      return {
        title: 'Courier assigned 🚚',
        body: `A courier has been assigned to order ${order}. Tracking: ${ctx.trackingNumber}.`,
        channels: ['IN_APP', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: true,
      };
    case 'PICKED_UP':
      return {
        title: 'Parcel picked up',
        body: `Your parcel for order ${order} has been collected by the courier. Track it: ${ctx.trackingNumber}.`,
        channels: ['IN_APP', 'SMS'],
        notifyCustomer: true,
        notifyVendor: false,
      };
    case 'IN_TRANSIT':
    case 'AT_SORTING_FACILITY':
      return {
        title: 'Shipment in transit 🛣️',
        body: `Order ${order} is on its way.${ctx.etaText ? ` Expected: ${ctx.etaText}.` : ''} Tracking: ${ctx.trackingNumber}.`,
        channels: ['IN_APP'],
        notifyCustomer: true,
        notifyVendor: false,
      };
    case 'OUT_FOR_DELIVERY':
      return {
        title: 'Out for delivery 🛵',
        body: `Order ${order} is out for delivery today. Please keep your phone reachable.`,
        channels: ['IN_APP', 'SMS'],
        notifyCustomer: true,
        notifyVendor: false,
      };
    case 'READY_FOR_PICKUP':
      return {
        title: 'Ready for pickup 🏬',
        body: `Order ${order} has arrived at ${ctx.pickupLocationName ?? 'your selected pickup point'}. Bring your collection code and a valid ID.`,
        channels: ['IN_APP', 'SMS', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: false,
      };
    case 'DELIVERED':
    case 'COLLECTED':
      return {
        title: ctx.status === 'COLLECTED' ? 'Parcel collected ✅' : 'Delivered ✅',
        body: `Order ${order} was ${ctx.status === 'COLLECTED' ? 'collected' : 'delivered'}. Thank you for shopping on WMPC.`,
        channels: ['IN_APP', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: true,
      };
    case 'DELIVERY_ATTEMPT_FAILED':
      return {
        title: 'Delivery attempt failed',
        body: `We could not deliver order ${order}${ctx.reason ? `: ${ctx.reason}` : ''}. We'll arrange another attempt or a pickup option.`,
        channels: ['IN_APP', 'SMS'],
        notifyCustomer: true,
        notifyVendor: true,
      };
    case 'DELIVERY_EXCEPTION':
      return {
        title: 'Delivery delay ⚠️',
        body: `There is an issue with the delivery of order ${order}${ctx.reason ? `: ${ctx.reason}` : ''}. Our team is on it.`,
        channels: ['IN_APP', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: true,
      };
    case 'RETURNING_TO_SENDER':
      return {
        title: 'Return initiated',
        body: `Order ${order} is being returned to the vendor. Any applicable refund follows WMPC's refund rules.`,
        channels: ['IN_APP', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: true,
      };
    case 'RETURNED_TO_VENDOR':
      return {
        title: 'Returned to vendor',
        body: `Order ${order} has been returned to the vendor. Refunds follow WMPC's published policy after inspection.`,
        channels: ['IN_APP', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: true,
      };
    case 'CANCELLED':
      return {
        title: 'Shipment cancelled',
        body: `The shipment for order ${order} was cancelled${ctx.reason ? `: ${ctx.reason}` : ''}.`,
        channels: ['IN_APP', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: true,
      };
    case 'FAILED':
      return {
        title: 'Delivery failed',
        body: `Delivery of order ${order} failed${ctx.reason ? `: ${ctx.reason}` : ''}. Support will contact you about next steps.`,
        channels: ['IN_APP', 'EMAIL'],
        notifyCustomer: true,
        notifyVendor: true,
      };
    default:
      return null;
  }
}

/**
 * Send the notifications for one recorded delivery event. Best-effort: the
 * caller has already committed the parcel state, and a messaging outage must
 * never roll that back.
 */
export async function notifyDeliveryEvent(ctx: DeliveryNotificationContext): Promise<void> {
  const copy = deliveryNotificationCopy(ctx);
  if (!copy) return;
  const data = {
    entityType: 'shipment',
    entityId: ctx.shipmentId,
    shipmentId: ctx.shipmentId,
    orderId: ctx.orderId ?? null,
    trackingNumber: ctx.trackingNumber,
    status: ctx.status,
    statusLabel: STATUS_LABELS[ctx.status] ?? ctx.status,
    trackingUrl: trackingUrl(ctx.trackingNumber),
    dedupeKey: ctx.eventKey,
    eventKey: ctx.eventKey,
  };
  const targets: Array<{ userId: number; tag: 'customer' | 'vendor' }> = [];
  if (copy.notifyCustomer && ctx.customerId) targets.push({ userId: ctx.customerId, tag: 'customer' });
  if (copy.notifyVendor && ctx.vendorId) targets.push({ userId: ctx.vendorId, tag: 'vendor' });
  for (const target of targets) {
    try {
      await notify(target.userId, {
        type: 'DELIVERY',
        title: copy.title,
        body: copy.body,
        data: { ...data, audience: target.tag },
        channels: copy.channels as never,
      });
    } catch (error) {
      console.error('[delivery-notify] failed (non-fatal)', {
        userId: target.userId,
        shipmentId: ctx.shipmentId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

/** Reminder / escalation copy for vendor fulfilment deadlines. */
export async function notifyVendorDeadline(input: {
  vendorId: number;
  groupId: number;
  orderNumber: string;
  deadline: Date;
  kind: 'REMINDER' | 'LATE';
}): Promise<void> {
  try {
    await notify(input.vendorId, {
      type: 'DELIVERY',
      title: input.kind === 'REMINDER' ? 'Fulfilment deadline approaching' : 'Fulfilment is overdue',
      body:
        input.kind === 'REMINDER'
          ? `Order ${input.orderNumber} must be accepted/prepared by ${input.deadline.toISOString()}. Please action it now.`
          : `Order ${input.orderNumber} has passed its fulfilment deadline. This is recorded against your vendor SLA.`,
      data: {
        entityType: 'fulfilment_group',
        entityId: input.groupId,
        audience: 'vendor',
        dedupeKey: `fulfilment-${input.groupId}-${input.kind}-${input.deadline.toISOString()}`,
      },
      channels: ['IN_APP', 'EMAIL'] as never,
    });
  } catch {
    /* non-fatal */
  }
}
