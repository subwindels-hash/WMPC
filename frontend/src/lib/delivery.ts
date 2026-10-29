// ============================================================
// WMPC Delivery — frontend client
//
// Thin, typed wrapper over /api/v1/delivery. Every amount shown to a customer
// comes from a SERVER-CALCULATED quote: nothing here computes a fee, invents an
// ETA, or decides a destination is serviceable. When the API has no answer the
// UI must say so rather than guess.
// ============================================================

import api from '@/lib/api';

export type DeliveryMethod = 'HOME_DELIVERY' | 'PICKUP_POINT' | 'VENDOR_PICKUP' | 'WAREHOUSE_FULFILMENT';
export type DeliveryServiceLevel = 'ECONOMY' | 'STANDARD' | 'EXPRESS' | 'SAME_DAY';

export interface DeliveryAddress {
  id: number;
  label: string | null;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postcode: string | null;
  country: string;
  delivery_notes: string | null;
  is_default: boolean;
  archived_at: string | null;
}

export interface DeliveryAddressInput {
  label?: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  postcode?: string | null;
  country?: string;
  deliveryNotes?: string | null;
  isDefault?: boolean;
}

export interface DeliveryQuote {
  quoteRef: string;
  status: string;
  method: string;
  serviceLevel: string | null;
  providerCode: string | null;
  source: string;
  amount: number;
  currency: string;
  isEstimate: boolean;
  breakdown: Array<{ label: string; amount: number }>;
  etaMinDays: number | null;
  etaMaxDays: number | null;
  etaText: string | null;
  expiresAt: string;
  notes: string[];
}

export interface DeliveryOption {
  method: DeliveryMethod;
  serviceLevel: DeliveryServiceLevel | null;
  providerCode: string | null;
  providerName: string | null;
  quoteRef: string;
  amount: number;
  currency: string;
  isEstimate: boolean;
  source: 'PRICING_RULE' | 'PROVIDER_QUOTE';
  etaMinDays: number | null;
  etaMaxDays: number | null;
  etaLabel: string | null;
  breakdown: Array<{ label: string; amount: number }>;
  expiresAt: string;
  notes: string[];
}

export interface DeliveryOptionsResponse {
  options: DeliveryOption[];
  notes: string[];
}

export interface TrackingStep {
  status: string;
  label: string;
  /** True only when the shipment has a recorded event proving this step. */
  reached: boolean;
  at: string | null;
  current: boolean;
  /** Exception / failure steps that sit off the happy path. */
  isBranch: boolean;
}

export interface TrackingView {
  trackingNumber: string;
  status: string;
  statusLabel: string;
  delivered: boolean;
  method: string | null;
  serviceLevel: string | null;
  provider: string | null;
  orderNumber: string | null;
  createdAt: string;
  timeline: TrackingStep[];
  eta: { text: string | null; isEstimate: boolean; from: string | null; to: string | null };
  /** Present ONLY when a courier reported a coordinate within the last
   *  30 minutes. Otherwise null — the UI must never draw a guessed pin. */
  map: { latitude: number; longitude: number; label: string | null; recordedAt: string; source: 'COURIER_EVENT' } | null;
  pickup: {
    code: string;
    name: string;
    address: string;
    city: string;
    state: string;
    phone: string | null;
    operatingHours: unknown;
    collectionDeadlineAt: string | null;
    instructions: string;
  } | null;
  proofOfDelivery: { method: string; recipientName: string | null; verifiedAt: string | null } | null;
  support: { message: string; contactPath: string };
}

export interface PickupLocation {
  id: number;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string | null;
  operating_hours: Record<string, string> | null;
  collection_deadline_days: number | null;
  latitude: string | number | null;
  longitude: string | number | null;
  provider: { code: string; name: string } | null;
}

export interface VendorFulfilment {
  id: number;
  group_ref: string;
  order_id: number;
  order_number?: string | null;
  status: string;
  method: string;
  shipping_fee: string | number;
  accept_deadline_at: string | null;
  dispatch_deadline_at: string | null;
  ready_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  overdue?: boolean;
  shipments?: Array<{
    id: number;
    tracking_number: string;
    status: string;
    carrier_name: string | null;
    provider_code: string | null;
  }>;
  items?: Array<{ product_name: string | null; quantity: number }>;
}

export interface VendorPerformance {
  totalShipments: number;
  delivered: number;
  onTime: number;
  late: number;
  cancelled: number;
  failed: number;
  exceptionsOpen: number;
  onTimeRate: number | null;
  avgDispatchHours: number | null;
  avgDeliveryHours: number | null;
  shippingCost: number;
}

function unwrap<T>(response: { data?: { data?: T } }): T {
  return (response?.data?.data ?? (null as unknown)) as T;
}

