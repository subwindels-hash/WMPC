// ============================================================
// Travelport TripServices — GDS adapter
//
// TripServices is Travelport's REST/JSON replacement for Universal
// API (Universal API is no longer sold to new customers). Endpoints
// are per-product:
//   POST /oauth/token      client_credentials
//   POST /air/search       availability + fares (400+ airlines, NDC/LCC)
//   POST /air/price        price / revalidate
//   POST /air/book         create the reservation (workbench commit)
//   POST /air/ticket       ticket with form of payment
//   POST /air/cancel       cancel / exchange
//
// Access requires a Travelport agency account AND IATA/ARC ticketing
// accreditation. Endpoint paths are configurable because Travelport
// issues the exact gateway host with the credentials. The mapper is
// tolerant across the documented envelope variants; coverage must be
// probed, never assumed.
// ============================================================

import { createError } from '../../../middleware/errorHandler.js';
import { supplierRequest, durationMinutes, isoOrUndefined, roundMoney, extractProviderError } from '../http.js';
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
  ECONOMY: 'Economy',
  PREMIUM_ECONOMY: 'PremiumEconomy',
  BUSINESS: 'Business',
  FIRST: 'First',
};

async function accessToken(ctx: SupplierContext): Promise<string> {
  const clientId = ctx.credentials.clientId;
  const clientSecret = ctx.credentials.clientSecret;
  if (!clientId || !clientSecret) {
    throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'Travelport clientId and clientSecret are required');
  }
  const response = await supplierRequest<{ access_token?: string }>(ctx, {
    method: 'POST',
    path: ctx.credentials.authPath ?? '/oauth/token',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    operation: 'oauth_token',
    retryable: true,
  });
  if (!response.data?.access_token) throw createError(502, 'SUPPLIER_AUTH_FAILED', 'Travelport token response missing access_token');
  return response.data.access_token;
}

