// ============================================================
// WMPC Delivery Service — pickup network
//
// A pickup point is only offered to customers when it has been VERIFIED by an
// operator: locations, operating hours and collection arrangements confirmed.
// An unverified location is invisible to checkout — the platform never
// advertises a pickup option that has not been operationalised.
//
// Collection is evidence-based: the customer receives a code, the pickup
// point verifies it, and the parcel is marked COLLECTED with
// `confirmation.method = PICKUP_CODE`. Uncollected parcels past the deadline
// enter the return-to-vendor path.
// ============================================================

import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withTenantId } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext, deliveryUserContext, resolveDeliveryUserTenant } from './context.js';
import { recordDeliveryAudit } from './audit.js';
import { applyShipmentStatus, notifyForAppliedEvent } from './shipmentLifecycle.service.js';
import { normalizeStatus, isDelivered } from './status.js';
import { getDeliveryPolicy } from './quote.service.js';

const prisma = new PrismaClient(prismaClientOptions());

/** Public list of OPERATIONAL pickup points (verified + active only). */
export async function listPickupLocations(query: { state?: string; city?: string; page?: number; limit?: number } = {}) {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.list'), async (dbtx) => {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const where = {
      status: 'VERIFIED' as never,
      is_active: true,
      ...(query.state ? { state: { equals: query.state, mode: 'insensitive' as const } } : {}),
      ...(query.city ? { city: { equals: query.city, mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await Promise.all([
      dbtx.pickupLocation.findMany({
        where,
        select: {
          id: true, code: true, name: true, address: true, city: true, state: true, country: true,
          phone: true, operating_hours: true, collection_deadline_days: true, latitude: true, longitude: true,
          provider: { select: { code: true, name: true } },
        },
        orderBy: [{ state: 'asc' }, { city: 'asc' }, { name: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      dbtx.pickupLocation.count({ where }),
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
  });
}

/**
 * Admin view of the pickup network: EVERY location, including the unverified
 * and suspended ones, because verification is only possible if an operator can
 * see what is waiting to be verified. Customer-facing reads stay filtered to
 * verified + active rows.
 */
export async function listPickupLocationsAdmin(query: { status?: string; state?: string; page?: number; limit?: number } = {}) {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.admin.list'), async (dbtx) => {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(200, Math.max(1, Number(query.limit ?? 50)));
    const where = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.state ? { state: { equals: query.state, mode: 'insensitive' as const } } : {}),
    };
    const [items, total] = await Promise.all([
      dbtx.pickupLocation.findMany({
        where,
        orderBy: [{ status: 'asc' }, { state: 'asc' }, { city: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      dbtx.pickupLocation.count({ where }),
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
  });
}

// ---- Admin: manage and verify the network ----

export async function createPickupLocation(input: {
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  country?: string;
  postcode?: string | null;
  phone?: string | null;
  email?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  operatingHours?: Record<string, unknown>;
  capacityPerDay?: number | null;
  collectionDeadlineDays?: number | null;
  providerId?: number | null;
  actorId: number;
  actorRole: string;
}) {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.create'), async (dbtx) => {
    const existing = await dbtx.pickupLocation.findUnique({ where: { code: input.code } });
    if (existing) throw createError(409, 'PICKUP_LOCATION_EXISTS', 'A pickup location with this code already exists');
    if (!input.operatingHours || Object.keys(input.operatingHours).length === 0) {
      // Operating hours are required for verification; they are stored now and
      // the location starts UNVERIFIED so it cannot be offered yet.
    }
    const created = await dbtx.pickupLocation.create({
      data: withTenantId({
        code: input.code.trim().toUpperCase(),
        name: input.name,
        address: input.address,
        city: input.city,
        state: input.state,
        country: (input.country ?? 'NG').toUpperCase(),
        postcode: input.postcode ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        operating_hours: (input.operatingHours ?? {}) as never,
        capacity_per_day: input.capacityPerDay ?? null,
        collection_deadline_days: input.collectionDeadlineDays ?? null,
        provider_id: input.providerId ?? null,
        supported_methods: ['PICKUP_POINT'] as never,
        status: 'UNVERIFIED',
        created_by: input.actorId,
        is_active: true,
      }),
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'pickup_location.created',
      entityType: 'pickup_location',
      entityId: created.id,
      metadata: { code: created.code, state: created.state, city: created.city },
    });
    return created;
  });
}

/**
 * Verify a pickup location. Refuses when the operational facts an operator
 * must confirm are missing — that is what stops an unconfirmed address from
 * appearing as a working pickup point.
 */
export async function verifyPickupLocation(input: {
  locationId: number;
  actorId: number;
  actorRole: string;
  note: string;
  operatingHours?: Record<string, unknown> | null;
  collectionDeadlineDays?: number | null;
}) {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.verify'), async (dbtx) => {
    const location = await dbtx.pickupLocation.findUnique({ where: { id: input.locationId } });
    if (!location) throw createError(404, 'PICKUP_LOCATION_NOT_FOUND', 'Pickup location not found');
    const hours = input.operatingHours ?? (location.operating_hours as Record<string, unknown> | null);
    if (!hours || Object.keys(hours).length === 0) {
      throw createError(
        400,
        'PICKUP_HOURS_REQUIRED',
        'Operating hours must be recorded before a pickup point can be verified',
      );
    }
    if (!location.phone) {
      throw createError(400, 'PICKUP_PHONE_REQUIRED', 'A contact phone number is required before verification');
    }
    const updated = await dbtx.pickupLocation.update({
      where: { id: input.locationId },
      data: {
        status: 'VERIFIED',
        verification_note: input.note,
        verified_by: input.actorId,
        verified_at: new Date(),
        operating_hours: hours as never,
        ...(input.collectionDeadlineDays != null ? { collection_deadline_days: input.collectionDeadlineDays } : {}),
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'pickup_location.verified',
      entityType: 'pickup_location',
      entityId: location.id,
      metadata: { note: input.note, capacityPerDay: location.capacity_per_day },
    });
    return updated;
  });
}

export async function suspendPickupLocation(input: { locationId: number; actorId: number; actorRole: string; reason: string }) {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.suspend'), async (dbtx) => {
    const location = await dbtx.pickupLocation.findUnique({ where: { id: input.locationId } });
    if (!location) throw createError(404, 'PICKUP_LOCATION_NOT_FOUND', 'Pickup location not found');
    const updated = await dbtx.pickupLocation.update({
      where: { id: input.locationId },
      data: { status: 'SUSPENDED', verification_note: input.reason, verified_by: input.actorId, verified_at: new Date() },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'pickup_location.suspended',
      entityType: 'pickup_location',
      entityId: location.id,
      metadata: { reason: input.reason },
    });
    return updated;
  });
}

// ---- Shipment at a pickup point ----

/** Route a shipment to a verified pickup point. */
export async function assignShipmentToPickupPoint(input: {
  shipmentId: number;
  locationId: number;
  actorId: number;
  actorRole: string;
  /** Internal cost of the pickup leg, when known. */
  fee?: number | null;
}) {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.assign'), async (dbtx) => {
    const [shipment, location] = await Promise.all([
      dbtx.shipment.findUnique({ where: { id: input.shipmentId }, include: { order: true } }),
      dbtx.pickupLocation.findUnique({ where: { id: input.locationId } }),
    ]);
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    if (!location) throw createError(404, 'PICKUP_LOCATION_NOT_FOUND', 'Pickup location not found');
    if (location.status !== 'VERIFIED' || !location.is_active) {
      throw createError(409, 'PICKUP_LOCATION_NOT_OPERATIONAL', 'This pickup point is not verified and cannot be offered');
    }
    if (input.actorRole === 'VENDOR' && shipment.order.vendor_id !== input.actorId) {
      throw createError(403, 'FORBIDDEN', 'You cannot route another vendor’s shipment');
    }
    if (isDelivered(normalizeStatus(shipment.status))) {
      throw createError(409, 'SHIPMENT_ALREADY_DELIVERED', 'This shipment is already delivered');
    }
    const policy = await getDeliveryPolicy();
    const deadlineDays = location.collection_deadline_days ?? policy.pickup_collection_deadline_days;
    const updated = await dbtx.shipment.update({
      where: { id: input.shipmentId },
      data: {
        pickup_location_id: location.id,
        delivery_method: 'PICKUP_POINT',
        pickup_deadline_at: new Date(Date.now() + deadlineDays * 86_400_000),
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'shipment.pickup_point.assigned',
      entityType: 'shipment',
      entityId: shipment.id,
      metadata: { locationId: location.id, code: location.code, collectionDeadlineDays: deadlineDays },
    });
    return { shipmentId: updated.id, pickupLocationId: location.id, pickupDeadlineAt: updated.pickup_deadline_at };
  });
}

/** Parcel has physically arrived at the pickup point and is ready. */
export async function markReadyForPickup(input: { shipmentId: number; actorId: number; actorRole: string; note?: string | null }) {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.ready'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({ where: { id: input.shipmentId }, include: { pickup_location: true } });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    if (!shipment.pickup_location_id || !shipment.pickup_location) {
      throw createError(409, 'PICKUP_LOCATION_REQUIRED', 'Assign a verified pickup point before marking the parcel ready');
    }
    if (shipment.pickup_location.status !== 'VERIFIED') {
      throw createError(409, 'PICKUP_LOCATION_NOT_OPERATIONAL', 'The pickup point is not operational');
    }
    const policy = await getDeliveryPolicy();
    const deadlineDays = shipment.pickup_location.collection_deadline_days ?? policy.pickup_collection_deadline_days;
    const applied = await applyShipmentStatus(dbtx, {
      shipmentId: input.shipmentId,
      status: 'READY_FOR_PICKUP',
      source: 'PICKUP_STAFF',
      actorId: input.actorId,
      actorRole: input.actorRole,
      note: input.note ?? `Parcel available at ${shipment.pickup_location.name}`,
      description: `Ready for collection at ${shipment.pickup_location.name}`,
    });
    await dbtx.shipment.update({
      where: { id: input.shipmentId },
      data: {
        pickup_ready_at: new Date(),
        pickup_deadline_at: new Date(Date.now() + deadlineDays * 86_400_000),
      },
    });
    await notifyForAppliedEvent(applied as never, { eventKey: `pickup-ready:${input.shipmentId}` });
    return { shipmentId: input.shipmentId, status: applied.status, collectionDeadlineDays: deadlineDays };
  });
}

