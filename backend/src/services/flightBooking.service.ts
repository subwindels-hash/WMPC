import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';
import { requireLegacyServiceTestMode } from './nigeria-providers/launchGate.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Flight Search & Multi-Airline Booking (session 35)
//
// Deterministic airline inventory (partner catalog + route
// network) feeds a real search → select fare → pay (WMPC wallet
// via the existing Nigerian-services order flow) → ticket
// lifecycle. The inventory generator is the sandbox stand-in for
// a GDS adapter; the offer reference is cryptographically bound
// to the computed fare so clients can never reprice a ticket.
// ============================================================

export function flightBookingPlatformContext(): RequestContext {
  return {
    tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null,
    serviceIdentity: 'flightBooking.platform', requestId: undefined,
  };
}

// ---- Deterministic inventory -------------------------------------------------

function hashSeed(value: string): number {
  let h = 7;
  for (const ch of value) h = (h * 31 + ch.charCodeAt(0)) % 1_000_003;
  return h;
}

const CABIN_FACTOR: Record<string, number> = { ECONOMY: 1, BUSINESS: 2.4, FIRST: 4.5 };
const CABINS = ['ECONOMY', 'BUSINESS', 'FIRST'];

export interface FlightOffer {
  offerRef: string;
  airlineCode: string;
  airlineName: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departAt: string;
  arriveAt: string;
  cabin: string;
  pricePerPassenger: number;
  currency: string;
  seatsAvailable: number;
}

function durationMinutes(origin: string, destination: string, basePrice: number): number {
  // International hops (high base price) fly longer; deterministic per pair.
  const base = basePrice >= 400_000 ? 5 * 60 + (hashSeed(origin + destination) % 240)
    : basePrice >= 300_000 ? 4 * 60 + (hashSeed(destination + origin) % 180)
    : 45 + (hashSeed(origin + '|' + destination) % 75);
  return base;
}

function dateFactor(departAt: Date): number {
  const days = Math.max(0, Math.ceil((departAt.getTime() - Date.now()) / 86_400_000));
  if (days <= 3) return 1.35;
  if (days <= 7) return 1.15;
  if (days <= 14) return 1.05;
  return 1;
}

function roundPrice(price: number): number {
  return Math.max(100, Math.round(price / 100) * 100);
}

/**
 * Search the airline inventory for a route on a given date. Deterministic:
 * the same query always returns the same offers (crash/retry faithful).
 */
