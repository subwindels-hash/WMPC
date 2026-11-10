import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { withFreshTenantContext, withTenantId, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { authIdentityContext } from '../authContext.js';
import { consentValid } from '../consentPrivacy.service.js';
import { ADVERTISING_MEASUREMENT_CONSENT_TYPE, ADVERTISING_MEASUREMENT_NOTICE_VERSION, advertisingMeasurementEligibility, isValidAdvertisingDeviceConsent, isVerifiedPaidOrder } from '../advertisingMeasurement.shared.js';
import { getGoogleAdsSettings, isGoogleAdsActive, GOOGLE_ADS_EVENTS, type GoogleAdsEventKey, type GoogleAdsSettings } from './googleAds.settings.js';

const PAID_STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'];
const LOCK_NAMESPACE = 7316403;
const CURRENCY = /^[A-Z]{3}$/;

export interface OrderItemEvidence {
  product_id: number; product_name: string; quantity: number;
  unit_price: Prisma.Decimal | number | string;
  product: { vendor_id: number; product_type: string; category?: { name: string } | null };
}
export interface OrderEvidence {
  id: number; tenant_id?: number | null; order_number: string; customer_id: number; vendor_id: number;
  status: string; paid_at: Date | null; is_demo: boolean; cancelled_at?: Date | null;
  total_amount: Prisma.Decimal | number | string; currency: string;
  refunds?: Array<{ status: string }> | null; items: OrderItemEvidence[];
}
export interface ConversionEnvelope {
  eventKey: GoogleAdsEventKey; transactionId: string; sourceType: string; sourceId: string;
  userId: number | null; tenantId: number | null; occurredAt: Date; payload: Record<string, unknown>;
}
function validMoney(value: Prisma.Decimal | number | string): number | null {
  const number = Math.round(Number(value) * 100) / 100;
  return Number.isFinite(number) && number >= 0 ? number : null;
}
function eventFloor(settings: GoogleAdsSettings, key: GoogleAdsEventKey): Date | null {
  if (!isGoogleAdsActive(settings) || !settings.events[key].enabled || !settings.events[key].activatedAt) return null;
  return new Date(settings.events[key].activatedAt!);
}
function afterFloor(moment: Date | null, floor: Date | null): moment is Date {
  return moment instanceof Date && floor instanceof Date && Number.isFinite(moment.getTime()) && moment >= floor;
}

/** Pure server-side purchase mapping. The caller cannot supply this payload. */
export function buildOrderConversions(order: OrderEvidence, settings: GoogleAdsSettings): ConversionEnvelope[] {
  if (!isVerifiedPaidOrder(order) || !afterFloor(order.paid_at, eventFloor(settings, 'purchase'))) return [];
  const value = validMoney(order.total_amount);
  const currency = String(order.currency || '').toUpperCase();
  if (value === null || !CURRENCY.test(currency)) return [];
  const items = order.items.map((item) => {
    const price = validMoney(item.unit_price) ?? 0;
    return {
      item_id: String(item.product_id), item_name: item.product_name.slice(0, 200),
      item_category: item.product.category?.name?.slice(0, 160) || item.product.product_type,
      price, quantity: Math.max(1, Math.trunc(item.quantity)), vendor_id: String(item.product.vendor_id),
      purchase_type: item.product.product_type.toLowerCase(),
    };
  });
  const base = {
    transactionId: order.order_number, sourceType: 'order', sourceId: String(order.id), userId: order.customer_id,
    tenantId: order.tenant_id ?? null, occurredAt: order.paid_at,
  };
  const payload = { transaction_id: order.order_number, value, currency, items, purchase_type: items.some((i) => i.purchase_type === 'digital') ? 'digital' : 'marketplace' };
  const output: ConversionEnvelope[] = [{ eventKey: 'purchase', ...base, payload }];
  // Specialist events complement the primary purchase only when explicitly
  // enabled. The same transaction ID allows Google and WMPC to reconcile them.
  const types = new Set(order.items.map((item) => item.product.product_type));
  const specialist: Array<[GoogleAdsEventKey, string]> = [
    ['service_purchase', 'SERVICE'], ['gift_card_purchase', 'GIFT_CARD'],
  ];
  for (const [key, type] of specialist) {
    if (types.has(type) && afterFloor(order.paid_at, eventFloor(settings, key))) {
      output.push({ eventKey: key, ...base, payload: { ...payload, purchase_type: type.toLowerCase() } });
    }
  }
  return output;
}

export function buildTravelConversion(booking: {
  id: number; tenant_id?: number | null; user_id: number; status: string; updated_at: Date;
  price: Prisma.Decimal | number | string; currency: string; pnr: string | null;
}, settings: GoogleAdsSettings): ConversionEnvelope | null {
  const floor = eventFloor(settings, 'travel_booking');
  const value = validMoney(booking.price);
  const currency = booking.currency.toUpperCase();
  if (booking.status !== 'CONFIRMED' || !booking.pnr || !afterFloor(booking.updated_at, floor) || value === null || !CURRENCY.test(currency)) return null;
  return {
    eventKey: 'travel_booking', transactionId: `flight:${booking.id}`, sourceType: 'flight_booking', sourceId: String(booking.id),
    userId: booking.user_id, tenantId: booking.tenant_id ?? null, occurredAt: booking.updated_at,
    payload: { transaction_id: `flight:${booking.id}`, value, currency, purchase_type: 'travel', items: [{ item_id: `flight:${booking.id}`, item_name: 'Flight booking', price: value, quantity: 1 }] },
  };
}

async function insertEnvelopes(envelopes: ConversionEnvelope[]): Promise<number> {
  if (envelopes.length === 0) return 0;
  const groups = new Map<number | null, ConversionEnvelope[]>();
  for (const envelope of envelopes) {
    const group = groups.get(envelope.tenantId) ?? [];
    group.push(envelope); groups.set(envelope.tenantId, group);
  }
  let count = 0;
  for (const [tenantId, rows] of groups) {
    count += await withFreshTenantContext(getServiceContext('googleAds.conversions', { tenantId, platformRole: tenantId === null ? 'SUPER_ADMIN' : null }), async (tx) => {
      const result = await tx.googleAdsEvent.createMany({ data: rows.map((row) => withTenantId({
        event_id: randomUUID(), event_key: row.eventKey, transaction_id: row.transactionId,
        source_type: row.sourceType, source_id: row.sourceId, user_id: row.userId,
        occurred_at: row.occurredAt, payload: row.payload as Prisma.InputJsonValue,
      })), skipDuplicates: true });
      return result.count;
    });
  }
  return count;
}

/** Safe post-payment hook: marketing failure can never fail payment. */
export async function enqueueGoogleAdsOrder(orderId: number): Promise<number> {
  try {
    const settings = await getGoogleAdsSettings();
    if (!isGoogleAdsActive(settings)) return 0;
    const order = await withFreshTenantContext(authIdentityContext(), async (tx) => tx.order.findUnique({
      where: { id: orderId },
      include: { refunds: { select: { status: true } }, items: { include: { product: { include: { category: { select: { name: true } } } } } } },
    }));
    return order ? insertEnvelopes(buildOrderConversions(order as unknown as OrderEvidence, settings)) : 0;
  } catch (error) {
    console.error('[google-ads] order outbox enqueue failed:', (error as Error).message.slice(0, 160));
    return 0;
  }
}

/** Reconciliation sweep creates only events backed by existing business rows. */
export async function reconcileGoogleAdsConversions(limit = 200): Promise<number> {
  const settings = await getGoogleAdsSettings();
  if (!isGoogleAdsActive(settings)) return 0;
  const take = Math.max(1, Math.min(500, limit));
  return withFreshTenantContext(getServiceContext('googleAds.reconciliation', { platformRole: 'SUPER_ADMIN' }), async (tx) => {
    const envelopes: ConversionEnvelope[] = [];
    if (settings.events.purchase.enabled) {
      const orders = await tx.order.findMany({
        where: { status: { in: PAID_STATUSES as never[] }, paid_at: { not: null }, is_demo: false, cancelled_at: null, refunds: { none: { status: { notIn: ['REJECTED'] } } } },
        include: { refunds: { select: { status: true } }, items: { include: { product: { include: { category: { select: { name: true } } } } } } },
        orderBy: { updated_at: 'desc' }, take,
      });
      for (const order of orders) envelopes.push(...buildOrderConversions(order as unknown as OrderEvidence, settings));
    }
    // Sign-up and lead are emitted in the browser only after their respective
    // business endpoint succeeds. They precede account consent in reconciliation
    // and have no click-upload value, so they must not enter this monetary outbox.
    if (settings.events.travel_booking.enabled && settings.events.travel_booking.activatedAt) {
      const bookings = await tx.flightBooking.findMany({ where: { status: 'CONFIRMED', pnr: { not: null }, updated_at: { gte: new Date(settings.events.travel_booking.activatedAt) } }, orderBy: { updated_at: 'desc' }, take });
      for (const booking of bookings) {
        const conversion = buildTravelConversion(booking, settings); if (conversion) envelopes.push(conversion);
      }
    }
    return insertEnvelopes(envelopes);
  });
}

const attributionSchema = (value: unknown): value is { gclid?: string; gbraid?: string; wbraid?: string } => {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).every((key) => ['gclid', 'gbraid', 'wbraid'].includes(key))
    && Object.values(row).every((item) => typeof item === 'string' && /^[A-Za-z0-9._~-]{5,255}$/.test(item));
};
export function validGoogleAdsAttribution(value: unknown): boolean { return attributionSchema(value); }

