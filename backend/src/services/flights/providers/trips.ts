// ============================================================
// Trips.ng — Nigerian airline vending / ticketing system
//
// Documented contract (developer.tripsafrica.co):
//   POST /api/Flight/Domestic/SearchFlight        domestic search
//   POST /api/Flight/SearchFlight                 international search
//   POST /api/Flight/Domestic/ConfirmTicketPrice  hold + price confirm
//   POST /api/Flight/ConfirmTicketPrice           international hold
//   POST /api/ticketing/issue                     issue the ticket (PNR)
//   GET  /api/Flight/MyBookings?pnr=…             booking lookup
//   GET  /api/Flight/GetBookingStatus             re-query
//   POST /api/Flight/CancelFlight                 cancel
//
// Headers: `Authorization: Bearer <token>` and `MerchantCode: <code>`.
// Request/response field names below follow the published samples
// (PascalCase payloads, `SessionId`, `ResultList[].ResultList[]`,
// `ConfirmationCode`, `TicketTimeLimit`, `Pnr`, `BookingStatus`).
//
// This is the only supplier in the catalogue whose public docs
// explicitly cover Nigerian DOMESTIC ticketing, which is why it is
// the recommended alternative for Air Peace / Ibom Air / United
// Nigeria / Aero Contractors if the GDS/NDC aggregators do not
// return those carriers. Coverage still has to be proven per airline.
// ============================================================

import { createError } from '../../../middleware/errorHandler.js';
import { supplierRequest, durationMinutes, isoOrUndefined, roundMoney } from '../http.js';
import type {
  CabinClass,
  FlightSearchQuery,
  NormalizedOffer,
  NormalizedSegment,
  NormalizedSlice,
  PassengerInput,
  SupplierAdapter,
  SupplierContext,
  SupplierOrderResult,
  SupplierTicket,
} from '../types.js';

const CLASS_NAME: Record<CabinClass, string> = {
  ECONOMY: 'Economy',
  PREMIUM_ECONOMY: 'Premium Economy',
  BUSINESS: 'Business',
  FIRST: 'First',
};

const CABIN_FROM: Record<string, CabinClass> = {
  ECONOMY: 'ECONOMY',
  'PREMIUM ECONOMY': 'PREMIUM_ECONOMY',
  PREMIUM_ECONOMY: 'PREMIUM_ECONOMY',
  BUSINESS: 'BUSINESS',
  FIRST: 'FIRST',
};

function headers(ctx: SupplierContext): Record<string, string> {
  const token = ctx.credentials.bearerToken ?? ctx.credentials.token;
  const merchant = ctx.credentials.merchantCode;
  if (!token || !merchant) {
    throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'Trips bearerToken and merchantCode are required');
  }
  return { Authorization: `Bearer ${token}`, MerchantCode: merchant };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function pick<T = unknown>(obj: Record<string, unknown>, keys: string[]): T | undefined {
  for (const key of keys) {
    const value = obj[key];
    if (value !== undefined && value !== null && value !== '') return value as T;
  }
  return undefined;
}

/** Flatten `ResultList[].ResultList[]` (the documented pagination nesting). */
export function flattenTripsResults(payload: unknown): Array<Record<string, unknown>> {
  const root = record(payload);
  const top = pick<unknown[]>(root, ['ResultList', 'resultList', 'Results']) ?? [];
  const out: Array<Record<string, unknown>> = [];
  for (const group of top) {
    const groupRecord = record(group);
    const inner = pick<unknown[]>(groupRecord, ['ResultList', 'resultList', 'Results']);
    if (Array.isArray(inner)) out.push(...inner.map(record));
    else if (Object.keys(groupRecord).length) out.push(groupRecord);
  }
  return out;
}

