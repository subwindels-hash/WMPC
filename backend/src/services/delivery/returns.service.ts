// ============================================================
// WMPC Delivery Service — returns and reverse logistics
//
// Reverse logistics is connected to the EXISTING return/RMA workflow:
//   * eligibility comes from the delivered order + the platform's return
//     window (never invented per request);
//   * the RMA itself stays in `returnRequest.service` (ReturnRequest rows,
//     inspection, disputes);
//   * this module adds the SHIPMENT side: reverse tracking, pickup
//     scheduling/drop-off, receipt, inspection, and the hand-off to the
//     existing refund engine.
//
// A reverse tracking number is only stored when a real one exists (provider
// creation) or an operator records the authorized partner's reference. WMPC
// does not fabricate a return label or a tracking number.
// ============================================================

import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withTenantId } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext, deliveryUserContext, resolveDeliveryUserTenant } from './context.js';
import { recordDeliveryAudit } from './audit.js';
import { resolveProvider } from './registry.js';
import { getDeliveryPolicy } from './quote.service.js';
import { RETURN_WINDOW_DAYS } from './policy.constants.js';

const prisma = new PrismaClient(prismaClientOptions());

function auditEntry(action: string, actor: string, note?: string | null) {
  return { action, actor, note: note ?? null, timestamp: new Date().toISOString() };
}

/**
 * Pure eligibility check for a return.
 *
 * Rules (all derived from stored facts — no invented timelines):
 *   * the order must belong to the customer;
 *   * the order must be delivered (verified delivery);
 *   * the delivery must be within the platform return window;
 *   * no open return may already exist for the order.
 */
export function returnEligibility(input: {
  orderStatus: string;
  deliveredAt: Date | null;
  existingOpenReturns: number;
  now?: Date;
  windowDays?: number;
}): { eligible: boolean; reason?: string; closesAt?: Date } {
  const now = input.now ?? new Date();
  const windowDays = input.windowDays ?? RETURN_WINDOW_DAYS;
  if (!['DELIVERED', 'COMPLETED'].includes(String(input.orderStatus).toUpperCase())) {
    return { eligible: false, reason: 'Order is not delivered yet — returns open after delivery' };
  }
  if (!input.deliveredAt) {
    return { eligible: false, reason: 'No verified delivery date is recorded for this order' };
  }
  if (input.existingOpenReturns > 0) {
    return { eligible: false, reason: 'A return for this order is already open' };
  }
  const closesAt = new Date(input.deliveredAt.getTime() + windowDays * 86_400_000);
  if (now.getTime() > closesAt.getTime()) {
    return {
      eligible: false,
      reason: `The return window for this order closed on ${closesAt.toISOString().slice(0, 10)}`,
      closesAt,
    };
  }
  return { eligible: true, closesAt };
}

export async function checkReturnEligibility(orderId: number, customerId: number) {
  const policy = await getDeliveryPolicy();
  return withTenantContext(deliveryPlatformContext('delivery.returns.eligibility'), async (dbtx) => {
    const order = await dbtx.order.findUnique({
      where: { id: orderId },
      select: { id: true, customer_id: true, status: true, delivered_at: true },
    });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (order.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'This order belongs to another customer');
    const openReturns = await dbtx.returnRequest.count({
      where: { order_id: orderId, status: { in: ['REQUESTED', 'APPROVED', 'RECEIVED', 'INSPECTED'] } },
    });
    const shipments = await dbtx.shipment.findMany({ where: { order_id: orderId }, select: { delivered_at: true, delivery_verified_at: true } });
    const verifiedDelivery = shipments
      .map((s) => s.delivery_verified_at ?? s.delivered_at)
      .filter((d): d is Date => d != null)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? order.delivered_at;
    const result = returnEligibility({
      orderStatus: order.status,
      deliveredAt: verifiedDelivery ?? null,
      existingOpenReturns: openReturns,
      windowDays: policy.escrow_release_after_delivery_days ? RETURN_WINDOW_DAYS : undefined,
    });
    return { orderId, ...result, verifiedDeliveryAt: verifiedDelivery ?? null, windowDays: RETURN_WINDOW_DAYS };
  });
}

