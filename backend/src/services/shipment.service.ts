import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { PrismaClient, ShipmentStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';

// ------------------------------------------------------------------
// Module 19 (2026-08-12) — Shipment/logistics read posture.
// Public tracking (tracking number is the credential) and shipment-by-id
// reads are CROSS-TENANT: any tenant's shipment must resolve from a
// public page — post-FORCE an unscoped base read returns zero rows.
// Authenticated user-owned reads (order shipment, driver jobs, vendor
// shipments) resolve the caller's OWN tenant (record-derived via
// authIdentityContext, module-12 doctrine). Shipping-zone validation
// reads product/vendor location rules across the whole mall (checkout
// seam) — platform context. Geo reference tables are platform-global.
// ------------------------------------------------------------------
export function shipmentPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'shipment.public',
    requestId: undefined,
  };
}

export function shipmentUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'shipment.user',
    requestId: undefined,
  };
}

export async function resolveShipmentUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

import { getPagination, paginationMeta } from '../utils/pagination.js';
import { isShippingAllowed, resolveShippingRate, type ShippingRule, type VendorShippingDefault } from './locationEngine.js';
import { appendWalletInvalidation } from './wallet.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Step 21 — Logistics & delivery ----
// Shipment per order with tracking number, route waypoints (route
// optimization input), proof-of-delivery image/signature, status history,
// and a delivery wallet (double-entry ledger category DELIVERY_EARNING)
// credited when a job is completed.

// Delivery Service (2026-10-29): the normalized fulfilment statuses were added
// to ShipmentStatus. The canonical transition graph (including the richer
// fulfilment path and provider-driven exception states) lives in
// `delivery/status.ts`; this map remains the legacy driver-facing subset so
// existing DELIVERY-role flows keep working unchanged.
const VALID_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  PENDING: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  DELIVERED: [],
  FAILED: ['ASSIGNED', 'CANCELLED'],
  CANCELLED: [],
  AWAITING_VENDOR_ACCEPTANCE: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY_FOR_DISPATCH', 'CANCELLED'],
  READY_FOR_DISPATCH: ['AWAITING_COURIER_PICKUP', 'PICKED_UP', 'CANCELLED'],
  AWAITING_COURIER_PICKUP: ['PICKED_UP', 'CANCELLED'],
  AT_SORTING_FACILITY: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERY_EXCEPTION'],
  READY_FOR_PICKUP: ['COLLECTED', 'RETURNING_TO_SENDER'],
  COLLECTED: [],
  DELIVERY_ATTEMPT_FAILED: ['OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'RETURNING_TO_SENDER', 'DELIVERY_EXCEPTION'],
  DELIVERY_EXCEPTION: ['OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'RETURNING_TO_SENDER', 'DELIVERY_ATTEMPT_FAILED', 'CANCELLED'],
  RETURNING_TO_SENDER: ['RETURNED_TO_VENDOR'],
  RETURNED_TO_VENDOR: [],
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
  /** Delivery Service: create a second shipment for a split dispatch. */
  allowAdditional?: boolean;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('shipment.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.order.findUnique({ where: { id: input.orderId } });
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');

  // Delivery Service (2026-10-29): an order may legitimately have several
  // shipments (one per fulfilment group / split dispatch). The duplicate guard
  // is now the per-group shipment, not "any shipment for this order".
  const existing = await prisma.shipment.findFirst({ where: { order_id: input.orderId } });
  if (existing && !input.allowAdditional) {
    throw createError(409, 'SHIPMENT_EXISTS', 'A shipment already exists for this order — use the fulfilment group to add another');
  }

  return prisma.shipment.create({
    data: withTenantId({
      order_id: input.orderId,
      tracking_number: trackingNumber(),
      pickup_address: input.pickupAddress,
      delivery_address: order.shipping_address ?? undefined,
      route: input.route ?? undefined,
      notes: input.notes,
      status: 'PENDING',
      status_history: {
        create: withTenantId({ status: 'PENDING' as never, changed_by: order.vendor_id, note: 'Shipment created' }),
      },
    }),
  });
  });}

// ---- Transition ----

