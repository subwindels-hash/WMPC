import { PrismaClient, ShipmentStatus } from '@prisma/client';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient();

// ---- Step 21 — Logistics & delivery ----
// Shipment per order with tracking number, route waypoints (route
// optimization input), proof-of-delivery image/signature, status history,
// and a delivery wallet (double-entry ledger category DELIVERY_EARNING)
// credited when a job is completed.

const VALID_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  PENDING: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  DELIVERED: [],
  FAILED: ['ASSIGNED', 'CANCELLED'],
  CANCELLED: [],
};

function trackingNumber(): string {
  return `WMPC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// ---- Create shipment (auto on order creation; also manual) ----

export async function createShipment(input: {
  orderId: number;
  pickupAddress?: string;
  route?: unknown;
  notes?: string;
}) {
  const order = await prisma.order.findUnique({ where: { id: input.orderId } });
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');

  const existing = await prisma.shipment.findUnique({ where: { order_id: input.orderId } });
  if (existing) throw createError(409, 'SHIPMENT_EXISTS', 'A shipment already exists for this order');

  return prisma.shipment.create({
    data: {
      order_id: input.orderId,
      tracking_number: trackingNumber(),
      pickup_address: input.pickupAddress,
      delivery_address: order.shipping_address ?? undefined,
      route: input.route ?? undefined,
      notes: input.notes,
      status: 'PENDING',
      status_history: {
        create: { status: 'PENDING', changed_by: order.vendor_id, note: 'Shipment created' },
      },
    },
  });
}

// ---- Transition ----

export async function updateShipmentStatus(
  shipmentId: number,
  actorId: number,
  status: ShipmentStatus,
  note?: string
) {
  const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId }, include: { order: true } });
  if (!shipment) throw createError(404, 'NOT_FOUND', 'Shipment not found');

  // Actor checks: vendor (own order) or the assigned delivery user or admin
  const isAdmin = await prisma.user.findFirst({
    where: { id: actorId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } },
  });
  const isVendor = shipment.order.vendor_id === actorId;
  const isDriver = shipment.delivery_user_id === actorId;
  if (!isAdmin && !isVendor && !isDriver) {
    throw createError(403, 'FORBIDDEN', 'You are not allowed to update this shipment');
  }

  if (shipment.status === 'DELIVERED' || shipment.status === 'CANCELLED') {
    throw createError(400, 'INVALID_TRANSITION', `Shipment is already ${shipment.status}`);
  }
  if (!VALID_TRANSITIONS[shipment.status].includes(status)) {
    throw createError(400, 'INVALID_TRANSITION', `Cannot move shipment from ${shipment.status} to ${status}`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Deep Batch 2 — conditional from-state claim: two concurrent transitions
    // from the same observed state cannot both succeed, so the DELIVERED
    // effects (order flip, delivery-wallet credit) can never occur twice.
    const claim = await tx.shipment.updateMany({
      where: { id: shipmentId, status: shipment.status },
      data: {
        status,
        ...(status === 'DELIVERED' ? { delivered_at: new Date(), delivered_by: actorId } : {}),
      },
    });
    if (claim.count === 0) {
      throw createError(409, 'SHIPMENT_STATE_CHANGED', 'Shipment state changed concurrently — retry to see the current state');
    }
    const result = await tx.shipment.findUniqueOrThrow({ where: { id: shipmentId } });
    await tx.shipmentStatusHistory.create({
      data: { shipment_id: shipmentId, status, changed_by: actorId, note },
    });

    // On delivery: mark order DELIVERED and credit the delivery wallet
    if (status === 'DELIVERED') {
      await tx.order.update({
        where: { id: shipment.order_id },
        data: { status: 'DELIVERED', delivered_at: new Date() },
      });
      await tx.orderStatusHistory.create({
        data: { order_id: shipment.order_id, status: 'DELIVERED', changed_by: actorId, note: 'Delivered via shipment' },
      });

      if (shipment.delivery_user_id) {
        await creditDeliveryEarning(tx, shipment.delivery_user_id, shipment.order_id, Number(shipment.order.shipping_fee));
        await notify(shipment.delivery_user_id, {
          type: 'DELIVERY',
          title: 'Delivery completed 💰',
          body: `Shipment ${shipment.tracking_number} delivered — ₦${shipment.order.shipping_fee} credited to your delivery wallet.`,
        });
      }

      await notify(shipment.order.customer_id, {
        type: 'ORDER',
        title: 'Order delivered 📦',
        body: `Your order #${shipment.order.order_number} has been delivered.`,
        data: { orderId: shipment.order_id },
      });
    }
    return result;
  });

  return updated;
}

async function creditDeliveryEarning(tx: any, driverId: number, orderId: number, amount: number) {
  // Deep Batch 2 — tx-client wallet + post-state chain (no stale reads).
  const wallet = await tx.wallet.upsert({
    where: { user_id: driverId },
    update: {},
    create: { user_id: driverId },
  });
  const updated = await tx.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: amount } } });
  await tx.walletLedger.create({
    data: {
      wallet_id: wallet.id,
      type: 'CREDIT',
      category: 'DELIVERY_EARNING',
      amount,
      balance_before: Math.round((Number(updated.balance) - amount) * 100) / 100,
      balance_after: Number(updated.balance),
      reference: `DEL-${orderId}`,
      description: `Delivery earning for order #${orderId}`,
      related_entity: 'shipment',
      related_entity_id: orderId,
      status: 'COMPLETED',
    },
  });
}

// ---- Assign driver ----

