// ============================================================
// Tripgic — GDS + NDC + LCC travel aggregator adapter
//
// Documented contract (tripgic.com/docs.html, updated 2026-10-24):
//   POST /flight/search              → tracking_id + itineraries
//   POST /flight/branded-fare
//   POST /flight/validate            → reprice selected itinerary
//   POST /flight/update-travellers
//   POST /flight/create-booking
//   POST /flight/issue-ticket
//   POST /flight/booking-details     (docs render this as "/flight/Booking details")
//   POST /flight/cancel-booking
//
// Authentication is two headers, `apikey` and `secretecode`, issued at
// onboarding together with the base URL. Business failures come back as
// HTTP 200 with `status: "failed"` and a `reason`, so every response is
// branched on `status`, never on HTTP alone.
//
// The public docs publish the envelope and the search request but NOT the
// full itinerary schema. The normaliser below is therefore deliberately
// tolerant (it accepts the documented `data.flights` / `value.flights`
// shapes and the usual snake_case aliases) and every coverage claim must
// be proven by a real probe before the supplier is enabled.
// ============================================================

import { createError } from '../../../middleware/errorHandler.js';
import { supplierRequest, durationMinutes, isoOrUndefined, roundMoney, extractProviderError } from '../http.js';
import type {
  CabinClass,
  FlightSearchQuery,
  NormalizedOffer,
  NormalizedSegment,
  NormalizedSlice,
  PassengerInput,
  SupplierAdapter,
  SupplierBookingInput,
  SupplierContext,
  SupplierOrderResult,
  SupplierTicket,
} from '../types.js';

const BOOKING_CLASS: Record<CabinClass, string> = {
  ECONOMY: 'Economy',
  PREMIUM_ECONOMY: 'Premium Economy',
  BUSINESS: 'Business',
  FIRST: 'First',
};

const JOURNEY_TYPE: Record<string, string> = {
  ONE_WAY: 'OneWay',
  RETURN: 'Return',
  MULTI_CITY: 'MultiCity',
};

const CABIN_FROM_SUPPLIER: Record<string, CabinClass> = {
  ECONOMY: 'ECONOMY',
  'PREMIUM ECONOMY': 'PREMIUM_ECONOMY',
  PREMIUM_ECONOMY: 'PREMIUM_ECONOMY',
  BUSINESS: 'BUSINESS',
  FIRST: 'FIRST',
};

function headers(ctx: SupplierContext): Record<string, string> {
  const apikey = ctx.credentials.apikey ?? ctx.credentials.apiKey;
  const secretecode = ctx.credentials.secretecode ?? ctx.credentials.secretCode;
  if (!apikey || !secretecode) {
    throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'Tripgic apikey and secretecode are required');
  }
  return { apikey, secretecode };
}

function partnerId(ctx: SupplierContext): string {
  return String(ctx.credentials.partnerId ?? ctx.credentials.partner_id ?? '1');
}

function pick<T = unknown>(obj: Record<string, unknown>, keys: string[]): T | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null && value !== '') return value as T;
  }
  return undefined;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Unwrap the documented envelope and find the itinerary array wherever it lives. */
export function extractTripgicItineraries(payload: unknown): Array<Record<string, unknown>> {
  const root = asRecord(payload);
  const data = asRecord(root.data);
  const value = asRecord(root.value);
  const candidates: unknown[] = [
    data.flights,
    data.itineraries,
    data.results,
    data.result,
    value.flights,
    value.itineraries,
    value.results,
    root.flights,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate.filter((item) => item && typeof item === 'object') as Array<Record<string, unknown>>;
    const record = asRecord(candidate);
    for (const nested of [record.flights, record.itineraries, record.results, record.onward, record.journey]) {
      if (Array.isArray(nested)) return nested.filter((item) => item && typeof item === 'object') as Array<Record<string, unknown>>;
    }
  }
  return [];
}

