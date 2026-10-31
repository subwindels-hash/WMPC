// ============================================================
// WMPC Contract Sandbox — TEST-ONLY supplier adapter
//
// This adapter exists so the platform's own booking, payment,
// ticketing, refund and reconciliation paths can be exercised
// end-to-end in automated tests and local development WITHOUT
// pretending that any real airline inventory was contacted.
//
// Rules:
//   · the supplier row is seeded DISABLED and the runtime refuses to
//     enable it unless NODE_ENV === 'test' or FLIGHT_ALLOW_SANDBOX=true
//     (see flightSupplier.service.ts);
//   · every offer, PNR and ticket number is prefixed `SBX-` and the
//     UI labels the supplier "Contract Sandbox (test only)";
//   · it is never selected for a real customer in production.
//
// The inventory below is deterministic and covers the eight target
// airlines so the full pipeline can be tested per airline. It is NOT
// flight inventory and must never be described as such.
// ============================================================

import { createError } from '../../../middleware/errorHandler.js';
import type {
  FlightSearchQuery,
  NormalizedOffer,
  NormalizedSegment,
  NormalizedSlice,
  SupplierAdapter,
  SupplierContext,
  SupplierHealth,
  SupplierOrderResult,
} from '../types.js';

interface SandboxRoute {
  airline: string;
  airlineName: string;
  flightNumber: string;
  departTime: string;
  durationMinutes: number;
  baseFare: number;
  aircraft: string;
}

const DOMESTIC_ROUTES: Record<string, SandboxRoute[]> = {
  'LOS-ABV': [
    { airline: 'P4', airlineName: 'Air Peace', flightNumber: 'P47102', departTime: '07:15', durationMinutes: 65, baseFare: 84000, aircraft: 'Boeing 737-800' },
    { airline: 'P4', airlineName: 'Air Peace', flightNumber: 'P47126', departTime: '18:40', durationMinutes: 70, baseFare: 79000, aircraft: 'Boeing 737-800' },
    { airline: 'QI', airlineName: 'Ibom Air', flightNumber: 'QI502', departTime: '08:30', durationMinutes: 70, baseFare: 81000, aircraft: 'Airbus A220-300' },
    { airline: 'QI', airlineName: 'Ibom Air', flightNumber: 'QI530', departTime: '16:05', durationMinutes: 75, baseFare: 76500, aircraft: 'Airbus A220-300' },
    { airline: 'U5', airlineName: 'United Nigeria Airlines', flightNumber: 'U5502', departTime: '09:45', durationMinutes: 75, baseFare: 72500, aircraft: 'Embraer E190' },
    { airline: 'AJ', airlineName: 'Aero Contractors', flightNumber: 'AJ160', departTime: '13:20', durationMinutes: 80, baseFare: 68500, aircraft: 'Boeing 737-400' },
  ],
  'ABV-LOS': [
    { airline: 'P4', airlineName: 'Air Peace', flightNumber: 'P47103', departTime: '09:10', durationMinutes: 65, baseFare: 84000, aircraft: 'Boeing 737-800' },
    { airline: 'QI', airlineName: 'Ibom Air', flightNumber: 'QI503', departTime: '10:20', durationMinutes: 70, baseFare: 81000, aircraft: 'Airbus A220-300' },
    { airline: 'U5', airlineName: 'United Nigeria Airlines', flightNumber: 'U5503', departTime: '12:05', durationMinutes: 75, baseFare: 72500, aircraft: 'Embraer E190' },
    { airline: 'AJ', airlineName: 'Aero Contractors', flightNumber: 'AJ161', departTime: '15:30', durationMinutes: 80, baseFare: 68500, aircraft: 'Boeing 737-400' },
  ],
  'LOS-PHC': [
    { airline: 'P4', airlineName: 'Air Peace', flightNumber: 'P47440', departTime: '07:50', durationMinutes: 60, baseFare: 76000, aircraft: 'Boeing 737-800' },
    { airline: 'AJ', airlineName: 'Aero Contractors', flightNumber: 'AJ220', departTime: '14:10', durationMinutes: 65, baseFare: 65000, aircraft: 'Boeing 737-400' },
  ],
  'LOS-ENU': [
    { airline: 'P4', airlineName: 'Air Peace', flightNumber: 'P47040', departTime: '08:05', durationMinutes: 65, baseFare: 78000, aircraft: 'Boeing 737-800' },
    { airline: 'QI', airlineName: 'Ibom Air', flightNumber: 'QI560', departTime: '11:35', durationMinutes: 70, baseFare: 74500, aircraft: 'Airbus A220-300' },
    { airline: 'U5', airlineName: 'United Nigeria Airlines', flightNumber: 'U5520', departTime: '15:15', durationMinutes: 75, baseFare: 71000, aircraft: 'Embraer E190' },
  ],
  'ABV-ENU': [
    { airline: 'P4', airlineName: 'Air Peace', flightNumber: 'P47102', departTime: '10:10', durationMinutes: 60, baseFare: 72000, aircraft: 'Boeing 737-800' },
    { airline: 'QI', airlineName: 'Ibom Air', flightNumber: 'QI540', departTime: '12:40', durationMinutes: 65, baseFare: 70000, aircraft: 'Airbus A220-300' },
    { airline: 'U5', airlineName: 'United Nigeria Airlines', flightNumber: 'U5502', departTime: '07:00', durationMinutes: 60, baseFare: 69000, aircraft: 'Embraer E190' },
  ],
  'LOS-KAN': [
    { airline: 'P4', airlineName: 'Air Peace', flightNumber: 'P47320', departTime: '09:25', durationMinutes: 95, baseFare: 92000, aircraft: 'Boeing 737-800' },
    { airline: 'U5', airlineName: 'United Nigeria Airlines', flightNumber: 'U5580', departTime: '13:45', durationMinutes: 100, baseFare: 87000, aircraft: 'Embraer E190' },
  ],
  'LOS-QUO': [
    { airline: 'QI', airlineName: 'Ibom Air', flightNumber: 'QI410', departTime: '06:55', durationMinutes: 70, baseFare: 73000, aircraft: 'Airbus A220-300' },
  ],
};