export async function updateShipmentStatus(
  shipmentId: number,
  actorId: number,
  status: ShipmentStatus,
  note?: string
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('shipment.service'), async (dbtx) => {
  const prisma = dbtx;

  const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId }, include: { order: true } });
  if (!shipment) throw createError(404, 'NOT_FOUND', 'Shipment not found');

  // Actor checks: vendor (own order) or the assigned delivery user or admin
  // Module 12 doctrine — identity resolution is a PLATFORM read: under a
  // service context there is no tenant GUC, so RLS hides the caller's own
  // user row and a valid user is rejected as though unauthorised.
  const isAdmin = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: actorId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } }),
  );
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

  const updated = await (async (tx) => {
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
      data: withTenantId({ shipment_id: shipmentId, status: status as never, changed_by: actorId, note }),
    });

    // On delivery: mark order DELIVERED and credit the delivery wallet
    if (status === 'DELIVERED') {
      await tx.order.update({
        where: { id: shipment.order_id },
        data: { status: 'DELIVERED', delivered_at: new Date() },
      });
      await tx.orderStatusHistory.create({
        data: withTenantId({ order_id: shipment.order_id, status: 'DELIVERED', changed_by: actorId, note: 'Delivered via shipment' }),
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
  })(dbtx);

  return updated;
  });}

async function creditDeliveryEarning(tx: any, driverId: number, orderId: number, amount: number) {
  // Deep Batch 2 — tx-client wallet + post-state chain (no stale reads).
  const wallet = await tx.wallet.upsert({
    where: { user_id: driverId },
    update: {},
    create: withTenantId({ user_id: driverId }),
  });
  const updated = await tx.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: amount } } });
  await tx.walletLedger.create({
    data: withTenantId({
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
    }),
  });
  await appendWalletInvalidation(tx, wallet.id);
}

// ---- Assign driver ----

export async function assignDriver(shipmentId: number, actorId: number, driverUserId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('shipment.service'), async (dbtx) => {
  const prisma = dbtx;

  const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId }, include: { order: true } });
  if (!shipment) throw createError(404, 'NOT_FOUND', 'Shipment not found');

  const isVendor = shipment.order.vendor_id === actorId;
  // Module 12 doctrine — identity resolution is a PLATFORM read: under a
  // service context there is no tenant GUC, so RLS hides the caller's own
  // user row and a valid user is rejected as though unauthorised.
  const isAdmin = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: actorId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } }),
  );
  if (!isVendor && !isAdmin) throw createError(403, 'FORBIDDEN', 'Only the vendor or an admin can assign a driver');

  // Module 12 doctrine — identity resolution is a PLATFORM read: under a
  // service context there is no tenant GUC, so RLS hides the caller's own
  // user row and a valid user is rejected as though unauthorised.
  const driver = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: driverUserId, role: { name: 'DELIVERY' } } }),
  );
  if (!driver) throw createError(400, 'NOT_DELIVERY_USER', 'User is not a delivery staff member');

  const updated = await prisma.shipment.update({
    where: { id: shipmentId },
    data: { delivery_user_id: driverUserId, status: 'ASSIGNED' },
  });
  await prisma.shipmentStatusHistory.create({
    data: withTenantId({ shipment_id: shipmentId, status: 'ASSIGNED', changed_by: actorId, note: `Assigned to delivery user #${driverUserId}` }),
  });
  await notify(driverUserId, {
    type: 'DELIVERY',
    title: 'New delivery job 📦',
    body: `Shipment ${shipment.tracking_number} for order #${shipment.order.order_number} has been assigned to you.`,
    data: { shipmentId },
  });
  return updated;
  });}

// ---- Proof of delivery (image / signature) ----

export async function uploadProofOfDelivery(shipmentId: number, actorId: number, input: { imageUrl?: string; signatureUrl?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('shipment.service'), async (dbtx) => {
  const prisma = dbtx;

  const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId }, include: { order: true } });
  if (!shipment) throw createError(404, 'NOT_FOUND', 'Shipment not found');

  // Module 12 doctrine — identity resolution is a PLATFORM read: under a
  // service context there is no tenant GUC, so RLS hides the caller's own
  // user row and a valid user is rejected as though unauthorised.
  const isAdmin = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: actorId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } }),
  );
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
  });}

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
  // Module 19 — public shipment-by-id read spans tenants (platform scope).
  return withTenantContext(shipmentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { order: { include: { items: true } }, status_history: { orderBy: { created_at: 'asc' } }, delivery_user: { select: { id: true, first_name: true, last_name: true, phone: true } } },
    });
    if (!shipment) throw createError(404, 'NOT_FOUND', 'Shipment not found');
    return shipment;
  });
}

