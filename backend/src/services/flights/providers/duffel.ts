// ============================================================
// Duffel — NDC / GDS / LCC flight supplier adapter
//
// Contract: https://duffel.com/docs/api (Duffel-Version: v2)
//   POST /air/offer_requests            — search
//   GET  /air/offers/:id                — reprice / refresh an offer
//   POST /air/orders                    — book + ticket (instant, balance payment)
//   GET  /air/orders/:id                — retrieve / reconcile
//   POST /air/order_cancellations       — cancel (+ confirm for refund)
//   POST /air/order_change_requests     — reschedule
//   GET  /air/airlines                  — coverage probe
//
// Test mode is selected by the token prefix (`duffel_test_`). The
// adapter never guesses: a test token against live mode (or vice
// versa) fails closed with SUPPLIER_AUTH_FAILED.
// ============================================================

import { createError } from '../../../middleware/errorHandler.js';
import { supplierRequest, isoOrUndefined, durationMinutes, roundMoney } from '../http.js';
import type {
  CabinClass,
  FlightSearchQuery,
  NormalizedOffer,
  NormalizedSegment,
  NormalizedSlice,
  PassengerInput,
  SupplierAdapter,
  SupplierBookingInput,
  SupplierCancelResult,
  SupplierContext,
  SupplierHealth,
  SupplierOrderResult,
  SupplierRescheduleResult,
  SupplierTicket,
} from '../types.js';

const CABIN_MAP: Record<CabinClass, string> = {
  ECONOMY: 'economy',
  PREMIUM_ECONOMY: 'premium_economy',
  BUSINESS: 'business',
  FIRST: 'first',
};

const TITLE_MAP: Record<string, string> = {
  MR: 'mr', MRS: 'mrs', MS: 'ms', MISS: 'miss', DR: 'dr',
};

interface DuffelSegment {
  origin?: { iata_code?: string; name?: string; city_name?: string };
  destination?: { iata_code?: string; name?: string; city_name?: string };
  departing_at?: string;
  arriving_at?: string;
  duration?: string;
  marketing_carrier?: { iata_code?: string; name?: string };
  marketing_carrier_flight_number?: string;
  operating_carrier?: { iata_code?: string; name?: string };
  aircraft?: { name?: string };
  fare_basis_code?: string;
  passengers?: Array<{
    passenger_id?: string;
    baggages?: Array<{ type?: string; quantity?: number }>;
    cabin_class_marketing_name?: string;
  }>;
}

interface DuffelOffer {
  id: string;
  total_amount?: string;
  tax_amount?: string;
  base_amount?: string;
  total_currency?: string;
  expires_at?: string;
  owner?: { iata_code?: string; name?: string; logo_symbol_url?: string };
  slices?: Array<{
    origin?: { iata_code?: string; name?: string };
    destination?: { iata_code?: string; name?: string };
    duration?: string;
    segments?: DuffelSegment[];
  }>;
  passengers?: Array<{ id?: string; type?: string }>;
  conditions?: {
    refund_before_departure?: { allowed?: boolean; penalty_amount?: string; penalty_currency?: string };
    change_before_departure?: { allowed?: boolean; penalty_amount?: string; penalty_currency?: string };
  };
  available_services?: Array<{ id?: string; type?: string; total_amount?: string; total_currency?: string; metadata?: { name?: string } }>;
  number_of_bookable_seats?: number;
  private_fares?: unknown;
}

interface DuffelOrder {
  id: string;
  booking_reference?: string;
  total_amount?: string;
  total_currency?: string;
  ticketing_status?: string;
  passengers?: Array<{ id?: string; given_name?: string; family_name?: string; infant_passenger_id?: string }>;
  documents?: Array<{ type?: string; unique_identifier?: string; passenger_ids?: string[] }>;
  slices?: DuffelOffer['slices'];
  payments?: unknown;
}

function headers(ctx: SupplierContext): Record<string, string> {
  const token = ctx.credentials.accessToken ?? ctx.credentials.token;
  if (!token) {
    throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'Duffel access token is not configured');
  }
  const isTest = token.startsWith('duffel_test_');
  const isLive = token.startsWith('duffel_live_');
  if (ctx.supplier.environment === 'live' && isTest) {
    throw createError(409, 'SUPPLIER_ENV_MISMATCH', 'A Duffel test token cannot be used with the supplier in live mode');
  }
  if (ctx.supplier.environment !== 'live' && isLive) {
    throw createError(409, 'SUPPLIER_ENV_MISMATCH', 'A Duffel live token cannot be used with the supplier in sandbox mode');
  }
  return {
    Authorization: `Bearer ${token}`,
    'Duffel-Version': ctx.credentials.version || 'v2',
  };
}