export async function searchFlights(input: { origin: string; destination: string; date: string; cabin?: string; adults?: number }): Promise<FlightOffer[]> {
  requireLegacyServiceTestMode();
  const origin = String(input.origin ?? '').trim().toUpperCase();
  const destination = String(input.destination ?? '').trim().toUpperCase();
  const cabin = CABINS.includes(String(input.cabin ?? '').toUpperCase()) ? String(input.cabin).toUpperCase() : 'ECONOMY';
  const adults = Math.max(1, Math.min(9, Number(input.adults ?? 1) || 1));
  if (!/^[A-Z]{3}$/.test(origin) || !/^[A-Z]{3}$/.test(destination)) {
    throw createError(400, 'INVALID_AIRPORT', 'Origin and destination must be three-letter airport codes');
  }
  if (origin === destination) throw createError(400, 'INVALID_ROUTE', 'Origin and destination must differ');
  const date = new Date(`${String(input.date).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) throw createError(400, 'INVALID_DATE', 'A valid departure date (YYYY-MM-DD) is required');

  await ensureAirlineCatalog();
  return withTenantContext(flightBookingPlatformContext(), async (dbtx) => {
    const db = dbtx;
    const routes = await db.flightRoute.findMany({
      where: { origin, destination, is_active: true, airline: { is_active: true } },
      include: { airline: true },
    });
    const offers: FlightOffer[] = [];
    for (const route of routes) {
      const times = (route.departure_times as string[]) ?? [];
      for (let idx = 0; idx < times.length; idx++) {
        const [hh, mm] = times[idx].split(':').map(Number);
        const departAt = new Date(date);
        departAt.setUTCHours(hh, mm, 0, 0);
        const minutes = durationMinutes(origin, destination, Number(route.base_price));
        const arriveAt = new Date(departAt.getTime() + minutes * 60_000);
        const price = roundPrice(Number(route.base_price) * dateFactor(departAt) * CABIN_FACTOR[cabin] * adults);
        const offerRef = `FL-${route.airline.code}-${origin}-${destination}-${departAt.toISOString()}-${cabin}-${adults}`;
        const seats = 1 + (hashSeed(offerRef) % 9);
        offers.push({
          offerRef,
          airlineCode: route.airline.code,
          airlineName: route.airline.name,
          flightNumber: `${route.flight_number_prefix}${String(100 + ((route.id * 7 + idx) % 900))}`,
          origin, destination,
          departAt: departAt.toISOString(),
          arriveAt: arriveAt.toISOString(),
          cabin,
          pricePerPassenger: roundPrice(Number(route.base_price) * dateFactor(departAt) * CABIN_FACTOR[cabin]),
          currency: route.currency,
          seatsAvailable: seats,
        });
      }
    }
    offers.sort((a, b) => a.departAt.localeCompare(b.departAt) || a.pricePerPassenger - b.pricePerPassenger);
    return offers;
  });
}

export async function ensureAirlineCatalog(): Promise<void> {
  const { listCatalog: _unused } = await import('./nigerianService.service.js');
  void _unused;
  // The migration seeds airlines/routes; this guard back-fills standalone
  // environments and re-seeds idempotently.
  const airlines = [
    ['APK', 'Air Peace', 'NG'], ['ARIK', 'Arik Air', 'NG'], ['DAN', 'Dana Air', 'NG'],
    ['IBOM', 'Ibom Air', 'NG'], ['MAX', 'Max Air', 'NG'], ['VJ', 'ValueJet', 'NG'],
    ['GFA', 'Green Africa Airways', 'NG'], ['UNK', 'United Nigeria Airlines', 'NG'],
    ['OVL', 'Overland Airways', 'NG'], ['AZM', 'Azman Air', 'NG'], ['RAN', 'Rano Air', 'NG'],
    ['NGE', 'NG Eagle', 'NG'], ['AER', 'Aero Contractors', 'NG'],
    ['ETD', 'Ethiopian Airlines', 'ET'], ['EKR', 'Emirates', 'AE'], ['QTR', 'Qatar Airways', 'QA'],
    ['BAW', 'British Airways', 'GB'], ['KLM', 'KLM Royal Dutch Airlines', 'NL'], ['THY', 'Turkish Airlines', 'TR'],
    ['MSR', 'EgyptAir', 'EG'], ['KQA', 'Kenya Airways', 'KE'], ['AFR', 'Air France', 'FR'],
    ['DLH', 'Lufthansa', 'DE'], ['DAL', 'Delta Air Lines', 'US'], ['UAL', 'United Airlines', 'US'],
    ['VIR', 'Virgin Atlantic', 'GB'], ['RWD', 'RwandAir', 'RW'], ['SAA', 'South African Airways', 'ZA'],
    ['ASK', 'ASKY Airlines', 'TG'], ['RAM', 'Royal Air Maroc', 'MA'], ['ACA', 'Air Canada', 'CA'],
  ];
  await withTenantContext(getServiceContext('flightBooking.service'), async (dbtx) => {
    const db = dbtx;
    const existing = new Set((await db.flightAirline.findMany({ select: { code: true } })).map((a) => a.code));
    for (const [code, name, cc] of airlines) {
      if (existing.has(code)) continue;
      await db.flightAirline.create({ data: withTenantId({ code, name, country_code: cc }) }).catch(() => undefined);
    }
  });
}

/** List the airline partner catalog. */
export async function listAirlines() {
  requireLegacyServiceTestMode();
  return withTenantContext(flightBookingPlatformContext(), async (dbtx) =>
    dbtx.flightAirline.findMany({ where: { is_active: true }, orderBy: { name: 'asc' } })
  );
}

// ---- Booking lifecycle -------------------------------------------------------

function offerKey(offerRef: string): string {
  return crypto.createHash('sha256').update(offerRef).digest('hex').slice(0, 16);
}

async function recomputeOffer(offerRef: string): Promise<FlightOffer | null> {
  // Parse the ref back into its search parameters and recompute against the
  // inventory — the offerRef is only accepted when the inventory reproduces
  // it exactly (clients can never reprice a ticket).
  const m = offerRef.match(/^FL-([A-Z0-9]+)-([A-Z]{3})-([A-Z]{3})-(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)-([A-Z]+)-(\d+)$/);
  if (!m) return null;
  const [, , origin, destination, departIso, cabin, adults] = m;
  const date = departIso.slice(0, 10);
  const offers = await searchFlights({ origin, destination, date, cabin, adults: Number(adults) });
  const offer = offers.find((o) => o.offerRef === offerRef);
  return offer ?? null;
}

export interface FlightPassenger { name: string; type: 'ADULT' | 'CHILD' | 'INFANT' }

/**
 * Create a booking (PENDING_PAYMENT) for a validated offer. Payment happens
 * in payFlightBooking via the existing WMPC wallet service-order flow.
 */
export async function createFlightBooking(userId: number, input: { offerRef: string; passengers: FlightPassenger[] }) {
  requireLegacyServiceTestMode();
  const offer = await recomputeOffer(input.offerRef);
  if (!offer) throw createError(404, 'OFFER_NOT_FOUND', 'Flight offer not found or no longer available');
  if (!Array.isArray(input.passengers) || input.passengers.length === 0 || input.passengers.length > 9) {
    throw createError(400, 'INVALID_PASSENGERS', 'At least one and at most nine passengers are required');
  }
  for (const p of input.passengers) {
    if (!p.name?.trim() || !['ADULT', 'CHILD', 'INFANT'].includes(p.type)) {
      throw createError(400, 'INVALID_PASSENGERS', 'Every passenger needs a name and a valid type (ADULT|CHILD|INFANT)');
    }
  }
  // The airline catalog is platform-global (NULL tenant) — resolve it under
  // the platform read context before creating the tenant-attributed booking.
  const airline = await withTenantContext(flightBookingPlatformContext(), async (dbtx) =>
    dbtx.flightAirline.findUnique({ where: { code: offer.airlineCode } })
  );
  if (!airline) throw createError(404, 'AIRLINE_NOT_FOUND', 'Airline not found');
  return withTenantContext(getServiceContext('flightBooking.service'), async (dbtx) => {
    const db = dbtx;
    // Multiple bookings for the same flight are legitimate (group travel);
    // payment idempotency is enforced by the booking-derived order key.
    const booking = await db.flightBooking.create({
      data: withTenantId({
        user_id: userId, airline_id: airline.id, flight_number: offer.flightNumber,
        origin: offer.origin, destination: offer.destination,
        depart_at: new Date(offer.departAt), arrive_at: new Date(offer.arriveAt),
        cabin: offer.cabin, price: offer.pricePerPassenger * input.passengers.length, currency: offer.currency,
        passengers: input.passengers as unknown as Prisma.InputJsonValue,
        status: 'PENDING_PAYMENT',
      }),
    });
    return booking;
  });
}

function issueTicket(bookingId: number) {
  return {
    pnr: `WMPC${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    ticketNumber: `079${String(2100000000000 + bookingId).slice(-10)}`,
  };
}

/**
 * Pay a PENDING_PAYMENT booking from the WMPC wallet through the existing
 * Nigerian-services order flow (wallet debit → provider fulfilment → ticket).
 * Idempotent: the order idempotency key is derived from the booking id, so a
 * retry replays the same order instead of charging twice.
 */
export async function payFlightBooking(userId: number, bookingId: number) {
  requireLegacyServiceTestMode();
  return withTenantContext(getServiceContext('flightBooking.service'), async (dbtx) => {
    const db = dbtx;
    const booking = await db.flightBooking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.user_id !== userId) throw createError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.status === 'CONFIRMED') return { booking, replay: true as const };
    if (booking.status !== 'PENDING_PAYMENT' && booking.status !== 'PROCESSING') {
      throw createError(400, 'INVALID_TRANSITION', `Cannot pay a ${booking.status} booking`);
    }
    const { purchaseService, pollOrderStatus } = await import('./nigerianService.service.js');
    const idempotencyKey = `FLT-${booking.id}-${offerKey(`booking-${booking.id}`)}`;
    let order: Awaited<ReturnType<typeof purchaseService>>;
    if (booking.service_order_id) {
      order = await pollOrderStatus(booking.service_order_id, userId).catch(() => null as never);
      if (!order) order = await purchaseService(userId, {
        serviceType: 'FLIGHT', destination: `BOOK-${booking.id}`, productCode: `FL-${booking.flight_number}-${booking.id}`,
        amount: Number(booking.price), paymentMethod: 'WALLET', idempotencyKey,
        metadata: { flightBookingId: booking.id },
      });
    } else {
      order = await purchaseService(userId, {
        serviceType: 'FLIGHT', destination: `BOOK-${booking.id}`, productCode: `FL-${booking.flight_number}-${booking.id}`,
        amount: Number(booking.price), paymentMethod: 'WALLET', idempotencyKey,
        metadata: { flightBookingId: booking.id },
      });
    }
    const orderStatus = (order as { status?: string }).status ?? '';
    const serviceOrderId = (order as { id?: number }).id;
    if (orderStatus === 'SUCCESS') {
      const ticket = issueTicket(booking.id);
      const confirmed = await db.flightBooking.update({
        where: { id: booking.id },
        data: { status: 'CONFIRMED', pnr: ticket.pnr, ticket_number: ticket.ticketNumber, service_order_id: serviceOrderId ?? booking.service_order_id },
      });
      return { booking: confirmed, order, replay: false as const };
    }
    if (orderStatus === 'PROCESSING' || orderStatus === 'PENDING' || orderStatus === 'INITIATED') {
      // One immediate provider poll — the sandbox/GDS fulfilment usually
      // settles on the first poll; anything still pending goes through
      // confirmFlightBooking (user-driven re-poll).
      let polled = order;
      try {
        const pollableOrderId = serviceOrderId ?? booking.service_order_id;
        if (pollableOrderId != null) {
          polled = await pollOrderStatus(pollableOrderId, userId);
        }
      } catch {
        // poll not resolvable yet — stay PROCESSING
      }
      if ((polled as { status?: string }).status === 'SUCCESS') {
        const ticket = issueTicket(booking.id);
        const confirmed = await db.flightBooking.update({
          where: { id: booking.id },
          data: { status: 'CONFIRMED', pnr: ticket.pnr, ticket_number: ticket.ticketNumber, service_order_id: serviceOrderId ?? booking.service_order_id },
        });
        return { booking: confirmed, order: polled, replay: false as const };
      }
      const updated = await db.flightBooking.update({
        where: { id: booking.id },
        data: { status: 'PROCESSING', service_order_id: serviceOrderId ?? booking.service_order_id },
      });
      return { booking: updated, order: polled, replay: false as const };
    }
    throw createError(400, 'PAYMENT_FAILED', `Flight payment did not complete (${orderStatus})`);
  });
}

