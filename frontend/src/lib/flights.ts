import api from './api';

// ============================================================
// Flight platform API client — customer + admin surfaces.
// Mirrors backend/src/services/flights types; the server is the source of
// truth for prices, availability and booking state.
// ============================================================

export type TripType = 'ONE_WAY' | 'RETURN' | 'MULTI_CITY';
export type CabinClass = 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';
export type FlightCategory = 'DOMESTIC' | 'INTERNATIONAL';

/** Raw rows from /flights/airports (Prisma snake_case is intentional). */
export interface Airport {
  code: string;
  name: string;
  city: string;
  country_code: string;
  is_domestic_ng: boolean;
}

/** Raw rows from /flights/airlines. */
export interface AirlineProfile {
  iata_code: string;
  icao_code: string | null;
  name: string;
  country_code: string;
  logo_url: string | null;
  is_domestic_ng: boolean;
  is_active: boolean;
}

export interface ClientSegment {
  airlineCode: string;
  airlineName: string;
  flightNumber: string;
  origin: string;
  destination: string;
  originName?: string;
  destinationName?: string;
  departAt: string;
  arriveAt: string;
  durationMinutes: number;
  aircraft?: string;
  cabin: CabinClass;
  baggage?: { checked?: string | null; cabin?: string | null };
  stops: number;
}

export interface ClientOffer {
  offerRef: string;
  supplier: { code: string; name: string; tier: 'SANDBOX' | 'LIVE' | 'SANDBOX_MODE' };
  airlineCode: string;
  airlineName: string;
  airlineLogoUrl: string | null;
  tripType: TripType;
  cabin: CabinClass;
  currency: string;
  supplierCurrency: string;
  supplierTotal: number;
  totalAmount: number;
  chargeCurrency: string;
  chargeAmount: number;
  fxRate: number;
  pricePerAdult: number;
  fareBrand?: string;
  baggage: Record<string, string>;
  fareRules: { refundable?: boolean | null; changeable?: boolean | null; conditions: string[] };
  slices: Array<{
    direction: string;
    origin: string;
    destination: string;
    departDate: string;
    durationMinutes: number;
    stops: number;
    segments: ClientSegment[];
  }>;
  seatsRemaining?: number | null;
  expiresAt: string;
  validatingAirlines: string[];
}

export interface SearchResponse {
  searchRef: string;
  category: FlightCategory;
  tripType: TripType;
  cabin: CabinClass;
  offers: ClientOffer[];
  suppliers: Array<{ supplierCode: string; supplierName: string; ok: boolean; offerCount: number; latencyMs: number; error?: string }>;
  currency: string;
  chargeCurrencies: string[];
  paymentMethods: string[];
  flexibleDates?: Array<{ date: string; cheapest: { totalAmount: number; currency: string; airlineCode: string } | null }>;
  expiresAt: string;
  disclaimer: string;
}

export interface SearchRequest {
  tripType: TripType;
  slices: Array<{ origin: string; destination: string; date: string }>;
  cabin?: CabinClass;
  adults?: number;
  children?: number;
  infants?: number;
  currency?: string;
  airlineCode?: string;
  directOnly?: boolean;
  flexibleDays?: number;
}

export interface PassengerDraft {
  type: 'ADULT' | 'CHILD' | 'INFANT';
  title?: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender?: 'M' | 'F' | 'X';
  nationality?: string;
  passportNumber?: string;
  passportExpiry?: string;
  passportIssuingCountry?: string;
}

export interface ContactDraft {
  name: string;
  email: string;
  phone: string;
  addressLine1?: string;
  city?: string;
  countryCode?: string;
}

export type BookingStatus =
  | 'AWAITING_PAYMENT' | 'PAYMENT_PENDING' | 'PAID' | 'SUPPLIER_PROCESSING'
  | 'CONFIRMED' | 'TICKET_PENDING' | 'SUPPLIER_FAILED' | 'CANCELLED' | 'EXPIRED'
  | 'PAYMENT_FAILED' | 'REFUND_PENDING' | 'REFUNDED' | 'RESCHEDULED';