function passengerType(type: string | undefined): 'adult' | 'child' | 'infant_without_seat' {
  if (type === 'child') return 'child';
  if (type === 'infant_without_seat' || type === 'infant') return 'infant_without_seat';
  return 'adult';
}

function mapBaggage(segment: DuffelSegment | undefined): Record<string, string> {
  const bags = segment?.passengers?.[0]?.baggages ?? [];
  const out: Record<string, string> = {};
  for (const bag of bags) {
    if (!bag.type) continue;
    const label = bag.type === 'checked' ? 'Checked baggage' : bag.type === 'carry_on' ? 'Cabin baggage' : bag.type;
    out[label] = bag.quantity ? `${bag.quantity} piece(s)` : 'Included';
  }
  return out;
}

function mapSlice(
  slice: NonNullable<DuffelOffer['slices']>[number],
  index: number,
  cabin: CabinClass,
): NormalizedSlice {
  const segments: NormalizedSegment[] = (slice.segments ?? []).map((seg) => {
    const departAt = isoOrUndefined(seg.departing_at) ?? new Date().toISOString();
    const arriveAt = isoOrUndefined(seg.arriving_at) ?? departAt;
    const carrierCode = seg.marketing_carrier?.iata_code ?? seg.operating_carrier?.iata_code ?? 'UN';
    const carrierName = seg.marketing_carrier?.name ?? seg.operating_carrier?.name ?? carrierCode;
    const baggage = mapBaggage(seg);
    return {
      airlineCode: carrierCode,
      airlineName: carrierName,
      flightNumber: `${carrierCode}${seg.marketing_carrier_flight_number ?? ''}`,
      operatingAirlineCode: seg.operating_carrier?.iata_code,
      operatingAirlineName: seg.operating_carrier?.name,
      origin: seg.origin?.iata_code ?? '',
      destination: seg.destination?.iata_code ?? '',
      originName: seg.origin?.name,
      destinationName: seg.destination?.name,
      departAt,
      arriveAt,
      durationMinutes: durationMinutes(departAt, arriveAt, seg.duration),
      aircraft: seg.aircraft?.name,
      cabin,
      fareBasis: seg.fare_basis_code,
      baggage: {
        checked: baggage['Checked baggage'] ?? null,
        cabin: baggage['Cabin baggage'] ?? null,
      },
      stops: 0,
    };
  });
  const first = segments[0];
  const last = segments[segments.length - 1];
  return {
    direction: index === 0 ? 'OUTBOUND' : index === 1 ? 'INBOUND' : 'MULTI_CITY',
    origin: slice.origin?.iata_code ?? first?.origin ?? '',
    destination: slice.destination?.iata_code ?? last?.destination ?? '',
    departDate: (first?.departAt ?? new Date().toISOString()).slice(0, 10),
    durationMinutes: durationMinutes(first?.departAt, last?.arriveAt, slice.duration),
    segments: segments.map((s, i) => ({ ...s, stops: i === 0 ? Math.max(0, segments.length - 1) : 0 })),
  };
}

