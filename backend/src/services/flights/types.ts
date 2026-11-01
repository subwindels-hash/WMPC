// ============================================================
// WMPC Flight Platform — supplier-agnostic domain types
//
// Every supplier adapter (Duffel, Tripgic, Trips.ng, Travu,
// Travelport, Sabre, Amadeus) normalises into exactly these
// shapes. The rest of the platform (search orchestration, pricing,
// booking, ticketing, admin reconciliation) only ever sees these
// types, which is what makes adding a new supplier a
// `providers/<name>.ts` file plus one registry line.
// ============================================================

import { NIGERIAN_DOMESTIC_AIRPORTS } from './catalogueData.js';

export type TripType = 'ONE_WAY' | 'RETURN' | 'MULTI_CITY';
export type CabinClass = 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';
export type PassengerType = 'ADULT' | 'CHILD' | 'INFANT';
export type FlightCategory = 'DOMESTIC' | 'INTERNATIONAL';

export const CABIN_CLASSES: CabinClass[] = ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'];
export const TRIP_TYPES: TripType[] = ['ONE_WAY', 'RETURN', 'MULTI_CITY'];

export interface SearchSlice {
  origin: string;
  destination: string;
  /** YYYY-MM-DD */
  date: string;
}

export interface FlightSearchQuery {
  tripType: TripType;
  slices: SearchSlice[];
  cabin: CabinClass;
  adults: number;
  children: number;
  infants: number;
  currency?: string;
  /** Restrict to one marketing airline (IATA). */
  airlineCode?: string;
  maxConnections?: number;
  directOnly?: boolean;
}

export interface BaggageAllowance {
  checked?: string | null;
  cabin?: string | null;
  checkedPieces?: number | null;
}

export interface NormalizedSegment {
  airlineCode: string;
  airlineName: string;
  flightNumber: string;
  operatingAirlineCode?: string;
  operatingAirlineName?: string;
  origin: string;
  destination: string;
  originName?: string;
  destinationName?: string;
  departAt: string;
  arriveAt: string;
  durationMinutes: number;
  aircraft?: string;
  cabin: CabinClass;
  bookingClass?: string;
  fareBasis?: string;
  baggage?: BaggageAllowance;
  stops: number;
}

export interface NormalizedSlice {
  direction: 'OUTBOUND' | 'INBOUND' | 'MULTI_CITY';
  origin: string;
  destination: string;
  departDate: string;
  durationMinutes: number;
  segments: NormalizedSegment[];
}

export interface FareRules {
  refundable?: boolean | null;
  changeable?: boolean | null;
  conditions: string[];
  penaltyNotes?: string[];
}

export interface NormalizedOffer {
  supplierCode: string;
  supplierOfferId: string;
  tripType: TripType;
  cabin: CabinClass;
  currency: string;
  /** Total payable to the supplier for every passenger. */
  supplierTotal: number;
  baseAmount?: number;
  taxAmount?: number;
  slices: NormalizedSlice[];
  passengers: Array<{ type: PassengerType; count: number; fareAmount?: number }>;
  fareBrand?: string;
  baggage: Record<string, string>;
  fareRules: FareRules;
  expiresAt: string;
  seatsRemaining?: number | null;
  validatingAirlines: string[];
  ancillaries?: Array<{ id: string; type: string; description?: string; amount?: number; currency?: string }>;
  /** Supplier-native payload required for reprice/booking. Persisted, never returned to clients. */
  raw: unknown;
}

export interface PassengerInput {
  type: PassengerType;
  title?: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  /** YYYY-MM-DD */
  dateOfBirth: string;
  gender?: 'M' | 'F' | 'X';
  email?: string;
  phone?: string;
  nationality?: string;
  passportNumber?: string;
  passportExpiry?: string;
  passportIssuingCountry?: string;
}

export interface ContactInput {
  name: string;
  email: string;
  phone: string;
  addressLine1?: string;
  city?: string;
  countryCode?: string;
}