export async function getShipmentByOrder(orderId: number, userId: number) {
  // Module 19 — the order + its shipment resolve under the ORDER's OWN
  // tenant (record-derived); ownership checks stay enforced inside.
  return withTenantContext(shipmentPlatformContext(), async (dbtx) => {
    const order = await dbtx.order.findUnique({ where: { id: orderId } });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const orderTenant = order.tenant_id ?? null;
    if (order.customer_id !== userId && order.vendor_id !== userId) {
      const isAdmin = await withTenantContext(authIdentityContext(), async (itx) =>
        itx.user.findFirst({ where: { id: userId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } }),
      );
      if (!isAdmin) throw createError(403, 'FORBIDDEN', 'You cannot view this shipment');
    }
    return withTenantContext(shipmentUserContext(orderTenant), async (stx) => {
      const prisma = stx;
      // Delivery Service (2026-10-29): the legacy single-shipment accessor
      // returns the order's FIRST shipment. Callers that need every shipment
      // use `listOrderShipments()` / GET /delivery/orders/:id/shipments.
      const shipments = await prisma.shipment.findMany({
        where: { order_id: orderId },
        orderBy: { id: 'asc' },
        include: { status_history: { orderBy: { created_at: 'asc' } }, tracking_events: { orderBy: { occurred_at: 'asc' } } },
      });
      return shipments[0] ?? null;
    });
  });
}

export async function trackByNumber(trackingNumber: string) {
  // Module 19 — public tracking (tracking number is the credential) spans
  // tenants (platform scope).
  return withTenantContext(shipmentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const shipment = await prisma.shipment.findUnique({
      where: { tracking_number: trackingNumber },
      include: { status_history: { orderBy: { created_at: 'asc' } } },
    });
    if (!shipment) throw createError(404, 'NOT_FOUND', 'Invalid tracking number');
    return shipment;
  });
}

export async function deliveryJobs(driverId: number, query: { page?: number; limit?: number; status?: ShipmentStatus }) {
  // Module 19 — the driver's OWN jobs under the driver's OWN tenant
  // (record-derived).
  return withTenantContext(shipmentUserContext(await resolveShipmentUserTenant(driverId)), async (dbtx) => {
    const prisma = dbtx;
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
  });
}