export function normalizeDuffelOffer(offer: DuffelOffer, query: { cabin: CabinClass; tripType: string }): NormalizedOffer {
  const slices = (offer.slices ?? []).map((slice, index) => mapSlice(slice, index, query.cabin));
  const airlineCode = offer.owner?.iata_code ?? slices[0]?.segments[0]?.airlineCode ?? 'UN';
  const conditions: string[] = [];
  const refund = offer.conditions?.refund_before_departure;
  const change = offer.conditions?.change_before_departure;
  if (refund) {
    conditions.push(refund.allowed
      ? `Refundable before departure${refund.penalty_amount ? ` (penalty ${refund.penalty_amount} ${refund.penalty_currency ?? ''})` : ''}`
      : 'Non-refundable before departure');
  }
  if (change) {
    conditions.push(change.allowed
      ? `Changes allowed before departure${change.penalty_amount ? ` (penalty ${change.penalty_amount} ${change.penalty_currency ?? ''})` : ''}`
      : 'Changes not permitted before departure');
  }
  const baggage = mapBaggage(offer.slices?.[0]?.segments?.[0]);
  const passengerCounts = (offer.passengers ?? []).reduce<Record<string, number>>((acc, p) => {
    const type = passengerType(p.type);
    acc[type] = (acc[type] ?? 0) + 1;
    return acc;
  }, {});

  return {
    supplierCode: 'DUFFEL',
    supplierOfferId: offer.id,
    tripType: query.tripType as NormalizedOffer['tripType'],
    cabin: query.cabin,
    currency: String(offer.total_currency ?? 'NGN').toUpperCase(),
    supplierTotal: roundMoney(Number(offer.total_amount ?? 0)),
    baseAmount: offer.base_amount ? roundMoney(Number(offer.base_amount)) : undefined,
    taxAmount: offer.tax_amount ? roundMoney(Number(offer.tax_amount)) : undefined,
    slices,
    passengers: Object.entries(passengerCounts).map(([type, count]) => ({
      type: type === 'infant_without_seat' ? 'INFANT' : type === 'child' ? 'CHILD' : 'ADULT',
      count,
    })),
    fareBrand: offer.owner?.name,
    baggage,
    fareRules: {
      refundable: refund?.allowed ?? null,
      changeable: change?.allowed ?? null,
      conditions,
    },
    expiresAt: isoOrUndefined(offer.expires_at) ?? new Date(Date.now() + 15 * 60_000).toISOString(),
    seatsRemaining: offer.number_of_bookable_seats ?? null,
    validatingAirlines: [airlineCode],
    ancillaries: (offer.available_services ?? [])
      .filter((service) => service.id)
      .map((service) => ({
        id: String(service.id),
        type: String(service.type ?? 'baggage'),
        description: service.metadata?.name,
        amount: service.total_amount ? Number(service.total_amount) : undefined,
        currency: service.total_currency,
      })),
    raw: offer,
  };
}

function mapOrder(order: DuffelOrder, passengerNames: string[]): SupplierOrderResult {
  const tickets: SupplierTicket[] = [];
  const rawPassengers = order.passengers ?? [];
  for (const document of order.documents ?? []) {
    if (!document.unique_identifier) continue;
    for (const passengerId of document.passenger_ids ?? []) {
      const index = rawPassengers.findIndex((p) => p.id === passengerId);
      const passenger = index >= 0 ? rawPassengers[index] : undefined;
      tickets.push({
        passengerIndex: Math.max(0, index),
        passengerName: passenger ? `${passenger.given_name ?? ''} ${passenger.family_name ?? ''}`.trim() : (passengerNames[index] ?? 'Passenger'),
        ticketNumber: document.unique_identifier,
        pnr: order.booking_reference,
        airlineCode: 'UN',
      });
    }
  }
  return {
    supplierOrderId: order.id,
    supplierBookingRef: order.booking_reference,
    pnr: order.booking_reference,
    status: String(order.ticketing_status ?? 'pending').toUpperCase(),
    ticketed: order.ticketing_status === 'ticketed',
    tickets,
    totalAmount: order.total_amount ? Number(order.total_amount) : undefined,
    currency: order.total_currency,
    raw: order,
  };
}

function toDuffelPassengers(offer: NormalizedOffer, passengers: PassengerInput[]) {
  const raw = offer.raw as DuffelOffer;
  const offerPassengers = raw.passengers ?? [];
  const adults = offerPassengers.filter((p) => passengerType(p.type) === 'adult');
  let adultCursor = 0;
  return passengers.map((passenger, index) => {
    const match = offerPassengers[index];
    const isInfant = passengerType(passenger.type) === 'infant_without_seat';
    const base: Record<string, unknown> = {
      id: match?.id,
      given_name: passenger.firstName,
      family_name: passenger.lastName,
      born_on: passenger.dateOfBirth,
      title: TITLE_MAP[String(passenger.title ?? 'MR').toUpperCase()] ?? 'mr',
      gender: String(passenger.gender ?? 'M').toLowerCase().startsWith('f') ? 'f' : 'm',
      email: passenger.email,
      phone_number: passenger.phone,
    };
    if (isInfant) {
      const accompanyingAdult = adults[adultCursor] ?? adults[0];
      adultCursor += 1;
      if (accompanyingAdult?.id) base.infant_passenger_id = accompanyingAdult.id;
    }
    return base;
  });
}

