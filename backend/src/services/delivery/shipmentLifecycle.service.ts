// ============================================================
// WMPC Delivery Service — shipment lifecycle
//
// One place where a shipment's status changes, whoever asked for it:
// vendor handover, an authorized manual waybill entry, a courier webhook, a
// provider poll, or an operator action.
//
// Guarantees:
//   * Transitions follow the canonical graph (`status.ts`); an illegal or
//     backwards move is refused.
//   * Concurrency: the update is a conditional claim on the observed status,
//     so two simultaneous webhooks cannot both apply the same transition or
//     double-count an attempt.
//   * Every applied transition writes a TrackingEvent with a `dedupe_key`
//     (unique index) — duplicate provider callbacks become DUPLICATE
//     webhook rows, never a second event or a second notification.
//   * Delivery is never assumed: a status only becomes DELIVERED through a
//     verified confirmation path (courier event, recipient OTP, proof of
//     delivery, pickup code) or an authorized operator exception with
//     evidence.
//   * Delivery state is separate from payment state: an order's shipment may
//     be delivered while payment/settlement stays exactly where the existing
//     WMPC rules put it (see settlement.service).
// ============================================================

import crypto from 'crypto';
import { Prisma, PrismaClient, ShipmentStatus, type DeliveryEventSource } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withFreshTenantContext, withTenantId } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext, deliveryUserContext, resolveDeliveryUserTenant } from './context.js';
import { recordDeliveryAudit } from './audit.js';
import {
  canTransition,
  isDelivered,
  isTerminal,
  normalizeStatus,
  STATUS_LABELS,
} from './status.js';
import { notifyDeliveryEvent } from './notifications.js';
import { resolveProvider, assertCapability } from './registry.js';
import { markOrderDeliveredIfComplete } from './settlement.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface AppliedEvent {
  changed: boolean;
  status: ShipmentStatus;
  duplicate?: boolean;
  reason?: string;
}

export interface ApplyStatusInput {
  shipmentId: number;
  status: ShipmentStatus;
  source: DeliveryEventSource;
  actorId?: number | null;
  actorRole?: string | null;
  note?: string | null;
  description?: string | null;
  location?: string | null;
  providerStatusCode?: string | null;
  providerStatusText?: string | null;
  /** Unique per provider event; used for dedupe when supplied. */
  dedupeKey?: string | null;
  occurredAt?: Date;
  payload?: unknown;
  customerVisible?: boolean;
  /** Required evidence for a DELIVERED/COLLECTED transition. */
  confirmation?: {
    method: 'COURIER_EVENT' | 'OTP' | 'SIGNATURE' | 'PHOTO' | 'PICKUP_CODE' | 'STAFF_CONFIRMATION';
    verifiedBy?: number | null;
    recipientName?: string | null;
    evidence?: Record<string, unknown>;
  };
  incrementAttempt?: boolean;
}

function eventDedupeKey(shipmentId: number, status: ShipmentStatus, when: Date, provided?: string | null): string {
  if (provided) return `prov:${provided}`;
  return `ship:${shipmentId}:${status}:${when.toISOString()}`;
}

/**
 * Apply one status transition inside the caller's transaction.
 *
 * Returns `{ changed: false, duplicate: true }` when the tracking event
 * already existed (a duplicate provider callback), so callers can answer 200
 * to a retried webhook without side effects.
 */
