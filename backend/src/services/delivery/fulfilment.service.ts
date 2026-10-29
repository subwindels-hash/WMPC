// ============================================================
// WMPC Delivery Service — vendor fulfilment
//
// The vendor half of the delivery chain:
//
//   order paid → FULFILMENT GROUP (one per vendor location/warehouse)
//              → vendor accepts → prepares → ready for dispatch
//              → handover (courier pickup / drop-off / manual waybill)
//              → shipment tracking → verified delivery
//
// Guarantees:
//   * A vendor can only act on its OWN fulfilment groups (order.vendor_id is
//     checked on every mutation). Cross-vendor isolation is enforced in the
//     service layer, not just the route.
//   * Deadlines come from platform policy; reminders and late-dispatch
//     escalations are recorded, never silently dropped.
//   * A vendor cannot mark an order delivered: delivery is confirmed through
//     the shipment confirmation paths (courier event / OTP / proof / pickup
//     code) or an authorized operator exception.
//   * Rejections do not refund by themselves — refunds follow WMPC's existing
//     refund/settlement rules, and the rejection is escalated for review.
// ============================================================

import crypto from 'crypto';
import { Prisma, PrismaClient, ShipmentStatus } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withFreshTenantContext, withTenantId } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext, deliveryUserContext, resolveDeliveryUserTenant } from './context.js';
import { recordDeliveryAudit } from './audit.js';
import { applyShipmentStatus, notifyForAppliedEvent } from './shipmentLifecycle.service.js';
import { notifyVendorDeadline } from './notifications.js';
import { normalizeStatus, STATUS_LABELS } from './status.js';

const prisma = new PrismaClient(prismaClientOptions());

