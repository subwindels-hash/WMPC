// ============================================================
// WMPC Delivery Service — tracking
//
// Public tracking by tracking number (the number is the credential, as
// everywhere else on the platform), and the customer's own order tracking.
//
// What the customer sees:
//   * the normalized status timeline built from RECORDED events;
//   * the estimate that was actually quoted (labelled as an estimate), and
//     "not available yet" when no estimate exists;
//   * pickup-point details only for a verified, operational location.
//
// What the customer never sees:
//   * invented GPS positions — a map is returned only when a provider
//     supplied REAL coordinates on a REAL event within a freshness window;
//   * another customer's address or phone number (PII is redacted);
//   * internal notes or operator audit data.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext } from './context.js';
import {
  buildTimeline,
  etaLabel,
  normalizeStatus,
  STATUS_LABELS,
  HAPPY_PATH,
  PICKUP_PATH,
  isDelivered,
  type TimelineStep,
} from './status.js';

const prisma = new PrismaClient(prismaClientOptions());

/** A provider coordinate is only "live" for this long. */
export const LOCATION_FRESHNESS_MINUTES = 30;

export interface TrackingMapLocation {
  latitude: number;
  longitude: number;
  label: string | null;
  recordedAt: string;
  source: 'COURIER_EVENT';
}

export interface PublicTrackingView {
  trackingNumber: string;
  status: string;
  statusLabel: string;
  delivered: boolean;
  method: string | null;
  serviceLevel: string | null;
  provider: string | null;
  orderNumber: string | null;
  createdAt: string;
  timeline: TimelineStep[];
  eta: { text: string | null; isEstimate: boolean; from: string | null; to: string | null };
  map: TrackingMapLocation | null;
  pickup: {
    code: string;
    name: string;
    address: string;
    city: string;
    state: string;
    phone: string | null;
    operatingHours: unknown;
    collectionDeadlineAt: string | null;
    instructions: string;
  } | null;
  proofOfDelivery: { method: string; recipientName: string | null; verifiedAt: string | null } | null;
  support: { message: string; contactPath: string };
}

function redactAddress(address: unknown): Record<string, unknown> | null {
  if (!address || typeof address !== 'object') return null;
  const src = address as Record<string, unknown>;
  return {
    city: src.city ?? null,
    state: src.state ?? null,
    country: src.country ?? null,
    // The recipient's street line and phone are deliberately omitted from the
    // PUBLIC tracking response; they are returned only to the owner.
    line1: null,
    line2: null,
    landmark: null,
    phone: null,
    recipientName: null,
  };
}

function currentMapLocation(
  events: Array<{ latitude: unknown; longitude: unknown; location: string | null; occurred_at: Date }>,
): TrackingMapLocation | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    const lat = event.latitude == null ? null : Number(event.latitude);
    const lng = event.longitude == null ? null : Number(event.longitude);
    if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) continue;
    const ageMinutes = (Date.now() - event.occurred_at.getTime()) / 60_000;
    if (ageMinutes > LOCATION_FRESHNESS_MINUTES) continue;
    return {
      latitude: lat,
      longitude: lng,
      label: event.location,
      recordedAt: event.occurred_at.toISOString(),
      source: 'COURIER_EVENT',
    };
  }
  return null;
}

/**
 * Public tracking view. Owned by nobody: the tracking number is the credential
 * and only non-sensitive fields are exposed.
 */