export async function claimGoogleAdsConversions(userId: number, input: {
  conversionId: string;
  deviceConsent: { userId: number; grantedAt: string; policyVersion: number };
  attribution?: { gclid?: string; gbraid?: string; wbraid?: string };
}) {
  const settings = await getGoogleAdsSettings();
  if (!isGoogleAdsActive(settings)) return { status: 'disabled', events: [] };
  if (settings.conversionId !== input.conversionId) throw createError(400, 'GOOGLE_ADS_DESTINATION_MISMATCH', 'Reload the current Google Ads configuration.');
  if (!isValidAdvertisingDeviceConsent(input.deviceConsent, userId)) return { status: 'consent_required', reason: 'device_required', events: [] };
  if (!attributionSchema(input.attribution)) throw createError(400, 'INVALID_ATTRIBUTION', 'Invalid Google click attribution.');
  return withFreshTenantContext(authIdentityContext(), async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_NAMESPACE}, ${userId})`;
    const user = await tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } });
    if (!user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const consent = await tx.consentRecord.findFirst({ where: { user_id: userId, consent_type: ADVERTISING_MEASUREMENT_CONSENT_TYPE } });
    if (!consent || !consentValid(consent) || consent.version < ADVERTISING_MEASUREMENT_NOTICE_VERSION) {
      return { status: 'consent_required', reason: consent ? 'withdrawn_or_outdated' : 'none', events: [] };
    }
    const effectiveFrom = new Date(Math.max(new Date(consent.granted_at).getTime(), new Date(input.deviceConsent.grantedAt).getTime()));
    const events = await tx.googleAdsEvent.findMany({
      where: { user_id: userId, browser_claimed_at: null, occurred_at: { gte: effectiveFrom } },
      orderBy: { occurred_at: 'asc' }, take: 20,
    });
    const releasable = events.filter((event) => {
      const eventSetting = settings.events[event.event_key as GoogleAdsEventKey];
      return eventSetting && advertisingMeasurementEligibility({
        integrationActive: isGoogleAdsActive(settings),
        eventEnabled: eventSetting.enabled,
        activatedAt: eventSetting.activatedAt,
        occurredAt: event.occurred_at,
        consent: { valid: true, version: consent.version, grantedAt: consent.granted_at },
      }).eligible;
    });
    if (releasable.length) {
      await tx.googleAdsEvent.updateMany({ where: { id: { in: releasable.map((event) => event.id) }, browser_claimed_at: null }, data: { browser_claimed_at: new Date() } });
    }
    // Click IDs are attribution, not evidence of purchase. They can enrich an
    // already verified outbox row but can never create or revalue one.
    if (input.attribution && releasable.some((event) => ['purchase', 'service_purchase', 'gift_card_purchase', 'travel_booking'].includes(event.event_key))) {
      for (const event of releasable) {
        if (!['purchase', 'service_purchase', 'gift_card_purchase', 'travel_booking'].includes(event.event_key)) continue;
        const old = event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload) ? event.payload as Record<string, unknown> : {};
        await tx.googleAdsEvent.update({ where: { id: event.id }, data: { payload: { ...old, attribution: input.attribution } as Prisma.InputJsonValue } });
      }
    }
    return { status: 'ok', events: releasable.map((event) => ({
      event: event.event_key, eventId: event.event_id,
      label: settings.events[event.event_key as GoogleAdsEventKey].label,
      ...(event.payload as Record<string, unknown>),
    })) };
  });
}

export async function googleAdsEventBreakdown() {
  return withFreshTenantContext(getServiceContext('googleAds.reporting', { platformRole: 'SUPER_ADMIN' }), async (tx) => {
    const rows = await tx.googleAdsEvent.groupBy({ by: ['event_key', 'status'], _count: { _all: true } });
    return rows.map((row) => ({ event: row.event_key, deliveryStatus: row.status, count: row._count._all }));
  });
}

export { GOOGLE_ADS_EVENTS };