function groupRef(): string {
  return `FG-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function trackingNumber(): string {
  return `WMPC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

const hoursFrom = (now: Date, hours: number) => new Date(now.getTime() + Math.max(0, hours) * 3600_000);

export interface CreateFulfilmentInput {
  orderId: number;
  orderNumber: string;
  vendorId: number;
  customerId: number;
  itemIds: number[];
  items: Array<{ productId: number; productName?: string | null; quantity: number }>;
  shippingAddress?: Record<string, unknown> | null;
  shippingFee: number;
  quoteId?: number | null;
  method?: 'HOME_DELIVERY' | 'PICKUP_POINT' | 'VENDOR_PICKUP' | 'WAREHOUSE_FULFILMENT';
  serviceLevel?: string | null;
  providerCode?: string | null;
  parcel?: { weightGrams?: number | null; lengthCm?: number | null; widthCm?: number | null; heightCm?: number | null; size?: string | null };
  customerCharge?: number;
}

/**
 * Create the fulfilment group + its initial shipment for a paid order.
 *
 * Called INSIDE the order-creation transaction so an order can never exist
 * without its fulfilment record. The shipment starts at
 * AWAITING_VENDOR_ACCEPTANCE with a WMPC tracking number, so the customer has
 * a tracking reference from the moment the order is placed.
 */
export async function createFulfilmentForOrder(
  tx: Prisma.TransactionClient,
  input: CreateFulfilmentInput,
): Promise<{ groupId: number; shipmentId: number; trackingNumber: string }> {
  const now = new Date();
  // Platform delivery policy is a NULL-tenant configuration row: read it in a
  // fresh platform context (the order transaction runs under the customer's
  // tenant GUCs and could not see it).
  const policy = await withFreshTenantContext(deliveryPlatformContext('delivery.policy'), (dbtx) =>
    dbtx.deliveryPolicy.findUnique({ where: { policy_key: 'PLATFORM' } }),
  );
  const acceptHours = policy?.vendor_accept_deadline_hours ?? 24;
  const dispatchHours = policy?.vendor_dispatch_deadline_hours ?? 48;

  // Warehouse fulfilment is only used when the vendor is enrolled AND the
  // platform has the capability switched on. It is OFF by default: WMPC does
  // not claim a fulfilment service it has not operationalised.
  let method = input.method ?? 'HOME_DELIVERY';
  let warehouseId: number | null = null;
  if (policy?.warehouse_fulfilment_enabled) {
    const enrolment = await tx.warehouseFulfilmentEnrolment.findUnique({ where: { vendor_id: input.vendorId } });
    if (enrolment && String(enrolment.status) === 'ACTIVE') {
      method = 'WAREHOUSE_FULFILMENT';
      warehouseId = enrolment.warehouse_id;
    }
  }

  const group = await tx.fulfilmentGroup.create({
    data: withTenantId({
      group_ref: groupRef(),
      order_id: input.orderId,
      vendor_id: input.vendorId,
      warehouse_id: warehouseId,
      method,
      status: 'PENDING_ACCEPTANCE',
      delivery_address: (input.shippingAddress ?? undefined) as never,
      item_ids: input.itemIds,
      delivery_quote_id: input.quoteId ?? null,
      shipping_fee: input.shippingFee,
      accept_deadline_at: hoursFrom(now, acceptHours),
      dispatch_deadline_at: hoursFrom(now, dispatchHours),
    }),
  });

  const shipment = await tx.shipment.create({
    data: withTenantId({
      order_id: input.orderId,
      fulfilment_group_id: group.id,
      tracking_number: trackingNumber(),
      status: 'AWAITING_VENDOR_ACCEPTANCE',
      delivery_method: method,
      service_level: (input.serviceLevel as never) ?? undefined,
      provider_code: input.providerCode ?? null,
      delivery_address: (input.shippingAddress ?? undefined) as never,
      pickup_address: null,
      weight_grams: input.parcel?.weightGrams ?? null,
      length_cm: input.parcel?.lengthCm ?? null,
      width_cm: input.parcel?.widthCm ?? null,
      height_cm: input.parcel?.heightCm ?? null,
      parcel_size: (input.parcel?.size as never) ?? undefined,
      customer_charge: input.customerCharge ?? input.shippingFee,
      quoted_cost: input.shippingFee,
      delivery_quote_id: input.quoteId ?? null,
      eta_is_estimate: true,
      status_history: {
        create: withTenantId({ status: 'AWAITING_VENDOR_ACCEPTANCE' as never, changed_by: 0, note: 'Shipment created with the order' }),
      },
    }),
  });

  await tx.shipmentItem.createMany({
    data: input.items.map((item) =>
      withTenantId({
        shipment_id: shipment.id,
        product_id: item.productId,
        product_name: item.productName ?? null,
        quantity: Math.max(1, item.quantity),
      }),
    ),
  });

  await tx.trackingEvent.create({
    data: withTenantId({
      shipment_id: shipment.id,
      status: 'AWAITING_VENDOR_ACCEPTANCE',
      description: 'Order confirmed — waiting for the vendor to accept',
      source: 'SYSTEM',
      dedupe_key: `ship:${shipment.id}:AWAITING_VENDOR_ACCEPTANCE:${now.toISOString()}`,
      occurred_at: now,
      customer_visible: true,
    }),
  });

  await recordDeliveryAudit(tx, {
    action: 'fulfilment.created',
    entityType: 'fulfilment_group',
    entityId: group.id,
    metadata: { orderId: input.orderId, shipmentId: shipment.id, method, acceptDeadline: group.accept_deadline_at },
  });

  return { groupId: group.id, shipmentId: shipment.id, trackingNumber: shipment.tracking_number };
}

/** Load a group and assert the caller is its vendor (or platform staff). */
async function loadGroupForActor(groupId: number, actorId: number, actorRole: string) {
  return withTenantContext(deliveryPlatformContext('delivery.fulfilment'), async (dbtx) => {
    const group = await dbtx.fulfilmentGroup.findUnique({
      where: { id: groupId },
      include: {
        order: { select: { id: true, order_number: true, customer_id: true, vendor_id: true, status: true, total_amount: true } },
        shipments: { select: { id: true, status: true, tracking_number: true } },
      },
    });
    if (!group) throw createError(404, 'FULFILMENT_GROUP_NOT_FOUND', 'Fulfilment group not found');
    const isVendor = group.vendor_id === actorId;
    const isStaff = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(actorRole);
    if (!isVendor && !isStaff) {
      throw createError(403, 'FORBIDDEN', 'You cannot act on another vendor’s fulfilment group');
    }
    return { group, dbtx };
  });
}

async function advanceGroupAndShipment(input: {
  groupId: number;
  shipmentStatus?: ShipmentStatus;
  groupStatus?: 'PREPARING' | 'READY_FOR_DISPATCH' | 'AWAITING_COURIER_PICKUP' | 'DISPATCHED' | 'CANCELLED' | 'ACCEPTED';
  actorId: number;
  actorRole: string;
  note: string;
  timestampField?: 'accepted_at' | 'prepared_at' | 'ready_at' | 'dispatched_at' | 'cancelled_at';
}): Promise<{ appliedStatus: ShipmentStatus | null; changed: boolean }> {
  return withTenantContext(deliveryPlatformContext('delivery.fulfilment.advance'), async (dbtx) => {
    const group = await dbtx.fulfilmentGroup.findUnique({ where: { id: input.groupId }, include: { shipments: true } });
    if (!group) throw createError(404, 'FULFILMENT_GROUP_NOT_FOUND', 'Fulfilment group not found');
    const now = new Date();
    await dbtx.fulfilmentGroup.update({
      where: { id: input.groupId },
      data: {
        ...(input.groupStatus ? { status: input.groupStatus } : {}),
        ...(input.timestampField ? { [input.timestampField]: now } : {}),
      },
    });
    let appliedStatus: ShipmentStatus | null = null;
    let changed = false;
    if (input.shipmentStatus) {
      for (const shipment of group.shipments) {
        try {
          const applied = await applyShipmentStatus(dbtx, {
            shipmentId: shipment.id,
            status: input.shipmentStatus,
            source: 'VENDOR',
            actorId: input.actorId,
            actorRole: input.actorRole,
            note: input.note,
          });
          appliedStatus = applied.status;
          changed = changed || applied.changed;
          if (applied.changed) {
            await notifyForAppliedEvent(applied as never, { eventKey: `vendor:${input.groupId}:${input.shipmentStatus}`, note: input.note });
          }
        } catch (error) {
          if (String((error as { code?: string }).code) !== 'INVALID_SHIPMENT_TRANSITION') throw error;
        }
      }
    }
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: `fulfilment.${input.groupStatus?.toLowerCase() ?? input.shipmentStatus?.toLowerCase()}`,
      entityType: 'fulfilment_group',
      entityId: input.groupId,
      metadata: { note: input.note, shipmentStatus: input.shipmentStatus ?? null },
    });
    return { appliedStatus, changed };
  });
}