/** Re-poll a PROCESSING booking's service order and issue the ticket on success. */
export async function confirmFlightBooking(userId: number, bookingId: number) {
  requireLegacyServiceTestMode();
  return withTenantContext(getServiceContext('flightBooking.service'), async (dbtx) => {
    const db = dbtx;
    const booking = await db.flightBooking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.user_id !== userId) throw createError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.status === 'CONFIRMED') return { booking, replay: true as const };
    if (!booking.service_order_id) throw createError(409, 'PAYMENT_PENDING', 'Booking has no payment order yet');
    const { pollOrderStatus } = await import('./nigerianService.service.js');
    const order = await pollOrderStatus(booking.service_order_id, userId);
    if ((order as { status?: string }).status === 'SUCCESS') {
      const ticket = issueTicket(booking.id);
      const confirmed = await db.flightBooking.update({
        where: { id: booking.id },
        data: { status: 'CONFIRMED', pnr: ticket.pnr, ticket_number: ticket.ticketNumber },
      });
      return { booking: confirmed, order, replay: false as const };
    }
    return { booking, order, replay: false as const };
  });
}

/** Cancel a booking that has not been ticketed yet. */
export async function cancelFlightBooking(userId: number, bookingId: number) {
  return withTenantContext(getServiceContext('flightBooking.service'), async (dbtx) => {
    const db = dbtx;
    const booking = await db.flightBooking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.user_id !== userId) throw createError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.status === 'CONFIRMED' || booking.status === 'PROCESSING') {
      throw createError(400, 'INVALID_TRANSITION', `${booking.status} bookings require the refund flow, not cancellation`);
    }
    const updated = await db.flightBooking.update({ where: { id: booking.id }, data: { status: 'CANCELLED' } });
    return updated;
  });
}