export async function assignDriver(shipmentId: number, actorId: number, driverUserId: number) {
  const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId }, include: { order: true } });
  if (!shipment) throw createError(404, 'NOT_FOUND', 'Shipment not found');

  const isVendor = shipment.order.vendor_id === actorId;
  const isAdmin = await prisma.user.findFirst({ where: { id: actorId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } });
  if (!isVendor && !isAdmin) throw createError(403, 'FORBIDDEN', 'Only the vendor or an admin can assign a driver');

  const driver = await prisma.user.findFirst({ where: { id: driverUserId, role: { name: 'DELIVERY' } } });
  if (!driver) throw createError(400, 'NOT_DELIVERY_USER', 'User is not a delivery staff member');

  const updated = await prisma.shipment.update({
    where: { id: shipmentId },
    data: { delivery_user_id: driverUserId, status: 'ASSIGNED' },
  });
  await prisma.shipmentStatusHistory.create({
    data: { shipment_id: shipmentId, status: 'ASSIGNED', changed_by: actorId, note: `Assigned to delivery user #${driverUserId}` },
  });
  await notify(driverUserId, {
    type: 'DELIVERY',
    title: 'New delivery job 📦',
    body: `Shipment ${shipment.tracking_number} for order #${shipment.order.order_number} has been assigned to you.`,
    data: { shipmentId },
  });
  return updated;
}

// ---- Proof of delivery (image / signature) ----

export async function uploadProofOfDelivery(shipmentId: number, actorId: number, input: { imageUrl?: string; signatureUrl?: string }) {
  const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId }, include: { order: true } });
  if (!shipment) throw createError(404, 'NOT_FOUND', 'Shipment not found');

  const isAdmin = await prisma.user.findFirst({ where: { id: actorId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } });
  const isDriver = shipment.delivery_user_id === actorId;
  if (!isAdmin && !isDriver) {
    throw createError(403, 'FORBIDDEN', 'Only the assigned driver or an admin can upload proof of delivery');
  }

  return prisma.shipment.update({
    where: { id: shipmentId },
    data: {
      ...(input.imageUrl ? { proof_image_url: input.imageUrl } : {}),
      ...(input.signatureUrl ? { proof_signature_url: input.signatureUrl } : {}),
    },
  });
}

// ---- Route optimization (simple nearest-neighbour per vendor's pending jobs) ----

export function optimizeRoute(waypoints: Array<{ lat: number; lng: number; label?: string }>): Array<{ lat: number; lng: number; label?: string }> {
  // Nearest-neighbour tour starting from the first waypoint (vendor pickup)
  if (waypoints.length <= 2) return waypoints;
  const result = [waypoints[0]];
  const remaining = waypoints.slice(1);

  const dist = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
    Math.hypot(a.lat - b.lat, a.lng - b.lng);

  while (remaining.length) {
    const last = result[result.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((w, i) => {
      const d = dist(last, w);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    result.push(remaining.splice(bestIdx, 1)[0]);
  }
  return result;
}

// ---- Queries ----

export async function getShipment(shipmentId: number) {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: { order: { include: { items: true } }, status_history: { orderBy: { created_at: 'asc' } }, delivery_user: { select: { id: true, first_name: true, last_name: true, phone: true } } },
  });
  if (!shipment) throw createError(404, 'NOT_FOUND', 'Shipment not found');
  return shipment;
}

export async function getShipmentByOrder(orderId: number, userId: number) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (order.customer_id !== userId && order.vendor_id !== userId) {
    const isAdmin = await prisma.user.findFirst({ where: { id: userId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } });
    if (!isAdmin) throw createError(403, 'FORBIDDEN', 'You cannot view this shipment');
  }
  return prisma.shipment.findUnique({ where: { order_id: orderId } });
}

export async function trackByNumber(trackingNumber: string) {
  const shipment = await prisma.shipment.findUnique({
    where: { tracking_number: trackingNumber },
    include: { status_history: { orderBy: { created_at: 'asc' } } },
  });
  if (!shipment) throw createError(404, 'NOT_FOUND', 'Invalid tracking number');
  return shipment;
}

export async function deliveryJobs(driverId: number, query: { page?: number; limit?: number; status?: ShipmentStatus }) {
  const { page, limit, skip } = getPagination(query);
  const where = { delivery_user_id: driverId, ...(query.status ? { status: query.status } : {}) };
  const [items, total] = await Promise.all([
    prisma.shipment.findMany({
      where,
      include: { order: { include: { items: true, customer: { select: { id: true, first_name: true, last_name: true, phone: true } } } }, status_history: true },
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
    }),
    prisma.shipment.count({ where }),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}

export async function vendorShipments(vendorId: number, query: { page?: number; limit?: number }) {
  const { page, limit, skip } = getPagination(query);
  const orders = await prisma.order.findMany({ where: { vendor_id: vendorId }, select: { id: true } });
  const orderIds = orders.map((o) => o.id);
  const where = orderIds.length ? { order_id: { in: orderIds } } : { order_id: -1 };
  const [items, total] = await Promise.all([
    prisma.shipment.findMany({ where, include: { order: true, status_history: true }, orderBy: { created_at: 'desc' }, skip, take: limit }),
    prisma.shipment.count({ where }),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}

// ---- Shipping-zone validation (Step 21 hook; Session 10 plugs in the
// full Location Control Module with hierarchical country/state/city rules) ----
// Vendors may declare a max delivery radius (km). Returns allowed/denied so
// checkout can reject out-of-zone addresses. When coordinates are absent we
// optimistically allow and let the driver confirm at pickup.

export async function validateShippingZone(vendorId: number, address: { lat?: number; lng?: number; country?: string; state?: string; city?: string }) {
  void vendorId;
  void address;
  // Zone rules live on the vendor profile / location tables (Session 10).
  // Default: allow. This function is the single seam checkout calls so the
  // Session 10 implementation is additive, not a rewrite.
  return { allowed: true, reason: 'within_zone', note: 'full zone engine lands with the Location Control Module (Session 10)' };
}