/** Vendor accepts the order. */
export async function acceptOrder(input: { groupId: number; actorId: number; actorRole: string; note?: string | null }) {
  const { group } = await loadGroupForActor(input.groupId, input.actorId, input.actorRole);
  if (group.status !== 'PENDING_ACCEPTANCE') {
    if (group.status === 'ACCEPTED' || group.status === 'PREPARING' || group.status === 'READY_FOR_DISPATCH') {
      return { groupId: group.id, status: group.status, alreadyAccepted: true };
    }
    throw createError(409, 'FULFILMENT_NOT_ACCEPTABLE', `This order can no longer be accepted (status ${group.status})`);
  }
  // Stock confirmation is part of acceptance: the vendor is asserting the
  // items are available. The order items' stock was already decremented by
  // the existing order pipeline, so this records the assertion, not a second
  // inventory mutation.
  const result = await advanceGroupAndShipment({
    groupId: input.groupId,
    groupStatus: 'ACCEPTED',
    shipmentStatus: 'PREPARING',
    actorId: input.actorId,
    actorRole: input.actorRole,
    note: input.note ?? 'Order accepted by vendor',
    timestampField: 'accepted_at',
  });
  return { groupId: input.groupId, status: 'ACCEPTED', shipmentStatus: result.appliedStatus };
}

/**
 * Vendor rejects an order.
 *
 * The rejection cancels the shipment and flags the group. It does NOT refund:
 * refunds go through WMPC's existing refund rules (a paid order is refunded
 * by the refund service, not by a vendor action). The escalation is audited
 * and pushed to the delivery dashboard.
 */