const INTERNATIONAL_ROUTES: Record<string, SandboxRoute[]> = {
  'LOS-DXB': [
    { airline: 'EK', airlineName: 'Emirates', flightNumber: 'EK782', departTime: '18:35', durationMinutes: 435, baseFare: 720, aircraft: 'Boeing 777-300ER' },
  ],
  'LOS-DOH': [
    { airline: 'QR', airlineName: 'Qatar Airways', flightNumber: 'QR1406', departTime: '13:45', durationMinutes: 420, baseFare: 690, aircraft: 'Airbus A350-900' },
  ],
  'LOS-IST': [
    { airline: 'TK', airlineName: 'Turkish Airlines', flightNumber: 'TK626', departTime: '20:55', durationMinutes: 390, baseFare: 660, aircraft: 'Boeing 787-9' },
  ],
  'LOS-ADD': [
    { airline: 'ET', airlineName: 'Ethiopian Airlines', flightNumber: 'ET900', departTime: '12:25', durationMinutes: 300, baseFare: 520, aircraft: 'Boeing 787-8' },
  ],
  'DXB-LOS': [
    { airline: 'EK', airlineName: 'Emirates', flightNumber: 'EK783', departTime: '09:45', durationMinutes: 450, baseFare: 720, aircraft: 'Boeing 777-300ER' },
  ],
  'DOH-LOS': [
    { airline: 'QR', airlineName: 'Qatar Airways', flightNumber: 'QR1407', departTime: '01:20', durationMinutes: 430, baseFare: 690, aircraft: 'Airbus A350-900' },
  ],
  'IST-LOS': [
    { airline: 'TK', airlineName: 'Turkish Airlines', flightNumber: 'TK625', departTime: '18:10', durationMinutes: 405, baseFare: 660, aircraft: 'Boeing 787-9' },
  ],
  'ADD-LOS': [
    { airline: 'ET', airlineName: 'Ethiopian Airlines', flightNumber: 'ET901', departTime: '09:05', durationMinutes: 315, baseFare: 520, aircraft: 'Boeing 787-8' },
  ],
};