/**
 * Issue the collection code to the customer.
 * The plaintext code is returned ONCE to the caller for delivery to the
 * customer; only its hash is stored.
 */
export async function issueCollectionCode(shipmentId: number, actorId: number): Promise<{ code: string; expiresAt: Date }> {
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 14 * 86_400_000);
  await withTenantContext(deliveryPlatformContext('delivery.pickup.code'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({ where: { id: shipmentId }, include: { pickup_location: true } });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    if (!shipment.pickup_location_id) throw createError(409, 'PICKUP_LOCATION_REQUIRED', 'This shipment is not routed to a pickup point');
    const hash = crypto.createHash('sha256').update(`${shipmentId}:${code}`).digest('hex');
    await dbtx.proofOfDelivery.upsert({
      where: { shipment_id: shipmentId },
      update: { pickup_code_hash: hash, otp_expires_at: expiresAt },
      create: withTenantId({ shipment_id: shipmentId, method: 'PICKUP_CODE', pickup_code_hash: hash, otp_expires_at: expiresAt }),
    });
    await recordDeliveryAudit(dbtx, {
      actorId,
      action: 'shipment.pickup_code.issued',
      entityType: 'shipment',
      entityId: shipmentId,
      metadata: { expiresAt: expiresAt.toISOString() },
    });
  });
  return { code, expiresAt };
}