export async function applyShipmentStatus(
  tx: Prisma.TransactionClient,
  input: ApplyStatusInput,
): Promise<AppliedEvent & { shipment: { id: number; order_id: number; tracking_number: string; status: ShipmentStatus; customer_charge: Prisma.Decimal; provider_cost: Prisma.Decimal | null } }> {
  const shipment = await tx.shipment.findUnique({ where: { id: input.shipmentId }, include: { order: true } });
  if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');

  const occurredAt = input.occurredAt ?? new Date();
  const current = normalizeStatus(shipment.status);
  const target = normalizeStatus(input.status);
  const dedupeKey = eventDedupeKey(input.shipmentId, target, occurredAt, input.dedupeKey);

  const existingEvent = await tx.trackingEvent.findUnique({ where: { dedupe_key: dedupeKey } });
  if (existingEvent) {
    return { changed: false, duplicate: true, status: current, shipment: shipment as never };
  }

  if (isDelivered(target) && !input.confirmation) {
    throw createError(
      400,
      'DELIVERY_CONFIRMATION_REQUIRED',
      'A shipment cannot be marked delivered without a verified confirmation method',
    );
  }
  if (isDelivered(target) && ['STAFF_CONFIRMATION'].includes(input.confirmation!.method) && !input.confirmation!.evidence) {
    throw createError(
      400,
      'DELIVERY_EVIDENCE_REQUIRED',
      'An operator-confirmed delivery requires recorded evidence',
    );
  }

  if (current === target) {
    // Idempotent no-op, but still record the provider event for the timeline.
    await tx.trackingEvent.create({
      data: withTenantId({
        shipment_id: input.shipmentId,
        status: target,
        provider_status_code: input.providerStatusCode ?? null,
        provider_status_text: input.providerStatusText ?? null,
        description: input.description ?? input.note ?? STATUS_LABELS[target],
        location: input.location ?? null,
        source: input.source,
        dedupe_key: dedupeKey,
        occurred_at: occurredAt,
        actor_id: input.actorId ?? null,
        payload: (input.payload ?? undefined) as never,
        customer_visible: input.customerVisible !== false,
      }),
    });
    return { changed: false, status: current, reason: 'already_in_state', shipment: shipment as never };
  }

  if (isTerminal(current)) {
    throw createError(409, 'SHIPMENT_TERMINAL', `Shipment is already ${current}`);
  }
  if (!canTransition(current, target)) {
    throw createError(
      409,
      'INVALID_SHIPMENT_TRANSITION',
      `Cannot move shipment from ${STATUS_LABELS[current] ?? current} to ${STATUS_LABELS[target] ?? target}`,
    );
  }

  const deliver = isDelivered(target);
  const claim = await tx.shipment.updateMany({
    where: { id: input.shipmentId, status: shipment.status },
    data: {
      status: target,
      ...(deliver
        ? {
            delivered_at: occurredAt,
            delivered_by: input.actorId ?? null,
            delivery_verified_at: occurredAt,
            delivery_verified_by: input.confirmation?.verifiedBy ?? input.actorId ?? null,
            confirmation_method: input.confirmation?.method as never,
          }
        : {}),
      ...(target === 'DELIVERY_ATTEMPT_FAILED' && input.incrementAttempt
        ? { attempted_deliveries: { increment: 1 } }
        : {}),
      ...(target === 'CANCELLED' ? { cancelled_at: occurredAt, cancellation_reason: input.note ?? null } : {}),
      ...(target === 'COLLECTED' ? { collected_at: occurredAt } : {}),
      ...(target === 'READY_FOR_PICKUP' ? { pickup_ready_at: occurredAt } : {}),
    },
  });
  if (claim.count === 0) {
    throw createError(409, 'SHIPMENT_STATE_CHANGED', 'Shipment state changed concurrently — reload before retrying');
  }

  await tx.shipmentStatusHistory.create({
    data: withTenantId({
      shipment_id: input.shipmentId,
      status: target as never,
      changed_by: input.actorId ?? 0,
      note: input.note ?? input.description ?? null,
    }),
  });

  await tx.trackingEvent.create({
    data: withTenantId({
      shipment_id: input.shipmentId,
      status: target,
      provider_status_code: input.providerStatusCode ?? null,
      provider_status_text: input.providerStatusText ?? null,
      description: input.description ?? input.note ?? STATUS_LABELS[target],
      location: input.location ?? null,
      source: input.source,
      dedupe_key: dedupeKey,
      occurred_at: occurredAt,
      actor_id: input.actorId ?? null,
      payload: (input.payload ?? undefined) as never,
      customer_visible: input.customerVisible !== false,
    }),
  });

  if (deliver) {
    await tx.proofOfDelivery.upsert({
      where: { shipment_id: input.shipmentId },
      update: {
        method: input.confirmation!.method as never,
        recipient_name: input.confirmation!.recipientName ?? null,
        verified_by: input.confirmation!.verifiedBy ?? input.actorId ?? null,
        verified_at: occurredAt,
        evidence: (input.confirmation!.evidence ?? undefined) as never,
      },
      create: withTenantId({
        shipment_id: input.shipmentId,
        method: input.confirmation!.method as never,
        recipient_name: input.confirmation!.recipientName ?? null,
        verified_by: input.confirmation!.verifiedBy ?? input.actorId ?? null,
        verified_at: occurredAt,
        evidence: (input.confirmation!.evidence ?? undefined) as never,
      }),
    });

    if (shipment.fulfilment_group_id) {
      await tx.fulfilmentGroup.updateMany({
        where: { id: shipment.fulfilment_group_id },
        data: { status: 'DELIVERED', delivered_at: occurredAt },
      });
    }
    // Order/escrow effects are computed from ALL shipments — never from this
    // one shipment alone (another group may still be in transit).
    await markOrderDeliveredIfComplete(tx, shipment.order_id, {
      actorId: input.actorId ?? null,
      at: occurredAt,
      reason: input.note ?? null,
    });
  }

  await recordDeliveryAudit(tx, {
    actorId: input.actorId ?? null,
    actorRole: input.actorRole ?? null,
    action: `shipment.status.${target}`,
    entityType: 'shipment',
    entityId: input.shipmentId,
    metadata: {
      from: current,
      to: target,
      source: input.source,
      confirmation: input.confirmation?.method ?? null,
      providerStatusCode: input.providerStatusCode ?? null,
      note: input.note ?? null,
    },
  });

  return { changed: true, status: target, shipment: shipment as never };
}

/** Notify after a transition has committed (best-effort, deduplicated). */
export async function notifyForAppliedEvent(
  applied: AppliedEvent & { shipment: { id: number; order_id: number; tracking_number: string; status: ShipmentStatus } },
  input: { note?: string | null; eventKey: string; reason?: string | null },
): Promise<void> {
  if (!applied.changed) return;
  try {
    const context = await withTenantContext(deliveryPlatformContext('delivery.notify'), async (dbtx) => {
      const shipment = await dbtx.shipment.findUnique({
        where: { id: applied.shipment.id },
        include: { order: { select: { id: true, order_number: true, customer_id: true, vendor_id: true } }, pickup_location: { select: { name: true } } },
      });
      return shipment;
    });
    if (!context) return;
    await notifyDeliveryEvent({
      shipmentId: context.id,
      trackingNumber: context.tracking_number,
      orderNumber: context.order.order_number,
      orderId: context.order.id,
      eventKey: input.eventKey,
      status: applied.status,
      customerId: context.order.customer_id,
      vendorId: context.order.vendor_id,
      pickupLocationName: context.pickup_location?.name ?? null,
      reason: input.reason ?? input.note ?? null,
    });
  } catch {
    /* notifications are best-effort */
  }
}