export async function rejectOrder(input: { groupId: number; actorId: number; actorRole: string; reason: string }) {
  if (!input.reason || input.reason.trim().length < 5) {
    throw createError(400, 'REJECTION_REASON_REQUIRED', 'A rejection reason is required');
  }
  const { group } = await loadGroupForActor(input.groupId, input.actorId, input.actorRole);
  if (!['PENDING_ACCEPTANCE', 'ACCEPTED'].includes(group.status)) {
    throw createError(409, 'FULFILMENT_NOT_REJECTABLE', `This order can no longer be rejected (status ${group.status})`);
  }
  await withTenantContext(deliveryPlatformContext('delivery.fulfilment.reject'), async (dbtx) => {
    await dbtx.fulfilmentGroup.update({
      where: { id: input.groupId },
      data: { status: 'CANCELLED', rejected_at: new Date(), rejection_reason: input.reason, cancelled_at: new Date() },
    });
    for (const shipment of group.shipments) {
      try {
        await applyShipmentStatus(dbtx, {
          shipmentId: shipment.id,
          status: 'CANCELLED',
          source: 'VENDOR',
          actorId: input.actorId,
          actorRole: input.actorRole,
          note: `Vendor rejected the order: ${input.reason}`,
        });
      } catch (error) {
        if (String((error as { code?: string }).code) !== 'INVALID_SHIPMENT_TRANSITION') throw error;
      }
    }
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'fulfilment.rejected',
      entityType: 'fulfilment_group',
      entityId: input.groupId,
      metadata: { reason: input.reason, orderId: group.order_id, refundRequired: 'follow existing refund rules' },
    });
  });
  const { notify } = await import('../notification.service.js');
  try {
    await notify(group.order.customer_id, {
      type: 'DELIVERY',
      title: 'Order cancelled by the vendor',
      body: `We're sorry — the vendor could not fulfil order #${group.order.order_number}. Reason: ${input.reason}. Any refund follows WMPC's refund policy.`,
      data: {
        entityType: 'fulfilment_group',
        entityId: input.groupId,
        dedupeKey: `fulfilment-${input.groupId}-rejected`,
        orderId: group.order_id,
      },
      channels: ['IN_APP', 'EMAIL'] as never,
    });
  } catch {
    /* best effort */
  }
  return { groupId: input.groupId, status: 'CANCELLED', refundRequired: true };
}

/** Vendor has prepared/packed the order. */
export async function markPrepared(input: { groupId: number; actorId: number; actorRole: string; note?: string | null }) {
  const { group } = await loadGroupForActor(input.groupId, input.actorId, input.actorRole);
  if (!['ACCEPTED', 'PREPARING'].includes(group.status)) {
    throw createError(409, 'FULFILMENT_NOT_PREPARING', `This order is ${group.status}, not preparing`);
  }
  const result = await advanceGroupAndShipment({
    groupId: input.groupId,
    groupStatus: 'PREPARING',
    shipmentStatus: 'PREPARING',
    actorId: input.actorId,
    actorRole: input.actorRole,
    note: input.note ?? 'Order packed and prepared',
    timestampField: 'prepared_at',
  });
  return { groupId: input.groupId, status: 'PREPARING', shipmentStatus: result.appliedStatus };
}

/** Vendor marks the order ready for dispatch (packed, awaiting pickup). */
export async function markReadyForDispatch(input: { groupId: number; actorId: number; actorRole: string; note?: string | null }) {
  const { group } = await loadGroupForActor(input.groupId, input.actorId, input.actorRole);
  if (!['ACCEPTED', 'PREPARING', 'READY_FOR_DISPATCH'].includes(group.status)) {
    throw createError(409, 'FULFILMENT_NOT_PREPARING', `This order is ${group.status} and cannot be marked ready`);
  }
  const result = await advanceGroupAndShipment({
    groupId: input.groupId,
    groupStatus: 'READY_FOR_DISPATCH',
    shipmentStatus: 'READY_FOR_DISPATCH',
    actorId: input.actorId,
    actorRole: input.actorRole,
    note: input.note ?? 'Ready for dispatch',
    timestampField: 'ready_at',
  });
  return { groupId: input.groupId, status: 'READY_FOR_DISPATCH', shipmentStatus: result.appliedStatus };
}

/**
 * Vendor records handover of the parcel:
 *   * to an authorized courier (provider shipment created through its API), or
 *   * to a partner with no API (manual waybill reference), or
 *   * to a WMPC drop-off/pickup point.
 *
 * `handoverRef` is required for the manual path, so a shipment can never be
 * marked dispatched with no traceable reference.
 */