function tripsSessionId(payload: unknown): string | undefined {
  const root = record(payload);
  const direct = pick<string>(root, ['SessionId', 'sessionId', 'SessionID']);
  if (direct) return direct;
  for (const group of (pick<unknown[]>(root, ['ResultList']) ?? [])) {
    const nested = pick<Record<string, unknown>>(record(group), ['Properties']);
    const value = nested ? pick<string>(record(nested), ['TripsSessionId', 'SessionId']) : undefined;
    if (value) return value;
  }
  return undefined;
}

function segmentFromFlightEntry(entry: Record<string, unknown>, cabin: CabinClass): NormalizedSegment {
  const departAt = isoOrUndefined(pick(entry, ['DepartureDate', 'DepartureDateTime'])) ?? new Date().toISOString();
  const arriveAt = isoOrUndefined(pick(entry, ['ArrivalDate', 'ArrivalDateTime'])) ?? departAt;
  const carrier = String(pick(entry, ['MarketingAirlineCode', 'OperatingAirlineCode', 'AirlineCode']) ?? 'UN');
  const number = String(pick(entry, ['FlightNumber']) ?? '');
  const baggageRaw = pick<string>(entry, ['Baggages', 'Baggage']);
  return {
    airlineCode: carrier,
    airlineName: String(pick(entry, ['MarketingAirlineName', 'OperatingAirlineName', 'AirlineName']) ?? carrier),
    flightNumber: number ? `${carrier}${number}` : carrier,
    operatingAirlineCode: pick<string>(entry, ['OperatingAirlineCode']),
    operatingAirlineName: pick<string>(entry, ['OperatingAirlineName']),
    origin: String(pick(entry, ['DepartureAirportCode', 'OriginLocationCode']) ?? ''),
    destination: String(pick(entry, ['ArrivalAirportCode', 'DestinationLocationCode']) ?? ''),
    originName: pick<string>(entry, ['DepartureAirportName']),
    destinationName: pick<string>(entry, ['ArrivalAirportName']),
    departAt,
    arriveAt,
    durationMinutes: durationMinutes(departAt, arriveAt, pick(entry, ['FlightDuration', 'TotalDuration', 'Duration'])),
    aircraft: pick<string>(entry, ['Aircraft', 'AircraftType']),
    cabin: CABIN_FROM[String(pick(entry, ['FlightClass', 'Cabin', 'ClassName']) ?? '').toUpperCase()] ?? cabin,
    bookingClass: pick<string>(entry, ['BookingCode', 'ClassCode']),
    fareBasis: pick<string>(entry, ['FareBasis']),
    baggage: baggageRaw ? { checked: baggageRaw, cabin: null } : undefined,
    stops: Number(pick(entry, ['StopOvers', 'Stops']) ?? 0),
  };
}