// ---------------------------------------------------------------
// Delivery confirmation
// ---------------------------------------------------------------

/** Create (or replace) a recipient OTP for a shipment. Returns nothing secret. */
export async function issueDeliveryOtp(shipmentId: number, actorId: number): Promise<{ expiresAt: Date; otp: string }> {
  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 30 * 60_000);
  await withTenantContext(deliveryPlatformContext('delivery.otp'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({ where: { id: shipmentId } });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    if (isDelivered(normalizeStatus(shipment.status))) {
      throw createError(409, 'SHIPMENT_ALREADY_DELIVERED', 'This shipment is already delivered');
    }
    const hash = crypto.createHash('sha256').update(`${shipmentId}:${otp}`).digest('hex');
    await dbtx.proofOfDelivery.upsert({
      where: { shipment_id: shipmentId },
      update: { otp_hash: hash, otp_expires_at: expiresAt },
      create: withTenantId({
        shipment_id: shipmentId,
        method: 'OTP',
        otp_hash: hash,
        otp_expires_at: expiresAt,
      }),
    });
    await recordDeliveryAudit(dbtx, {
      actorId,
      action: 'shipment.otp.issued',
      entityType: 'shipment',
      entityId: shipmentId,
      metadata: { expiresAt: expiresAt.toISOString() },
    });
  });
  // The OTP itself is returned to the caller exactly once so it can be sent to
  // the recipient; it is never stored in plaintext and never logged.
  return { expiresAt, otp };
}

/**
 * Verify a recipient OTP and complete delivery.
 *
 * The OTP is checked against the stored hash for THIS shipment; a wrong code
 * is a 400 and does not move the shipment. Delivery is then applied with
 * `confirmation.method = 'OTP'`, which is what makes it verified.
 */
/** Wrong-code budget per issued delivery code. */
export const OTP_MAX_ATTEMPTS = 5;

export async function confirmDeliveryWithOtp(input: {
  shipmentId: number;
  otp: string;
  actorId: number;
  actorRole?: string | null;
  recipientName?: string | null;
}): Promise<AppliedEvent> {
  const outcome = await withTenantContext(deliveryPlatformContext('delivery.otp.verify'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({ where: { id: input.shipmentId }, include: { proof_of_delivery: true } });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    const pod = shipment.proof_of_delivery;
    if (!pod?.otp_hash || !pod.otp_expires_at) {
      throw createError(409, 'DELIVERY_OTP_NOT_ISSUED', 'No delivery code has been issued for this shipment');
    }
    if (pod.otp_expires_at.getTime() < Date.now()) {
      throw createError(400, 'DELIVERY_OTP_EXPIRED', 'The delivery code has expired — issue a new one');
    }
    // A 6-digit code is only safe if guessing is limited: after five wrong
    // attempts the code is locked and a fresh one must be issued to the
    // customer, whose phone is the second factor.
    const evidence = (pod.evidence ?? {}) as Record<string, unknown>;
    const attempts = Number(evidence.otpAttempts ?? 0);
    if (attempts >= OTP_MAX_ATTEMPTS) {
      return { kind: 'locked' as const };
    }
    const hash = crypto.createHash('sha256').update(`${input.shipmentId}:${String(input.otp).trim()}`).digest('hex');
    if (hash !== pod.otp_hash) {
      // Recorded inside this transaction and COMMITTED by returning normally:
      // throwing here would roll the counter back and the code would never
      // lock.
      await dbtx.proofOfDelivery.update({
        where: { shipment_id: input.shipmentId },
        data: { evidence: { ...evidence, otpAttempts: attempts + 1 } as never },
      });
      await recordDeliveryAudit(dbtx, {
        actorId: input.actorId,
        action: 'shipment.otp.rejected',
        entityType: 'shipment',
        entityId: input.shipmentId,
        metadata: { attempts: attempts + 1 } as never,
      });
      return { kind: 'invalid' as const, attempts: attempts + 1 };
    }
    await dbtx.proofOfDelivery.update({
      where: { shipment_id: input.shipmentId },
      data: { otp_verified_at: new Date(), evidence: { ...evidence, otpAttempts: 0, otpVerified: true } as never },
    });
    const applied = await applyShipmentStatus(dbtx, {
      shipmentId: input.shipmentId,
      status: 'DELIVERED',
      source: 'CUSTOMER',
      actorId: input.actorId,
      actorRole: input.actorRole ?? null,
      note: 'Delivery confirmed with recipient code',
      confirmation: {
        method: 'OTP',
        verifiedBy: input.actorId,
        recipientName: input.recipientName ?? null,
        evidence: { otpVerified: true },
      },
    });
    return { kind: 'ok' as const, applied };
  });

  if (outcome.kind === 'locked') {
    throw createError(429, 'DELIVERY_OTP_LOCKED', 'Too many incorrect codes — issue a new delivery code for the customer');
  }
  if (outcome.kind === 'invalid') {
    throw createError(400, 'DELIVERY_OTP_INVALID', 'The delivery code is not valid for this shipment');
  }
  return { changed: outcome.applied.changed, status: outcome.applied.status, duplicate: outcome.applied.duplicate };
}