export async function dispatchOrder(input: {
  groupId: number;
  actorId: number;
  actorRole: string;
  mode: 'COURIER_API' | 'MANUAL_WAYBILL' | 'DROP_OFF';
  providerCode?: string | null;
  handoverRef?: string | null;
  pickupOn?: Date | null;
  note?: string | null;
}) {
  const { group } = await loadGroupForActor(input.groupId, input.actorId, input.actorRole);
  if (!['ACCEPTED', 'PREPARING', 'READY_FOR_DISPATCH', 'AWAITING_COURIER_PICKUP'].includes(group.status)) {
    throw createError(409, 'FULFILMENT_NOT_DISPATCHABLE', `This order is ${group.status} and cannot be dispatched`);
  }
  const shipment = group.shipments[0];
  if (!shipment) throw createError(409, 'SHIPMENT_MISSING', 'This fulfilment group has no shipment');

  if (input.mode === 'COURIER_API') {
    if (!input.providerCode) throw createError(400, 'PROVIDER_REQUIRED', 'A provider is required for courier API dispatch');
    const { createProviderShipment, recordManualWaybill } = await import('./shipmentLifecycle.service.js');
    // Make sure the shipment is ready before handing it to the provider.
    await withTenantContext(deliveryPlatformContext('delivery.dispatch.ready'), async (dbtx) => {
      const fresh = await dbtx.shipment.findUnique({ where: { id: shipment.id } });
      if (fresh && ['AWAITING_VENDOR_ACCEPTANCE', 'PREPARING'].includes(normalizeStatus(fresh.status))) {
        await applyShipmentStatus(dbtx, {
          shipmentId: shipment.id,
          status: 'READY_FOR_DISPATCH',
          source: 'VENDOR',
          actorId: input.actorId,
          actorRole: input.actorRole,
          note: 'Ready for courier handover',
        }).catch(() => undefined);
      }
    });
    void recordManualWaybill;
    const created = await createProviderShipment({
      shipmentId: shipment.id,
      providerCode: input.providerCode,
      actorId: input.actorId,
      actorRole: input.actorRole,
      pickupRequestedOn: input.pickupOn ?? null,
    });
    await advanceGroupAndShipment({
      groupId: input.groupId,
      groupStatus: 'DISPATCHED',
      shipmentStatus: 'AWAITING_COURIER_PICKUP',
      actorId: input.actorId,
      actorRole: input.actorRole,
      note: input.note ?? `Dispatched via ${created.providerCode}`,
      timestampField: 'dispatched_at',
    });
    return { groupId: input.groupId, status: 'DISPATCHED', trackingRef: created.trackingRef, labelUrl: created.labelUrl };
  }

  // Manual / drop-off: the vendor must supply the reference the partner gave.
  const ref = String(input.handoverRef ?? '').trim();
  if (ref.length < 4) {
    throw createError(
      400,
      'HANDOVER_REFERENCE_REQUIRED',
      'Enter the waybill or drop-off reference from the courier/partner before dispatching',
    );
  }
  const { recordManualWaybill } = await import('./shipmentLifecycle.service.js');
  if (input.providerCode) {
    await recordManualWaybill({
      shipmentId: shipment.id,
      trackingRef: ref,
      providerCode: input.providerCode,
      actorId: input.actorId,
      actorRole: input.actorRole,
      notes: input.note ?? null,
    });
  } else {
    await withTenantContext(deliveryPlatformContext('delivery.dispatch.manual'), async (dbtx) => {
      await dbtx.shipment.update({
        where: { id: shipment.id },
        data: { provider_tracking_ref: ref, last_provider_status: 'MANUAL_HANDOVER' },
      });
    });
  }
  const result = await advanceGroupAndShipment({
    groupId: input.groupId,
    groupStatus: 'AWAITING_COURIER_PICKUP',
    shipmentStatus: 'AWAITING_COURIER_PICKUP',
    actorId: input.actorId,
    actorRole: input.actorRole,
    note: input.note ?? `Handed over with reference ${ref}`,
    timestampField: 'dispatched_at',
  });
  return { groupId: input.groupId, status: 'AWAITING_COURIER_PICKUP', handoverRef: ref, shipmentStatus: result.appliedStatus };
}

// ---------------------------------------------------------------
// Deadline sweep: reminders, late dispatch, escalation
// ---------------------------------------------------------------