export function extractTripgicTrackingId(payload: unknown): string | undefined {
  const root = asRecord(payload);
  const data = asRecord(root.data);
  const value = asRecord(root.value);
  return String(pick<string>(data, ['tracking_id', 'trackingId']) ?? pick<string>(value, ['tracking_id', 'trackingId']) ?? '') || undefined;
}

function assertSuccess(payload: unknown, operation: string): void {
  const root = asRecord(payload);
  const status = String(root.status ?? '').toLowerCase();
  if (status === 'failed' || status === 'error') {
    const reason = extractProviderError(payload) ?? 'supplier rejected the request';
    throw createError(502, 'SUPPLIER_ERROR', `Tripgic ${operation} failed: ${reason}`, { reason });
  }
}

function normalizeSegment(raw: Record<string, unknown>, cabin: CabinClass): NormalizedSegment {
  const departureAirport = asRecord(raw.departure ?? raw.departure_airport_data);
  const arrivalAirport = asRecord(raw.arrival ?? raw.arrival_airport_data);
  const departAt = isoOrUndefined(pick(raw, ['departure_date_time', 'departure_time', 'departureDateTime', 'departure_date']) ?? departureAirport.at)
    ?? new Date().toISOString();
  const arriveAt = isoOrUndefined(pick(raw, ['arrival_date_time', 'arrival_time', 'arrivalDateTime', 'arrival_date']) ?? arrivalAirport.at)
    ?? departAt;
  const carrier = String(pick(raw, ['airline_code', 'marketing_airline', 'carrier_code', 'airline']) ?? 'UN');
  const carrierName = String(pick(raw, ['airline_name', 'marketing_airline_name', 'carrier_name']) ?? carrier);
  const number = String(pick(raw, ['flight_number', 'flight_no', 'number']) ?? '');
  return {
    airlineCode: carrier,
    airlineName: carrierName,
    flightNumber: number.startsWith(carrier) ? number : `${carrier}${number}`,
    origin: String(pick(raw, ['departure_airport', 'origin', 'from']) ?? departureAirport.code ?? ''),
    destination: String(pick(raw, ['arrival_airport', 'destination', 'to']) ?? arrivalAirport.code ?? ''),
    originName: pick<string>(raw, ['departure_airport_name']) ?? pick<string>(departureAirport, ['name']),
    destinationName: pick<string>(raw, ['arrival_airport_name']) ?? pick<string>(arrivalAirport, ['name']),
    departAt,
    arriveAt,
    durationMinutes: durationMinutes(departAt, arriveAt, pick(raw, ['duration', 'flight_duration'])),
    aircraft: pick<string>(raw, ['aircraft', 'aircraft_type']),
    cabin: CABIN_FROM_SUPPLIER[String(pick(raw, ['cabin', 'booking_class', 'cabin_class']) ?? '').toUpperCase()] ?? cabin,
    fareBasis: pick<string>(raw, ['fare_basis', 'fare_basis_code']),
    stops: Number(pick(raw, ['stops', 'number_of_stops', 'stop_over']) ?? 0),
  };
}