/**
 * Complete a delivery with captured evidence: a recipient signature or a photo
 * of the handed-over parcel.
 *
 * Who may do this: the courier assigned to the shipment, or an operator with
 * delivery authority. A VENDOR cannot call this — a vendor may never close a
 * delivery on its own word, because settlement follows this transition.
 */
export async function confirmDeliveryWithEvidence(input: {
  shipmentId: number;
  method: 'SIGNATURE' | 'PHOTO';
  evidenceUrl: string;
  recipientName?: string | null;
  actorId: number;
  actorRole?: string | null;
  note?: string | null;
}): Promise<AppliedEvent> {
  const role = String(input.actorRole ?? '').toUpperCase();
  if (!['DELIVERY', 'ADMIN', 'SUPER_ADMIN'].includes(role)) {
    throw createError(403, 'FORBIDDEN', 'Only the assigned courier or an operator can confirm a delivery with evidence');
  }
  const url = String(input.evidenceUrl ?? '').trim();
  if (!/^https:\/\//i.test(url)) {
    throw createError(400, 'EVIDENCE_URL_REQUIRED', 'A secure (https) signature or photo reference is required');
  }
  return withTenantContext(deliveryPlatformContext('delivery.confirm.evidence'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({ where: { id: input.shipmentId } });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    if (role === 'DELIVERY' && shipment.delivery_user_id !== input.actorId) {
      throw createError(403, 'FORBIDDEN', 'This shipment is assigned to another courier');
    }
    if (isDelivered(normalizeStatus(shipment.status))) {
      throw createError(409, 'SHIPMENT_ALREADY_DELIVERED', 'This shipment is already delivered');
    }
    const applied = await applyShipmentStatus(dbtx, {
      shipmentId: input.shipmentId,
      status: 'DELIVERED',
      source: 'COURIER',
      actorId: input.actorId,
      actorRole: input.actorRole ?? null,
      note: input.note ?? (input.method === 'SIGNATURE' ? 'Delivered — recipient signature captured' : 'Delivered — delivery photo captured'),
      confirmation: {
        method: input.method,
        verifiedBy: input.actorId,
        recipientName: input.recipientName ?? null,
        evidence: {
          [input.method === 'SIGNATURE' ? 'signatureUrl' : 'photoUrl']: url,
          capturedAt: new Date().toISOString(),
        },
      },
    });
    return { changed: applied.changed, status: applied.status, duplicate: applied.duplicate };
  });
}

// ---------------------------------------------------------------
// Courier assignment, manual waybills, provider shipment creation
// ---------------------------------------------------------------

/** Assign an in-house WMPC courier (DELIVERY user) to a shipment. */
/** No runtime override: activation requires a reviewed implementation. */
export function deliveryCourierAssignmentEnabled(): boolean { return false; }

export async function assignInHouseCourier(input: {
  shipmentId: number;
  courierUserId: number;
  actorId: number;
  actorRole: string;
}): Promise<{ shipmentId: number; status: ShipmentStatus }> {
  // Do not bypass the pending verified-agent and assignment concurrency gates.
  if (!deliveryCourierAssignmentEnabled()) throw createError(503, 'ASSIGNMENT_DISABLED', 'Courier assignment is disabled pending security review');
  return withTenantContext(deliveryPlatformContext('delivery.assign'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({ where: { id: input.shipmentId }, include: { order: true } });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    if (input.actorRole === 'VENDOR' && shipment.order.vendor_id !== input.actorId) {
      throw createError(403, 'FORBIDDEN', 'You cannot assign a courier to another vendor’s shipment');
    }
    const courier = await withFreshTenantContext(deliveryPlatformContext('delivery.assign.courier'), (ctx) =>
      ctx.user.findFirst({ where: { id: input.courierUserId, role: { name: 'DELIVERY' } } }),
    );
    if (!courier) throw createError(400, 'NOT_DELIVERY_USER', 'User is not a delivery staff member');

    await dbtx.courierAssignment.updateMany({
      where: { shipment_id: input.shipmentId, revoked_at: null },
      data: { revoked_at: new Date() },
    });
    await dbtx.courierAssignment.create({
      data: withTenantId({
        shipment_id: input.shipmentId,
        courier_user_id: input.courierUserId,
        courier_name: `${courier.first_name} ${courier.last_name}`.trim(),
        courier_phone: courier.phone ?? null,
        assigned_by: input.actorId,
      }),
    });
    const current = normalizeStatus(shipment.status);
    let status = current;
    if (['AWAITING_VENDOR_ACCEPTANCE', 'PREPARING', 'READY_FOR_DISPATCH', 'PENDING'].includes(current)) {
      const applied = await applyShipmentStatus(dbtx, {
        shipmentId: input.shipmentId,
        status: 'ASSIGNED',
        source: 'SYSTEM',
        actorId: input.actorId,
        actorRole: input.actorRole,
        note: `In-house courier ${courier.first_name ?? ''} ${courier.last_name ?? ''}`.trim(),
      });
      status = applied.status;
    } else {
      await dbtx.shipment.update({ where: { id: input.shipmentId }, data: { delivery_user_id: input.courierUserId } });
    }
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'shipment.courier.assigned',
      entityType: 'shipment',
      entityId: input.shipmentId,
      metadata: { courierUserId: input.courierUserId },
    });
    return { shipmentId: input.shipmentId, status };
  });
}

/**
 * Record a waybill/tracking reference for an AUTHORIZED MANUAL shipment.
 * This is the manual workflow for a provider without an API: the operator
 * enters the reference the partner gave them, and it is audited.
 */
