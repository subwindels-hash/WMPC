/**
 * TripGic product registry. Paths are transcribed from the supplier's public
 * reference, NOT inferred from product names. A listed path is not an implemented
 * integration: executable operations must have a reviewed request/response codec.
 * https://www.tripgic.com/docs.html (reviewed 2026-11-01).
 */
export const TRIPGIC_SERVICES = [
  { key: 'FLIGHTS', label: 'Flight Aggregation API', defaultEnabled: true, prefix: '/flight/', documentation: 'https://www.tripgic.com/flights.html' },
  { key: 'HOTELS', label: 'Hotel Booking API', defaultEnabled: false, prefix: '/hotel/', documentation: 'https://www.tripgic.com/hotels.html' },
  { key: 'TRANSFERS', label: 'Transfer API', defaultEnabled: false, prefix: '/Transfer/', documentation: 'https://www.tripgic.com/transfers.html' },
  { key: 'CARS', label: 'Car Rental API', defaultEnabled: false, prefix: null, documentation: 'https://www.tripgic.com/cars.html' },
  { key: 'ACTIVITIES', label: 'Activities & Tours API', defaultEnabled: false, prefix: '/activity/', documentation: 'https://www.tripgic.com/activities.html' },
  { key: 'TOUR_PACKAGES', label: 'Tour Package API', defaultEnabled: false, prefix: '/service-tour/', documentation: 'https://www.tripgic.com/tours.html' },
  { key: 'TRAINS', label: 'Train API', defaultEnabled: false, prefix: '/train/', documentation: 'https://www.tripgic.com/trains.html' },
  { key: 'VISAS', label: 'Visa API', defaultEnabled: false, prefix: '/visa/', documentation: 'https://www.tripgic.com/visa.html' },
  { key: 'LOUNGES', label: 'Business Lounge API', defaultEnabled: false, prefix: null, documentation: 'https://www.tripgic.com/lounge.html' },
  { key: 'MEET_GREET', label: 'Meet & Greet API', defaultEnabled: false, prefix: null, documentation: 'https://www.tripgic.com/meet-greet.html' },
  { key: 'ESIMS', label: 'Travel eSIM API', defaultEnabled: false, prefix: '/esim/', documentation: 'https://www.tripgic.com/esim.html' },
  { key: 'FAST_TRACK', label: 'Fast Track API', defaultEnabled: false, prefix: null, documentation: 'https://www.tripgic.com/fast-track.html' },
] as const;

export type TripGicServiceKey = typeof TRIPGIC_SERVICES[number]['key'];
export type TripGicEnvironment = 'sandbox' | 'live';
export const TRIPGIC_ENVIRONMENTS: readonly TripGicEnvironment[] = ['sandbox', 'live'];
export const OPTIONAL_TRIPGIC_SERVICES = TRIPGIC_SERVICES.filter((s) => s.key !== 'FLIGHTS');