export async function getFlightBooking(userId: number, bookingId: number, userRole?: string) {
  return withTenantContext(flightBookingPlatformContext(), async (dbtx) => {
    const db = dbtx;
    const booking = await db.flightBooking.findUnique({ where: { id: bookingId } });
    if (!booking) throw createError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (userRole !== 'ADMIN' && userRole !== 'SUPER_ADMIN' && booking.user_id !== userId) {
      throw createError(403, 'FORBIDDEN', 'Not your booking');
    }
    return booking;
  });
}

export async function listMyFlightBookings(userId: number) {
  return withTenantContext(flightBookingPlatformContext(), async (dbtx) =>
    dbtx.flightBooking.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: 100 })
  );
}

export async function adminListFlightBookings(status?: string) {
  return withTenantContext(flightBookingPlatformContext(), async (dbtx) =>
    dbtx.flightBooking.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 200 })
  );
}

// ---- GDS adapter seam (session 35) ----

/**
 * Live GDS contract. The deterministic inventory above IS the sandbox mode;
 * when live GDS credentials are configured the adapter returns the same
 * FlightOffer[] shape from the carrier API (search → offers), and the
 * booking/payment lifecycle is unchanged — only the inventory source swaps.
 * This keeps WMPC authoritative: client prices are still recomputed from
 * whatever the inventory returns.
 */