export async function recordManualWaybill(input: {
  shipmentId: number;
  trackingRef: string;
  providerCode: string;
  actorId: number;
  actorRole: string;
  notes?: string | null;
}): Promise<{ shipmentId: number; trackingRef: string }> {
  const provider = await resolveProvider({ code: input.providerCode });
  const ref = String(input.trackingRef ?? '').trim();
  if (ref.length < 4) throw createError(400, 'INVALID_WAYBILL', 'A waybill/tracking reference is required');
  return withTenantContext(deliveryPlatformContext('delivery.waybill'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({ where: { id: input.shipmentId }, include: { order: true } });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    if (input.actorRole === 'VENDOR' && shipment.order.vendor_id !== input.actorId) {
      throw createError(403, 'FORBIDDEN', 'You cannot record a waybill for another vendor’s shipment');
    }
    if (isTerminal(normalizeStatus(shipment.status))) {
      throw createError(409, 'SHIPMENT_TERMINAL', 'This shipment is already closed');
    }
    await dbtx.shipment.update({
      where: { id: input.shipmentId },
      data: {
        provider_id: provider.id,
        provider_code: provider.code,
        provider_tracking_ref: ref,
        last_provider_status: 'MANUAL_WAYBILL_RECORDED',
        notes: input.notes ? `${shipment.notes ?? ''}\n${input.notes}`.trim() : shipment.notes,
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'shipment.waybill.recorded',
      entityType: 'shipment',
      entityId: input.shipmentId,
      metadata: { providerCode: provider.code, trackingRef: ref, manual: true },
    });
    return { shipmentId: input.shipmentId, trackingRef: ref };
  });
}

/**
 * Create the shipment at the provider through an authorized adapter.
 *
 * Fails loudly (409) when the provider does not support shipment creation:
 * WMPC will not silently pretend a parcel was handed over.
 */
export async function createProviderShipment(input: {
  shipmentId: number;
  providerCode: string;
  actorId: number;
  actorRole: string;
  pickupRequestedOn?: Date | null;
}): Promise<{ providerCode: string; trackingRef: string | null; labelUrl: string | null }> {
  const provider = await resolveProvider({ code: input.providerCode });
  assertCapability(provider, 'shipment_create');

  const shipment = await withTenantContext(deliveryPlatformContext('delivery.provider.create'), (dbtx) =>
    dbtx.shipment.findUnique({
      where: { id: input.shipmentId },
      include: { order: { include: { items: true } }, items: true, fulfilment_group: true },
    }),
  );
  if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
  if (input.actorRole === 'VENDOR' && shipment.order.vendor_id !== input.actorId) {
    throw createError(403, 'FORBIDDEN', 'You cannot dispatch another vendor’s shipment');
  }
  if (isTerminal(normalizeStatus(shipment.status))) {
    throw createError(409, 'SHIPMENT_TERMINAL', 'This shipment is already closed');
  }
  if (shipment.provider_shipment_ref) {
    // Idempotent: the provider shipment already exists for this record.
    return { providerCode: provider.code, trackingRef: shipment.provider_tracking_ref, labelUrl: null };
  }

  const destination = (shipment.delivery_address ?? {}) as Record<string, string | number | null>;
  const result = await provider.adapter.createShipment!(
    {
      reference: shipment.tracking_number,
      origin: {
        name: null,
        phone: null,
        line1: shipment.pickup_address ?? '',
        city: String(destination['pickupCity'] ?? ''),
        state: String(destination['pickupState'] ?? ''),
        country: 'NG',
      },
      destination: {
        name: (destination['recipientName'] as string) ?? null,
        phone: (destination['phone'] as string) ?? null,
        line1: (destination['line1'] as string) ?? '',
        line2: (destination['line2'] as string) ?? null,
        landmark: (destination['landmark'] as string) ?? null,
        city: (destination['city'] as string) ?? '',
        state: (destination['state'] as string) ?? '',
        postcode: (destination['postcode'] as string) ?? null,
        country: (destination['country'] as string) ?? 'NG',
        latitude: destination['latitude'] as number | null,
        longitude: destination['longitude'] as number | null,
      },
      parcels: [
        {
          weightGrams: shipment.weight_grams ?? 0,
          lengthCm: shipment.length_cm == null ? null : Number(shipment.length_cm),
          widthCm: shipment.width_cm == null ? null : Number(shipment.width_cm),
          heightCm: shipment.height_cm == null ? null : Number(shipment.height_cm),
          size: shipment.parcel_size ?? null,
          description: shipment.order.items.map((i) => i.product_name).join(', ').slice(0, 200),
          quantity: 1,
          declaredValue: null,
        },
      ],
      method: shipment.delivery_method ?? 'HOME_DELIVERY',
      serviceLevel: shipment.service_level ?? null,
      codAmount: shipment.cod_amount == null ? null : Number(shipment.cod_amount),
      declaredValue: shipment.declared_value == null ? null : Number(shipment.declared_value),
      instructions: shipment.notes ?? null,
    },
    provider.context,
  );

  if (!result.ok) {
    await withTenantContext(deliveryPlatformContext('delivery.provider.create.fail'), async (dbtx) => {
      await recordDeliveryAudit(dbtx, {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: 'shipment.provider.create_failed',
        entityType: 'shipment',
        entityId: input.shipmentId,
        metadata: { providerCode: provider.code, reason: result.reason ?? null },
      });
    });
    throw createError(502, 'PROVIDER_SHIPMENT_FAILED', `${provider.name} could not create this shipment${result.reason ? `: ${result.reason}` : ''}`);
  }

  let pickup: { pickupRef: string | null; scheduledAt: Date | null } = { pickupRef: null, scheduledAt: null };
  if (input.pickupRequestedOn && provider.capabilities.pickup_request) {
    try {
      const pickupResult = await provider.adapter.schedulePickup!(
        {
          reference: shipment.tracking_number,
          date: input.pickupRequestedOn,
          address: {
            line1: shipment.pickup_address ?? '',
            city: '',
            state: '',
            country: 'NG',
          },
          parcelCount: 1,
          notes: shipment.notes ?? null,
        },
        provider.context,
      );
      if (pickupResult.ok) pickup = { pickupRef: pickupResult.pickupRef ?? null, scheduledAt: pickupResult.scheduledAt ?? input.pickupRequestedOn };
    } catch {
      /* pickup scheduling is optional; the shipment exists and the operator can retry */
    }
  }

  return withTenantContext(deliveryPlatformContext('delivery.provider.create.commit'), async (dbtx) => {
    const applied = await applyShipmentStatus(dbtx, {
      shipmentId: input.shipmentId,
      status: 'AWAITING_COURIER_PICKUP',
      source: 'SYSTEM',
      actorId: input.actorId,
      actorRole: input.actorRole,
      note: pickup.scheduledAt
        ? `Handed to ${provider.name}; pickup scheduled ${pickup.scheduledAt.toISOString()}`
        : `Shipment created with ${provider.name}`,
      providerStatusCode: 'CREATED',
      description: `Shipment registered with ${provider.name}`,
    }).catch(async (error) => {
      // A group already at READY_FOR_DISPATCH may transition directly; store
      // the provider refs regardless so the handover is not lost.
      if (String(error?.code) === 'INVALID_SHIPMENT_TRANSITION') return null;
      throw error;
    });

    await dbtx.shipment.update({
      where: { id: input.shipmentId },
      data: {
        provider_id: provider.id,
        provider_code: provider.code,
        provider_shipment_ref: result.providerShipmentRef ?? null,
        provider_tracking_ref: result.trackingRef ?? shipment.provider_tracking_ref,
        tracking_url: result.trackingUrl ?? null,
        provider_cost: result.cost ?? (shipment.provider_cost == null ? null : shipment.provider_cost),
        last_provider_status: 'CREATED',
        last_provider_sync_at: new Date(),
      },
    });

    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'shipment.provider.created',
      entityType: 'shipment',
      entityId: input.shipmentId,
      metadata: {
        providerCode: provider.code,
        trackingRef: result.trackingRef ?? null,
        providerShipmentRef: result.providerShipmentRef ?? null,
        pickupRef: pickup.pickupRef,
        statusAfter: applied?.status ?? null,
      },
    });

    return { providerCode: provider.code, trackingRef: result.trackingRef ?? null, labelUrl: result.labelUrl ?? null };
  });
}

