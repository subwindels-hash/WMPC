// ============================================================
// Sabre Dev Studio — GDS adapter (search / revalidate / PNR)
//
//   POST /v2/auth/token                     OAuth2 client_credentials
//   POST /v5/offers/shop                    Bargain Finder Max
//   POST /v5/offers/revalidate              reprice a stored itinerary
//   POST /v2.4.0/passenger/records          create PNR
//   POST /v1/trip/orders/cancelBooking      cancel
//
// Ticketing is deliberately NOT implemented: issuing on Sabre
// requires ARC/IATA accreditation and the ticket must be issued in
// the agency's own ARC/IATA number range. A Sabre booking therefore
// stops at "PNR created / ticket pending" and an administrator
// records the airline ticket number when it is issued. WMPC never
// invents a ticket number.
// ============================================================

import { createError } from '../../../middleware/errorHandler.js';
import { supplierRequest, isoOrUndefined, durationMinutes, roundMoney } from '../http.js';
import type {
  CabinClass,
  NormalizedOffer,
  NormalizedSegment,
  NormalizedSlice,
  SupplierAdapter,
  SupplierContext,
  SupplierOrderResult,
} from '../types.js';

const CABIN_CODE: Record<CabinClass, string> = {
  ECONOMY: 'Y',
  PREMIUM_ECONOMY: 'W',
  BUSINESS: 'C',
  FIRST: 'F',
};

function authHeader(ctx: SupplierContext): string {
  const clientId = ctx.credentials.clientId;
  const clientSecret = ctx.credentials.clientSecret;
  if (!clientId || !clientSecret) {
    throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'Sabre clientId and clientSecret are required');
  }
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
}