const CABIN_FACTOR: Record<string, number> = { ECONOMY: 1, PREMIUM_ECONOMY: 1.7, BUSINESS: 2.9, FIRST: 4.6 };

const sandboxOrders = new Map<string, SupplierOrderResult & { offerId: string; query: unknown }>();

function hash(value: string): number {
  let h = 17;
  for (const char of value) h = (h * 31 + char.charCodeAt(0)) % 1_000_003;
  return h;
}

function routesFor(origin: string, destination: string): SandboxRoute[] {
  const key = `${origin.toUpperCase()}-${destination.toUpperCase()}`;
  return DOMESTIC_ROUTES[key] ?? INTERNATIONAL_ROUTES[key] ?? [];
}

function dateFactor(date: string): number {
  const days = Math.max(0, Math.ceil((new Date(`${date}T00:00:00Z`).getTime() - Date.now()) / 86_400_000));
  if (days <= 2) return 1.32;
  if (days <= 7) return 1.16;
  if (days <= 21) return 1.05;
  return 1;
}

function buildSlices(query: FlightSearchQuery): NormalizedSlice[] {
  return query.slices.map((slice, index) => {
    const routes = routesFor(slice.origin, slice.destination);
    const chosen = routes[index % Math.max(1, routes.length)];
    if (!chosen) return null;
    const departAt = new Date(`${slice.date}T${chosen.departTime}:00Z`);
    // Nigerian routes are UTC+1; the demo timestamps stay in UTC for determinism.
    const arriveAt = new Date(departAt.getTime() + chosen.durationMinutes * 60_000);
    const segment: NormalizedSegment = {
      airlineCode: chosen.airline,
      airlineName: chosen.airlineName,
      flightNumber: chosen.flightNumber,
      origin: slice.origin.toUpperCase(),
      destination: slice.destination.toUpperCase(),
      departAt: departAt.toISOString(),
      arriveAt: arriveAt.toISOString(),
      durationMinutes: chosen.durationMinutes,
      aircraft: chosen.aircraft,
      cabin: query.cabin,
      bookingClass: query.cabin === 'BUSINESS' ? 'J' : 'Y',
      baggage: {
        checked: query.cabin === 'ECONOMY' ? '23kg' : '32kg',
        cabin: '7kg',
      },
      stops: 0,
    };
    return {
      direction: index === 0 ? 'OUTBOUND' : index === 1 ? 'INBOUND' : 'MULTI_CITY',
      origin: slice.origin.toUpperCase(),
      destination: slice.destination.toUpperCase(),
      departDate: slice.date,
      durationMinutes: chosen.durationMinutes,
      segments: [segment],
    } as NormalizedSlice;
  }).filter((slice): slice is NormalizedSlice => Boolean(slice));
}