/** Pickup-point staff verify the collection code and hand over the parcel. */
export async function collectParcelWithCode(input: {
  shipmentId: number;
  code: string;
  actorId: number;
  actorRole: string;
  collectorName?: string | null;
  collectorIdType?: string | null;
  collectorIdLast4?: string | null;
}) {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.collect'), async (dbtx) => {
    const shipment = await dbtx.shipment.findUnique({
      where: { id: input.shipmentId },
      include: { proof_of_delivery: true, pickup_location: true },
    });
    if (!shipment) throw createError(404, 'SHIPMENT_NOT_FOUND', 'Shipment not found');
    const status = normalizeStatus(shipment.status);
    if (status !== 'READY_FOR_PICKUP') {
      throw createError(409, 'SHIPMENT_NOT_READY_FOR_PICKUP', 'This parcel is not awaiting collection');
    }
    const stored = shipment.proof_of_delivery?.pickup_code_hash;
    if (!stored) throw createError(409, 'PICKUP_CODE_NOT_ISSUED', 'No collection code has been issued for this parcel');
    if (shipment.proof_of_delivery?.otp_expires_at && shipment.proof_of_delivery.otp_expires_at.getTime() < Date.now()) {
      throw createError(400, 'PICKUP_CODE_EXPIRED', 'The collection code has expired');
    }
    const hash = crypto.createHash('sha256').update(`${input.shipmentId}:${String(input.code).trim()}`).digest('hex');
    if (hash !== stored) {
      await recordDeliveryAudit(dbtx, {
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: 'shipment.pickup_code.rejected',
        entityType: 'shipment',
        entityId: input.shipmentId,
        metadata: { locationId: shipment.pickup_location_id },
      });
      throw createError(400, 'PICKUP_CODE_INVALID', 'The collection code is not valid for this parcel');
    }
    const applied = await applyShipmentStatus(dbtx, {
      shipmentId: input.shipmentId,
      status: 'COLLECTED',
      source: 'PICKUP_STAFF',
      actorId: input.actorId,
      actorRole: input.actorRole,
      note: 'Collected at pickup point with collection code',
      confirmation: {
        method: 'PICKUP_CODE',
        verifiedBy: input.actorId,
        recipientName: input.collectorName ?? null,
        evidence: {
          pickupLocationId: shipment.pickup_location_id,
          collectorName: input.collectorName ?? null,
          // Only the type and last 4 of an ID are stored — never the full ID.
          collectorIdType: input.collectorIdType ?? null,
          collectorIdLast4: input.collectorIdLast4 ?? null,
        },
      },
    });
    return { shipmentId: input.shipmentId, status: applied.status, changed: applied.changed };
  });
}