function normalizeTripsResult(
  result: Record<string, unknown>,
  index: number,
  query: { cabin: CabinClass; tripType: string; currency: string; sessionId?: string },
): NormalizedOffer | null {
  const details = (pick<unknown[]>(result, ['FlightDetails', 'flights']) ?? []).map(record);
  const segments = details.flatMap((detail) => {
    const entries = (pick<unknown[]>(detail, ['FlightEntries', 'Segments']) ?? []).map(record);
    if (entries.length) return entries.map((entry) => segmentFromFlightEntry(entry, query.cabin));
    return [segmentFromFlightEntry(detail, query.cabin)];
  });
  if (segments.length === 0) return null;

  const slices: NormalizedSlice[] = [{
    direction: 'OUTBOUND',
    origin: segments[0].origin,
    destination: segments[segments.length - 1].destination,
    departDate: segments[0].departAt.slice(0, 10),
    durationMinutes: durationMinutes(segments[0].departAt, segments[segments.length - 1].arriveAt),
    segments,
  }];

  const total = Number(pick(result, ['TotalFare', 'TotalPrice', 'Price']) ?? 0);
  const serviceCharge = Number(pick(result, ['TotalServiceCharge']) ?? 0);
  if (!Number.isFinite(total) || total <= 0) return null;

  const properties = record(pick(result, ['Properties']));
  const passengerFares = (pick<unknown[]>(result, ['PassengerFares']) ?? []).map(record);
  const fareRules = (pick<unknown[]>(result, ['TicketRules', 'FlightRules']) ?? []) as unknown[];

  return {
    supplierCode: 'TRIPS',
    supplierOfferId: JSON.stringify({
      sessionId: query.sessionId,
      agentId: pick(result, ['AgentId']),
      gdsId: pick(result, ['GDSId', 'GdsId']),
      combinationId: pick(properties, ['CombinationID']) ?? 0,
      recommendationId: pick(properties, ['RecommendationID']) ?? 0,
      flightRouteIndex: pick(result, ['FlightRouteIndex']) ?? 0,
      gdsSessionId: pick(properties, ['GdsSessionId']),
      gdsCombinationId: pick(properties, ['GdsCombinationID']),
      gdsRecommendationId: pick(properties, ['GdsRecommendationID']),
    }),
    tripType: query.tripType as NormalizedOffer['tripType'],
    cabin: query.cabin,
    currency: String(pick(result, ['Currency']) ?? query.currency).toUpperCase(),
    supplierTotal: roundMoney(total),
    baseAmount: roundMoney(total - serviceCharge),
    taxAmount: roundMoney(serviceCharge),
    slices,
    passengers: passengerFares
      .filter((fare) => pick(fare, ['PassengerType']))
      .map((fare) => ({
        type: String(pick(fare, ['PassengerType'])).toUpperCase() as 'ADULT' | 'CHILD' | 'INFANT',
        count: Number(pick(fare, ['Quantity']) ?? 1),
        fareAmount: Number(pick(fare, ['TotalFare']) ?? 0) || undefined,
      })),
    baggage: segments[0].baggage?.checked ? { 'Checked baggage': segments[0].baggage.checked } : {},
    fareRules: {
      refundable: null,
      changeable: null,
      conditions: fareRules
        .map((rule) => {
          const r = record(rule);
          return String(pick(r, ['Description', 'Rule', 'Text']) ?? '').trim();
        })
        .filter(Boolean)
        .slice(0, 12),
    },
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    seatsRemaining: null,
    validatingAirlines: [segments[0].airlineCode],
    raw: {
      sessionId: query.sessionId,
      result: { ...result, FlightDetails: details },
      index,
    },
  } satisfies NormalizedOffer;
}

function travellers(passengers: PassengerInput[], contact: { name: string; email: string; phone: string; addressLine1?: string; city?: string; countryCode?: string }) {
  const address = {
    ContactName: contact.name,
    ContactEmail: contact.email,
    ContactMobileNo: contact.phone,
    AddressLine1: contact.addressLine1 ?? 'Lagos',
    City: contact.city ?? 'Lagos',
    CountryCode: contact.countryCode ?? 'NG',
  };
  return passengers.map((p) => ({
    BirthDate: p.dateOfBirth,
    NamePrefix: p.title ?? (p.type === 'ADULT' ? 'Mr' : 'Mstr'),
    PassengerTypeCode: p.type === 'ADULT' ? 'ADT' : p.type === 'CHILD' ? 'CHD' : 'INF',
    FirstName: p.firstName,
    MiddleName: p.middleName ?? '',
    Gender: p.gender === 'F' ? 'female' : 'male',
    LastName: p.lastName,
    Email: p.email ?? contact.email,
    Telephone: p.phone ?? contact.phone,
    Nationality: p.nationality,
    NumberOfBaggages: 0,
    NumberOfBaggages1: 0,
    HandLuggages: 0,
    HandLuggages1: 0,
    Address: address,
    Documents: p.passportNumber
      ? [{
          DocType: 'DOCS',
          DocIssueLocation: p.passportIssuingCountry ?? 'NGA',
          BirthCountry: p.nationality ?? 'NGA',
          DocID: p.passportNumber,
          IssueCountry: p.passportIssuingCountry ?? 'NGA',
          EffectiveDate: p.dateOfBirth,
          ExpiryDate: p.passportExpiry,
          InnerDocType: 'Passport',
        }]
      : [],
  }));
}