export interface FlightBooking {
  id: number;
  booking_ref: string;
  status: BookingStatus;
  payment_status: string;
  trip_type: TripType;
  cabin: CabinClass;
  category: FlightCategory;
  pnr: string | null;
  ticket_numbers: unknown;
  charge_amount: string | number;
  charge_currency: string;
  total_amount: string | number;
  supplier_currency: string;
  payment_method: string | null;
  created_at: string;
  expires_at: string;
  confirmed_at: string | null;
  itinerary: ClientOffer['slices'];
  passengers: PassengerDraft[];
  contact: ContactDraft;
  baggage: Record<string, string>;
  fare_rules: { refundable?: boolean | null; changeable?: boolean | null; conditions: string[] };
  tickets: Array<{
    passenger_name: string;
    passenger_type: string;
    ticket_number: string;
    pnr: string | null;
    airline_code: string;
    flight_number: string | null;
  }>;
  refund_requests: Array<{ id: number; type: string; status: string; requested_at: string; approved_amount?: string | number | null; admin_note?: string | null }>;
  failure_code?: string | null;
  failure_reason?: string | null;
}

export function errorMessage(error: unknown): string {
  const err = error as { response?: { data?: { message?: string; error?: { message?: string } } }; message?: string };
  return err.response?.data?.error?.message ?? err.response?.data?.message ?? err.message ?? 'Something went wrong';
}

// ---- Catalogue --------------------------------------------------------------

export async function getAirports(params: { q?: string; category?: FlightCategory } = {}): Promise<Airport[]> {
  const { data } = await api.get('/flights/airports', { params });
  return data.data ?? [];
}

export async function getAirlines(category?: FlightCategory): Promise<AirlineProfile[]> {
  const { data } = await api.get('/flights/airlines', { params: category ? { category } : {} });
  return data.data ?? [];
}

// ---- Search -----------------------------------------------------------------

export async function searchFlights(body: SearchRequest): Promise<SearchResponse> {
  const { data } = await api.post('/flights/search', body);
  return data.data;
}

export async function getOffer(offerRef: string): Promise<{
  offer: ClientOffer;
  changed: boolean;
  previousChargeAmount: number;
  currentChargeAmount: number;
  available: boolean;
}> {
  const { data } = await api.get(`/flights/offers/${offerRef}`);
  return data.data;
}

// ---- Bookings ---------------------------------------------------------------

export async function createBooking(body: {
  offerRef: string;
  passengers: PassengerDraft[];
  contact: ContactDraft;
  acceptPriceChange?: boolean;
}): Promise<{
  booking: FlightBooking;
  replay: boolean;
  priceChange: { previousChargeAmount: number; currentChargeAmount: number; currency: string } | null;
}> {
  const { data } = await api.post('/flights/bookings', body);
  return data.data;
}

export async function listBookings(status?: string): Promise<FlightBooking[]> {
  const { data } = await api.get('/flights/bookings', { params: status ? { status } : {} });
  return data.data ?? [];
}

export async function getBooking(bookingRef: string): Promise<FlightBooking> {
  const { data } = await api.get(`/flights/bookings/${bookingRef}`);
  return data.data;
}

export async function payBooking(bookingRef: string, method: 'WALLET' | 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL', returnUrl?: string) {
  const { data } = await api.post(`/flights/bookings/${bookingRef}/pay`, { method, returnUrl });
  return data.data as {
    booking: FlightBooking;
    payment: {
      reference: string;
      authorizationUrl?: string | null;
      amount: number;
      currency: string;
      method: string;
      reused: boolean;
    } | null;
    replay: boolean;
  };
}

export async function confirmPayment(bookingRef: string, reference?: string): Promise<{
  booking: FlightBooking;
  verified: boolean;
  settled: boolean;
  replay: boolean;
}> {
  const { data } = await api.post(`/flights/bookings/${bookingRef}/confirm-payment`, reference ? { reference } : {});
  return data.data;
}

export async function cancelUnpaidBooking(bookingRef: string): Promise<{ booking: FlightBooking }> {
  const { data } = await api.post(`/flights/bookings/${bookingRef}/cancel`);
  return data.data;
}

export async function createServiceRequest(bookingRef: string, body: { type: 'CANCEL' | 'REFUND' | 'RESCHEDULE'; reason?: string }) {
  const { data } = await api.post(`/flights/bookings/${bookingRef}/requests`, body);
  return data.data;
}

export async function listServiceRequests() {
  const { data } = await api.get('/flights/requests');
  return data.data as Array<{ id: number; booking_id: number; type: string; status: string; reason: string | null; requested_at: string }>;
}