export async function vendorShipments(vendorId: number, query: { page?: number; limit?: number }) {
  // Module 19 — the vendor's OWN shipments under the vendor's OWN tenant
  // (record-derived).
  return withTenantContext(shipmentUserContext(await resolveShipmentUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const orders = await prisma.order.findMany({ where: { vendor_id: vendorId }, select: { id: true } });
    const orderIds = orders.map((o) => o.id);
    const where = orderIds.length ? { order_id: { in: orderIds } } : { order_id: -1 };
    const [items, total] = await Promise.all([
      prisma.shipment.findMany({ where, include: { order: true, status_history: true }, orderBy: { created_at: 'desc' }, skip, take: limit }),
      prisma.shipment.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

// ---- Shipping-zone validation (Step 21 hook; Session 10 plugs in the
// full Location Control Module with hierarchical country/state/city rules) ----
// Vendors may declare a max delivery radius (km). Returns allowed/denied so
// checkout can reject out-of-zone addresses. When coordinates are absent we
// optimistically allow and let the driver confirm at pickup.

export async function validateShippingZone(
  vendorId: number,
  address: { lat?: number; lng?: number; country?: string; state?: string; city?: string },
  productIds: number[] = []
) {
  // Deep Batch 2 (Session 10): the real shipping-zone engine. Previously this
  // seam returned { allowed: true } unconditionally with a "Session 10" TODO —
  // checkout never validated product shipping locations. Now it resolves the
  // address against the location DB and applies the product/vendor shipping
  // rules via the pure `isShippingAllowed` matrix. Unknown locations remain
  // permissive (a guard that cannot compute is a documented unknown).
  const location = await resolveAddressLocation(address);
  if (!location) {
    return { allowed: true, reason: 'unknown_location', note: 'No resolvable country on the shipping address — zone validation skipped (permissive unknown)' };
  }

  // Module 19 — shipping-zone rules are product/vendor-owned rows read
  // from the checkout seam across the whole mall (platform scope).
  const [shippingRows, vendorDefault] = await withTenantContext(shipmentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return Promise.all([
      productIds.length > 0 ? prisma.productShippingLocation.findMany({ where: { product_id: { in: productIds } } }) : Promise.resolve([]),
      prisma.vendorDefaultLocation.findUnique({ where: { vendor_id: vendorId } }),
    ]);
  });

  const rulesByProduct = new Map<number, ShippingRule[]>();
  for (const r of shippingRows) {
    const arr = rulesByProduct.get(r.product_id) ?? [];
    arr.push({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, ruleType: r.rule_type, isWorldwide: r.is_worldwide });
    rulesByProduct.set(r.product_id, arr);
  }

  const def = vendorDefault ? toVendorShippingDefault(vendorDefault) : null;
  const hasAnyRules = shippingRows.length > 0 || (def && !def.shippingWorldwide && (def.shippingCountries.length > 0 || def.shippingStates.length > 0 || def.shippingCities.length > 0));
  if (!hasAnyRules) {
    return { allowed: true, reason: 'worldwide', note: 'No shipping restrictions configured for this vendor' };
  }

  // Every product in the order must be shippable (its own rules first, else
  // the vendor default). One restricted product blocks the checkout.
  const productSet = Array.from(new Set(productIds.length > 0 ? productIds : [0]));
  for (const productId of productSet) {
    const rules = rulesByProduct.get(productId) ?? [];
    if (!isShippingAllowed(rules, def, location)) {
      const where = [address.city, address.state, address.country].filter(Boolean).join(', ');
      return { allowed: false, reason: 'shipping_restricted', note: `Product #${productId} does not ship to ${where || 'the delivery address'}` };
    }
  }

  return { allowed: true, reason: 'within_zone', note: 'Address is within the vendor shipping zone' };
}

/**
 * Resolve an address (country/state/city strings) to location IDs via the
 * Session 10 hierarchy. Country by ISO2 or name; state/city by name within the
 * parent. Returns null when the country cannot be resolved (permissive unknown).
 */
async function resolveAddressLocation(address: { country?: string; state?: string; city?: string }): Promise<{ countryId: number; stateId: number | null; cityId: number | null } | null> {
  const countryTerm = (address.country ?? '').trim();
  if (!countryTerm) return null;
  const country = await prisma.country.findFirst({
    where: {
      OR: [
        { iso2: countryTerm.toUpperCase() },
        { name: { contains: countryTerm, mode: 'insensitive' } },
      ],
    },
  });
  if (!country) return null;

  let stateId: number | null = null;
  let cityId: number | null = null;
  const stateTerm = (address.state ?? '').trim();
  if (stateTerm) {
    const state = await prisma.state.findFirst({ where: { country_id: country.id, name: { contains: stateTerm, mode: 'insensitive' } } });
    if (state) {
      stateId = state.id;
      const cityTerm = (address.city ?? '').trim();
      if (cityTerm) {
        const city = await prisma.city.findFirst({ where: { state_id: state.id, name: { contains: cityTerm, mode: 'insensitive' } } });
        if (city) cityId = city.id;
      }
    }
  }
  return { countryId: country.id, stateId, cityId };
}

/**
 * Resolve the shipping fee for an order (vendor group) at a delivery address.
 * Deep Batch 2 (Session 10): previously `shippingFee = 0` with a Session-10
 * TODO — the ShippingZoneRate table was dead. Picks the most specific
 * applicable rate per product (pure `resolveShippingRate`) and charges the
 * highest applicable base rate (the most restrictive product sets the order
 * fee). Falls back to 0 when no rate applies or the address is unresolvable —
 * vendors without zone config keep their previous 0-fee behavior.
 */
export async function resolveOrderShippingFee(vendorId: number, address: { country?: string; state?: string; city?: string }, productIds: number[] = []): Promise<number> {
  const location = await resolveAddressLocation(address);
  if (!location || productIds.length === 0) return 0;
  const rates = await withTenantContext(shipmentPlatformContext(), (tx) =>
    tx.shippingZoneRate.findMany({ where: { product_id: { in: productIds } } }),
  );
  if (rates.length === 0) return 0;
  let max = 0;
  for (const productId of productIds) {
    const productRates = rates.filter((r) => r.product_id === productId).map((r) => ({
      countryId: r.country_id,
      stateId: r.state_id,
      baseRate: Number(r.base_rate),
      deliveryDaysMin: r.delivery_days_min,
      deliveryDaysMax: r.delivery_days_max,
    }));
    const best = resolveShippingRate(productRates, location);
    if (best && best.baseRate > max) max = best.baseRate;
  }
  return Math.round(max * 100) / 100;
}

function toVendorShippingDefault(d: { shipping_worldwide: boolean; shipping_countries: number[]; shipping_states: number[]; shipping_cities: number[]; shipping_rule_type: 'INCLUDE' | 'EXCLUDE' }): VendorShippingDefault {
  return {
    shippingWorldwide: d.shipping_worldwide,
    shippingCountries: d.shipping_countries as number[],
    shippingStates: d.shipping_states as number[],
    shippingCities: d.shipping_cities as number[],
    shippingRuleType: d.shipping_rule_type,
  };
}