function resultFromReservation(payload: unknown, idempotencyKey: string): SupplierOrderResult & { confirmationCode?: string; sessionId?: string } {
  const root = record(payload);
  const first = Array.isArray(payload) ? record(payload[0]) : root;
  const confirmationCode = pick<string>(first, ['ConfirmationCode', 'confirmationCode']);
  const passengerDetails = record(pick(first, ['PassengerDetails']));
  const sessionId = pick<string>(passengerDetails, ['SessionId', 'SessionID']);
  const errors = (pick<unknown[]>(first, ['Errors']) ?? []).filter(Boolean);
  if (errors.length) {
    throw createError(502, 'SUPPLIER_BOOKING_FAILED', `Trips reservation failed: ${String(errors[0])}`);
  }
  const newPrice = Number(pick(first, ['NewPrice', 'NewPriceWhole']) ?? 0);
  return {
    supplierOrderId: confirmationCode ?? idempotencyKey,
    supplierBookingRef: confirmationCode,
    confirmationCode,
    sessionId,
    status: confirmationCode ? 'RESERVED' : 'PENDING',
    ticketed: false,
    tickets: [],
    totalAmount: Number.isFinite(newPrice) && newPrice > 0 ? newPrice : undefined,
    currency: pick<string>(first, ['Currency']),
    raw: first,
  };
}

function resultFromTicketIssue(payload: unknown, fallback: { pnr?: string; idempotencyKey: string; airlineCode: string }): SupplierOrderResult {
  const root = record(payload);
  const success = pick<boolean>(root, ['IsSuccessful', 'isSuccessful']) ?? false;
  const pnr = pick<string>(root, ['Pnr', 'PNR', 'BookingReference']) ?? fallback.pnr;
  const bookingStatus = String(pick(root, ['BookingStatus', 'Status']) ?? '').toUpperCase();
  const message = pick<string>(root, ['Message']);
  if (!success && !pnr) {
    throw createError(502, 'SUPPLIER_TICKET_FAILED', `Trips ticket issue failed: ${message ?? 'unknown error'}`);
  }
  const ticketNumbers = (pick<unknown[]>(root, ['TicketNumbers', 'Tickets']) ?? [])
    .map((ticket) => (typeof ticket === 'string' ? ticket : String(pick(record(ticket), ['TicketNumber', 'Number']) ?? '')))
    .filter(Boolean);
  const tickets: SupplierTicket[] = ticketNumbers.map((number, index) => ({
    passengerIndex: index,
    passengerName: '',
    ticketNumber: number,
    pnr,
    airlineCode: fallback.airlineCode,
  }));
  const ticketed = Boolean(pnr) && !/PENDING|FAILED|CANCEL/i.test(bookingStatus || 'ISSUED');
  return {
    supplierOrderId: pnr ?? fallback.idempotencyKey,
    supplierBookingRef: pnr,
    pnr: pnr ?? undefined,
    status: bookingStatus || (ticketed ? 'TICKETED' : 'TICKET_PENDING'),
    ticketed,
    tickets,
    raw: { issue: root, message },
  };
}