export interface DeadlineSweepResult {
  remindersSent: number;
  escalated: number;
  autoCancelled: number;
}

/**
 * Sweep fulfilment deadlines. Intended to run on an interval job.
 *
 *   * approaching accept/dispatch deadline → vendor reminder (deduped by the
 *     notification dedupe key, so a repeated sweep does not spam)
 *   * past deadline → escalation recorded on the group + late-dispatch audit
 *   * `auto_cancel_on_late` policy (OFF by default) → cancel the group and
 *     release the order to the refund rules; it never refunds by itself.
 */
export async function sweepFulfilmentDeadlines(now: Date = new Date()): Promise<DeadlineSweepResult> {
  return withTenantContext(deliveryPlatformContext('delivery.deadlines'), async (dbtx) => {
    const policy = await dbtx.deliveryPolicy.findUnique({ where: { policy_key: 'PLATFORM' } });
    const reminderLeadHours = policy?.reminder_lead_hours ?? 4;
    const escalationHours = policy?.escalation_hours ?? 12;
    const autoCancel = policy?.auto_cancel_on_late ?? false;

    const groups = await dbtx.fulfilmentGroup.findMany({
      where: { status: { in: ['PENDING_ACCEPTANCE', 'ACCEPTED', 'PREPARING', 'READY_FOR_DISPATCH'] } },
      include: { order: { select: { order_number: true } } },
      take: 500,
    });

    let remindersSent = 0;
    let escalated = 0;
    let autoCancelled = 0;

    for (const group of groups) {
      const deadline =
        group.status === 'PENDING_ACCEPTANCE' ? group.accept_deadline_at : group.dispatch_deadline_at;
      if (!deadline) continue;
      const msToDeadline = deadline.getTime() - now.getTime();

      if (msToDeadline > 0 && msToDeadline <= reminderLeadHours * 3600_000 && !group.reminder_sent_at) {
        await dbtx.fulfilmentGroup.update({ where: { id: group.id }, data: { reminder_sent_at: now } });
        await notifyVendorDeadline({
          vendorId: group.vendor_id,
          groupId: group.id,
          orderNumber: group.order.order_number,
          deadline,
          kind: 'REMINDER',
        });
        remindersSent += 1;
        continue;
      }

      if (msToDeadline < 0 && msToDeadline > -escalationHours * 3600_000 && !group.escalated_at) {
        await dbtx.fulfilmentGroup.update({ where: { id: group.id }, data: { escalated_at: now } });
        await notifyVendorDeadline({
          vendorId: group.vendor_id,
          groupId: group.id,
          orderNumber: group.order.order_number,
          deadline,
          kind: 'LATE',
        });
        await recordDeliveryAudit(dbtx, {
          action: 'fulfilment.late',
          entityType: 'fulfilment_group',
          entityId: group.id,
          metadata: { status: group.status, deadline: deadline.toISOString(), orderNumber: group.order.order_number },
        });
        escalated += 1;
        continue;
      }

      if (msToDeadline < 0 && autoCancel) {
        const shipments = await dbtx.shipment.findMany({ where: { fulfilment_group_id: group.id } });
        for (const shipment of shipments) {
          await applyShipmentStatus(dbtx, {
            shipmentId: shipment.id,
            status: 'CANCELLED',
            source: 'SYSTEM',
            note: 'Fulfilment deadline exceeded (auto-cancel policy)',
          }).catch(() => undefined);
        }
        await dbtx.fulfilmentGroup.update({
          where: { id: group.id },
          data: { status: 'CANCELLED', cancelled_at: now, rejection_reason: 'Auto-cancelled: fulfilment deadline exceeded' },
        });
        await recordDeliveryAudit(dbtx, {
          action: 'fulfilment.auto_cancelled',
          entityType: 'fulfilment_group',
          entityId: group.id,
          metadata: { deadline: deadline.toISOString(), orderNumber: group.order.order_number },
        });
        autoCancelled += 1;
      }
    }
    return { remindersSent, escalated, autoCancelled };
  });
}

// ---------------------------------------------------------------
// Reads
// ---------------------------------------------------------------