function normalizeItinerary(
  raw: Record<string, unknown>,
  index: number,
  query: { cabin: CabinClass; tripType: string; currency: string; slices: FlightSearchQuery['slices'] },
): NormalizedOffer | null {
  const segmentsRaw = (pick<unknown[]>(raw, ['segments', 'flight_segments', 'legs', 'flights']) ?? [])
    .filter((s) => s && typeof s === 'object') as Array<Record<string, unknown>>;
  const fallbackSegments = segmentsRaw.length
    ? segmentsRaw
    : [raw].filter((r) => pick(r, ['departure_airport', 'origin', 'airline_code']));
  if (fallbackSegments.length === 0) return null;

  const segments = fallbackSegments.map((s) => normalizeSegment(s, query.cabin));
  const outbound = {
    direction: 'OUTBOUND' as const,
    origin: String(pick(raw, ['origin', 'departure_airport']) ?? segments[0].origin),
    destination: String(pick(raw, ['destination', 'arrival_airport']) ?? segments[segments.length - 1].destination),
    departDate: segments[0].departAt.slice(0, 10),
    durationMinutes: durationMinutes(segments[0].departAt, segments[segments.length - 1].arriveAt, pick(raw, ['duration', 'total_duration'])),
    segments,
  };
  const slices: NormalizedSlice[] = [outbound];

  // Return itineraries may carry an `inbound` / `return` block.
  const inboundRaw = asRecord(raw.inbound ?? raw.return_flight ?? raw.inbound_segments);
  const inboundSegmentsRaw = (pick<unknown[]>(inboundRaw, ['segments', 'flights', 'legs']) ?? []) as unknown[];
  if (query.tripType !== 'ONE_WAY' && inboundSegmentsRaw.length) {
    const inboundSegments = (inboundSegmentsRaw as Array<Record<string, unknown>>).map((s) => normalizeSegment(s, query.cabin));
    slices.push({
      direction: 'INBOUND',
      origin: inboundSegments[0].origin,
      destination: inboundSegments[inboundSegments.length - 1].destination,
      departDate: inboundSegments[0].departAt.slice(0, 10),
      durationMinutes: durationMinutes(inboundSegments[0].departAt, inboundSegments[inboundSegments.length - 1].arriveAt),
      segments: inboundSegments,
    });
  }

  const priceRaw = pick<unknown>(raw, ['price', 'total_price', 'fare', 'amount']) ?? asRecord(raw.fare).total;
  const priceRecord = asRecord(priceRaw);
  const supplierTotal = roundMoney(Number(
    typeof priceRaw === 'number' || typeof priceRaw === 'string'
      ? priceRaw
      : pick(priceRecord, ['total', 'amount', 'value']) ?? pick(raw, ['total_price', 'price']) ?? 0,
  ));
  if (!Number.isFinite(supplierTotal) || supplierTotal <= 0) return null;

  const currency = String(
    pick(priceRecord, ['currency']) ?? pick(raw, ['currency', 'currency_code']) ?? query.currency,
  ).toUpperCase();

  const baggageRaw = asRecord(raw.baggage ?? raw.baggage_allowance);
  const baggage: Record<string, string> = {};
  const checked = pick<string>(baggageRaw, ['checked', 'checked_baggage', 'cabin_baggage']) ?? pick<string>(raw, ['baggage', 'baggage_allowance']);
  if (checked) baggage['Checked baggage'] = checked;

  const cabin = CABIN_FROM_SUPPLIER[String(pick(raw, ['cabin', 'booking_class', 'cabin_class']) ?? '').toUpperCase()] ?? query.cabin;
  const carrierCode = segments[0].airlineCode;
  const fareKey = String(pick(raw, ['flight_key', 'fare_key', 'key', 'id', 'offer_id', 'recommendation_id']) ?? index);
  const trackingId = extractTripgicTrackingId(raw) ?? pick<string>(raw, ['tracking_id', 'trackingId']);

  return {
    supplierCode: 'TRIPGIC',
    supplierOfferId: fareKey,
    tripType: query.tripType as NormalizedOffer['tripType'],
    cabin,
    currency,
    supplierTotal,
    slices,
    passengers: [
      { type: 'ADULT', count: Number(pick(raw, ['travelers_adult', 'adults']) ?? 1) },
    ],
    fareBrand: pick<string>(raw, ['fare_type', 'brand', 'fare_name']),
    baggage,
    fareRules: {
      refundable: typeof pick(raw, ['refundable']) === 'boolean' ? Boolean(pick(raw, ['refundable'])) : null,
      changeable: typeof pick(raw, ['changeable']) === 'boolean' ? Boolean(pick(raw, ['changeable'])) : null,
      conditions: (pick<string[]>(raw, ['conditions', 'fare_conditions']) ?? []).filter((c) => typeof c === 'string'),
    },
    expiresAt: isoOrUndefined(pick(raw, ['expiry', 'expires_at'])) ?? new Date(Date.now() + 20 * 60_000).toISOString(),
    seatsRemaining: pick<number>(raw, ['seats_available', 'available_seats']) ?? null,
    validatingAirlines: [carrierCode],
    raw: { ...raw, tracking_id: trackingId },
  };
}