/**
 * Request a return shipment.
 *
 * Creates the RMA through the existing return service (so returns remain one
 * system) and the reverse-logistics record here. No label/tracking number is
 * generated at request time: an approved return receives a REAL reference
 * (provider-created or operator-recorded).
 */
export async function requestReturnShipment(input: {
  orderId: number;
  customerId: number;
  reason: string;
  items: Array<{ productId: number; quantity: number; orderItemId?: number; reason?: string }>;
  method?: 'HOME_DELIVERY' | 'VENDOR_PICKUP' | 'PICKUP_POINT';
  evidenceImages?: string[];
}) {
  if (!input.reason || input.reason.trim().length < 10) {
    throw createError(400, 'RETURN_REASON_REQUIRED', 'Describe the problem in at least 10 characters');
  }
  if (!input.items?.length) {
    throw createError(400, 'RETURN_ITEMS_REQUIRED', 'Select at least one item to return');
  }
  const eligibility = await checkReturnEligibility(input.orderId, input.customerId);
  if (!eligibility.eligible) {
    throw createError(409, 'RETURN_NOT_ELIGIBLE', eligibility.reason ?? 'This order is not eligible for a return');
  }

  const order = await withTenantContext(deliveryPlatformContext('delivery.returns.order'), (dbtx) =>
    dbtx.order.findUnique({ where: { id: input.orderId }, select: { id: true, vendor_id: true, customer_id: true } }),
  );
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');

  const { createReturnRequest } = await import('../returnRequest.service.js');
  const rma = await createReturnRequest({
    orderId: input.orderId,
    userId: input.customerId,
    type: 'RETURN',
    reason: input.reason,
    items: input.items,
  });

  if (input.evidenceImages?.length) {
    await withTenantContext(deliveryPlatformContext('delivery.returns.evidence'), async (dbtx) => {
      await dbtx.returnRequest.update({
        where: { id: rma.id },
        data: { evidence: { images: input.evidenceImages } as never },
      });
    }).catch(() => undefined);
  }

  const reverse = await withTenantContext(deliveryPlatformContext('delivery.returns.create'), async (dbtx) => {
    const shipment = await dbtx.shipment.findFirst({
      where: { order_id: input.orderId, status: { in: ['DELIVERED', 'COLLECTED'] } },
      orderBy: { id: 'desc' },
    });
    const created = await dbtx.returnShipment.create({
      data: withTenantId({
        return_request_id: rma.id,
        original_shipment_id: shipment?.id ?? null,
        order_id: input.orderId,
        customer_id: input.customerId,
        vendor_id: order.vendor_id,
        method: (input.method ?? 'HOME_DELIVERY') as never,
        status: 'REQUESTED',
        reason: input.reason,
        audit_history: [auditEntry('REQUESTED', `customer:${input.customerId}`, input.reason)] as never,
      }),
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.customerId,
      actorRole: 'CUSTOMER',
      action: 'return.requested',
      entityType: 'return_shipment',
      entityId: created.id,
      metadata: { orderId: input.orderId, returnRequestId: rma.id, method: created.method },
    });
    return created;
  });

  return { returnRequestId: rma.id, returnShipmentId: reverse.id, status: reverse.status, closesAt: eligibility.closesAt ?? null };
}

/**
 * Approve a return and arrange the reverse leg.
 *
 * `mode`:
 *   * `PROVIDER` — the authorized provider creates the reverse shipment; the
 *     real tracking reference is stored;
 *   * `MANUAL`   — an authorized partner has no API: the operator records the
 *     reference the partner issued (required);
 *   * `DROP_OFF` — the customer takes the parcel to a verified drop-off point;
 *     the operator records the drop-off reference at receipt.
 */