function buildOffer(query: FlightSearchQuery, index: number): NormalizedOffer | null {
  const first = query.slices[0];
  const candidates = routesFor(first.origin, first.destination);
  if (!candidates.length) return null;
  const route = candidates[index % candidates.length];
  const slices = buildSlices({ ...query, slices: query.slices.map((slice, sliceIndex) => (
    sliceIndex === 0 ? slice : { ...slice, origin: slice.origin, destination: slice.destination }
  )) });
  if (!slices.length) return null;
  // Force the chosen airline onto the outbound slice (and matching return).
  const outbound = slices[0];
  outbound.segments[0] = {
    ...outbound.segments[0],
    airlineCode: route.airline,
    airlineName: route.airlineName,
    flightNumber: route.flightNumber,
    aircraft: route.aircraft,
  };
  const pax = query.adults + query.children + query.infants;
  const perPax = Math.round(route.baseFare * CABIN_FACTOR[query.cabin] * dateFactor(first.date));
  const supplierTotal = perPax * Math.max(1, query.adults + query.children);
  const offerId = `SBX-${route.airline}-${first.origin}-${first.destination}-${first.date}-${query.cabin}-${index}-${route.flightNumber}`;
  return {
    supplierCode: 'SANDBOX',
    supplierOfferId: offerId,
    tripType: query.tripType,
    cabin: query.cabin,
    // International sandbox fares are quoted in USD to exercise FX.
    currency: INTERNATIONAL_ROUTES[`${first.origin}-${first.destination}`] ? 'USD' : 'NGN',
    supplierTotal,
    baseAmount: Math.round(supplierTotal * 0.86),
    taxAmount: Math.round(supplierTotal * 0.14),
    slices,
    passengers: [
      { type: 'ADULT', count: query.adults },
      ...(query.children ? [{ type: 'CHILD' as const, count: query.children }] : []),
      ...(query.infants ? [{ type: 'INFANT' as const, count: query.infants }] : []),
    ],
    fareBrand: query.cabin === 'ECONOMY' ? 'Saver' : 'Flex',
    baggage: { 'Checked baggage': query.cabin === 'ECONOMY' ? '23kg' : '32kg', 'Cabin baggage': '7kg' },
    fareRules: {
      refundable: query.cabin !== 'ECONOMY',
      changeable: true,
      conditions: [
        query.cabin === 'ECONOMY' ? 'Change fee applies; taxes refundable' : 'Free changes; refundable with fare difference',
        'No-show forfeits the fare',
      ],
    },
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    seatsRemaining: 4 + (hash(offerId) % 9),
    validatingAirlines: [route.airline],
    raw: { offerId, query, route, sandbox: true, pax, index },
  };
}

function failureMode(ctx: SupplierContext): string {
  return String(ctx.credentials.failureMode ?? 'none');
}

function injectFailure(ctx: SupplierContext, stage: 'search' | 'book' | 'issue' | 'cancel'): void {
  const mode = failureMode(ctx);
  if (mode === stage) {
    throw createError(502, stage === 'search' ? 'SUPPLIER_SEARCH_FAILED' : 'SUPPLIER_BOOKING_FAILED', `Sandbox injected ${stage} failure`);
  }
  if (mode === 'timeout') {
    throw createError(504, 'SUPPLIER_TIMEOUT', 'Sandbox injected timeout');
  }
}