async function accessToken(ctx: SupplierContext): Promise<string> {
  const response = await supplierRequest<{ access_token?: string; data?: { access_token?: string } }>(ctx, {
    method: 'POST',
    path: ctx.credentials.authPath ?? '/v2/auth/token',
    headers: {
      Authorization: authHeader(ctx),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    operation: 'oauth_token',
    retryable: true,
  });
  const token = response.data?.access_token ?? response.data?.data?.access_token;
  if (!token) throw createError(502, 'SUPPLIER_AUTH_FAILED', 'Sabre token response missing access_token');
  return token;
}

async function authHeaders(ctx: SupplierContext): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${await accessToken(ctx)}` };
}

function pcc(ctx: SupplierContext): string {
  return String(ctx.credentials.pcc ?? ctx.credentials.pseudoCityCode ?? '');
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

function flightSegment(raw: Record<string, unknown>, cabin: CabinClass): NormalizedSegment {
  const departAt = isoOrUndefined(pick(raw, ['DepartureDateTime'])) ?? new Date().toISOString();
  const arriveAt = isoOrUndefined(pick(raw, ['ArrivalDateTime'])) ?? departAt;
  const marketing = record(raw.MarketingAirline);
  const operating = record(raw.OperatingAirline);
  const carrier = String(pick(marketing, ['Code']) ?? pick(raw, ['MarketingAirlineCode']) ?? 'UN');
  const number = String(pick(raw, ['FlightNumber']) ?? pick(marketing, ['FlightNumber']) ?? '');
  const elapsed = Number(pick(raw, ['ElapsedTime']) ?? 0);
  return {
    airlineCode: carrier,
    airlineName: String(pick(marketing, ['Code']) ?? carrier),
    flightNumber: `${carrier}${number}`,
    operatingAirlineCode: pick<string>(operating, ['Code']),
    origin: String(pick(record(raw.OriginLocation), ['LocationCode']) ?? ''),
    destination: String(pick(record(raw.DestinationLocation), ['LocationCode']) ?? ''),
    departAt,
    arriveAt,
    durationMinutes: elapsed > 0 ? elapsed : durationMinutes(departAt, arriveAt),
    aircraft: pick<string>(record(raw.Equipment), ['AirEquipType']),
    cabin,
    bookingClass: pick<string>(raw, ['ResBookDesigCode']),
    stops: Number(pick(raw, ['StopQuantity']) ?? 0),
  };
}

export function normalizeSabreItinerary(
  priced: Record<string, unknown>,
  cabin: CabinClass,
  tripType: string,
): NormalizedOffer | null {
  const itinerary = record(priced.AirItinerary);
  const options = arr(pick(itinerary, ['OriginDestinationOptions']));
  const optionList = arr(options[0]?.OriginDestinationOption ?? options);
  const slices: NormalizedSlice[] = optionList.map((option, index) => {
    const segments = arr(option.FlightSegment).map((segment) => flightSegment(segment, cabin));
    return {
      direction: (index === 0 ? 'OUTBOUND' : index === 1 ? 'INBOUND' : 'MULTI_CITY') as NormalizedSlice['direction'],
      origin: segments[0]?.origin ?? '',
      destination: segments[segments.length - 1]?.destination ?? '',
      departDate: (segments[0]?.departAt ?? '').slice(0, 10),
      durationMinutes: durationMinutes(segments[0]?.departAt, segments[segments.length - 1]?.arriveAt),
      segments,
    };
  }).filter((slice) => slice.segments.length > 0);
  if (slices.length === 0) return null;

  const pricing = record(priced.AirItineraryPricingInfo);
  const totalFare = record(pricing.ItinTotalFare);
  const total = record(totalFare.TotalFare ?? totalFare);
  const amount = Number(pick(total, ['Amount']) ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const taxes = arr(record(totalFare.Taxes).Tax).reduce((sum, tax) => sum + Number(tax.Amount ?? 0), 0);
  const base = Number(pick(record(totalFare.BaseFare), ['Amount']) ?? amount - taxes);
  const validating = String(
    pick(record(priced.TPA_Extensions), ['ValidatingCarrierCode'])
      ?? slices[0].segments[0].airlineCode,
  );
  const fareBasis = arr(record(pricing.FareInfos).FareInfo).map((info) => String(pick(info, ['FareBasisCode']) ?? '')).filter(Boolean);
  return {
    supplierCode: 'SABRE',
    supplierOfferId: String(pick(priced, ['SequenceNumber', 'ItinTotalFare', 'id']) ?? `${validating}-${slices[0].segments[0].flightNumber}-${slices[0].departDate}`),
    tripType: tripType as NormalizedOffer['tripType'],
    cabin,
    currency: String(pick(total, ['CurrencyCode']) ?? 'NGN').toUpperCase(),
    supplierTotal: roundMoney(amount),
    baseAmount: roundMoney(base),
    taxAmount: roundMoney(taxes),
    slices,
    passengers: [],
    baggage: {},
    fareRules: {
      refundable: null,
      changeable: null,
      conditions: fareBasis.length ? [`Fare basis: ${fareBasis.join(', ')}`] : [],
    },
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    seatsRemaining: null,
    validatingAirlines: [validating],
    raw: priced,
  };
}

export const sabreAdapter: SupplierAdapter = {
  code: 'SABRE',
  contractNotes:
    'Bargain Finder Max search + revalidate + PNR creation. Ticket issuance requires ARC/IATA accreditation and is NOT '
    + 'executed by WMPC; Sabre bookings stay TICKET_PENDING until an administrator records the airline-issued e-ticket. '
    + 'Sabre covers the target international carriers subject to your PCC entitlements; Nigerian domestic carriers depend '
    + 'on the agency GDS content and must be probed.',
  credentialFields: [
    { name: 'baseUrl', label: 'Base URL', required: true, secret: false, placeholder: 'https://api.cert.sabre.com' },
    { name: 'clientId', label: 'Client ID', required: true, secret: true },
    { name: 'clientSecret', label: 'Client secret', required: true, secret: true },
    { name: 'pcc', label: 'Pseudo City Code (PCC)', required: true, secret: false },
    { name: 'authPath', label: 'Token path', required: false, secret: false, placeholder: '/v2/auth/token' },
  ],

  async search(ctx, query) {
    const headers = await authHeaders(ctx);
    const originDestinationInformation = query.slices.map((slice, index) => ({
      RPH: String(index + 1),
      DepartureDateTime: `${slice.date}T00:00:00`,
      OriginLocation: { LocationCode: slice.origin },
      DestinationLocation: { LocationCode: slice.destination },
    }));
    const body = {
      OTA_AirLowFareSearchRQ: {
        Version: '5',
        POS: {
          Source: [{
            PseudoCityCode: pcc(ctx),
            RequestorID: { Type: '1', ID: '1', CompanyName: { Code: 'TN' } },
          }],
        },
        OriginDestinationInformation: originDestinationInformation,
        TravelPreferences: {
          CabinPref: [{ Cabin: CABIN_CODE[query.cabin], PreferLevel: 'Preferred' }],
          TPA_Extensions: { DataSources: { ATPCO: 'Enable', LCC: 'Enable', NDC: 'Enable' } },
        },
        TravelerInfoSummary: {
          AirTravelerAvail: [{
            PassengerTypeQuantity: [
              { Code: 'ADT', Quantity: query.adults },
              ...(query.children ? [{ Code: 'CNN', Quantity: query.children }] : []),
              ...(query.infants ? [{ Code: 'INF', Quantity: query.infants }] : []),
            ],
          }],
        },
        TPA_Extensions: { IntelliSellTransaction: { RequestType: { Name: '200ITINS' } } },
      },
    };
    const response = await supplierRequest<{ OTA_AirLowFareSearchRS?: Record<string, unknown> }>(ctx, {
      method: 'POST',
      path: '/v5/offers/shop',
      headers,
      body,
      operation: 'bfm_search',
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 60000),
    });
    const priced = arr(response.data?.OTA_AirLowFareSearchRS?.PricedItineraries);
    return priced
      .map((itinerary) => normalizeSabreItinerary(itinerary, query.cabin, query.tripType))
      .filter((offer): offer is NormalizedOffer => Boolean(offer))
      .filter((offer) => !query.directOnly || offer.slices.every((slice) => slice.segments.length === 1));
  },

  async price(ctx, offer) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<{ OTA_AirLowFareSearchRS?: Record<string, unknown>; PricedItineraries?: unknown }>(ctx, {
      method: 'POST',
      path: '/v5/offers/revalidate',
      headers,
      body: {
        OTA_AirLowFareSearchRQ: {
          Version: '5',
          POS: { Source: [{ PseudoCityCode: pcc(ctx), RequestorID: { Type: '1', ID: '1' } }] },
          OriginDestinationInformation: offer.slices.map((slice, index) => ({
            RPH: String(index + 1),
            DepartureDateTime: `${slice.departDate}T00:00:00`,
            OriginLocation: { LocationCode: slice.origin },
            DestinationLocation: { LocationCode: slice.destination },
          })),
          TravelerInfoSummary: { AirTravelerAvail: [{ PassengerTypeQuantity: [{ Code: 'ADT', Quantity: 1 }] }] },
          TPA_Extensions: { IntelliSellTransaction: { RequestType: { Name: '50ITINS' } } },
        },
      },
      operation: 'bfm_revalidate',
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 45000),
    });
    const root = record(response.data);
    const priced = arr(record(root.OTA_AirLowFareSearchRS).PricedItineraries).length
      ? arr(record(root.OTA_AirLowFareSearchRS).PricedItineraries)
      : arr(root.PricedItineraries);
    const revalidated = priced[0] ? normalizeSabreItinerary(priced[0], offer.cabin, offer.tripType) : null;
    if (!revalidated) throw createError(409, 'OFFER_UNAVAILABLE', 'Sabre could not revalidate the itinerary');
    return { ...revalidated, supplierOfferId: offer.supplierOfferId };
  },

  async book(ctx, input) {
    const headers = await authHeaders(ctx);
    const segments = input.offer.slices.flatMap((slice) => slice.segments);
    const body = {
      CreatePassengerNameRecordRQ: {
        version: '2.4.0',
        targetCity: pcc(ctx),
        haltOnInvalidMCT: false,
        AirBook: {
          HaltOnStatus: [{ Code: 'HL' }, { Code: 'KK' }, { Code: 'LL' }, { Code: 'NO' }, { Code: 'UC' }, { Code: 'US' }, { Code: 'UN' }],
          OriginDestinationInformation: {
            FlightSegment: segments.map((segment) => ({
              DepartureDateTime: segment.departAt,
              ArrivalDateTime: segment.arriveAt,
              FlightNumber: Number(segment.flightNumber.replace(/^\D+/, '')),
              NumberInParty: input.passengers.length,
              ResBookDesigCode: segment.bookingClass ?? 'Y',
              Status: 'NN',
              DestinationLocation: { LocationCode: segment.destination },
              MarketingAirline: { Code: segment.airlineCode, FlightNumber: Number(segment.flightNumber.replace(/^\D+/, '')) },
              OriginLocation: { LocationCode: segment.origin },
            })),
          },
          RedisplayReservation: { NumAttempts: 1, WaitInterval: 100 },
        },
        AirPrice: [{
          PriceRequestInformation: { Retain: true, OptionalQualifiers: { PricingQualifiers: { PassengerType: [{ Code: 'ADT', Quantity: input.passengers.filter((p) => p.type === 'ADULT').length }] } } },
        }],
        TravelerInfo: {
          AirTraveler: input.passengers.map((passenger, index) => ({
            PassengerTypeCode: passenger.type === 'ADULT' ? 'ADT' : passenger.type === 'CHILD' ? 'CNN' : 'INF',
            GivenName: passenger.firstName,
            Surname: passenger.lastName,
            BirthDate: passenger.dateOfBirth,
            Gender: passenger.gender ?? 'M',
            Email: passenger.email ?? input.contact.email,
            PhoneNumber: [{ PhoneUseType: 'H', CountryCode: '234', PhoneNumber: (passenger.phone ?? input.contact.phone).replace(/\D/g, '').slice(-10) }],
            ...(passenger.passportNumber
              ? { Document: [{ DocumentType: 'PASSPORT', DocumentId: passenger.passportNumber, ExpirationDate: passenger.passportExpiry, IssueCountry: passenger.passportIssuingCountry ?? 'NG' }] }
              : {}),
            ...(index === 0 ? { Address: [{ AddressLine: [input.contact.addressLine1 ?? 'Lagos'], CityName: input.contact.city ?? 'Lagos', CountryCode: input.contact.countryCode ?? 'NG' }] } : {}),
          })),
        },
        SpecialReqDetails: {},
        PostProcessing: { EndTransaction: { Source: { ReceivedFrom: `WMPC ${input.idempotencyKey}` } } },
      },
    };
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: '/v2.4.0/passenger/records',
      query: { mode: 'create' },
      headers,
      body,
      operation: 'create_pnr',
      retryable: true,
      timeoutMs: Math.max(ctx.supplier.timeoutMs, 90000),
    });
    const root = record(response.data);
    const pnr = String(
      pick(record(root.CreatePassengerNameRecordRS), ['ItineraryRef'])
        ? pick<string>(record(record(root.CreatePassengerNameRecordRS).ItineraryRef), ['ID']) ?? ''
        : pick(root, ['pnr', 'PNR']) ?? '',
    );
    if (!pnr) {
      const messages = arr(record(record(root.CreatePassengerNameRecordRS).ApplicationResults).Error);
      const message = messages[0] ? String(pick(messages[0], ['Message', 'ShortText']) ?? '') : 'Sabre did not return a PNR';
      throw createError(502, 'SUPPLIER_BOOKING_FAILED', `Sabre PNR creation failed: ${message}`);
    }
    return {
      supplierOrderId: pnr,
      supplierBookingRef: pnr,
      pnr,
      status: 'PNR_CREATED',
      // A PNR is a reservation, not a ticket. Ticketing happens in the agency
      // queue with ARC/IATA accreditation; WMPC never fabricates a ticket.
      ticketed: false,
      tickets: [],
      raw: response.data,
    } satisfies SupplierOrderResult;
  },

  async getOrder(ctx, supplierOrderId) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      path: `/v1/trip/orders/getBooking`,
      query: { locator: supplierOrderId },
      headers,
      operation: 'get_pnr',
    });
    return {
      supplierOrderId,
      supplierBookingRef: supplierOrderId,
      pnr: supplierOrderId,
      status: 'PNR_CREATED',
      ticketed: false,
      tickets: [],
      raw: response.data,
    };
  },

  async cancel(ctx, input) {
    const headers = await authHeaders(ctx);
    const response = await supplierRequest<Record<string, unknown>>(ctx, {
      method: 'POST',
      path: '/v1/trip/orders/cancelBooking',
      headers,
      body: { confirmationId: input.order.pnr, cancelRequest: { cancelDates: [] } },
      operation: 'cancel_pnr',
    });
    return {
      status: 'CANCELLED',
      supplierReference: input.order.pnr,
      // Sabre does not compute the airline refund amount here; it is airline
      // fare-rule dependent and therefore recorded manually on the refund case.
      refundAmount: 0,
      currency: input.order.offer.currency,
      refundable: false,
      raw: response.data,
    };
  },

  async health(ctx) {
    const started = Date.now();
    try {
      await accessToken(ctx);
      return { ok: true, latencyMs: Date.now() - started };
    } catch (error) {
      return { ok: false, latencyMs: Date.now() - started, detail: error instanceof Error ? error.message : 'health check failed' };
    }
  },
};