// Case, spaces and the supplier's spelling (including "auto-suggetion") matter.
const PATHS: Record<string, readonly string[]> = {
  FLIGHTS: [
    '/flight/search', '/flight/branded-fare', '/flight/validate', '/flight/validation-get-status',
    '/flight/update-travellers', '/flight/create-booking', '/flight/get-baggage-option',
    '/flight/update-baggage', '/flight/get-seat-plan', '/flight/update-seat',
    '/flight/get-meal-option', '/flight/update-meals', '/flight/Booking details',
    '/flight/issue-ticket', '/flight/cancel-booking',
  ],
  HOTELS: [
    '/hotel/auto-suggetion', '/hotel/search', '/hotel/rooms', '/hotel/get-hotel-details',
    '/hotel/validate', '/hotel/validation-price-get-detail', '/hotel/update-travellers',
    '/hotel/create', '/hotel/booking-details', '/hotel/issue-voucher', '/hotel/cancel-booking',
  ],
  TRANSFERS: [
    '/Transfer/Transfer Search', '/Transfer/Single Transfer Search', '/Transfer/Update Traveler Info',
    '/Transfer/Create Booking', '/Transfer/Cancel Booking', '/Transfer/Booking details',
  ],
  ACTIVITIES: [
    '/activity/search', '/activity/search-single', '/activity/validation-get-details',
    '/activity/update-traveler', '/activity/create-booking', '/activity/cancel-booking', '/activity/booking-details',
  ],
  TOUR_PACKAGES: [
    '/service-tour/city-suggestion', '/service-tour/search', '/service-tour/details',
    '/service-tour/validate', '/service-tour/validation-details', '/service-tour/update-traveller',
    '/service-tour/order', '/service-tour/order-details', '/service-tour/issue-order',
  ],
  TRAINS: [
    '/train/search', '/train/single-train', '/train/validate', '/train/validation-details',
    '/train/update-traveller', '/train/create-booking', '/train/cancel-booking', '/train/booking-details',
  ],
  VISAS: ['/visa/search', '/visa/details', '/visa/validate-details', '/visa/get-validate-details', '/visa/create-order', '/visa/booking-details'],
  ESIMS: [
    '/esim/search', '/esim/single-esim-package', '/esim/update-customer', '/esim/create-booking',
    '/esim/data-usage', '/esim/booking-details', '/esim/installation-instructions',
    '/esim/compatible-devices', '/esim/topup-packages', '/esim/topup-booking', '/esim/topup-history',
  ],
};

// This is a code-review allowlist, never an admin-editable feature flag. Adding a
// path here requires a tested codec, supplier price/currency checks, a durable
// idempotency/reconciliation contract, and the existing verified-payment gate.
export const EXECUTABLE_OPERATIONS = {
  FLIGHT_SEARCH: { service: 'FLIGHTS', path: '/flight/search' },
  CONNECTION_TEST: { service: 'FLIGHTS', path: '/flight/search' },
} as const;
export type TripGicOperation = keyof typeof EXECUTABLE_OPERATIONS;

export function isTripGicServiceKey(value: unknown): value is TripGicServiceKey {
  return typeof value === 'string' && TRIPGIC_SERVICES.some((s) => s.key === value);
}
export function serviceDefinition(key: TripGicServiceKey) {
  return TRIPGIC_SERVICES.find((s) => s.key === key)!;
}
export function documentedPaths(key: TripGicServiceKey): readonly string[] {
  return PATHS[key] ?? [];
}
export function contractBlockers(key: TripGicServiceKey): string[] {
  const definition = serviceDefinition(key);
  const blockers = ['Supplier-issued base URL and environment-specific credentials are required.'];
  if (!definition.prefix) {
    blockers.push('No endpoint reference is published for this product. Obtain the supplier specification before implementation.');
  } else {
    blockers.push('The public reference lists paths, but not complete request/response schemas, price fields, confirmation states, idempotency rules or refund semantics.');
  }
  if (key === 'FLIGHTS') {
    blockers.push('Only the search request and shared response envelope are public. Search connectivity can be tested; inventory normalization, booking, ticketing, cancellation and refunds require the full specification and sandbox certification.');
  }
  blockers.push('No supplier webhook authentication or event schema is published. WMPC does not expose an unverified TripGic webhook receiver.');
  return blockers;
}

/** The switch is desired state; availability additionally requires a safe contract. */
export function serviceAvailability(key: TripGicServiceKey, enabled: boolean, credentialsConfigured: boolean) {
  if (!enabled) return { available: false, state: 'DISABLED', reason: 'Disabled by Super Admin' };
  if (!credentialsConfigured) return { available: false, state: 'NOT_CONFIGURED', reason: 'Environment credentials are incomplete' };
  if (key === 'FLIGHTS') return { available: false, state: 'CONTRACT_BLOCKED', reason: 'Search connection only; booking contract is not certified' };
  return { available: false, state: 'CONTRACT_BLOCKED', reason: 'Supplier workflow contract is not implemented or certified' };
}