export function errorMessage(error: unknown, fallback = 'Something went wrong'): string {
  const err = error as { response?: { data?: { error?: { message?: string } } }; message?: string };
  return err?.response?.data?.error?.message || err?.message || fallback;
}

// ---- Address book -------------------------------------------------------

export async function listAddresses(): Promise<DeliveryAddress[]> {
  return unwrap<DeliveryAddress[]>(await api.get('/delivery/addresses'));
}

export async function createAddress(input: DeliveryAddressInput): Promise<DeliveryAddress> {
  return unwrap<DeliveryAddress>(await api.post('/delivery/addresses', input));
}

export async function updateAddress(id: number, input: Partial<DeliveryAddressInput>): Promise<DeliveryAddress> {
  return unwrap<DeliveryAddress>(await api.patch(`/delivery/addresses/${id}`, input));
}

export async function archiveAddress(id: number): Promise<void> {
  await api.delete(`/delivery/addresses/${id}`);
}

// ---- Quotes & options ---------------------------------------------------

export interface QuoteRequestPayload {
  vendorId: number;
  addressId?: number;
  address?: Partial<DeliveryAddressInput> & { city: string; state: string };
  items?: Array<{ productId: number; quantity: number }>;
  method?: DeliveryMethod;
  serviceLevel?: DeliveryServiceLevel | null;
  providerCode?: string | null;
  cashOnDelivery?: boolean;
  orderSubtotal?: number | null;
  distanceKm?: number | null;
  idempotencyKey?: string;
}

export async function listDeliveryOptions(payload: QuoteRequestPayload): Promise<DeliveryOptionsResponse> {
  return unwrap<DeliveryOptionsResponse>(await api.post('/delivery/options', payload));
}

export async function createQuote(payload: QuoteRequestPayload): Promise<DeliveryQuote> {
  return unwrap<DeliveryQuote>(await api.post('/delivery/quotes', payload));
}

export async function getQuote(quoteRef: string): Promise<DeliveryQuote> {
  return unwrap<DeliveryQuote>(await api.get(`/delivery/quotes/${encodeURIComponent(quoteRef)}`));
}

export async function listPickupPoints(state?: string): Promise<PickupLocation[]> {
  const response = await api.get('/delivery/pickup-points', { params: state ? { state } : undefined });
  return unwrap<PickupLocation[]>(response);
}

// ---- Tracking -----------------------------------------------------------

export async function trackShipment(trackingNumber: string): Promise<TrackingView> {
  return unwrap<TrackingView>(await api.get(`/delivery/track/${encodeURIComponent(trackingNumber)}`));
}

export async function trackOrder(orderId: number): Promise<unknown> {
  return unwrap<unknown>(await api.get(`/delivery/orders/${orderId}/tracking`));
}

// ---- Vendor "Orders & Delivery" -----------------------------------------

export interface PageMeta {
  pagination?: { page: number; limit: number; total: number; totalPages: number };
}

export async function listVendorFulfilments(params: {
  status?: string;
  overdueOnly?: boolean;
  page?: number;
  limit?: number;
} = {}): Promise<{ items: VendorFulfilment[]; meta?: PageMeta }> {
  const response = await api.get('/vendor/delivery/orders', { params });
  return {
    items: unwrap<VendorFulfilment[]>(response) ?? [],
    meta: (response.data as { meta?: PageMeta }).meta,
  };
}

export async function vendorPerformance(): Promise<VendorPerformance> {
  return unwrap<VendorPerformance>(await api.get('/vendor/delivery/performance'));
}

export async function acceptFulfilment(groupId: number, note?: string): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/vendor/delivery/orders/${groupId}/accept`, { note }));
}

export async function rejectFulfilment(groupId: number, reason: string): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/vendor/delivery/orders/${groupId}/reject`, { reason }));
}

export async function markFulfilmentPrepared(groupId: number, note?: string): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/vendor/delivery/orders/${groupId}/prepared`, { note }));
}

export async function markFulfilmentReady(groupId: number, note?: string): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/vendor/delivery/orders/${groupId}/ready`, { note }));
}

export async function dispatchFulfilment(
  groupId: number,
  payload: { trackingNumber?: string; providerCode?: string | null; carrierName?: string | null; note?: string },
): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/vendor/delivery/orders/${groupId}/dispatch`, payload));
}

export async function vendorShipment(shipmentId: number): Promise<unknown> {
  return unwrap<unknown>(await api.get(`/vendor/delivery/shipments/${shipmentId}`));
}

export async function recordWaybill(shipmentId: number, payload: { trackingNumber: string; carrierName?: string | null }): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/vendor/delivery/shipments/${shipmentId}/waybill`, payload));
}