function mapTravellers(passengers: PassengerInput[]) {
  return passengers.map((p) => ({
    traveler_type: p.type,
    title: p.title ?? 'Mr',
    first_name: p.firstName,
    last_name: p.lastName,
    middle_name: p.middleName,
    date_of_birth: p.dateOfBirth,
    gender: p.gender === 'F' ? 'Female' : 'Male',
    email: p.email,
    phone: p.phone,
    nationality: p.nationality,
    passport_number: p.passportNumber,
    passport_expiry: p.passportExpiry,
    passport_issuing_country: p.passportIssuingCountry,
  }));
}

function bookingResult(payload: unknown, fallbackId: string): SupplierOrderResult {
  const root = asRecord(payload);
  const data = asRecord(root.data);
  const value = asRecord(root.value);
  const merged = { ...value, ...data, ...root };
  const pnr = String(pick(merged, ['pnr', 'booking_reference', 'booking_ref', 'confirmation_code']) ?? '');
  const bookingId = String(pick(merged, ['booking_id', 'order_id', 'id', 'reference']) ?? pnr ?? fallbackId);
  const ticketRaw = pick<unknown[]>(merged, ['tickets', 'ticket_numbers']) ?? [];
  const tickets: SupplierTicket[] = Array.isArray(ticketRaw)
    ? ticketRaw
        .map((ticket, index) => {
          if (typeof ticket === 'string') {
            return { passengerIndex: index, passengerName: '', ticketNumber: ticket, pnr, airlineCode: 'UN' };
          }
          const record = asRecord(ticket);
          return {
            passengerIndex: Number(pick(record, ['passenger_index', 'index']) ?? index),
            passengerName: String(pick(record, ['passenger_name', 'name']) ?? ''),
            ticketNumber: String(pick(record, ['ticket_number', 'number', 'ticket_no']) ?? ''),
            pnr: String(pick(record, ['pnr']) ?? pnr),
            airlineCode: String(pick(record, ['airline_code']) ?? 'UN'),
            flightNumber: pick<string>(record, ['flight_number']),
          };
        })
        .filter((ticket) => ticket.ticketNumber)
    : [];
  const status = String(pick(merged, ['status', 'booking_status', 'ticket_status']) ?? 'PENDING').toUpperCase();
  return {
    supplierOrderId: bookingId,
    supplierBookingRef: pnr || bookingId,
    pnr: pnr || undefined,
    status,
    ticketed: Boolean(pnr) && (tickets.length > 0 || /TICKET|CONFIRM|SUCCESS/i.test(status)),
    tickets,
    totalAmount: Number(pick(merged, ['total_price', 'amount']) ?? 0) || undefined,
    currency: pick<string>(merged, ['currency']),
    raw: merged,
  };
}