export async function listVendorFulfilments(
  vendorId: number,
  query: { page?: number; limit?: number; status?: string; overdueOnly?: boolean } = {},
) {
  const tenantId = await resolveDeliveryUserTenant(vendorId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const now = new Date();
    const where: Prisma.FulfilmentGroupWhereInput = {
      vendor_id: vendorId,
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.overdueOnly
        ? {
            OR: [
              { accept_deadline_at: { lt: now }, status: 'PENDING_ACCEPTANCE' },
              { dispatch_deadline_at: { lt: now }, status: { in: ['ACCEPTED', 'PREPARING', 'READY_FOR_DISPATCH'] } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      dbtx.fulfilmentGroup.findMany({
        where,
        include: {
          order: { select: { id: true, order_number: true, status: true, total_amount: true, customer_id: true, shipping_fee: true, created_at: true } },
          shipments: {
            include: {
              tracking_events: { orderBy: { occurred_at: 'desc' }, take: 1 },
              exceptions: { where: { status: { in: ['OPEN', 'INVESTIGATING'] } } },
              items: true,
            },
          },
        },
        orderBy: [{ created_at: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      dbtx.fulfilmentGroup.count({ where }),
    ]);
    return {
      items: items.map((group) => {
        const shipment = group.shipments[0] ?? null;
        const deadline = group.status === 'PENDING_ACCEPTANCE' ? group.accept_deadline_at : group.dispatch_deadline_at;
        return {
          ...group,
          deadlineAt: deadline,
          overdue: deadline ? deadline.getTime() < now.getTime() && !['DELIVERED', 'CANCELLED', 'RETURNED'].includes(group.status) : false,
          shipmentStatus: shipment ? normalizeStatus(shipment.status) : null,
          shipmentStatusLabel: shipment ? STATUS_LABELS[normalizeStatus(shipment.status)] : null,
          trackingNumber: shipment?.tracking_number ?? null,
          openExceptions: shipment?.exceptions.length ?? 0,
        };
      }),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    };
  });
}

/** Vendor delivery performance + shipping cost summary. */
export async function vendorDeliveryPerformance(vendorId: number) {
  const tenantId = await resolveDeliveryUserTenant(vendorId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    const groups = await dbtx.fulfilmentGroup.findMany({
      where: { vendor_id: vendorId },
      select: {
        id: true,
        status: true,
        accepted_at: true,
        created_at: true,
        ready_at: true,
        dispatched_at: true,
        delivered_at: true,
        accept_deadline_at: true,
        dispatch_deadline_at: true,
        shipping_fee: true,
      },
      orderBy: { created_at: 'desc' },
      take: 1000,
    });
    const delivered = groups.filter((g) => g.status === 'DELIVERED');
    const lateAccept = groups.filter((g) => g.accepted_at && g.accept_deadline_at && g.accepted_at > g.accept_deadline_at).length;
    const lateDispatch = groups.filter((g) => g.dispatched_at && g.dispatch_deadline_at && g.dispatched_at > g.dispatch_deadline_at).length;
    const cancelled = groups.filter((g) => g.status === 'CANCELLED').length;
    const avg = (values: number[]) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null);
    const hoursBetween = (a: Date, b: Date | null) => (b ? Math.round(((b.getTime() - a.getTime()) / 3600_000) * 10) / 10 : null);

    return {
      totalGroups: groups.length,
      delivered: delivered.length,
      cancelled,
      lateAcceptance: lateAccept,
      lateDispatch,
      acceptanceRate: groups.length ? Math.round(((groups.length - cancelled) / groups.length) * 1000) / 10 : null,
      onTimeDispatchRate: groups.length ? Math.round(((groups.length - lateDispatch) / Math.max(1, groups.length)) * 1000) / 10 : null,
      avgAcceptHours: avg(groups.map((g) => hoursBetween(g.created_at, g.accepted_at)).filter((v): v is number => v != null)),
      avgDispatchHours: avg(groups.map((g) => hoursBetween(g.created_at, g.dispatched_at)).filter((v): v is number => v != null)),
      avgDeliveryHours: avg(groups.map((g) => hoursBetween(g.created_at, g.delivered_at)).filter((v): v is number => v != null)),
      shippingCostCharged: Math.round(groups.reduce((sum, g) => sum + Number(g.shipping_fee ?? 0), 0) * 100) / 100,
    };
  });
}

export { createError };