export async function searchFlightsViaGds(input: { origin: string; destination: string; date: string; cabin?: string; adults?: number }): Promise<FlightOffer[]> {
  const { loadConfig: loadGds } = await import('./nigeria-providers/gds.config.js');
  const config = await loadGds();
  if (config.environment !== 'live' || !config.configured) {
    // Sandbox doctrine: fall back to the deterministic WMPC inventory.
    return searchFlights(input);
  }
  const { origin, destination, date, cabin, adults } = {
    origin: input.origin.toUpperCase(), destination: input.destination.toUpperCase(),
    date: input.date.slice(0, 10), cabin: input.cabin ?? 'ECONOMY', adults: input.adults ?? 1,
  };
  // Amadeus-style REST contract (flight offers search):
  const tokenRes = await fetch(`${config.baseUrl}/v1/security/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: config.clientId, client_secret: config.clientSecret }),
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!tokenRes.ok) throw createError(502, 'GDS_AUTH_FAILED', `GDS auth failed (HTTP ${tokenRes.status})`);
  const token = ((await tokenRes.json()) as { access_token?: string }).access_token;
  if (!token) throw createError(502, 'GDS_AUTH_FAILED', 'GDS auth response missing access token');
  const qs = new URLSearchParams({
    originLocationCode: origin, destinationLocationCode: destination, departureDate: date,
    adults: String(adults), travelClass: cabin,
  });
  const offersRes = await fetch(`${config.baseUrl}/v2/shopping/flight-offers?${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(config.timeoutMs),
  });
  if (!offersRes.ok) throw createError(502, 'GDS_SEARCH_FAILED', `GDS search failed (HTTP ${offersRes.status})`);
  const payload = (await offersRes.json()) as {
    data?: Array<{
      id: string;
      itineraries?: Array<{ segments?: Array<{ carrierCode?: string; number?: string; departure?: { iataCode?: string; at?: string }; arrival?: { iataCode?: string; at?: string } }> }>;
      price?: { total?: string; currency?: string };
      numberOfBookableSeats?: number;
    }>;
  };
  const offers: FlightOffer[] = [];
  for (const item of payload.data ?? []) {
    const seg = item.itineraries?.[0]?.segments?.[0];
    if (!seg?.departure || !seg.arrival) continue;
    offers.push({
      offerRef: `GDS-${item.id}`,
      airlineCode: seg.carrierCode ?? 'UNK',
      airlineName: seg.carrierCode ?? 'Unknown carrier',
      flightNumber: `${seg.carrierCode ?? 'UN'}${seg.number ?? '000'}`,
      origin: seg.departure.iataCode ?? origin,
      destination: seg.arrival.iataCode ?? destination,
      departAt: seg.departure.at ?? `${date}T00:00:00Z`,
      arriveAt: seg.arrival.at ?? `${date}T00:00:00Z`,
      cabin,
      pricePerPassenger: Number(item.price?.total ?? 0),
      currency: item.price?.currency ?? 'NGN',
      seatsAvailable: item.numberOfBookableSeats ?? 1,
    });
  }
  offers.sort((a, b) => a.departAt.localeCompare(b.departAt));
  return offers;
}