/** Fetch a printable label. Only offered when the provider supports it. */
export async function getShipmentLabel(shipmentId: number, actorId: number, actorRole: string): Promise<{ labelUrl: string | null; manual: boolean }> {
  const shipment = await withTenantContext(deliveryPlatformContext('delivery.label'), (dbtx) =>
    dbtx.shipment.findUnique({ where: { id: shipmentId }, include: { order: true } }),
  );
  if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
  if (actorRole === 'VENDOR' && shipment.order.vendor_id !== actorId) {
    throw createError(403, 'FORBIDDEN', 'You cannot print a label for another vendor’s shipment');
  }
  if (!shipment.provider_code) {
    // Manual shipment: WMPC prints its own packing slip/label from the same
    // PDF renderer used elsewhere — never a fake courier label.
    return { labelUrl: null, manual: true };
  }
  const provider = await resolveProvider({ code: shipment.provider_code });
  if (!provider.capabilities.label || !shipment.provider_tracking_ref) {
    return { labelUrl: null, manual: true };
  }
  const label = await provider.adapter.getLabel!(shipment.provider_tracking_ref, provider.context);
  if (!label.ok) throw createError(502, 'PROVIDER_LABEL_FAILED', `${provider.name} did not return a label${label.reason ? `: ${label.reason}` : ''}`);
  return { labelUrl: label.labelUrl ?? null, manual: false };
}

/**
 * Cancel a shipment. Provider cancellation is attempted first when the
 * shipment was created through a provider that supports it; if the provider
 * refuses, the local shipment is NOT cancelled (the parcel still exists) and
 * the operator is told why.
 */