export async function approveAndArrangeReturn(input: {
  returnShipmentId: number;
  actorId: number;
  actorRole: string;
  mode: 'PROVIDER' | 'MANUAL' | 'DROP_OFF';
  providerCode?: string | null;
  reverseTrackingRef?: string | null;
  pickupScheduledAt?: Date | null;
  dropOffInstructions?: string | null;
  costToCustomer?: number | null;
}) {
  const record = await withTenantContext(deliveryPlatformContext('delivery.returns.read'), (dbtx) =>
    dbtx.returnShipment.findUnique({ where: { id: input.returnShipmentId } }),
  );
  if (!record) throw createError(404, 'RETURN_SHIPMENT_NOT_FOUND', 'Return shipment not found');
  if (input.actorRole === 'VENDOR' && record.vendor_id !== input.actorId) {
    throw createError(403, 'FORBIDDEN', 'You cannot arrange a return for another vendor');
  }
  if (!['REQUESTED', 'APPROVED'].includes(String(record.status))) {
    throw createError(409, 'RETURN_NOT_APPROVABLE', `This return is ${record.status} and cannot be approved`);
  }

  let reverseTracking: string | null = input.reverseTrackingRef ?? null;
  let providerId: number | null = null;

  if (input.mode === 'PROVIDER') {
    if (!input.providerCode) throw createError(400, 'PROVIDER_REQUIRED', 'A provider is required to create a reverse shipment');
    const provider = await resolveProvider({ code: input.providerCode });
    if (!provider.capabilities.shipment_create) {
      throw createError(
        409,
        'PROVIDER_REVERSE_UNSUPPORTED',
        `${provider.name} cannot create a reverse shipment through its API — use the authorized manual workflow`,
      );
    }
    const original = record.original_shipment_id
      ? await withTenantContext(deliveryPlatformContext('delivery.returns.original'), (dbtx) =>
          dbtx.shipment.findUnique({ where: { id: record.original_shipment_id! } }),
        )
      : null;
    const address = (original?.delivery_address ?? {}) as Record<string, string>;
    const created = await provider.adapter.createShipment!(
      {
        reference: `RET-${record.id}`,
        origin: {
          line1: address.line1 ?? '',
          city: address.city ?? '',
          state: address.state ?? '',
          country: address.country ?? 'NG',
          phone: address.phone ?? null,
          name: address.recipientName ?? null,
        },
        destination: { line1: 'Vendor return address', city: '', state: '', country: 'NG' },
        parcels: [{ weightGrams: original?.weight_grams ?? 0, quantity: 1 }],
        method: 'HOME_DELIVERY',
        instructions: `Return for order #${record.order_id}: ${record.reason}`,
      },
      provider.context,
    );
    if (!created.ok) {
      throw createError(502, 'PROVIDER_REVERSE_FAILED', `${provider.name} could not create the reverse shipment${created.reason ? `: ${created.reason}` : ''}`);
    }
    reverseTracking = created.trackingRef ?? null;
    providerId = provider.id;
  } else if (input.mode === 'MANUAL') {
    if (!reverseTracking || reverseTracking.trim().length < 4) {
      throw createError(400, 'REVERSE_TRACKING_REQUIRED', 'Record the reverse waybill reference issued by the partner');
    }
    if (input.providerCode) {
      const provider = await resolveProvider({ code: input.providerCode });
      providerId = provider.id;
    }
  }

  return withTenantContext(deliveryPlatformContext('delivery.returns.approve'), async (dbtx) => {
    const history = ((record.audit_history as Array<Record<string, unknown>>) ?? []).slice();
    history.push(auditEntry('APPROVED', `actor:${input.actorId}`, `${input.mode} arrangement`));
    const updated = await dbtx.returnShipment.update({
      where: { id: record.id },
      data: {
        status: input.mode === 'DROP_OFF' ? 'APPROVED' : 'PICKUP_SCHEDULED',
        reverse_tracking_number: reverseTracking,
        provider_id: providerId,
        pickup_scheduled_at: input.pickupScheduledAt ?? null,
        drop_off_instructions:
          input.dropOffInstructions ??
          (input.mode === 'DROP_OFF'
            ? 'Take the parcel to any WMPC-verified drop-off point and keep the receipt until the return is inspected.'
            : null),
        cost_to_customer: input.costToCustomer ?? 0,
        audit_history: history as never,
      },
    });
    if (record.return_request_id) {
      await dbtx.returnRequest.updateMany({
        where: { id: record.return_request_id, status: 'REQUESTED' },
        data: { status: 'APPROVED' },
      }).catch(() => undefined);
    }
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'return.approved',
      entityType: 'return_shipment',
      entityId: record.id,
      metadata: { mode: input.mode, reverseTracking: reverseTracking, providerId },
    });
    return updated;
  });
}