async function authHeaders(ctx: SupplierContext): Promise<Record<string, string>> {
  const headers: Record<string, string> = { Authorization: `Bearer ${await accessToken(ctx)}` };
  if (ctx.credentials.pcc ?? ctx.credentials.branchCode) {
    headers['XAUTH_TRAVELPORT_ACCESSGROUP'] = String(ctx.credentials.pcc ?? ctx.credentials.branchCode);
  }
  return headers;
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

function segmentFrom(raw: Record<string, unknown>, cabin: CabinClass): NormalizedSegment {
  const departAt = isoOrUndefined(pick(raw, ['departureTime', 'departureDate', 'departureDateTime']))
    ?? new Date().toISOString();
  const arriveAt = isoOrUndefined(pick(raw, ['arrivalTime', 'arrivalDate', 'arrivalDateTime'])) ?? departAt;
  const carrier = String(pick(record(raw.carrier ?? raw.marketingCarrier), ['code']) ?? pick(raw, ['carrierCode', 'airlineCode']) ?? 'UN');
  const number = String(pick(raw, ['flightNumber', 'number']) ?? '');
  return {
    airlineCode: carrier,
    airlineName: String(pick(record(raw.carrier), ['name']) ?? pick(raw, ['airlineName']) ?? carrier),
    flightNumber: number.startsWith(carrier) ? number : `${carrier}${number}`,
    origin: String(pick(record(raw.origin ?? raw.departure), ['code', 'iataCode']) ?? pick(raw, ['origin']) ?? ''),
    destination: String(pick(record(raw.destination ?? raw.arrival), ['code', 'iataCode']) ?? pick(raw, ['destination']) ?? ''),
    departAt,
    arriveAt,
    durationMinutes: durationMinutes(departAt, arriveAt, pick(raw, ['duration'])),
    aircraft: pick<string>(raw, ['equipment', 'aircraft']),
    cabin,
    bookingClass: pick<string>(raw, ['bookingCode', 'classOfService']),
    stops: Number(pick(raw, ['numberOfStops', 'stops']) ?? 0),
  };
}

export function normalizeTravelportOffer(raw: Record<string, unknown>, cabin: CabinClass, tripType: string, currency: string): NormalizedOffer | null {
  const journeys = arr(raw.journeys ?? raw.itineraries ?? raw.slices ?? raw.legs);
  const slices: NormalizedSlice[] = journeys.map((journey, index) => {
    const segments = arr(journey.segments ?? journey.flights ?? journey.legs).map((segment) => segmentFrom(segment, cabin));
    return {
      direction: (index === 0 ? 'OUTBOUND' : index === 1 ? 'INBOUND' : 'MULTI_CITY') as NormalizedSlice['direction'],
      origin: segments[0]?.origin ?? String(pick(journey, ['origin']) ?? ''),
      destination: segments[segments.length - 1]?.destination ?? String(pick(journey, ['destination']) ?? ''),
      departDate: (segments[0]?.departAt ?? '').slice(0, 10),
      durationMinutes: durationMinutes(segments[0]?.departAt, segments[segments.length - 1]?.arriveAt, pick(journey, ['duration'])),
      segments,
    };
  }).filter((slice) => slice.segments.length > 0);
  if (slices.length === 0) return null;

  const price = record(raw.price ?? raw.totalPrice ?? raw.fare);
  const amount = Number(pick(price, ['total', 'amount', 'value', 'grandTotal']) ?? pick(raw, ['totalPrice', 'amount']) ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const currencyCode = String(pick(price, ['currency', 'currencyCode']) ?? currency).toUpperCase();
  const carrier = String(pick(record(raw.validatingCarrier), ['code']) ?? pick(raw, ['validatingCarrierCode']) ?? slices[0].segments[0].airlineCode);
  return {
    supplierCode: 'TRAVELPORT',
    supplierOfferId: String(pick(raw, ['id', 'offerId', 'key', 'catalogOfferId']) ?? `${carrier}-${slices[0].segments[0].flightNumber}-${slices[0].departDate}`),
    tripType: tripType as NormalizedOffer['tripType'],
    cabin,
    currency: currencyCode,
    supplierTotal: roundMoney(amount),
    baseAmount: Number(pick(record(price.base ?? price.baseFare), ['amount', 'value']) ?? 0) || undefined,
    taxAmount: Number(pick(record(price.taxes), ['total', 'amount']) ?? 0) || undefined,
    slices,
    passengers: [],
    baggage: {},
    fareRules: {
      refundable: typeof pick(raw, ['refundable']) === 'boolean' ? Boolean(pick(raw, ['refundable'])) : null,
      changeable: typeof pick(raw, ['changeable']) === 'boolean' ? Boolean(pick(raw, ['changeable'])) : null,
      conditions: arr(raw.fareRules ?? raw.conditions)
        .map((rule) => String(pick(rule, ['text', 'description', 'value']) ?? ''))
        .filter(Boolean),
    },
    expiresAt: isoOrUndefined(pick(raw, ['expiresAt', 'expiry'])) ?? new Date(Date.now() + 20 * 60_000).toISOString(),
    seatsRemaining: Number(pick(raw, ['seatsAvailable', 'availableSeats']) ?? 0) || null,
    validatingAirlines: [carrier],
    raw,
  };
}

function mapBooking(payload: unknown, fallback: string): SupplierOrderResult {
  const root = record(payload);
  const booking = record(root.booking ?? root.reservation ?? root.data ?? root);
  const pnr = String(pick(booking, ['locatorCode', 'pnr', 'recordLocator', 'confirmationId']) ?? '');
  const id = String(pick(booking, ['id', 'bookingId', 'workbenchId']) ?? pnr ?? fallback);
  const tickets = arr(booking.tickets ?? booking.documents)
    .map((ticket, index) => ({
      passengerIndex: index,
      passengerName: String(pick(ticket, ['passengerName', 'name']) ?? ''),
      ticketNumber: String(pick(ticket, ['number', 'ticketNumber', 'documentNumber']) ?? ''),
      pnr: pnr || undefined,
      airlineCode: String(pick(ticket, ['carrier', 'airlineCode']) ?? 'UN'),
    }))
    .filter((ticket) => ticket.ticketNumber);
  const status = String(pick(booking, ['status', 'bookingStatus']) ?? (tickets.length ? 'TICKETED' : 'RESERVED')).toUpperCase();
  return {
    supplierOrderId: id,
    supplierBookingRef: pnr || id,
    pnr: pnr || undefined,
    status,
    ticketed: tickets.length > 0,
    tickets,
    totalAmount: Number(pick(record(booking.price), ['total', 'amount']) ?? 0) || undefined,
    currency: pick<string>(record(booking.price), ['currency']),
    raw: payload,
  };
}

export const travelportAdapter: SupplierAdapter = {
  code: 'TRAVELPORT',
  contractNotes:
    'TripServices REST contract (search/price/book/ticket/cancel). Requires a Travelport agency account plus IATA/ARC '
    + 'ticketing accreditation; gateway host and paths come with the credentials and are configurable. Coverage for '
    + 'Nigerian domestic carriers depends on the agency PCC entitlements and must be probed.',
  credentialFields: [
    { name: 'baseUrl', label: 'Gateway base URL', required: true, secret: false, placeholder: 'https://api.travelport.com' },
    { name: 'clientId', label: 'Client ID', required: true, secret: true },
    { name: 'clientSecret', label: 'Client secret', required: true, secret: true },
    { name: 'pcc', label: 'PCC / branch code', required: false, secret: false },
    { name: 'searchPath', label: 'Search path', required: false, secret: false, placeholder: '/air/search' },
    { name: 'pricePath', label: 'Price path', required: false, secret: false, placeholder: '/air/price' },
    { name: 'bookPath', label: 'Book path', required: false, secret: false, placeholder: '/air/book' },
    { name: 'ticketPath', label: 'Ticket path', required: false, secret: false, placeholder: '/air/ticket' },
    { name: 'cancelPath', label: 'Cancel path', required: false, secret: false, placeholder: '/air/cancel' },
  ],

  async search(ctx, query) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: ctx.credentials.searchPath ?? '/air/search',
      headers,
      body: {
        journeys: query.slices.map((slice) => ({
          origin: slice.origin,
          destination: slice.destination,
          departureDate: slice.date,
        })),
        passengers: [
          { type: 'ADT', count: query.adults },
          ...(query.children ? [{ type: 'CHD', count: query.children }] : []),
          ...(query.infants ? [{ type: 'INF', count: query.infants }] : []),
        ],
        cabin: CABIN[query.cabin],
        currency: query.currency ?? 'NGN',
        ...(query.airlineCode ? { preferredCarriers: [query.airlineCode] } : {}),
        ...(query.directOnly ? { directOnly: true } : {}),
        ...(query.maxConnections !== undefined ? { maxConnections: query.maxConnections } : {}),
      },
      operation: 'air_search',
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    const root = record(response.data);
    const offersRaw = arr(root.offers ?? root.flights ?? root.searchResults ?? root.itineraries ?? record(root.data).offers);
    return offersRaw
      .map((offer) => normalizeTravelportOffer(offer, query.cabin, query.tripType, query.currency ?? 'NGN'))
      .filter((offer): offer is NormalizedOffer => Boolean(offer));
  },

  async price(ctx, offer) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: ctx.credentials.pricePath ?? '/air/price',
      headers,
      body: { offerId: offer.supplierOfferId, offer: offer.raw, currency: offer.currency },
      operation: 'air_price',
    });
    const root = record(response.data);
    const priced = root.offer ?? root.pricedOffer ?? root.data;
    const normalized = normalizeTravelportOffer(record(priced), offer.cabin, offer.tripType, offer.currency);
    if (!normalized) {
      const error = extractProviderError(response.data);
      throw createError(409, 'OFFER_UNAVAILABLE', `Travelport could not reprice the offer${error ? `: ${error}` : ''}`);
    }
    normalized.supplierOfferId = offer.supplierOfferId;
    return normalized;
  },

  async book(ctx, input) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: ctx.credentials.bookPath ?? '/air/book',
      headers,
      body: {
        offerId: input.offer.supplierOfferId,
        offer: input.offer.raw,
        passengers: input.passengers.map((passenger) => ({
          type: passenger.type === 'ADULT' ? 'ADT' : passenger.type === 'CHILD' ? 'CHD' : 'INF',
          firstName: passenger.firstName,
          lastName: passenger.lastName,
          dateOfBirth: passenger.dateOfBirth,
          gender: passenger.gender ?? 'M',
          email: passenger.email ?? input.contact.email,
          phone: passenger.phone ?? input.contact.phone,
          ...(passenger.passportNumber
            ? { passport: { number: passenger.passportNumber, expiry: passenger.passportExpiry, country: passenger.passportIssuingCountry ?? 'NG' } }
            : {}),
        })),
        contact: input.contact,
        reference: input.idempotencyKey,
      },
      operation: 'air_book',
      retryable: true,
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    return mapBooking(response.data, input.idempotencyKey);
  },

  async issueTicket(ctx, order) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: ctx.credentials.ticketPath ?? '/air/ticket',
      headers,
      body: {
        bookingId: order.supplierOrderId,
        locatorCode: order.pnr,
        formOfPayment: { type: 'agency', reference: ctx.credentials.pcc },
        reference: order.supplierOrderId,
      },
      operation: 'air_ticket',
      retryable: true,
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    const issued = mapBooking(response.data, order.supplierOrderId);
    return { ...order, ...issued, ticketed: issued.tickets.length > 0, raw: { book: order.raw, ticket: response.data } };
  },

  async getOrder(ctx, supplierOrderId) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      path: `${ctx.credentials.bookPath ?? '/air/book'}/${encodeURIComponent(supplierOrderId)}`,
      headers,
      operation: 'air_booking_get',
    });
    return mapBooking(response.data, supplierOrderId);
  },

  async cancel(ctx, input) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: ctx.credentials.cancelPath ?? '/air/cancel',
      headers,
      body: { bookingId: input.order.supplierOrderId, locatorCode: input.order.pnr, reason: input.reason },
      operation: 'air_cancel',
    });
    const root = record(response.data);
    const refund = Number(pick(record(root.refund), ['amount', 'total']) ?? pick(root, ['refundAmount']) ?? 0);
    return {
      status: String(pick(root, ['status']) ?? 'CANCELLED').toUpperCase(),
      supplierReference: String(pick(root, ['cancellationId', 'id']) ?? input.order.supplierOrderId),
      refundAmount: Number.isFinite(refund) ? refund : 0,
      currency: String(pick(record(root.refund), ['currency']) ?? input.order.offer.currency),
      refundable: refund > 0,
      raw: response.data,
    };
  },

  async health(ctx) {
    const started = Date.now();
    try {
      await accessToken(ctx);
      return { ok: true, latencyMs: Date.now() - started, detail: 'OAuth token acquired' };
    } catch (error) {
      return { ok: false, latencyMs: Date.now() - started, detail: error instanceof Error ? error.message : 'health check failed' };
    }
  },
};