export const tripsAdapter: SupplierAdapter = {
  code: 'TRIPS',
  contractNotes:
    'Documented domestic + international vending contract, including a separate issue-ticket call. Requires a Trips.ng '
    + 'merchant account (Bearer token + MerchantCode). Domestic search covers the Nigerian carriers the merchant is '
    + 'accredited for — probe per airline before enabling. Ticket numbers are only recorded when the supplier returns '
    + 'them; a PNR-only confirmation is surfaced as PNR (never as an invented e-ticket number).',
  credentialFields: [
    { name: 'baseUrl', label: 'Base URL', required: true, secret: false, placeholder: 'https://api.trips.ng' },
    { name: 'bearerToken', label: 'Bearer token', required: true, secret: true },
    { name: 'merchantCode', label: 'Merchant code', required: true, secret: true },
  ],

  async search(ctx, query) {
    const domestic = query.slices.every((slice) => isNigerianAirport(slice.origin) && isNigerianAirport(slice.destination));
    const path = domestic ? '/api/Flight/Domestic/SearchFlight' : '/api/Flight/SearchFlight';
    const body = {
      FlightRoutes: query.slices.map((slice) => ({
        DepartureDate: slice.date,
        OriginLocationCode: slice.origin,
        DestinationLocationCode: slice.destination,
      })),
      FlightPassengers: [
        { Code: 'ADT', Quantity: query.adults },
        { Code: 'CHD', Quantity: query.children },
        { Code: 'INF', Quantity: query.infants },
      ],
      FlightAirlines: query.airlineCode ? [{ AirlineCode: query.airlineCode, Excluded: false }] : [],
      FlightClasses: [{ Name: CLASS_NAME[query.cabin] }],
      Currency: query.currency ?? 'NGN',
      EnsureAgentUnicityForRoutes: false,
      OrderbyFlightTime: 'asc',
      OrderbyPrice: 'asc',
      PageSize: 100,
      From: 0,
    };
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path,
      headers: headers(ctx),
      body,
      operation: domestic ? 'domestic_search' : 'international_search',
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    const sessionId = tripsSessionId(response.data);
    const results = flattenTripsResults(response.data);
    const offers: NormalizedOffer[] = [];
    results.forEach((result, index) => {
      const normalized = normalizeTripsResult(result, index, {
        cabin: query.cabin,
        tripType: query.tripType,
        currency: query.currency ?? 'NGN',
        sessionId,
      });
      if (!normalized) return;
      normalized.supplierOfferId = encodeOfferId({ ...JSON.parse(normalized.supplierOfferId), domestic });
      if (query.directOnly && normalized.slices.some((slice) => slice.segments.length > 1)) return;
      offers.push(normalized);
    });
    return offers;
  },

  async price(ctx, offer) {
    const key = decodeOfferId(offer.supplierOfferId);
    const response = await supplierRequest<unknown[] | Record<string, unknown>>(ctx, {
      method: 'POST',
      path: key.domestic ? '/api/Flight/Domestic/ConfirmTicketPrice' : '/api/Flight/ConfirmTicketPrice',
      headers: headers(ctx),
      body: {
        SelectedFlights: [{
          RecommendationID: key.recommendationId,
          CombinationID: key.combinationId,
          GdsId: key.gdsId,
          AgentId: key.agentId,
          FlightRouteIndex: key.flightRouteIndex,
        }],
        SessionId: key.sessionId,
        BillingAddress: {
          ContactName: 'WMPC Customer',
          ContactEmail: 'customer@windels.com',
          ContactMobileNo: '08000000000',
          AddressLine1: 'Lagos',
          City: 'Lagos',
          CountryCode: 'NG',
        },
        AirTravellers: [],
      },
      operation: 'confirm_ticket_price',
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 45000),
    });
    // Price confirmation both re-prices and places a hold. It is safe to call
    // during checkout (the hold expires via TicketTimeLimit); it is NOT safe to
    // create duplicate holds, so the booking layer only calls this once per
    // attempt and reuses the returned session.
    const first = Array.isArray(response.data) ? record(response.data[0]) : record(response.data);
    const session = record(first.PassengerDetails);
    const newPrice = Number(pick(first, ['NewPrice', 'NewPriceWhole']) ?? 0);
    const errors = (pick<unknown[]>(first, ['Errors']) ?? []).filter(Boolean);
    if (errors.length) throw createError(409, 'OFFER_UNAVAILABLE', `Trips price confirmation failed: ${String(errors[0])}`);
    if (!Number.isFinite(newPrice) || newPrice <= 0) throw createError(409, 'OFFER_UNAVAILABLE', 'Trips returned no price');
    return {
      ...offer,
      supplierTotal: roundMoney(newPrice),
      currency: String(pick(first, ['Currency']) ?? offer.currency).toUpperCase(),
      supplierOfferId: encodeOfferId({
        ...key,
        sessionId: pick<string>(session, ['SessionId']) ?? key.sessionId,
      }),
      expiresAt: isoOrUndefined(pick(first, ['TicketTimeLimit'])) ?? offer.expiresAt,
      raw: { ...record(offer.raw), confirmation: first, key: { ...key, sessionId: pick<string>(session, ['SessionId']) ?? key.sessionId } },
    };
  },

  async book(ctx, input) {
    const key = decodeOfferId(input.offer.supplierOfferId);
    const response = await supplierRequest<unknown[]>(ctx, {
      method: 'POST',
      path: key.domestic ? '/api/Flight/Domestic/ConfirmTicketPrice' : '/api/Flight/ConfirmTicketPrice',
      headers: headers(ctx),
      body: {
        SelectedFlights: [{
          RecommendationID: key.recommendationId,
          CombinationID: key.combinationId,
          GdsId: key.gdsId,
          AgentId: key.agentId,
          FlightRouteIndex: key.flightRouteIndex,
        }],
        SessionId: key.sessionId,
        BillingAddress: {
          ContactName: input.contact.name,
          ContactEmail: input.contact.email,
          ContactMobileNo: input.contact.phone,
          AddressLine1: input.contact.addressLine1 ?? 'Lagos',
          City: input.contact.city ?? 'Lagos',
          CountryCode: input.contact.countryCode ?? 'NG',
        },
        AirTravellers: travellers(input.passengers, input.contact),
      },
      operation: 'create_reservation',
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    return resultFromReservation(response.data, input.idempotencyKey);
  },

  async issueTicket(ctx, order) {
    const key = decodeOfferId(order.offer.supplierOfferId);
    const bookingRaw = record(order.raw);
    const sessionId = String(
      pick<string>(bookingRaw, ['sessionId']) ?? pick<string>(record(bookingRaw.PassengerDetails), ['SessionId']) ?? key.sessionId ?? '',
    );
    if (!sessionId) throw createError(409, 'SUPPLIER_SESSION_MISSING', 'Trips reservation has no SessionId; cannot issue');
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path: '/api/ticketing/issue',
      headers: headers(ctx),
      body: {
        SessionId: sessionId,
        TripType: 'Flight',
        TripMode: key.domestic ? 'Domestic' : 'International',
      },
      operation: 'issue_ticket',
      retryable: true,
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    const result = resultFromTicketIssue(response.data, {
      pnr: order.pnr,
      idempotencyKey: order.supplierOrderId,
      airlineCode: order.offer.slices[0]?.segments[0]?.airlineCode ?? 'UN',
    });
    return { ...order, ...result, raw: { reservation: order.raw, issue: response.data } };
  },

  async getOrder(ctx, supplierOrderId) {
    const response = await supplierRequest(ctx, {
      path: '/api/Flight/GetBookingStatus',
      query: { pnr: supplierOrderId },
      headers: headers(ctx),
      operation: 'booking_status',
      retryable: true,
    });
    const root = record(response.data);
    const pnr = pick<string>(root, ['Pnr', 'PNR', 'BookingReference']) ?? supplierOrderId;
    const status = String(pick(root, ['BookingStatus', 'Status']) ?? 'UNKNOWN').toUpperCase();
    return {
      supplierOrderId,
      supplierBookingRef: pnr,
      pnr,
      status,
      ticketed: /TICKET|CONFIRM|SUCCESS/i.test(status),
      tickets: [],
      raw: response.data,
    };
  },

  async cancel(ctx, input) {
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path: '/api/Flight/CancelFlight',
      headers: headers(ctx),
      body: {
        Pnr: input.order.pnr,
        BookingReference: input.order.pnr,
        SessionId: pick<string>(record(input.order.raw), ['sessionId']),
        Reason: input.reason ?? 'Customer request',
      },
      operation: 'cancel_flight',
    });
    const root = record(response.data);
    return {
      status: String(pick(root, ['Status', 'BookingStatus']) ?? 'CANCELLED').toUpperCase(),
      supplierReference: pick<string>(root, ['Reference', 'Pnr']) ?? input.order.pnr,
      refundAmount: Number(pick(root, ['RefundAmount', 'Amount']) ?? 0) || 0,
      currency: String(pick(root, ['Currency']) ?? input.order.offer.currency),
      refundable: Boolean(Number(pick(root, ['RefundAmount', 'Amount']) ?? 0)),
      raw: response.data,
    };
  },

  async health(ctx) {
    const started = Date.now();
    try {
      const date = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
      const response = await supplierRequest(ctx, {
        method: 'POST',
        path: '/api/Flight/Domestic/SearchFlight',
        headers: headers(ctx),
        body: {
          FlightRoutes: [{ DepartureDate: date, OriginLocationCode: 'LOS', DestinationLocationCode: 'ABV' }],
          FlightPassengers: [{ Code: 'ADT', Quantity: 1 }],
          FlightAirlines: [],
          FlightClasses: [{ Name: 'Economy' }],
          Currency: 'NGN',
          EnsureAgentUnicityForRoutes: false,
          OrderbyFlightTime: 'asc',
          OrderbyPrice: 'asc',
          PageSize: 1,
          From: 0,
        },
        operation: 'health',
        timeoutMs: Math.max(ctx.supplier.timeoutMs, 45000),
      });
      return { ok: Boolean(response.data), latencyMs: Date.now() - started };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        detail: error instanceof Error ? error.message : 'health check failed',
      };
    }
  },
};