export async function shipmentLabel(shipmentId: number): Promise<{ labelUrl: string | null; manual: boolean }> {
  return unwrap<{ labelUrl: string | null; manual: boolean }>(await api.get(`/vendor/delivery/shipments/${shipmentId}/label`));
}

export async function cancelShipment(shipmentId: number, reason: string): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/vendor/delivery/shipments/${shipmentId}/cancel`, { reason }));
}

export async function raiseException(
  shipmentId: number,
  payload: { type: string; reason: string; notes?: string | null },
): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/vendor/delivery/shipments/${shipmentId}/exceptions`, payload));
}

/** The customer-facing tracking URL shared in notifications. */
export function trackingLink(trackingNumber: string): string {
  return `/track/${encodeURIComponent(trackingNumber)}`;
}

/** Human label for a method — never a promise about a date. */
export function methodLabel(method: string): string {
  switch (method) {
    case 'HOME_DELIVERY':
      return 'Doorstep delivery';
    case 'PICKUP_POINT':
      return 'Collect from a pickup point';
    case 'VENDOR_PICKUP':
      return 'Pick up from the vendor';
    case 'WAREHOUSE_FULFILMENT':
      return 'WMPC warehouse fulfilment';
    default:
      return method.replace(/_/g, ' ').toLowerCase();
  }
}

export function serviceLevelLabel(level: string | null | undefined): string {
  switch (level) {
    case 'ECONOMY':
      return 'Economy';
    case 'STANDARD':
      return 'Standard';
    case 'EXPRESS':
      return 'Express';
    case 'SAME_DAY':
      return 'Same day';
    default:
      return 'Standard';
  }
}

export function formatEta(option: { etaLabel?: string | null; etaMinDays?: number | null; etaMaxDays?: number | null }): string {
  if (option.etaLabel) return option.etaLabel;
  const { etaMinDays: min, etaMaxDays: max } = option;
  if (min == null || max == null) return 'Delivery window confirmed at dispatch';
  return min === max ? `${min} working day` : `${min}–${max} working days`;
}

// ---- Admin / Super Admin console ----------------------------------------

export interface AdminDeliveryDashboard {
  generatedAt: string;
  shipmentsByStatus: Record<string, number>;
  delayedShipments: number;
  openExceptions: number;
  failedAttempts: number;
  providers: Array<{ code: string; name: string; is_enabled: boolean; is_sandbox: boolean; adapter: string }>;
  enabledProviders: number;
  pickupLocations: Record<string, number>;
  quotesLast24h: number;
  webhooksLast24h: Record<string, number>;
  providerInvoicesOpen: number;
  avgDeliveryHours30d: number | null;
  shippingRevenue30d: number;
  providerCost30d: number;
}

export interface AdminProvider {
  id: number;
  code: string;
  name: string;
  kind: string;
  adapter: string;
  priority: number;
  is_enabled: boolean;
  is_sandbox: boolean;
  capabilities: Record<string, boolean>;
  commercial_reference?: string | null;
  credentials: { configured: string[]; missing?: string[] } | Record<string, unknown>;
  webhookSecretConfigured: boolean;
  sandboxAllowedHere: boolean;
}

export interface AdminShipmentRow {
  id: number;
  tracking_number: string;
  status: string;
  method: string;
  provider_code: string | null;
  created_at: string;
  delivered_at: string | null;
  customer_charge: string | number | null;
  provider_cost: string | number | null;
  order?: { order_number: string; customer_id: number; vendor_id: number; status: string } | null;
  provider?: { code: string; name: string } | null;
  exceptions?: Array<{ id: number; type: string; reason: string; created_at: string }>;
}

export interface AdminBillingRecord {
  id: number;
  provider_id: number;
  invoice_ref: string;
  shipment_id: number | null;
  amount: string | number;
  customer_charge: string | number | null;
  variance: string | number | null;
  status: string;
  created_at: string;
}

/** The API returns the stored policy row (snake_case). Writes use the
 *  camelCase input names below; the server maps and audits them. */
export interface DeliveryPolicyView {
  id: number;
  policy_key: string;
  vendor_accept_deadline_hours: number;
  vendor_dispatch_deadline_hours: number;
  reminder_lead_hours: number;
  escalation_hours: number;
  auto_cancel_on_late: boolean;
  escrow_release_after_delivery_days: number;
  delivery_otp_required: boolean;
  cod_enabled: boolean;
  cod_fee_amount: string | number;
  pickup_points_enabled: boolean;
  pickup_collection_deadline_days: number;
  warehouse_fulfilment_enabled: boolean;
  warehouse_fees_enabled: boolean;
  min_delivery_charge: string | number;
  free_delivery_threshold: string | number | null;
  max_quote_age_minutes: number;
  updated_at: string;
}