export const duffelAdapter: SupplierAdapter = {
  code: 'DUFFEL',
  contractNotes:
    'Duffel v2. Test mode (duffel_test_) exposes Duffel Airways only, so airline coverage cannot be proven in that mode. '
    + 'Live mode requires an approved Duffel account; coverage for Nigerian domestic carriers must be probed with '
    + '`npm run flights:verify` before enabling them in the storefront.',
  credentialFields: [
    { name: 'accessToken', label: 'Access token', required: true, secret: true, placeholder: 'duffel_test_… or duffel_live_…' },
    { name: 'version', label: 'API version', required: false, secret: false, placeholder: 'v2' },
    { name: 'baseUrl', label: 'Base URL', required: false, secret: false, placeholder: 'https://api.duffel.com' },
  ],

  async search(ctx, query) {
    const slices = query.slices.map((slice) => ({
      origin: slice.origin,
      destination: slice.destination,
      departure_date: slice.date,
    }));
    const passengers: Array<Record<string, string>> = [];
    for (let i = 0; i < query.adults; i += 1) passengers.push({ type: 'adult' });
    for (let i = 0; i < query.children; i += 1) passengers.push({ type: 'child' });
    for (let i = 0; i < query.infants; i += 1) passengers.push({ type: 'infant_without_seat' });

    const body = {
      data: {
        slices,
        passengers,
        cabin_class: CABIN_MAP[query.cabin],
        ...(query.maxConnections !== undefined ? { max_connections: query.maxConnections } : {}),
        ...(query.airlineCode ? { airline_credit_ids: [] } : {}),
      },
    };
    const response = await supplierRequest<{ data?: { offers?: DuffelOffer[]; id?: string } }>(ctx, {
      method: 'POST',
      path: '/air/offer_requests',
      query: { return_offers: 'true', supplier_timeout: Math.min(20000, ctx.supplier.timeoutMs - 1000) },
      headers: headers(ctx),
      body,
      operation: 'offer_request',
    });
    const offers = response.data?.data?.offers ?? [];
    return offers
      .map((offer) => normalizeDuffelOffer(offer, { cabin: query.cabin, tripType: query.tripType }))
      .filter((offer) => {
        if (query.directOnly && offer.slices.some((s) => s.segments.length > 1)) return false;
        if (query.airlineCode && !offer.slices.some((s) => s.segments.some((seg) => seg.airlineCode === query.airlineCode))) return false;
        return offer.supplierTotal > 0;
      });
  },

  async price(ctx, offer) {
    const response = await supplierRequest<{ data?: DuffelOffer }>(ctx, {
      path: `/air/offers/${encodeURIComponent(offer.supplierOfferId)}`,
      query: { return_available_services: 'true' },
      headers: headers(ctx),
      operation: 'offer_price',
      retryable: true,
    });
    if (!response.data?.data) {
      throw createError(409, 'OFFER_UNAVAILABLE', 'Duffel offer is no longer available');
    }
    return normalizeDuffelOffer(response.data.data, {
      cabin: offer.cabin,
      tripType: offer.tripType,
    });
  },

  async book(ctx, input: SupplierBookingInput) {
    const offer = input.offer;
    const rawOffer = offer.raw as DuffelOffer;
    const body = {
      data: {
        type: 'instant',
        selected_offers: [offer.supplierOfferId],
        passengers: toDuffelPassengers(offer, input.passengers),
        payments: [
          {
            type: 'balance',
            amount: Number(offer.supplierTotal).toFixed(2),
            currency: offer.currency,
          },
        ],
        ...(input.clientIp ? {} : {}),
      },
    };
    const response = await supplierRequest<{ data?: DuffelOrder }>(ctx, {
      method: 'POST',
      path: '/air/orders',
      headers: {
        ...headers(ctx),
        'Idempotency-Key': input.idempotencyKey,
        ...(input.clientIp ? { 'x-duffel-device-ip': input.clientIp } : {}),
        ...(input.userAgent ? { 'x-duffel-device-user-agent': input.userAgent } : {}),
      },
      body,
      operation: 'order_create',
      retryable: true,
    });
    if (!response.data?.data) {
      throw createError(502, 'SUPPLIER_ORDER_FAILED', 'Duffel returned no order');
    }
    const order = response.data.data;
    const names = input.passengers.map((p) => `${p.firstName} ${p.lastName}`.trim());
    const result = mapOrder(order, names);
    // Attach real airline codes from the offer's slices to the tickets.
    const airlineCode = rawOffer.owner?.iata_code ?? offer.slices[0]?.segments[0]?.airlineCode ?? 'UN';
    result.tickets = result.tickets.map((ticket, index) => ({
      ...ticket,
      airlineCode,
      flightNumber: offer.slices[0]?.segments[0]?.flightNumber,
      passengerIndex: index,
    }));
    return result;
  },

  async getOrder(ctx, supplierOrderId) {
    const response = await supplierRequest<{ data?: DuffelOrder }>(ctx, {
      path: `/air/orders/${encodeURIComponent(supplierOrderId)}`,
      headers: headers(ctx),
      operation: 'order_get',
      retryable: true,
    });
    if (!response.data?.data) throw createError(404, 'SUPPLIER_ORDER_NOT_FOUND', 'Duffel order not found');
    return mapOrder(response.data.data, []);
  },

  async cancel(ctx, input) {
    const created = await supplierRequest<{ data?: { id?: string; refund_amount?: string; refund_currency?: string; status?: string } }>(ctx, {
      method: 'POST',
      path: '/air/order_cancellations',
      headers: headers(ctx),
      body: { data: { order_id: input.order.supplierOrderId } },
      operation: 'order_cancel_create',
    });
    const cancellation = created.data?.data;
    if (!cancellation?.id) throw createError(502, 'SUPPLIER_CANCEL_FAILED', 'Duffel did not create a cancellation');
    const confirmed = await supplierRequest<{ data?: { id?: string; refund_amount?: string; refund_currency?: string; status?: string } }>(ctx, {
      method: 'POST',
      path: `/air/order_cancellations/${encodeURIComponent(cancellation.id)}/actions/confirm`,
      headers: headers(ctx),
      body: { data: {} },
      operation: 'order_cancel_confirm',
    });
    const result = confirmed.data?.data ?? cancellation;
    const refundAmount = Number(result.refund_amount ?? cancellation.refund_amount ?? 0);
    const raw = result as unknown as Record<string, unknown>;
    const currency = String(result.refund_currency ?? raw['refund_currency'] ?? input.order.offer.currency);
    const status = String(raw['status'] ?? 'cancelled').toUpperCase();
    return {
      status,
      supplierReference: String(result.id ?? cancellation.id),
      refundAmount: Number.isFinite(refundAmount) ? refundAmount : 0,
      currency,
      refundable: refundAmount > 0,
      raw: result,
    } satisfies SupplierCancelResult;
  },

  async reschedule(ctx, input) {
    const fromSlices = input.order.offer.raw as DuffelOffer;
    const toSlices = input.newOffer.raw as DuffelOffer;
    const created = await supplierRequest<{ data?: { id?: string; order_id?: string } }>(ctx, {
      method: 'POST',
      path: '/air/order_change_requests',
      headers: headers(ctx),
      body: {
        data: {
          order_id: input.order.supplierOrderId,
          slices: {
            remove: (fromSlices.slices ?? []).map((s) => ({ slice_id: (s as { id?: string }).id })),
            add: (toSlices.slices ?? []).map((s) => ({ origin: s.origin?.iata_code, destination: s.destination?.iata_code })),
          },
        },
      },
      operation: 'order_change_request',
    });
    const changeRequest = created.data?.data;
    if (!changeRequest?.id) throw createError(502, 'SUPPLIER_RESCHEDULE_FAILED', 'Duffel did not create an order change request');
    const confirmed = await supplierRequest<{ data?: { id?: string; order_id?: string } }>(ctx, {
      method: 'POST',
      path: `/air/order_changes/${encodeURIComponent(changeRequest.id)}/actions/confirm`,
      headers: headers(ctx),
      body: {
        data: {
          payments: [{ type: 'balance', amount: Number(input.newOffer.supplierTotal).toFixed(2), currency: input.newOffer.currency }],
        },
      },
      operation: 'order_change_confirm',
    });
    const change = confirmed.data?.data;
    return {
      status: 'RESCHEDULED',
      supplierOrderId: String(change?.order_id ?? change?.id ?? changeRequest.id),
      pnr: input.order.pnr,
      newOffer: input.newOffer,
      raw: change ?? changeRequest,
    } satisfies SupplierRescheduleResult;
  },

  async health(ctx) {
    const started = Date.now();
    try {
      await supplierRequest(ctx, {
        path: '/air/airlines',
        query: { limit: 1 },
        headers: headers(ctx),
        operation: 'health',
        retryable: true,
      });
      return { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        detail: error instanceof Error ? error.message : 'health check failed',
      } satisfies SupplierHealth;
    }
  },

  async listAirlines(ctx) {
    const out: Array<{ code: string; name: string }> = [];
    let after: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const response = await supplierRequest<{ data?: Array<{ iata_code?: string; name?: string }> }>(ctx, {
        path: '/air/airlines',
        query: { limit: 200, ...(after ? { after } : {}) },
        headers: headers(ctx),
        operation: 'airlines_list',
      });
      for (const airline of response.data?.data ?? []) {
        if (airline.iata_code && airline.name) out.push({ code: airline.iata_code, name: airline.name });
      }
      const raw = response.data as unknown as { meta?: { after?: string | null } };
      after = raw.meta?.after ?? undefined;
      if (!after) break;
    }
    return out;
  },
};