function isNigerianAirport(code: string): boolean {
  return NIGERIAN_AIRPORT_CODES.has(String(code || '').toUpperCase());
}

export const NIGERIAN_AIRPORT_CODES = new Set([
  'LOS', 'ABV', 'PHC', 'KAN', 'ENU', 'IBA', 'BNI', 'CBQ', 'QRW', 'SKO', 'KAD',
  'JOS', 'ILR', 'MXJ', 'YOL', 'MIU', 'KAT', 'AKR', 'ABB', 'OWE', 'QUO', 'ZAR',
  'BCU', 'GMO',
]);

interface TripsOfferKey {
  sessionId?: string;
  agentId?: unknown;
  gdsId?: unknown;
  combinationId?: unknown;
  recommendationId?: unknown;
  flightRouteIndex?: unknown;
  gdsSessionId?: unknown;
  gdsCombinationId?: unknown;
  gdsRecommendationId?: unknown;
  domestic?: boolean;
}

function encodeOfferId(key: TripsOfferKey): string {
  return `trips:${Buffer.from(JSON.stringify(key)).toString('base64url')}`;
}

function decodeOfferId(value: string): TripsOfferKey {
  if (!value.startsWith('trips:')) {
    throw createError(409, 'INVALID_OFFER_REFERENCE', 'Trips offer reference is malformed');
  }
  try {
    return JSON.parse(Buffer.from(value.slice('trips:'.length), 'base64url').toString('utf8')) as TripsOfferKey;
  } catch {
    throw createError(409, 'INVALID_OFFER_REFERENCE', 'Trips offer reference is malformed');
  }
}

/** Export for tests + coverage probes. */
export const __tripsInternals = { encodeOfferId, decodeOfferId, normalizeTripsResult, NIGERIAN_AIRPORT_CODES };