/** Mark the returned parcel as received (at the vendor or a hub). */
export async function markReturnReceived(input: {
  returnShipmentId: number;
  actorId: number;
  actorRole: string;
  note?: string | null;
}) {
  const record = await withTenantContext(deliveryPlatformContext('delivery.returns.read2'), (dbtx) =>
    dbtx.returnShipment.findUnique({ where: { id: input.returnShipmentId } }),
  );
  if (!record) throw createError(404, 'RETURN_SHIPMENT_NOT_FOUND', 'Return shipment not found');
  if (input.actorRole === 'VENDOR' && record.vendor_id !== input.actorId) {
    throw createError(403, 'FORBIDDEN', 'You cannot receive a return for another vendor');
  }
  if (!['APPROVED', 'PICKUP_SCHEDULED', 'IN_TRANSIT'].includes(String(record.status))) {
    throw createError(409, 'RETURN_NOT_IN_TRANSIT', `This return is ${record.status}`);
  }
  return withTenantContext(deliveryPlatformContext('delivery.returns.receive'), async (dbtx) => {
    const history = ((record.audit_history as Array<Record<string, unknown>>) ?? []).slice();
    history.push(auditEntry('RECEIVED', `actor:${input.actorId}`, input.note ?? null));
    const updated = await dbtx.returnShipment.update({
      where: { id: record.id },
      data: { status: 'RECEIVED', received_at: new Date(), audit_history: history as never },
    });
    if (record.return_request_id) {
      await dbtx.returnRequest.updateMany({
        where: { id: record.return_request_id, status: { in: ['APPROVED', 'REQUESTED'] } },
        data: { status: 'RECEIVED' },
      }).catch(() => undefined);
    }
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'return.received',
      entityType: 'return_shipment',
      entityId: record.id,
      metadata: {},
    });
    return updated;
  });
}

/**
 * Record the inspection outcome.
 *
 * A positive inspection does NOT pay out here: it marks the return INSPECTED
 * and hands the refund to the existing refund engine, which keeps its own
 * approval rules. `refundAmount` is only recorded, never transferred.
 */