export async function downloadTicket(bookingRef: string): Promise<void> {
  const response = await api.get(`/flights/bookings/${bookingRef}/ticket.pdf`, { responseType: 'blob' });
  const url = URL.createObjectURL(response.data as Blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `wmpc-eticket-${bookingRef}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// ---- Admin ------------------------------------------------------------------

export interface AdminFlightDashboard {
  generatedAt: string;
  bookings: Record<string, number | Record<string, number>>;
  revenue: { grossNgn30: number; supplierCostNgn30: number; marginNgn30: number; currency: string };
  refunds: { open: number; awaitingDecision: number; completed: number; rejected: number };
  suppliers: Array<{
    code: string; name: string; enabled: boolean; status: string; environment: string;
    credentialsConfigured: boolean; bookings30: number; confirmed30: number; failed30: number;
    successRate: number | null; unreconciled: number; lastHealthAt: string | null;
    lastHealthStatus: string | null; airlineBookingReady: string[]; coverage: unknown;
  }>;
  reconciliation: { pending: number; mismatched: number };
  alerts: Array<{ level: 'INFO' | 'WARN' | 'CRITICAL'; message: string }>;
}

export interface AdminFlightBookingRow {
  id: number;
  bookingRef: string;
  status: string;
  paymentStatus: string;
  category: string;
  tripType: string;
  cabin: string;
  supplierId: number;
  pnr: string | null;
  tickets: string[];
  totalAmount: number;
  chargeAmount: number;
  chargeCurrency: string;
  airlineCode: string | null;
  itinerary: ClientOffer['slices'];
  passengerCount: number;
  contact: ContactDraft;
  createdAt: string;
  failureCode: string | null;
  failureReason: string | null;
}

export async function adminDashboard(): Promise<AdminFlightDashboard> {
  const { data } = await api.get('/admin/flights/dashboard');
  return data.data;
}

export async function adminBookings(params: Record<string, string | number | undefined> = {}) {
  const { data } = await api.get('/admin/flights/bookings', { params });
  return data.data as { rows: AdminFlightBookingRow[]; pagination: { page: number; limit: number; total: number; pages: number } };
}

export async function adminBookingDetail(bookingRef: string) {
  const { data } = await api.get(`/admin/flights/bookings/${bookingRef}`);
  return data.data as FlightBooking & {
    events: Array<{ id: number; event: string; actor: string; detail: unknown; created_at: string }>;
    payments: Array<Record<string, unknown>>;
    supplier: { code: string; name: string; environment: string; kind: string };
  };
}

export async function adminRetryFulfilment(bookingRef: string) {
  const { data } = await api.post(`/admin/flights/bookings/${bookingRef}/retry`);
  return data.data as FlightBooking;
}

export async function adminRecordTickets(bookingRef: string, tickets: Array<{ passengerIndex?: number; passengerName?: string; ticketNumber: string; pnr?: string; airlineCode?: string; flightNumber?: string }>) {
  const { data } = await api.post(`/admin/flights/bookings/${bookingRef}/tickets`, { tickets });
  return data.data as FlightBooking;
}

export async function adminRefundRequests(status?: string) {
  const { data } = await api.get('/admin/flights/requests', { params: status ? { status } : {} });
  return data.data as Array<{
    id: number; booking_id: number; type: string; status: string; reason: string | null;
    requested_amount: string | null; approved_amount: string | null; currency: string;
    requested_at: string; admin_note: string | null; supplier_reference: string | null;
    booking: { booking_ref: string; status: string; payment_method: string | null; pnr: string | null; charge_amount: string };
  }>;
}

export async function adminDecideRefund(requestId: number, body: { action: 'APPROVE' | 'REJECT'; approvedAmount?: number; note?: string; newOfferRef?: string }) {
  const { data } = await api.post(`/admin/flights/requests/${requestId}/decision`, body);
  return data.data;
}

export async function adminCompleteRefund(requestId: number, body: { refundReference: string; note?: string }) {
  const { data } = await api.post(`/admin/flights/requests/${requestId}/complete-refund`, body);
  return data.data;
}

export async function adminSuppliers() {
  const { data } = await api.get('/admin/flights/suppliers');
  return data.data as Array<{
    id: number; code: string; name: string; kind: string; status: string; environment: string;
    isEnabled: boolean; credentialsConfigured: boolean; priority: number; timeoutMs: number;
    commissionPercent: number; markupPercent: number; markupFixed: number; notes: string | null;
    lastHealthAt: string | null; lastHealthStatus: string | null; lastError: string | null;
    airlineBookingReady: string[];
    coverage: Array<{ airlineCode: string; airlineName: string; status: string; domestic: boolean; international: boolean; verifiedAt: string | null }>;
    credentialFields: Array<{ name: string; label: string; required: boolean; secret: boolean; placeholder?: string }>;
    contractNotes: string;
  }>;
}

export async function adminAdapters() {
  const { data } = await api.get('/admin/flights/adapters');
  return data.data;
}

export async function adminUpdateSupplier(code: string, body: Record<string, unknown>) {
  const { data } = await api.patch(`/admin/flights/suppliers/${code}`, body);
  return data.data;
}

export async function adminSaveCredentials(code: string, body: Record<string, string | null>) {
  const { data } = await api.put(`/admin/flights/suppliers/${code}/credentials`, body);
  return data.data;
}

export async function adminTestSupplier(code: string) {
  const { data } = await api.post(`/admin/flights/suppliers/${code}/test`);
  return data.data as { ok: boolean; latencyMs: number; detail?: string };
}

export async function adminVerifySupplier(code: string, body: { airlineCodes?: string[]; departureDate?: string } = {}) {
  const { data } = await api.post(`/admin/flights/suppliers/${code}/verify`, body);
  return data.data;
}

export async function adminTransactions(params: Record<string, string | number | undefined> = {}) {
  const { data } = await api.get('/admin/flights/transactions', { params });
  return data.data as { rows: Array<Record<string, unknown>>; pagination: { page: number; limit: number; total: number; pages: number } };
}

export async function adminReconcileTransaction(transactionId: number, body: { status: 'MATCHED' | 'MISMATCH' | 'IGNORED'; note?: string }) {
  const { data } = await api.post(`/admin/flights/transactions/${transactionId}/reconcile`, body);
  return data.data;
}

export async function adminReconcilePayments(body: { olderThanMinutes?: number; limit?: number } = {}) {
  const { data } = await api.post('/admin/flights/payments/reconcile', body);
  return data.data as {
    checked: number; settled: number; stillPending: number; failed: number;
    results: Array<{ bookingRef: string; reference: string; outcome: 'SETTLED' | 'STILL_PENDING' | 'FAILED'; detail?: string }>;
  };
}

export async function adminRevenueReport(params: Record<string, string | undefined> = {}) {
  const { data } = await api.get('/admin/flights/reports/revenue', { params });
  return data.data as {
    from: string; to: string; groupBy: string; currency: string;
    totals: { bookings: number; confirmed: number; failed: number; grossNgn: number; costNgn: number; marginNgn: number };
    rows: Array<{ key: string; label: string; bookings: number; confirmed: number; failed: number; grossNgn: number; costNgn: number; marginNgn: number; commissionNgn: number; conversionRate: number }>;
    note: string;
  };
}

export async function adminFailureReport() {
  const { data } = await api.get('/admin/flights/reports/failures');
  return data.data as {
    rows: Array<{ bookingRef: string; status: string; paymentStatus: string; failureCode: string | null; failureReason: string | null; chargeAmount: number; chargeCurrency: string; createdAt: string; pnr: string | null }>;
    summary: Array<{ code: string; count: number }>;
  };
}

export async function adminMarkupRules() {
  const { data } = await api.get('/admin/flights/markup-rules');
  return data.data as Array<{
    id: number; supplier_id: number | null; airline_code: string | null; origin: string | null;
    destination: string | null; cabin: string | null; category: string | null;
    commission_percent: string; markup_percent: string; markup_fixed: string; priority: number; is_active: boolean;
  }>;
}

export async function adminCreateMarkupRule(body: Record<string, unknown>) {
  const { data } = await api.post('/admin/flights/markup-rules', body);
  return data.data;
}

export async function adminUpdateMarkupRule(ruleId: number, body: Record<string, unknown>) {
  const { data } = await api.patch(`/admin/flights/markup-rules/${ruleId}`, body);
  return data.data;
}

export async function adminDeleteMarkupRule(ruleId: number) {
  const { data } = await api.delete(`/admin/flights/markup-rules/${ruleId}`);
  return data.data;
}
