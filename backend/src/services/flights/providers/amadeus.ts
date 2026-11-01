// ============================================================
// Amadeus for Developers — self-service flight adapter
//
//   POST /v1/security/oauth2/token            client_credentials
//   GET  /v2/shopping/flight-offers           search (one-way / return)
//   POST /v1/shopping/flight-offers/pricing   reprice
//   POST /v1/booking/flight-orders            book (+ queue ticketing)
//   DELETE /v1/booking/flight-orders/:id      cancel
//
// Self-service Flight Offers Search does not cover multi-city in the
// free tier, so MULTI_CITY fails with SUPPLIER_UNSUPPORTED rather
// than silently degrading to a one-way quote.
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
  SupplierTicket,
} from '../types.js';

const TRAVEL_CLASS: Record<CabinClass, string> = {
  ECONOMY: 'ECONOMY',
  PREMIUM_ECONOMY: 'PREMIUM_ECONOMY',
  BUSINESS: 'BUSINESS',
  FIRST: 'FIRST',
};

async function accessToken(ctx: SupplierContext): Promise<string> {
  const clientId = ctx.credentials.clientId;
  const clientSecret = ctx.credentials.clientSecret;
  if (!clientId || !clientSecret) {
    throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'Amadeus clientId and clientSecret are required');
  }
  const response = await supplierRequest<{ access_token?: string; expires_in?: number }>(ctx, {
    method: 'POST',
    path: '/v1/security/oauth2/token',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    }).toString(),
    operation: 'oauth_token',
    retryable: true,
  });
  const token = response.data?.access_token;
  if (!token) throw createError(502, 'SUPPLIER_AUTH_FAILED', 'Amadeus token response missing access_token');
  return token;
}