export interface DeliveryPolicyPatch {
  vendorAcceptDeadlineHours?: number;
  vendorDispatchDeadlineHours?: number;
  reminderLeadHours?: number;
  escalationHours?: number;
  autoCancelOnLate?: boolean;
  escrowReleaseAfterDeliveryDays?: number;
  deliveryOtpRequired?: boolean;
  codEnabled?: boolean;
  codFeeAmount?: number;
  pickupPointsEnabled?: boolean;
  pickupCollectionDeadlineDays?: number;
  warehouseFulfilmentEnabled?: boolean;
  warehouseFeesEnabled?: boolean;
  minDeliveryCharge?: number;
  freeDeliveryThreshold?: number | null;
  maxQuoteAgeMinutes?: number;
}

export async function adminDashboard(): Promise<AdminDeliveryDashboard> {
  return unwrap<AdminDeliveryDashboard>(await api.get('/admin/delivery/dashboard'));
}

export async function adminShipments(params: {
  status?: string;
  providerCode?: string;
  exceptionOnly?: boolean;
  page?: number;
  limit?: number;
} = {}): Promise<{ items: AdminShipmentRow[]; total: number }> {
  const response = await api.get('/admin/delivery/shipments', { params });
  const meta = (response.data as { meta?: { pagination?: { total?: number } } }).meta;
  return { items: unwrap<AdminShipmentRow[]>(response) ?? [], total: meta?.pagination?.total ?? 0 };
}

export async function adminProviders(): Promise<AdminProvider[]> {
  return unwrap<AdminProvider[]>(await api.get('/admin/delivery/providers'));
}

export async function adminCreateProvider(payload: Record<string, unknown>): Promise<AdminProvider> {
  return unwrap<AdminProvider>(await api.post('/admin/delivery/providers', payload));
}

export async function adminUpdateProvider(providerId: number, payload: Record<string, unknown>): Promise<AdminProvider> {
  return unwrap<AdminProvider>(await api.patch(`/admin/delivery/providers/${providerId}`, payload));
}

export async function adminPolicy(): Promise<DeliveryPolicyView> {
  return unwrap<DeliveryPolicyView>(await api.get('/admin/delivery/policy'));
}

export async function adminUpdatePolicy(payload: DeliveryPolicyPatch): Promise<DeliveryPolicyView> {
  return unwrap<DeliveryPolicyView>(await api.patch('/admin/delivery/policy', payload));
}

export interface AdminPickupLocation {
  id: number;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  phone: string | null;
  operating_hours: Record<string, string> | null;
  collection_deadline_days: number | null;
  status: string;
  is_active: boolean;
  verification_note: string | null;
  verified_at: string | null;
}

export async function adminPickupLocations(status?: string): Promise<AdminPickupLocation[]> {
  return unwrap<AdminPickupLocation[]>(
    await api.get('/admin/delivery/pickup-locations', { params: status ? { status } : undefined }),
  ) ?? [];
}

export async function adminCreatePickupLocation(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return unwrap<Record<string, unknown>>(await api.post('/admin/delivery/pickup-locations', payload));
}

export async function adminVerifyPickupLocation(locationId: number, note: string): Promise<Record<string, unknown>> {
  return unwrap<Record<string, unknown>>(
    await api.post(`/admin/delivery/pickup-locations/${locationId}/verify`, { note }),
  );
}

export async function adminBilling(params: { status?: string } = {}): Promise<AdminBillingRecord[]> {
  return unwrap<AdminBillingRecord[]>(await api.get('/admin/delivery/billing', { params })) ?? [];
}

export async function adminReconcileBilling(billingId: number, status: string, note?: string): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/admin/delivery/billing/${billingId}/reconcile`, { status, note }));
}

export async function adminWebhookHealth(): Promise<Record<string, unknown>> {
  return unwrap<Record<string, unknown>>(await api.get('/admin/delivery/webhooks/health'));
}

export async function adminAudit(params: { entityType?: string; entityId?: number; limit?: number } = {}) {
  return unwrap<Array<Record<string, unknown>>>(await api.get('/admin/delivery/audit', { params })) ?? [];
}

export async function adminSweepDeadlines(): Promise<Record<string, unknown>> {
  return unwrap<Record<string, unknown>>(await api.post('/admin/delivery/sweeps/deadlines', {}));
}

export async function adminSweepUncollected(): Promise<Record<string, unknown>> {
  return unwrap<Record<string, unknown>>(await api.post('/admin/delivery/sweeps/uncollected', {}));
}

export async function adminResolveException(exceptionId: number, payload: Record<string, unknown>): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/admin/delivery/exceptions/${exceptionId}/resolve`, payload));
}

export async function adminSyncShipment(shipmentId: number): Promise<unknown> {
  return unwrap<unknown>(await api.post(`/admin/delivery/shipments/${shipmentId}/sync`, {}));
}
