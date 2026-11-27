// ============================================================
// Travu Africa — Nigerian travel aggregator adapter (beta)
//
// Travu's public documentation (docs.travu.africa, last updated
// 3 years ago) describes the flight product as beta and publishes
// no flight endpoint schema — the mature, documented product is the
// bus API. The integration claims "3,000+ airlines" and free sandbox
// access via onboarding.
//
// This adapter is therefore implemented as a *defensive contract*:
//   · base URL and every path are configurable credentials, so the
//     exact endpoints issued at onboarding can be used without a
//     code change;
//   · every supplier field is read through tolerant aliases;
//   · the supplier is seeded disabled and its coverage rows are
//     UNVERIFIED, and the platform refuses to enable it for live
//     booking until `flights:verify` proves a search + booking round
//     trip.
//
// This is deliberate: pretending a beta, undocumented API is fully
// integrated would be worse than shipping an adapter that says so.
// ============================================================

import { createError } from '../../../middleware/errorHandler.js';
import { supplierRequest, durationMinutes, isoOrUndefined, roundMoney } from '../http.js';
import type {
  CabinClass,
  NormalizedOffer,
  NormalizedSegment,
  NormalizedSlice,
  SupplierAdapter,
  SupplierContext,
  SupplierOrderResult,
} from '../types.js';

const CABIN: Record<CabinClass, string> = {
  ECONOMY: 'economy',
  PREMIUM_ECONOMY: 'premium_economy',
  BUSINESS: 'business',
  FIRST: 'first',
};

function headers(ctx: SupplierContext): Record<string, string> {
  const key = ctx.credentials.apiKey ?? ctx.credentials.api_key;
  if (!key) throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'Travu apiKey is required');
  return { Authorization: `Bearer ${key}`, 'x-api-key': key };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function arr(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.map(record) : value ? [record(value)] : [];
}

function pick<T = unknown>(obj: Record<string, unknown>, keys: string[]): T | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null && value !== '') return value as T;
  }
  return undefined;
}

function toSegment(raw: Record<string, unknown>, cabin: CabinClass): NormalizedSegment {
  const departAt = isoOrUndefined(pick(raw, ['departure_time', 'departureTime', 'departure_at', 'departureDate'])) ?? new Date().toISOString();
  const arriveAt = isoOrUndefined(pick(raw, ['arrival_time', 'arrivalTime', 'arrival_at', 'arrivalDate'])) ?? departAt;
  const carrier = String(pick(raw, ['airline_code', 'airlineCode', 'carrier']) ?? 'UN');
  const number = String(pick(raw, ['flight_number', 'flightNumber', 'number']) ?? '');
  return {
    airlineCode: carrier,
    airlineName: String(pick(raw, ['airline_name', 'airlineName', 'carrier_name']) ?? carrier),
    flightNumber: number.startsWith(carrier) ? number : `${carrier}${number}`,
    origin: String(pick(raw, ['origin', 'departure', 'from', 'departure_airport', 'departure_airort']) ?? ''),
    destination: String(pick(raw, ['destination', 'arrival', 'to', 'arrival_airport']) ?? ''),
    departAt,
    arriveAt,
    durationMinutes: durationMinutes(departAt, arriveAt, pick(raw, ['duration'])),
    aircraft: pick<string>(raw, ['aircraft', 'equipment']),
    cabin,
    bookingClass: pick<string>(raw, ['class', 'booking_class']),
    stops: Number(pick(raw, ['stops', 'stop_overs']) ?? 0),
  };
}