export const sandboxAdapter: SupplierAdapter = {
  code: 'SANDBOX',
  contractNotes:
    'TEST ONLY. Deterministic contract sandbox for automated end-to-end tests of the WMPC booking/payment/ticketing '
    + 'pipeline across the eight target airlines. It is not airline inventory and cannot be enabled in production.',
  credentialFields: [
    { name: 'failureMode', label: 'Failure injection (none|search|book|issue|cancel|timeout)', required: false, secret: false },
  ],

  async search(ctx, query) {
    injectFailure(ctx, 'search');
    const offers: NormalizedOffer[] = [];
    const routeCount = routesFor(query.slices[0].origin, query.slices[0].destination).length;
    for (let index = 0; index < Math.max(routeCount, 0); index += 1) {
      const offer = buildOffer(query, index);
      if (offer && (!query.airlineCode || offer.validatingAirlines.includes(query.airlineCode))) offers.push(offer);
    }
    return offers;
  },

  async price(ctx, offer) {
    void ctx;
    const raw = offer.raw as { offerId: string; query: FlightSearchQuery; index?: number };
    const rebuilt = buildOffer(raw.query, Number(raw.index ?? 0));
    if (!rebuilt) throw createError(409, 'OFFER_UNAVAILABLE', 'Sandbox offer is no longer available');
    return { ...rebuilt, supplierOfferId: raw.offerId };
  },

  async book(ctx, input) {
    injectFailure(ctx, 'book');
    const existing = [...sandboxOrders.values()].find((order) => order.supplierOrderId === input.idempotencyKey);
    if (existing) return existing;
    const pnr = `SBX${(hash(input.idempotencyKey) % 1_000_000).toString().padStart(6, '0')}`;
    const order: SupplierOrderResult & { offerId: string; query: unknown } = {
      supplierOrderId: input.idempotencyKey,
      supplierBookingRef: pnr,
      pnr,
      status: 'RESERVED',
      ticketed: false,
      tickets: [],
      totalAmount: input.offer.supplierTotal,
      currency: input.offer.currency,
      raw: { sandbox: true, pnr, offerId: input.offer.supplierOfferId },
      offerId: input.offer.supplierOfferId,
      query: input.offer.raw,
    };
    sandboxOrders.set(input.idempotencyKey, order);
    return order;
  },

  async issueTicket(ctx, order) {
    injectFailure(ctx, 'issue');
    const existing = sandboxOrders.get(order.supplierOrderId);
    if (existing?.ticketed) return existing;
    const tickets = order.passengers.map((passenger, index) => ({
      passengerIndex: index,
      passengerName: `${passenger.firstName} ${passenger.lastName}`.trim(),
      ticketNumber: `SBX-TKT-${order.pnr}-${index + 1}`,
      pnr: order.pnr,
      airlineCode: order.offer.slices[0]?.segments[0]?.airlineCode ?? 'UN',
      flightNumber: order.offer.slices[0]?.segments[0]?.flightNumber,
    }));
    const issued: SupplierOrderResult & { offerId: string; query: unknown } = {
      ...order,
      status: 'TICKETED',
      ticketed: true,
      tickets,
      supplierOrderId: order.supplierOrderId,
      raw: { sandbox: true, pnr: order.pnr, ticketed: true },
      offerId: existing?.offerId ?? order.offer.supplierOfferId,
      query: existing?.query,
    };
    sandboxOrders.set(order.supplierOrderId, issued);
    return issued;
  },

  async getOrder(ctx, supplierOrderId) {
    void ctx;
    return sandboxOrders.get(supplierOrderId) ?? {
      supplierOrderId,
      pnr: supplierOrderId.startsWith('SBX') ? supplierOrderId : undefined,
      status: 'UNKNOWN',
      ticketed: false,
      tickets: [],
      raw: { sandbox: true },
    };
  },

  async cancel(ctx, input) {
    injectFailure(ctx, 'cancel');
    const existing = sandboxOrders.get(input.order.supplierOrderId);
    if (existing) {
      sandboxOrders.set(input.order.supplierOrderId, { ...existing, status: 'CANCELLED', ticketed: false });
    }
    const penalty = Number(input.order.offer.supplierTotal) * 0.25;
    return {
      status: 'CANCELLED',
      supplierReference: input.order.pnr,
      refundAmount: Math.round((Number(input.order.offer.supplierTotal) - penalty) * 100) / 100,
      currency: input.order.offer.currency,
      refundable: true,
      raw: { sandbox: true },
    };
  },

  async health(ctx) {
    const started = Date.now();
    const mode = failureMode(ctx);
    return {
      ok: mode !== 'timeout',
      latencyMs: Date.now() - started,
      detail: 'Contract sandbox (test only)',
    } satisfies SupplierHealth;
  },

  async listAirlines() {
    return [
      { code: 'P4', name: 'Air Peace', domestic: true, international: true },
      { code: 'QI', name: 'Ibom Air', domestic: true },
      { code: 'U5', name: 'United Nigeria Airlines', domestic: true },
      { code: 'AJ', name: 'Aero Contractors', domestic: true },
      { code: 'EK', name: 'Emirates', international: true },
      { code: 'QR', name: 'Qatar Airways', international: true },
      { code: 'TK', name: 'Turkish Airlines', international: true },
      { code: 'ET', name: 'Ethiopian Airlines', international: true },
    ];
  },
};

export const __sandboxInternals = { routesFor, buildOffer, sandboxOrders };