export interface SupplierTicket {
  passengerIndex: number;
  passengerName: string;
  ticketNumber: string;
  pnr?: string;
  airlineCode: string;
  flightNumber?: string;
}

export interface SupplierOrderResult {
  supplierOrderId: string;
  supplierBookingRef?: string;
  pnr?: string;
  status: string;
  ticketed: boolean;
  tickets: SupplierTicket[];
  totalAmount?: number;
  currency?: string;
  raw: unknown;
}

export interface SupplierBookingInput {
  offer: NormalizedOffer;
  passengers: PassengerInput[];
  contact: ContactInput;
  /** Deterministic WMPC reference supplied as the supplier idempotency key. */
  idempotencyKey: string;
  clientIp?: string;
  userAgent?: string;
}

export interface SupplierCancelResult {
  status: string;
  supplierReference?: string;
  refundAmount?: number;
  currency?: string;
  refundable?: boolean;
  raw: unknown;
}

export interface SupplierRescheduleResult {
  status: string;
  supplierOrderId?: string;
  pnr?: string;
  newOffer?: NormalizedOffer;
  raw: unknown;
}

export interface SupplierHealth {
  ok: boolean;
  latencyMs: number;
  detail?: string;
}

export interface SupplierContext {
  supplier: {
    id: number;
    code: string;
    name: string;
    environment: string;
    baseUrl?: string | null;
    timeoutMs: number;
    capabilities: Record<string, unknown>;
  };
  credentials: Record<string, string>;
  /** Test seam: adapters accept an injected fetch implementation. */
  fetchImpl?: typeof fetch;
  /** Internal audit attribution; never serialized to a client or supplier. */
  audit?: { actorId?: number | null; retryOf?: number };
}

export interface SupplierAdapter {
  readonly code: string;
  /** Human-readable notes shown in the admin console. */
  readonly contractNotes: string;
  /** Fields an administrator must supply. Secrets are write-only. */
  readonly credentialFields: Array<{ name: string; label: string; required: boolean; secret: boolean; placeholder?: string }>;
  search(ctx: SupplierContext, query: FlightSearchQuery): Promise<NormalizedOffer[]>;
  price(ctx: SupplierContext, offer: NormalizedOffer): Promise<NormalizedOffer>;
  book(ctx: SupplierContext, input: SupplierBookingInput): Promise<SupplierOrderResult>;
  /** Some suppliers ticket in a separate call after booking. */
  issueTicket?(ctx: SupplierContext, order: SupplierOrderResult & { offer: NormalizedOffer; passengers: PassengerInput[] }): Promise<SupplierOrderResult>;
  getOrder?(ctx: SupplierContext, supplierOrderId: string): Promise<SupplierOrderResult>;
  cancel?(ctx: SupplierContext, input: { order: SupplierOrderResult & { offer: NormalizedOffer }; reason?: string }): Promise<SupplierCancelResult>;
  reschedule?(ctx: SupplierContext, input: { order: SupplierOrderResult & { offer: NormalizedOffer }; newOffer: NormalizedOffer }): Promise<SupplierRescheduleResult>;
  health(ctx: SupplierContext): Promise<SupplierHealth>;
  listAirlines?(ctx: SupplierContext): Promise<Array<{ code: string; name: string; domestic?: boolean; international?: boolean }>>;
}

export function cabinFromString(value: string | undefined | null): CabinClass {
  const v = String(value ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (v === 'PREMIUM_ECONOMY' || v === 'PREMIUMECONOMY' || v === 'PREMIUM') return 'PREMIUM_ECONOMY';
  if (v === 'BUSINESS' || v === 'C') return 'BUSINESS';
  if (v === 'FIRST' || v === 'F') return 'FIRST';
  return 'ECONOMY';
}

export function isDomesticNigerianRoute(
  origin: string,
  destination: string,
  nigeriaAirports: Set<string> = NIGERIAN_DOMESTIC_AIRPORTS,
): boolean {
  return nigeriaAirports.has(origin.toUpperCase()) && nigeriaAirports.has(destination.toUpperCase());
}