export function normalizeTravuOffer(raw: Record<string, unknown>, cabin: CabinClass, tripType: string, currency: string): NormalizedOffer | null {
  const offeredSegments = arr(raw.segments ?? raw.flights ?? raw.legs);
  const slicesRaw = arr(raw.slices ?? raw.itineraries);
  const slices: NormalizedSlice[] = (slicesRaw.length ? slicesRaw : [raw]).map((slice, index) => {
    const segmentSource = slicesRaw.length ? arr(slice.segments ?? slice.flights) : offeredSegments;
    const segments = (segmentSource.length ? segmentSource : [raw]).map((segment) => toSegment(segment, cabin));
    return {
      direction: index === 0 ? 'OUTBOUND' : index === 1 ? 'INBOUND' : 'MULTI_CITY',
      origin: segments[0]?.origin ?? '',
      destination: segments[segments.length - 1]?.destination ?? '',
      departDate: (segments[0]?.departAt ?? '').slice(0, 10),
      durationMinutes: durationMinutes(segments[0]?.departAt, segments[segments.length - 1]?.arriveAt, pick(slice, ['duration'])),
      segments,
    };
  });
  if (!slices[0]?.segments.length) return null;
  const priceRaw = pick<unknown>(raw, ['price', 'total_price', 'totalPrice', 'amount', 'fare']);
  const priceObj = record(priceRaw);
  const amount = Number(typeof priceRaw === 'object' ? pick(priceObj, ['amount', 'total', 'value']) ?? 0 : priceRaw ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const carrier = slices[0].segments[0].airlineCode;
  return {
    supplierCode: 'TRAVU',
    supplierOfferId: String(pick(raw, ['id', 'offer_id', 'flight_id', 'reference']) ?? `${carrier}-${slices[0].departDate}-${slices[0].segments[0].flightNumber}`),
    tripType: tripType as NormalizedOffer['tripType'],
    cabin,
    currency: String(pick(priceObj, ['currency']) ?? pick(raw, ['currency']) ?? currency).toUpperCase(),
    supplierTotal: roundMoney(amount),
    slices,
    passengers: [],
    baggage: {},
    fareRules: {
      refundable: typeof pick(raw, ['refundable']) === 'boolean' ? Boolean(pick(raw, ['refundable'])) : null,
      changeable: null,
      conditions: [],
    },
    expiresAt: isoOrUndefined(pick(raw, ['expires_at', 'expiry'])) ?? new Date(Date.now() + 15 * 60_000).toISOString(),
    seatsRemaining: Number(pick(raw, ['seats', 'available_seats']) ?? 0) || null,
    validatingAirlines: [carrier],
    raw,
  };
}

function mapBooking(payload: unknown, fallback: string): SupplierOrderResult {
  const root = record(payload);
  const booking = record(root.booking ?? root.data ?? root);
  const pnr = String(pick(booking, ['pnr', 'booking_reference', 'reference', 'booking_code']) ?? '');
  const id = String(pick(booking, ['booking_id', 'id', 'reference']) ?? (pnr || fallback));
  const tickets = arr(booking.tickets)
    .map((ticket, index) => ({
      passengerIndex: index,
      passengerName: String(pick(ticket, ['passenger_name', 'name']) ?? ''),
      ticketNumber: String(pick(ticket, ['ticket_number', 'number']) ?? ''),
      pnr: pnr || undefined,
      airlineCode: String(pick(ticket, ['airline_code']) ?? 'UN'),
    }))
    .filter((ticket) => ticket.ticketNumber);
  return {
    supplierOrderId: id,
    supplierBookingRef: pnr || id,
    pnr: pnr || undefined,
    status: String(pick(booking, ['status']) ?? (pnr ? 'CONFIRMED' : 'PENDING')).toUpperCase(),
    ticketed: tickets.length > 0,
    tickets,
    raw: payload,
  };
}

export const travuAdapter: SupplierAdapter = {
  code: 'TRAVU',
  contractNotes:
    'BETA / UNVERIFIED. Travu publishes no flight endpoint schema (their docs describe the flight product as beta; the bus '
    + 'API is the documented one). Paths and base URL are credentials so the onboarding pack can be wired without a code '
    + 'change. Do not enable until a real sandbox search + booking round trip succeeds and coverage rows are verified.',
  credentialFields: [
    { name: 'baseUrl', label: 'Base URL (from Travu onboarding)', required: true, secret: false, placeholder: 'https://api.travu.africa' },
    { name: 'apiKey', label: 'API key', required: true, secret: true },
    { name: 'searchPath', label: 'Search path', required: false, secret: false, placeholder: '/flight/search' },
    { name: 'bookPath', label: 'Book path', required: false, secret: false, placeholder: '/flight/book' },
    { name: 'bookingPath', label: 'Booking lookup path', required: false, secret: false, placeholder: '/flight/booking' },
  ],

  async search(ctx, query) {
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: ctx.credentials.searchPath ?? '/flight/search',
      headers: headers(ctx),
      body: {
        origin: query.slices[0]?.origin,
        destination: query.slices[0]?.destination,
        departure_date: query.slices[0]?.date,
        return_date: query.slices[1]?.date,
        trip_type: query.tripType.toLowerCase(),
        adults: query.adults,
        children: query.children,
        infants: query.infants,
        cabin: CABIN[query.cabin],
        currency: query.currency ?? 'NGN',
        ...(query.airlineCode ? { airline: query.airlineCode } : {}),
        segments: query.slices,
      },
      operation: 'flight_search',
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 45000),
    });
    const root = record(response.data);
    const offers = arr(root.data ?? root.flights ?? root.results ?? root.offers);
    const list = Array.isArray(root.data) ? root.data.map(record) : offers;
    return (list.length ? list : arr(root.data))
      .map((offer) => normalizeTravuOffer(offer, query.cabin, query.tripType, query.currency ?? 'NGN'))
      .filter((offer): offer is NormalizedOffer => Boolean(offer));
  },

  async price(ctx, offer) {
    // No documented price/validate endpoint; re-run the search and match the
    // supplier offer id so a vanished fare fails closed.
    const query = {
      tripType: offer.tripType,
      slices: offer.slices.map((slice) => ({ origin: slice.origin, destination: slice.destination, date: slice.departDate })),
      cabin: offer.cabin,
      adults: 1,
      children: 0,
      infants: 0,
      currency: offer.currency,
    };
    const offers = await this.search(ctx, query);
    const match = offers.find((candidate) => candidate.supplierOfferId === offer.supplierOfferId);
    if (!match) throw createError(409, 'OFFER_UNAVAILABLE', 'Travu offer is no longer available');
    return match;
  },

  async book(ctx, input) {
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: ctx.credentials.bookPath ?? '/flight/book',
      headers: headers(ctx),
      body: {
        offer_id: input.offer.supplierOfferId,
        reference: input.idempotencyKey,
        passengers: input.passengers.map((passenger) => ({
          type: passenger.type,
          first_name: passenger.firstName,
          last_name: passenger.lastName,
          date_of_birth: passenger.dateOfBirth,
          email: passenger.email ?? input.contact.email,
          phone: passenger.phone ?? input.contact.phone,
          passport_number: passenger.passportNumber,
        })),
        contact: input.contact,
      },
      operation: 'flight_book',
      retryable: true,
    });
    return mapBooking(response.data, input.idempotencyKey);
  },

  async getOrder(ctx, supplierOrderId) {
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      path: `${ctx.credentials.bookingPath ?? '/flight/booking'}/${encodeURIComponent(supplierOrderId)}`,
      headers: headers(ctx),
      operation: 'flight_booking_get',
      retryable: true,
    });
    return mapBooking(response.data, supplierOrderId);
  },

  async cancel(ctx, input) {
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: ctx.credentials.cancelPath ?? '/flight/cancel',
      headers: headers(ctx),
      body: { booking_id: input.order.supplierOrderId, reason: input.reason },
      operation: 'flight_cancel',
    });
    const root = record(response.data);
    return {
      status: String(pick(root, ['status']) ?? 'CANCELLED').toUpperCase(),
      supplierReference: input.order.supplierOrderId,
      refundAmount: Number(pick(root, ['refund_amount']) ?? 0) || 0,
      currency: String(pick(root, ['currency']) ?? input.order.offer.currency),
      refundable: Boolean(Number(pick(root, ['refund_amount']) ?? 0)),
      raw: response.data,
    };
  },

  async health(ctx) {
    const started = Date.now();
    try {
      await supplierRequest(ctx, {
        method: 'POST',
        path: ctx.credentials.searchPath ?? '/flight/search',
        headers: headers(ctx),
        body: {
          origin: 'LOS',
          destination: 'ABV',
          departure_date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
          adults: 1,
          cabin: 'economy',
          currency: 'NGN',
        },
        operation: 'health',
      });
      return { ok: true, latencyMs: Date.now() - started, detail: 'Search endpoint reachable (contract still unverified)' };
    } catch (error) {
      return { ok: false, latencyMs: Date.now() - started, detail: error instanceof Error ? error.message : 'health check failed' };
    }
  },
};