/**
 * Return uncollected parcels to the sender once the collection deadline has
 * passed. Runs on an interval job; each parcel is audited.
 */
export async function sweepUncollectedParcels(now: Date = new Date()): Promise<{ returned: number }> {
  return withTenantContext(deliveryPlatformContext('delivery.pickup.sweep'), async (dbtx) => {
    const stale = await dbtx.shipment.findMany({
      where: { status: 'READY_FOR_PICKUP', pickup_deadline_at: { lt: now } },
      select: { id: true, pickup_location_id: true },
      take: 200,
    });
    let returned = 0;
    for (const shipment of stale) {
      try {
        await applyShipmentStatus(dbtx, {
          shipmentId: shipment.id,
          status: 'RETURNING_TO_SENDER',
          source: 'SYSTEM',
          note: 'Collection deadline passed — parcel returning to vendor',
        });
        returned += 1;
      } catch {
        /* transition refused (state changed concurrently) — next sweep handles it */
      }
    }
    return { returned };
  });
}

/** Customer's own pickup parcels (for the account area). */
export async function listMyPickupParcels(customerId: number) {
  const tenantId = await resolveDeliveryUserTenant(customerId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    const orders = await dbtx.order.findMany({ where: { customer_id: customerId }, select: { id: true } });
    if (orders.length === 0) return [];
    return dbtx.shipment.findMany({
      where: { order_id: { in: orders.map((o) => o.id) }, pickup_location_id: { not: null } },
      include: {
        pickup_location: { select: { code: true, name: true, address: true, city: true, state: true, phone: true, operating_hours: true } },
        order: { select: { order_number: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
}