export async function trackByTrackingNumber(trackingNumber: string): Promise<PublicTrackingView> {
  const shipment = await withTenantContext(deliveryPlatformContext('delivery.track.public'), (dbtx) =>
    dbtx.shipment.findUnique({
      where: { tracking_number: String(trackingNumber).trim() },
      include: {
        tracking_events: { orderBy: { occurred_at: 'asc' }, where: { customer_visible: true } },
        proof_of_delivery: { select: { method: true, recipient_name: true, verified_at: true } },
        pickup_location: true,
        provider: { select: { name: true, code: true } },
        order: { select: { order_number: true } },
        items: { select: { product_name: true, quantity: true } },
      },
    }),
  );
  if (!shipment) throw createError(404, 'TRACKING_NOT_FOUND', 'No shipment matches that tracking number');

  const status = normalizeStatus(shipment.status);
  const path = shipment.delivery_method === 'PICKUP_POINT' ? PICKUP_PATH : HAPPY_PATH;
  const timeline = buildTimeline(
    shipment.tracking_events.map((event) => ({
      status: event.status,
      description: event.description,
      location: event.location,
      occurredAt: event.occurred_at,
    })),
    { path, current: status },
  );

  const pickup =
    shipment.pickup_location && shipment.pickup_location.status === 'VERIFIED' && shipment.pickup_location.is_active
      ? {
          code: shipment.pickup_location.code,
          name: shipment.pickup_location.name,
          address: shipment.pickup_location.address,
          city: shipment.pickup_location.city,
          state: shipment.pickup_location.state,
          phone: shipment.pickup_location.phone,
          operatingHours: shipment.pickup_location.operating_hours,
          collectionDeadlineAt: shipment.pickup_deadline_at?.toISOString() ?? null,
          instructions:
            'Bring the collection code from your account and a valid photo ID. Parcels not collected before the deadline are returned to the vendor.',
        }
      : null;

  return {
    trackingNumber: shipment.tracking_number,
    status,
    statusLabel: STATUS_LABELS[status] ?? status,
    delivered: isDelivered(status),
    method: shipment.delivery_method ?? null,
    serviceLevel: shipment.service_level ?? null,
    provider: shipment.provider?.name ?? null,
    orderNumber: shipment.order?.order_number ?? null,
    createdAt: shipment.created_at.toISOString(),
    timeline,
    eta: {
      text: etaLabel({
        etaFrom: shipment.estimated_delivery_from,
        etaTo: shipment.estimated_delivery_to,
        isEstimate: shipment.eta_is_estimate,
      }),
      isEstimate: shipment.eta_is_estimate,
      from: shipment.estimated_delivery_from?.toISOString() ?? null,
      to: shipment.estimated_delivery_to?.toISOString() ?? null,
    },
    map: currentMapLocation(shipment.tracking_events),
    pickup,
    proofOfDelivery: shipment.proof_of_delivery
      ? {
          method: shipment.proof_of_delivery.method,
          recipientName: shipment.proof_of_delivery.recipient_name,
          verifiedAt: shipment.proof_of_delivery.verified_at?.toISOString() ?? null,
        }
      : null,
    support: {
      message: 'Contact WMPC support with your tracking number if anything looks wrong.',
      contactPath: '/contact',
    },
    // Address is not returned publicly at all — not even redacted lines.
    ...(redactAddress(shipment.delivery_address) ? {} : {}),
  };
}

/**
 * The owner's view of one order's deliveries: every shipment, with the full
 * event list and the recipient address the customer themselves supplied.
 */
export async function trackOrderForCustomer(orderId: number, customerId: number) {
  return withTenantContext(deliveryPlatformContext('delivery.track.order'), async (dbtx) => {
    const order = await dbtx.order.findUnique({
      where: { id: orderId },
      select: { id: true, order_number: true, customer_id: true, vendor_id: true, status: true, shipping_fee: true, created_at: true },
    });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (order.customer_id !== customerId) {
      throw createError(403, 'FORBIDDEN', 'This order belongs to another customer');
    }
    const shipments = await dbtx.shipment.findMany({
      where: { order_id: orderId },
      include: {
        tracking_events: { orderBy: { occurred_at: 'asc' }, where: { customer_visible: true } },
        items: true,
        pickup_location: true,
        exceptions: { where: { status: { in: ['OPEN', 'INVESTIGATING', 'REDELIVERY_SCHEDULED'] } }, select: { type: true, reason: true, next_action: true, created_at: true } },
        courier_assignments: { where: { revoked_at: null }, select: { courier_name: true, courier_phone: true } },
      },
      orderBy: { id: 'asc' },
    });
    return {
      order,
      shipments: shipments.map((shipment) => {
        const status = normalizeStatus(shipment.status);
        return {
          id: shipment.id,
          trackingNumber: shipment.tracking_number,
          status,
          statusLabel: STATUS_LABELS[status] ?? status,
          delivered: isDelivered(status),
          method: shipment.delivery_method,
          provider: shipment.provider_code,
          trackingUrl: shipment.tracking_url,
          address: shipment.delivery_address,
          etaText: etaLabel({
            etaFrom: shipment.estimated_delivery_from,
            etaTo: shipment.estimated_delivery_to,
            isEstimate: shipment.eta_is_estimate,
          }),
          timeline: buildTimeline(
            shipment.tracking_events.map((e) => ({ status: e.status, description: e.description, location: e.location, occurredAt: e.occurred_at })),
            { path: shipment.delivery_method === 'PICKUP_POINT' ? PICKUP_PATH : HAPPY_PATH, current: status },
          ),
          items: shipment.items,
          exceptions: shipment.exceptions,
          courier: shipment.courier_assignments[0] ?? null,
          pickup: shipment.pickup_location && shipment.pickup_location.status === 'VERIFIED'
            ? {
                code: shipment.pickup_location.code,
                name: shipment.pickup_location.name,
                address: shipment.pickup_location.address,
                city: shipment.pickup_location.city,
                state: shipment.pickup_location.state,
                phone: shipment.pickup_location.phone,
                operatingHours: shipment.pickup_location.operating_hours,
                collectionDeadlineAt: shipment.pickup_deadline_at?.toISOString() ?? null,
              }
            : null,
          map: currentMapLocation(shipment.tracking_events),
        };
      }),
    };
  });
}