export async function cancelShipment(input: {
  shipmentId: number;
  actorId: number;
  actorRole: string;
  reason: string;
}): Promise<{ status: ShipmentStatus; providerCancelled: boolean | null }> {
  const shipment = await withTenantContext(deliveryPlatformContext('delivery.cancel.read'), (dbtx) =>
    dbtx.shipment.findUnique({ where: { id: input.shipmentId }, include: { order: true } }),
  );
  if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
  if (input.actorRole === 'VENDOR' && shipment.order.vendor_id !== input.actorId) {
    throw createError(403, 'FORBIDDEN', 'You cannot cancel another vendor’s shipment');
  }
  const current = normalizeStatus(shipment.status);
  if (isTerminal(current)) throw createError(409, 'SHIPMENT_TERMINAL', `Shipment is already ${current}`);
  if (['PICKED_UP', 'IN_TRANSIT', 'AT_SORTING_FACILITY', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP'].includes(current)) {
    throw createError(
      409,
      'SHIPMENT_IN_TRANSIT',
      'A parcel already in the courier network cannot be cancelled — raise a return-to-sender exception instead',
    );
  }

  let providerCancelled: boolean | null = null;
  if (shipment.provider_code && shipment.provider_tracking_ref) {
    const provider = await resolveProvider({ code: shipment.provider_code });
    if (provider.capabilities.cancel) {
      const result = await provider.adapter.cancel!(shipment.provider_tracking_ref, input.reason, provider.context);
      providerCancelled = result.ok;
      if (!result.ok) {
        throw createError(
          502,
          'PROVIDER_CANCEL_FAILED',
          `${provider.name} refused the cancellation${result.reason ? `: ${result.reason}` : ''}. The shipment is unchanged.`,
        );
      }
    } else {
      providerCancelled = null;
    }
  }
  return withTenantContext(deliveryPlatformContext('delivery.cancel'), async (dbtx) => {
    const applied = await applyShipmentStatus(dbtx, {
      shipmentId: input.shipmentId,
      status: 'CANCELLED',
      source: 'SYSTEM',
      actorId: input.actorId,
      actorRole: input.actorRole,
      note: input.reason,
    });
    if (shipment.fulfilment_group_id) {
      await dbtx.fulfilmentGroup.updateMany({
        where: { id: shipment.fulfilment_group_id, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
        data: { status: 'CANCELLED', cancelled_at: new Date() },
      });
    }
    return { status: applied.status, providerCancelled };
  });
}

// ---------------------------------------------------------------
// Exceptions
// ---------------------------------------------------------------

export async function raiseDeliveryException(input: {
  shipmentId: number;
  type:
    | 'CUSTOMER_UNREACHABLE'
    | 'ADDRESS_INVALID'
    | 'CUSTOMER_REFUSED'
    | 'COD_UNAVAILABLE'
    | 'DAMAGED'
    | 'LOST'
    | 'WEIGHT_DISCREPANCY'
    | 'PROVIDER_OUTAGE'
    | 'WEATHER'
    | 'OTHER';
  reason: string;
  nextAction?: string | null;
  redeliveryAt?: Date | null;
  actorId: number;
  actorRole: string;
  evidence?: Record<string, unknown> | null;
}): Promise<{ exceptionId: number; status: ShipmentStatus }> {
  return withTenantContext(deliveryPlatformContext('delivery.exception'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({ where: { id: input.shipmentId }, include: { order: true } });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    if (input.actorRole === 'VENDOR' && shipment.order.vendor_id !== input.actorId) {
      throw createError(403, 'FORBIDDEN', 'You cannot raise an exception on another vendor’s shipment');
    }
    const attempt = Number(shipment.attempted_deliveries ?? 0) + 1;
    const created = await dbtx.deliveryException.create({
      data: withTenantId({
        shipment_id: input.shipmentId,
        type: input.type,
        status: 'OPEN',
        attempt_no: attempt,
        reason: input.reason,
        next_action: input.nextAction ?? null,
        redelivery_at: input.redeliveryAt ?? null,
        evidence: (input.evidence ?? undefined) as never,
        raised_by: input.actorId,
      }),
    });
    const applied = await applyShipmentStatus(dbtx, {
      shipmentId: input.shipmentId,
      status: 'DELIVERY_ATTEMPT_FAILED',
      source: 'COURIER',
      actorId: input.actorId,
      actorRole: input.actorRole,
      note: input.reason,
      description: input.reason,
      incrementAttempt: true,
      payload: { exceptionId: created.id, type: input.type },
    }).catch(async (error) => {
      if (String(error?.code) === 'INVALID_SHIPMENT_TRANSITION') {
        return applyShipmentStatus(dbtx, {
          shipmentId: input.shipmentId,
          status: 'DELIVERY_EXCEPTION',
          source: 'COURIER',
          actorId: input.actorId,
          actorRole: input.actorRole,
          note: input.reason,
          description: input.reason,
          payload: { exceptionId: created.id, type: input.type },
        });
      }
      throw error;
    });
    return { exceptionId: created.id, status: applied.status };
  });
}

export async function resolveDeliveryException(input: {
  exceptionId: number;
  resolution: 'RESOLVED' | 'REDELIVERY_SCHEDULED' | 'RETURNED_TO_VENDOR' | 'CANCELLED';
  note: string;
  actorId: number;
  actorRole: string;
}): Promise<{ exceptionId: number; status: string }> {
  return withTenantContext(deliveryPlatformContext('delivery.exception.resolve'), async (dbtx) => {
    const exception = await dbtx.deliveryException.findUnique({ where: { id: input.exceptionId }, include: { shipment: { include: { order: true } } } });
    if (!exception) throw createError(404, 'DELIVERY_EXCEPTION_NOT_FOUND', 'Delivery exception not found');
    if (input.actorRole === 'VENDOR' && exception.shipment.order.vendor_id !== input.actorId) {
      throw createError(403, 'FORBIDDEN', 'You cannot resolve an exception on another vendor’s shipment');
    }
    const resolved = await dbtx.deliveryException.update({
      where: { id: input.exceptionId },
      data: {
        status: input.resolution,
        resolution_note: input.note,
        resolved_by: input.actorId,
        resolved_at: new Date(),
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'shipment.exception.resolved',
      entityType: 'shipment',
      entityId: exception.shipment_id,
      metadata: { exceptionId: input.exceptionId, resolution: input.resolution, note: input.note },
    });
    return { exceptionId: resolved.id, status: resolved.status };
  });
}

// ---------------------------------------------------------------
// Provider polling (fallback for providers without webhooks)
// ---------------------------------------------------------------

/**
 * Poll an authorized provider for tracking updates. Used only when the
 * provider supports tracking but does not push webhooks — never as a
 * substitute for real events, and never to invent an event it did not send.
 */
export async function syncShipmentFromProvider(shipmentId: number): Promise<{ applied: number; providerStatus: string | null }> {
  const shipment = await withTenantContext(deliveryPlatformContext('delivery.sync.read'), (dbtx) =>
    dbtx.shipment.findUnique({ where: { id: shipmentId } }),
  );
  if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
  if (!shipment.provider_code || !shipment.provider_tracking_ref) {
    return { applied: 0, providerStatus: null };
  }
  const provider = await resolveProvider({ code: shipment.provider_code });
  if (!provider.capabilities.tracking) return { applied: 0, providerStatus: null };

  const result = await provider.adapter.track!(shipment.provider_tracking_ref, provider.context);
  if (!result.ok) throw createError(502, 'PROVIDER_TRACKING_FAILED', `${provider.name} tracking failed${result.reason ? `: ${result.reason}` : ''}`);

  const statusMap = ((provider.context.provider.config ?? {}) as { statusMap?: Record<string, string> }).statusMap ?? {};
  let applied = 0;
  for (const event of result.events ?? []) {
    const mapped = statusMap[event.code] ?? statusMap[event.code?.toUpperCase?.() ?? ''] ?? null;
    if (!mapped) continue; // unmapped provider code: informational only
    try {
      const outcome = await withTenantContext(deliveryPlatformContext('delivery.sync.apply'), (dbtx) =>
        applyShipmentStatus(dbtx, {
          shipmentId,
          status: mapped as ShipmentStatus,
          source: 'PROVIDER_POLL',
          description: event.text ?? null,
          location: event.location ?? null,
          providerStatusCode: event.code,
          occurredAt: event.occurredAt,
          dedupeKey: `${provider.code}:${shipment.provider_tracking_ref}:${event.code}:${event.occurredAt.toISOString()}`,
          ...(normalizeStatus(mapped as ShipmentStatus) === 'DELIVERED' || normalizeStatus(mapped as ShipmentStatus) === 'COLLECTED'
            ? { confirmation: { method: 'COURIER_EVENT' as const, verifiedBy: null, evidence: { provider: provider.code, code: event.code } } }
            : {}),
        }),
      );
      if (outcome.changed) applied += 1;
    } catch (error) {
      // A single out-of-order event must not abort the whole sync.
      console.warn('[delivery-sync] skipped provider event', {
        shipmentId,
        code: event.code,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  await withTenantContext(deliveryPlatformContext('delivery.sync.commit'), (dbtx) =>
    dbtx.shipment.update({
      where: { id: shipmentId },
      data: { last_provider_status: result.providerStatus ?? null, last_provider_sync_at: new Date() },
    }),
  );
  return { applied, providerStatus: result.providerStatus ?? null };
}

// ---------------------------------------------------------------
// Reads
// ---------------------------------------------------------------

export async function listOrderShipments(orderId: number, userId: number, userRole: string) {
  const tenantId = await resolveDeliveryUserTenant(userId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    const order = await dbtx.order.findUnique({ where: { id: orderId } });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const isOwner = order.customer_id === userId || order.vendor_id === userId;
    const isStaff = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(userRole);
    if (!isOwner && !isStaff) throw createError(403, 'FORBIDDEN', 'You cannot view these shipments');
    return dbtx.shipment.findMany({
      where: { order_id: orderId },
      include: {
        tracking_events: { orderBy: { occurred_at: 'asc' }, where: { customer_visible: true } },
        items: true,
        pickup_location: { select: { id: true, code: true, name: true, address: true, city: true, state: true, operating_hours: true, phone: true } },
        proof_of_delivery: { select: { method: true, recipient_name: true, verified_at: true } },
        exceptions: { orderBy: { created_at: 'desc' } },
      },
      orderBy: { id: 'asc' },
    });
  });
}

/** Read one shipment with its full (customer-visible) history. */
export async function getShipmentDetail(shipmentId: number, userId: number, userRole: string) {
  const tenantId = await resolveDeliveryUserTenant(userId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({
      where: { id: shipmentId },
      include: {
        order: { select: { id: true, order_number: true, customer_id: true, vendor_id: true, status: true } },
        tracking_events: { orderBy: { occurred_at: 'asc' } },
        items: true,
        courier_assignments: { where: { revoked_at: null } },
        exceptions: { orderBy: { created_at: 'desc' } },
        proof_of_delivery: true,
        pickup_location: true,
      },
    });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    const isOwner = shipment.order.customer_id === userId || shipment.order.vendor_id === userId;
    const isAssigned = shipment.delivery_user_id === userId;
    const isStaff = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(userRole);
    if (!isOwner && !isAssigned && !isStaff) throw createError(403, 'FORBIDDEN', 'You cannot view this shipment');
    return shipment;
  });
}

export { STATUS_LABELS };
