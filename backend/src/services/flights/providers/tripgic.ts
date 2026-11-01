/**
 * TripGic flight adapter — real, documented search transport only.
 *
 * The public reference (reviewed 2026-11-01) publishes the search request and
 * shared envelope, but not a complete itinerary/price/booking schema. The old
 * tolerant normalizer guessed fields, synthesized timestamps and retried booking
 * POSTs without a supplier idempotency contract. Those are not safe foundations
 * for selling tickets. This adapter deliberately preserves the existing flight
 * platform seam while refusing to turn unknown data into bookable inventory.
 *
 * Executable paths live in services/tripgic/registry.ts. Connection success is
 * explicitly NOT booking certification. No simulated supplier response exists.
 */
import { createError } from '../../../middleware/errorHandler.js';
import { tripgicRequest, requireTrackingId } from '../../tripgic/transport.js';
import type { CabinClass, FlightSearchQuery, SupplierAdapter } from '../types.js';

const BOOKING_CLASS: Record<CabinClass, string> = {
  ECONOMY: 'Economy', PREMIUM_ECONOMY: 'Premium Economy', BUSINESS: 'Business', FIRST: 'First',
};

export function tripgicSearchBody(query: FlightSearchQuery, partnerId: string) {
  // Only OneWay is shown in the supplier's public request reference. Do not
  // guess Return/MultiCity enums or silently turn them into a one-way search.
  if (query.tripType !== 'ONE_WAY') {
    throw createError(409, 'TRIPGIC_CONTRACT_BLOCKED', 'TripGic return and multi-city request contracts are not published');
  }
  return {
    journey_type: 'OneWay',
    segment: query.slices.map((slice) => ({
      departure_airport_type: 'AIRPORT', departure_airport: slice.origin,
      arrival_airport_type: 'AIRPORT', arrival_airport: slice.destination, departure_date: slice.date,
    })),
    travelers_adult: query.adults, travelers_child: query.children, travelers_infants: query.infants,
    preferred_carrier: query.airlineCode ? [query.airlineCode] : [''],
    non_stop_flight: query.directOnly ? 'yes' : 'any', baggage_option: 'any',
    booking_class: BOOKING_CLASS[query.cabin], supplier_uid: 'all', partner_id: partnerId, language: 'en',
  };
}

function contractBlocked(): never {
  throw createError(503, 'TRIPGIC_CONTRACT_BLOCKED', 'TripGic booking workflows require the complete supplier specification and sandbox certification');
}

export const tripgicAdapter: SupplierAdapter = {
  code: 'TRIPGIC',
  contractNotes: 'Primary TripGic integration. Real search connectivity is implemented from the public reference. Inventory pricing, booking, ticketing, cancellation and refunds remain fail-closed pending the full supplier schema and certification. A successful connection test does not certify these workflows.',
  credentialFields: [
    { name: 'baseUrl', label: 'Supplier-issued HTTPS base URL', required: true, secret: false },
    { name: 'apikey', label: 'API key', required: true, secret: true },
    { name: 'secretecode', label: 'Secret code', required: true, secret: true },
    { name: 'partnerId', label: 'Partner ID', required: true, secret: false },
  ],
  async search(ctx, query) {
    const payload = await tripgicRequest(ctx, { operation: 'FLIGHT_SEARCH', body: tripgicSearchBody(query, ctx.credentials.partnerId) });
    requireTrackingId(payload);
    // A successful envelope is not an empty-results contract. Never report an
    // empty shop, a fare, or an airline as verified from an unreviewed schema.
    return contractBlocked();
  },
  async price() { return contractBlocked(); },
  async book() { return contractBlocked(); },
  // Do not expose guessed issueTicket/getOrder/cancel paths. In particular an
  // ambiguous create must never be recovered by looking up an invented local ref.
  async health(ctx) {
    const started = Date.now();
    try {
      const date = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
      const payload = await tripgicRequest(ctx, {
        operation: 'CONNECTION_TEST',
        body: tripgicSearchBody({ tripType: 'ONE_WAY', slices: [{ origin: 'LOS', destination: 'ABV', date }], cabin: 'ECONOMY', adults: 1, children: 0, infants: 0 }, ctx.credentials.partnerId),
      });
      requireTrackingId(payload);
      return { ok: true, latencyMs: Date.now() - started, detail: 'Search endpoint authenticated; booking workflows are not certified' };
    } catch {
      return { ok: false, latencyMs: Date.now() - started, detail: 'Connection failed or service unavailable; see redacted API logs' };
    }
  },
};