export const tripgicAdapter: SupplierAdapter = {
  code: 'TRIPGIC',
  contractNotes:
    'Documented endpoints and envelope are integrated. Tripgic publishes the request shape but not the full itinerary '
    + 'schema, so the normaliser is tolerant by design. Enable only after `flights:verify` has run against your Tripgic '
    + 'sandbox credentials and the airline coverage rows are verified.',
  credentialFields: [
    { name: 'baseUrl', label: 'Base URL (issued at onboarding)', required: true, secret: false, placeholder: 'https://sandbox.api.tripgic.com/v1' },
    { name: 'apikey', label: 'API key', required: true, secret: true },
    { name: 'secretecode', label: 'Secret code', required: true, secret: true },
    { name: 'partnerId', label: 'Partner ID', required: true, secret: false, placeholder: '1' },
  ],

  async search(ctx, query) {
    const body = {
      journey_type: JOURNEY_TYPE[query.tripType],
      segment: query.slices.map((slice) => ({
        departure_airport_type: 'AIRPORT',
        departure_airport: slice.origin,
        arrival_airport_type: 'AIRPORT',
        arrival_airport: slice.destination,
        departure_date: slice.date,
      })),
      travelers_adult: query.adults,
      travelers_child: query.children,
      travelers_infants: query.infants,
      preferred_carrier: query.airlineCode ? [query.airlineCode] : [],
      non_stop_flight: query.directOnly ? 'yes' : 'any',
      baggage_option: 'any',
      booking_class: BOOKING_CLASS[query.cabin],
      supplier_uid: 'all',
      partner_id: partnerId(ctx),
      language: 'en',
    };
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path: '/flight/search',
      headers: headers(ctx),
      body,
      operation: 'flight_search',
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    assertSuccess(response.data, 'search');
    const itineraries = extractTripgicItineraries(response.data);
    const trackingId = extractTripgicTrackingId(response.data);
    const offers: NormalizedOffer[] = [];
    itineraries.forEach((itinerary, index) => {
      const normalized = normalizeItinerary(itinerary, index, {
        cabin: query.cabin,
        tripType: query.tripType,
        currency: query.currency ?? 'NGN',
        slices: query.slices,
      });
      if (!normalized) return;
      normalized.raw = { ...asRecord(normalized.raw), tracking_id: trackingId };
      offers.push(normalized);
    });
    return offers;
  },

  async price(ctx, offer) {
    const raw = asRecord(offer.raw);
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path: '/flight/validate',
      headers: headers(ctx),
      body: {
        tracking_id: raw.tracking_id,
        flight_key: offer.supplierOfferId,
        partner_id: partnerId(ctx),
        language: 'en',
      },
      operation: 'flight_validate',
    });
    assertSuccess(response.data, 'validate');
    const refreshed = extractTripgicItineraries(response.data)[0];
    if (!refreshed) {
      // Some suppliers return the validated fare under data/validated_fare.
      const root = asRecord(response.data);
      const fare = asRecord(asRecord(root.data).validated_fare ?? asRecord(root.value).validated_fare);
      if (!fare) throw createError(409, 'OFFER_UNAVAILABLE', 'Tripgic validation returned no fare; search again');
      const price = Number(pick(fare, ['total', 'amount', 'price']) ?? 0);
      if (!Number.isFinite(price) || price <= 0) throw createError(409, 'OFFER_UNAVAILABLE', 'Tripgic returned an invalid fare');
      return {
        ...offer,
        supplierTotal: roundMoney(price),
        currency: String(pick(fare, ['currency']) ?? offer.currency).toUpperCase(),
        expiresAt: isoOrUndefined(pick(fare, ['expiry', 'expires_at'])) ?? offer.expiresAt,
      };
    }
    const normalized = normalizeItinerary(refreshed, 0, {
      cabin: offer.cabin,
      tripType: offer.tripType,
      currency: offer.currency,
      slices: offer.slices.map((s) => ({ origin: s.origin, destination: s.destination, date: s.departDate })),
    });
    if (!normalized) throw createError(409, 'OFFER_UNAVAILABLE', 'Tripgic validation returned no bookable fare');
    normalized.raw = { ...asRecord(normalized.raw), tracking_id: asRecord(offer.raw).tracking_id };
    return normalized;
  },

  async book(ctx, input) {
    const raw = asRecord(input.offer.raw);
    const common = {
      tracking_id: raw.tracking_id,
      flight_key: input.offer.supplierOfferId,
      partner_id: partnerId(ctx),
      language: 'en',
    };
    await supplierRequest(ctx, {
      method: 'POST',
      path: '/flight/update-travellers',
      headers: headers(ctx),
      body: {
        ...common,
        travellers: mapTravellers(input.passengers),
        contact: {
          name: input.contact.name,
          email: input.contact.email,
          phone: input.contact.phone,
          address: input.contact.addressLine1,
          city: input.contact.city,
          country: input.contact.countryCode,
        },
      },
      operation: 'flight_travellers',
    }).then((res) => assertSuccess(res.data, 'update-travellers'));

    const created = await supplierRequest(ctx, {
      method: 'POST',
      path: '/flight/create-booking',
      headers: headers(ctx),
      body: { ...common, travellers: mapTravellers(input.passengers), partner_id: partnerId(ctx), reference: input.idempotencyKey },
      operation: 'flight_create_booking',
      retryable: true,
    });
    assertSuccess(created.data, 'create-booking');
    return bookingResult(created.data, input.idempotencyKey);
  },

  async issueTicket(ctx, order) {
    const raw = asRecord(order.raw);
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path: '/flight/issue-ticket',
      headers: headers(ctx),
      body: {
        tracking_id: asRecord(order.offer.raw).tracking_id,
        booking_id: order.supplierOrderId,
        partner_id: partnerId(ctx),
        reference: order.supplierOrderId,
      },
      operation: 'flight_issue_ticket',
      retryable: true,
    });
    assertSuccess(response.data, 'issue-ticket');
    const issued = bookingResult(response.data, order.supplierOrderId);
    return {
      ...order,
      ...issued,
      supplierOrderId: issued.supplierOrderId || order.supplierOrderId,
      pnr: issued.pnr ?? order.pnr,
      // A ticket is only accepted when a real ticket number came back.
      ticketed: issued.tickets.length > 0,
      raw: { booking: order.raw, issue: response.data },
    };
  },

  async getOrder(ctx, supplierOrderId) {
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path: ctx.credentials.bookingDetailsPath ?? '/flight/booking-details',
      headers: headers(ctx),
      body: { booking_id: supplierOrderId, partner_id: partnerId(ctx) },
      operation: 'flight_booking_details',
      retryable: true,
    });
    assertSuccess(response.data, 'booking-details');
    return bookingResult(response.data, supplierOrderId);
  },

  async cancel(ctx, input) {
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path: '/flight/cancel-booking',
      headers: headers(ctx),
      body: {
        tracking_id: asRecord(input.order.offer.raw).tracking_id,
        booking_id: input.order.supplierOrderId,
        partner_id: partnerId(ctx),
        reason: input.reason,
      },
      operation: 'flight_cancel',
    });
    assertSuccess(response.data, 'cancel-booking');
    const merged = { ...asRecord(asRecord(response.data).value), ...asRecord(asRecord(response.data).data) };
    const refund = Number(pick(merged, ['refund_amount', 'refundable_amount', 'amount']) ?? 0);
    return {
      status: String(pick(merged, ['status']) ?? 'CANCELLED').toUpperCase(),
      supplierReference: String(pick(merged, ['cancellation_id', 'reference']) ?? input.order.supplierOrderId),
      refundAmount: Number.isFinite(refund) ? refund : 0,
      currency: String(pick(merged, ['currency']) ?? input.order.offer.currency),
      refundable: refund > 0,
      raw: response.data,
    };
  },

  async health(ctx) {
    const started = Date.now();
    try {
      const date = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
      const response = await supplierRequest(ctx, {
        method: 'POST',
        path: '/flight/search',
        headers: headers(ctx),
        body: {
          journey_type: 'OneWay',
          segment: [{
            departure_airport_type: 'AIRPORT',
            departure_airport: 'LOS',
            arrival_airport_type: 'AIRPORT',
            arrival_airport: 'ABV',
            departure_date: date,
          }],
          travelers_adult: 1,
          travelers_child: 0,
          travelers_infants: 0,
          preferred_carrier: [],
          non_stop_flight: 'any',
          baggage_option: 'any',
          booking_class: 'Economy',
          supplier_uid: 'all',
          partner_id: partnerId(ctx),
          language: 'en',
        },
        operation: 'health',
        timeoutMs: Math.max(ctx.supplier.timeoutMs, 45000),
      });
      assertSuccess(response.data, 'health');
      return { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        detail: error instanceof Error ? error.message : 'health check failed',
      };
    }
  },
};