async function authHeaders(ctx: SupplierContext): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${await accessToken(ctx)}` };
}

interface AmadeusSegment {
  carrierCode?: string;
  number?: string;
  aircraft?: { code?: string };
  operating?: { carrierCode?: string };
  departure?: { iataCode?: string; at?: string; terminal?: string };
  arrival?: { iataCode?: string; at?: string; terminal?: string };
  duration?: string;
  numberOfStops?: number;
  id?: string;
}

interface AmadeusOffer {
  id?: string;
  type?: string;
  source?: string;
  instantTicketingRequired?: boolean;
  numberOfBookableSeats?: number;
  itineraries?: Array<{ duration?: string; segments?: AmadeusSegment[] }>;
  price?: { currency?: string; total?: string; base?: string; grandTotal?: string; taxes?: Array<{ amount?: string }> };
  validatingAirlineCodes?: string[];
  travelerPricings?: Array<{
    travelerType?: string;
    fareDetailsBySegment?: Array<{ segmentId?: string; cabin?: string; fareBasis?: string; includedCheckedBags?: { quantity?: number; weight?: number; weightUnit?: string } }>;
  }>;
  lastTicketingDate?: string;
  fareRules?: { rules?: Array<{ category?: string; maxPenaltyAmount?: string; textualDescriptions?: Array<{ description?: string; text?: string }> }> };
}

function toSegment(segment: AmadeusSegment, cabin: CabinClass): NormalizedSegment {
  const departAt = isoOrUndefined(segment.departure?.at) ?? new Date().toISOString();
  const arriveAt = isoOrUndefined(segment.arrival?.at) ?? departAt;
  const carrier = segment.carrierCode ?? 'UN';
  return {
    airlineCode: carrier,
    airlineName: carrier,
    flightNumber: `${carrier}${segment.number ?? ''}`,
    operatingAirlineCode: segment.operating?.carrierCode,
    origin: segment.departure?.iataCode ?? '',
    destination: segment.arrival?.iataCode ?? '',
    departAt,
    arriveAt,
    durationMinutes: durationMinutes(departAt, arriveAt, segment.duration),
    aircraft: segment.aircraft?.code,
    cabin,
    stops: segment.numberOfStops ?? 0,
  };
}

function normalize(offer: AmadeusOffer, cabin: CabinClass, tripType: string, currency: string): NormalizedOffer {
  const slices: NormalizedSlice[] = (offer.itineraries ?? []).map((itinerary, index) => {
    const segments = (itinerary.segments ?? []).map((segment) => toSegment(segment, cabin));
    return {
      direction: index === 0 ? 'OUTBOUND' : index === 1 ? 'INBOUND' : 'MULTI_CITY',
      origin: segments[0]?.origin ?? '',
      destination: segments[segments.length - 1]?.destination ?? '',
      departDate: (segments[0]?.departAt ?? '').slice(0, 10),
      durationMinutes: durationMinutes(segments[0]?.departAt, segments[segments.length - 1]?.arriveAt, itinerary.duration),
      segments,
    };
  });
  const fare = offer.travelerPricings?.[0]?.fareDetailsBySegment?.[0];
  const checked = fare?.includedCheckedBags;
  const baggage: Record<string, string> = {};
  if (checked?.quantity) baggage['Checked baggage'] = `${checked.quantity} piece(s)`;
  else if (checked?.weight) baggage['Checked baggage'] = `${checked.weight} ${checked.weightUnit ?? 'KG'}`;
  const conditions = (offer.fareRules?.rules ?? []).flatMap((rule) =>
    (rule.textualDescriptions ?? []).map((text) => text.text ?? text.description ?? '').filter(Boolean),
  ).slice(0, 12);
  return {
    supplierCode: 'AMADEUS',
    supplierOfferId: String(offer.id ?? ''),
    tripType: tripType as NormalizedOffer['tripType'],
    cabin,
    currency: String(offer.price?.currency ?? currency).toUpperCase(),
    supplierTotal: roundMoney(Number(offer.price?.grandTotal ?? offer.price?.total ?? 0)),
    baseAmount: roundMoney(Number(offer.price?.base ?? 0)),
    taxAmount: roundMoney((offer.price?.taxes ?? []).reduce((sum, tax) => sum + Number(tax.amount ?? 0), 0)),
    slices,
    passengers: [],
    baggage,
    fareRules: { refundable: null, changeable: null, conditions },
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    seatsRemaining: offer.numberOfBookableSeats ?? null,
    validatingAirlines: offer.validatingAirlineCodes ?? [],
    raw: offer,
  };
}

function mapOrder(payload: unknown): SupplierOrderResult {
  const root = (payload ?? {}) as Record<string, unknown>;
  const data = (root.data ?? root) as Record<string, unknown>;
  const order = (data.flightOrder ?? data) as Record<string, unknown>;
  const travellers = (order.travelers ?? []) as Array<Record<string, unknown>>;
  const tickets: SupplierTicket[] = [];
  for (const [index, traveller] of travellers.entries()) {
    const docs = (traveller.travelerInfo as Record<string, unknown> | undefined)?.documents as Array<Record<string, unknown>> | undefined;
    for (const doc of docs ?? []) {
      if (doc.documentType === 'TICKET' && doc.documentNumber) {
        tickets.push({
          passengerIndex: index,
          passengerName: `${String((traveller.name as Record<string, unknown> | undefined)?.firstName ?? '')} ${String((traveller.name as Record<string, unknown> | undefined)?.lastName ?? '')}`.trim(),
          ticketNumber: String(doc.documentNumber),
          pnr: String(order.associatedRecords ? ((order.associatedRecords as Array<Record<string, unknown>>)[0]?.reference ?? '') : ''),
          airlineCode: String((doc.issuanceLocation as string) ?? 'UN'),
        });
      }
    }
  }
  const associated = (order.associatedRecords ?? []) as Array<Record<string, unknown>>;
  const pnr = associated[0]?.reference ? String(associated[0].reference) : undefined;
  const status = String(order.queuingMessages ? 'PENDING' : pnr ? 'TICKETED' : 'PENDING');
  return {
    supplierOrderId: String(order.id ?? ''),
    supplierBookingRef: pnr,
    pnr,
    status,
    ticketed: Boolean(pnr) && tickets.length > 0,
    tickets,
    totalAmount: Number((order.price as Record<string, unknown> | undefined)?.grandTotal ?? 0) || undefined,
    currency: (order.price as Record<string, unknown> | undefined)?.currency as string | undefined,
    raw: order,
  };
}

export const amadeusAdapter: SupplierAdapter = {
  code: 'AMADEUS',
  contractNotes:
    'Amadeus Self-Service. Search/pricing/orders implemented. Ticketing follows the account ticketing agreement; if the '
    + 'order is queued rather than ticketed, WMPC keeps the booking in SUPPLIER_PENDING until a ticket number appears. '
    + 'Multi-city is not supported by self-service flight offers search.',
  credentialFields: [
    { name: 'baseUrl', label: 'Base URL', required: true, secret: false, placeholder: 'https://test.api.amadeus.com' },
    { name: 'clientId', label: 'Client ID', required: true, secret: true },
    { name: 'clientSecret', label: 'Client secret', required: true, secret: true },
  ],

  async search(ctx, query) {
    if (query.tripType === 'MULTI_CITY') {
      throw createError(400, 'SUPPLIER_UNSUPPORTED', 'Amadeus self-service does not support multi-city flight offers search');
    }
    const outbound = query.slices[0];
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<{ data?: AmadeusOffer[] }>(ctx, {
      path: '/v2/shopping/flight-offers',
      headers,
      query: {
        originLocationCode: outbound.origin,
        destinationLocationCode: outbound.destination,
        departureDate: outbound.date,
        ...(query.tripType === 'RETURN' && query.slices[1] ? { returnDate: query.slices[1].date } : {}),
        adults: query.adults,
        ...(query.children ? { children: query.children } : {}),
        ...(query.infants ? { infants: query.infants } : {}),
        travelClass: TRAVEL_CLASS[query.cabin],
        currencyCode: query.currency ?? 'NGN',
        max: 100,
        ...(query.directOnly ? { nonStop: 'true' } : {}),
      },
      operation: 'flight_offers_search',
    });
    return (response.data?.data ?? [])
      .map((offer) => normalize(offer, query.cabin, query.tripType, query.currency ?? 'NGN'))
      .filter((offer) => offer.supplierTotal > 0 && offer.supplierOfferId);
  },

  async price(ctx, offer) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<{ data?: { flightOffers?: AmadeusOffer[] } }>(ctx, {
      method: 'POST',
      path: '/v1/shopping/flight-offers/pricing',
      headers,
      body: {
        data: {
          type: 'flight-offers-pricing',
          flightOffers: [offer.raw],
        },
      },
      operation: 'flight_offers_pricing',
    });
    const priced = response.data?.data?.flightOffers?.[0];
    if (!priced) throw createError(409, 'OFFER_UNAVAILABLE', 'Amadeus pricing returned no offer');
    return normalize(priced, offer.cabin, offer.tripType, offer.currency);
  },

  async book(ctx, input) {
    const headers = await authHeaders(ctx);
    const travelers = input.passengers.map((passenger, index) => ({
      id: String(index + 1),
      dateOfBirth: passenger.dateOfBirth,
      name: { firstName: passenger.firstName.toUpperCase(), lastName: passenger.lastName.toUpperCase() },
      gender: passenger.gender === 'F' ? 'FEMALE' : 'MALE',
      contact: {
        emailAddress: [passenger.email ?? input.contact.email],
        phones: [{ deviceType: 'MOBILE', countryCallingCode: '234', number: (passenger.phone ?? input.contact.phone).replace(/\D/g, '').slice(-10) }],
      },
      ...(passenger.passportNumber
        ? { documents: [{ documentType: 'PASSPORT', birthPlace: passenger.nationality ?? 'NIGERIA', issuanceLocation: passenger.passportIssuingCountry ?? 'NIGERIA', issuanceDate: new Date().toISOString().slice(0, 10), expiryDate: passenger.passportExpiry, nationality: passenger.nationality ?? 'NG', number: passenger.passportNumber }] }
        : {}),
    }));
    const response = await supplierRequest(ctx, {
      method: 'POST',
      path: '/v1/booking/flight-orders',
      headers,
      body: {
        data: {
          type: 'flight-order',
          flightOffers: [input.offer.raw],
          travelers,
          remarks: { general: [{ subType: 'GENERAL_MISCELLANEOUS', text: `WMPC ${input.idempotencyKey}` }] },
          ticketingAgreement: { option: 'CONFIRM' },
          contacts: [{
            addresseeName: { firstName: input.contact.name.split(' ')[0] ?? 'WMPC', lastName: input.contact.name.split(' ').slice(1).join(' ') || 'CUSTOMER' },
            address: {
              lines: [input.contact.addressLine1 ?? 'Lagos'],
              postalCode: '100001',
              cityName: input.contact.city ?? 'Lagos',
              countryCode: input.contact.countryCode ?? 'NG',
            },
            purpose: 'STANDARD',
            emailAddress: input.contact.email,
            phones: [{ deviceType: 'MOBILE', countryCallingCode: '234', number: input.contact.phone.replace(/\D/g, '').slice(-10) }],
          }],
        },
      },
      operation: 'flight_order_create',
      retryable: true,
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    return mapOrder(response.data);
  },

  async getOrder(ctx, supplierOrderId) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest(ctx, {
      path: `/v1/booking/flight-orders/${encodeURIComponent(supplierOrderId)}`,
      headers,
      operation: 'flight_order_get',
    });
    return mapOrder(response.data);
  },

  async cancel(ctx, input) {
    const headers = await authHeaders(ctx);
    await supplierRequest(ctx, {
      method: 'DELETE',
      path: `/v1/booking/flight-orders/${encodeURIComponent(input.order.supplierOrderId)}`,
      headers,
      operation: 'flight_order_delete',
    });
    return {
      status: 'CANCELLED',
      supplierReference: input.order.supplierOrderId,
      refundAmount: 0,
      currency: input.order.offer.currency,
      refundable: false,
      raw: { deleted: true },
    };
  },

  async health(ctx) {
    const started = Date.now();
    try {
      await supplierRequest(ctx, {
        path: '/v1/reference-data/locations',
        query: { subType: 'AIRPORT', keyword: 'LOS', page: { limit: 1 } as unknown as string },
        headers: await authHeaders(ctx),
        operation: 'health',
      });
      return { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      return { ok: false, latencyMs: Date.now() - started, detail: error instanceof Error ? error.message : 'health check failed' };
    }
  },
};