export async function recordReturnInspection(input: {
  returnShipmentId: number;
  actorId: number;
  actorRole: string;
  condition: 'NEW' | 'USED' | 'DAMAGED' | 'DEFECTIVE';
  outcome: 'ACCEPTED' | 'REJECTED';
  notes?: string | null;
  images?: string[];
  refundAmount?: number | null;
}) {
  const record = await withTenantContext(deliveryPlatformContext('delivery.returns.read3'), (dbtx) =>
    dbtx.returnShipment.findUnique({ where: { id: input.returnShipmentId } }),
  );
  if (!record) throw createError(404, 'RETURN_SHIPMENT_NOT_FOUND', 'Return shipment not found');
  if (input.actorRole === 'VENDOR' && record.vendor_id !== input.actorId) {
    throw createError(403, 'FORBIDDEN', 'You cannot inspect a return for another vendor');
  }
  if (String(record.status) !== 'RECEIVED') {
    throw createError(409, 'RETURN_NOT_RECEIVED', 'Receive the returned parcel before inspecting it');
  }

  if (record.return_request_id) {
    const { inspectReturn } = await import('../returnRequest.service.js');
    await inspectReturn(record.return_request_id, input.actorId, {
      condition: input.condition,
      notes: input.notes ?? undefined,
      images: input.images,
    }).catch(() => undefined);
  }

  return withTenantContext(deliveryPlatformContext('delivery.returns.inspect'), async (dbtx) => {
    const history = ((record.audit_history as Array<Record<string, unknown>>) ?? []).slice();
    history.push(auditEntry('INSPECTED', `actor:${input.actorId}`, `${input.condition}: ${input.outcome}`));
    const completed = input.outcome === 'ACCEPTED';
    const updated = await dbtx.returnShipment.update({
      where: { id: record.id },
      data: {
        status: completed ? 'COMPLETED' : 'CANCELLED',
        inspected_at: new Date(),
        completed_at: completed ? new Date() : null,
        inspection_result: `${input.condition}:${input.outcome}`,
        refund_amount: input.refundAmount ?? null,
        audit_history: history as never,
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'return.inspected',
      entityType: 'return_shipment',
      entityId: record.id,
      metadata: {
        condition: input.condition,
        outcome: input.outcome,
        refundAmount: input.refundAmount ?? null,
        refundPath: 'existing refund engine (not paid by this action)',
      },
    });
    return updated;
  });
}

export async function listReturnShipments(actor: { userId: number; role: string }, query: { status?: string } = {}) {
  const tenantId = await resolveDeliveryUserTenant(actor.userId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    const isStaff = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(actor.role);
    const where = {
      ...(isStaff ? {} : actor.role === 'VENDOR' ? { vendor_id: actor.userId } : { customer_id: actor.userId }),
      ...(query.status ? { status: query.status as never } : {}),
    };
    return dbtx.returnShipment.findMany({ where, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

/** Customer tracking view of one return. */
export async function getReturnForCustomer(returnShipmentId: number, customerId: number) {
  return withTenantContext(deliveryPlatformContext('delivery.returns.get'), async (dbtx) => {
    const record = await dbtx.returnShipment.findUnique({ where: { id: returnShipmentId } });
    if (!record || record.customer_id !== customerId) {
      throw createError(404, 'RETURN_SHIPMENT_NOT_FOUND', 'Return not found');
    }
    return {
      id: record.id,
      status: record.status,
      reason: record.reason,
      method: record.method,
      reverseTrackingNumber: record.reverse_tracking_number,
      pickupScheduledAt: record.pickup_scheduled_at,
      dropOffInstructions: record.drop_off_instructions,
      receivedAt: record.received_at,
      inspectedAt: record.inspected_at,
      inspectionResult: record.inspection_result,
      refundAmount: record.refund_amount == null ? null : Number(record.refund_amount),
      auditHistory: record.audit_history,
      note: 'Refunds follow WMPC’s published refund policy after inspection; this page does not predict a refund date.',
    };
  });
}

/**
 * Manual drop-off receipt: the operator records the reference the drop-off
 * point issued. Deliberately separate from `approveAndArrangeReturn` so a
 * drop-off only becomes trackable once the parcel physically exists.
 */
export async function recordReturnDropOff(input: {
  returnShipmentId: number;
  actorId: number;
  actorRole: string;
  dropOffReference: string;
  locationId?: number | null;
}) {
  if (!input.dropOffReference || input.dropOffReference.trim().length < 4) {
    throw createError(400, 'DROP_OFF_REFERENCE_REQUIRED', 'Record the drop-off reference from the collection point');
  }
  return withTenantContext(deliveryPlatformContext('delivery.returns.dropoff'), async (dbtx) => {
    const record = await dbtx.returnShipment.findUnique({ where: { id: input.returnShipmentId } });
    if (!record) throw createError(404, 'RETURN_SHIPMENT_NOT_FOUND', 'Return shipment not found');
    if (input.actorRole === 'VENDOR' && record.vendor_id !== input.actorId) {
      throw createError(403, 'FORBIDDEN', 'You cannot update this return');
    }
    const history = ((record.audit_history as Array<Record<string, unknown>>) ?? []).slice();
    history.push(auditEntry('DROPPED_OFF', `actor:${input.actorId}`, input.dropOffReference));
    const updated = await dbtx.returnShipment.update({
      where: { id: record.id },
      data: {
        status: 'IN_TRANSIT',
        reverse_tracking_number: input.dropOffReference,
        pickup_location_id: input.locationId ?? record.pickup_location_id,
        audit_history: history as never,
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'return.dropped_off',
      entityType: 'return_shipment',
      entityId: record.id,
      metadata: { dropOffReference: input.dropOffReference, locationId: input.locationId ?? null },
    });
    return updated;
  });
}
