import api from '@/lib/api';

/**
 * Government Services & Payments — public catalogue client (issue #225).
 *
 * Types mirror the backend contract under
 * `/api/v1/government-services/*`. Availability is derived server-side
 * (agency ∧ service ∧ provider-active); DEV_FIXTURE rows are labelled
 * development examples and never purchasable. Slice 4 adds the
 * payer-scoped helpers (history, RRR retrieval, WMPC receipts) below —
 * status always comes from server-side provider verification; a
 * WMPC receipt is WMPC's confirmation, never an agency receipt.
 */

export type GovernmentLevel = 'FEDERAL' | 'STATE' | 'FCT' | 'LOCAL';

export const GOVERNMENT_LEVEL_LABELS: Record<GovernmentLevel, string> = {
  FEDERAL: 'Federal agencies',
  STATE: 'State agencies',
  FCT: 'Federal Capital Territory',
  LOCAL: 'Local government',
};

export interface GovCategories {
  levels: Array<{ level: GovernmentLevel; agencies: number; services: number; availableServices: number }>;
  states: Array<{ code: string; agencies: number }>;
  provider: { configured: boolean; active: boolean; environment: string; status: string };
}

export interface GovAgency {
  id: number;
  name: string;
  provider: string;
  providerCode: string;
  level: GovernmentLevel;
  stateCode: string | null;
  lgaCode: string | null;
  status: string;
  source: string;
  isDevFixture: boolean;
  serviceCount: number;
  availableServiceCount: number;
}

export interface GovServiceListItem {
  id: number;
  name: string;
  description: string | null;
  amount: string | null;
  amountLabel: string | null;
  currency: string;
  status: string;
  availability: 'AVAILABLE' | 'UNAVAILABLE';
  source: string;
  isDevFixture: boolean;
  agency: { id: number; name: string; level: GovernmentLevel; stateCode: string | null; lgaCode: string | null; status: string };
}

export interface GovServiceField {
  id: number;
  key: string;
  label: string;
  type: string;
  required: boolean;
  helpText: string | null;
  options: unknown;
  sortOrder: number;
}

export interface GovServiceDetail extends GovServiceListItem {
  instructions: string | null;
  processingInfo: string | null;
  providerStatus: string | null;
  lastSyncedAt: string | null;
  fields: GovServiceField[];
}

export interface GovServiceListPage {
  items: GovServiceListItem[];
  total: number;
  page: number;
  limit: number;
  providerActive: boolean;
}

export interface GovFilters {
  level?: GovernmentLevel;
  state?: string;
  lga?: string;
  agencyId?: number;
  q?: string;
  page?: number;
  limit?: number;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

type ApiEnvelope<T> = { success: boolean; data: T };

async function unwrap<T>(promise: Promise<{ data: ApiEnvelope<T> }>): Promise<T> {
  const response = await promise;
  return response.data.data;
}

export async function fetchGovCategories(): Promise<GovCategories> {
  return unwrap<GovCategories>(api.get<ApiEnvelope<GovCategories>>('/government-services/categories'));
}

export async function fetchGovAgencies(filters: GovFilters = {}): Promise<GovAgency[]> {
  return unwrap<GovAgency[]>(
    api.get<ApiEnvelope<GovAgency[]>>(
      `/government-services/agencies${buildQuery({
        level: filters.level,
        state: filters.state,
        lga: filters.lga,
        q: filters.q,
      })}`,
    ),
  );
}

export async function fetchGovServices(filters: GovFilters = {}): Promise<GovServiceListPage> {
  return unwrap<GovServiceListPage>(
    api.get<ApiEnvelope<GovServiceListPage>>(
      `/government-services/services${buildQuery({
        level: filters.level,
        state: filters.state,
        lga: filters.lga,
        agencyId: filters.agencyId,
        q: filters.q,
        page: filters.page,
        limit: filters.limit,
      })}`,
    ),
  );
}

export async function fetchGovService(id: number): Promise<GovServiceDetail> {
  return unwrap<GovServiceDetail>(api.get<ApiEnvelope<GovServiceDetail>>(`/government-services/services/${id}`));
}

/* ------------------------------------------------------------------ */
/* Slice 4 — customer history, RRR retrieval, WMPC receipts            */
/* ------------------------------------------------------------------ */

export type GovPaymentStatus = 'CREATED' | 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED';

export interface GovTransactionRef {
  id: number;
  serviceId: number;
  agencyId: number;
  provider: string;
  environment: string;
  status: GovPaymentStatus;
  amount: string;
  currency: string;
  reference: string | null;
  referenceExpiresAt: string | null;
  payer: { name: string; email: string | null; phone: string | null };
  failureReason: string | null;
  paidAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface GovHistoryItem extends GovTransactionRef {
  receipt: {
    receiptNumber: string;
    issuedAt: string;
    agencyReceiptReference: string | null;
  } | null;
}

export interface GovHistoryPage {
  items: GovHistoryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface GovReceiptDelivery {
  channel: string;
  status: string;
  attempts: number;
  recipientEmail: string | null;
  lastErrorCode: string | null;
  lastAttemptAt: string | null;
  sentAt: string | null;
}

export interface GovReceipt {
  receiptNumber: string;
  issuer: 'WMPC';
  kind: 'WMPC_CONFIRMATION';
  statement: string;
  agencyStatement: string;
  agencyReceipt: { reference: string | null; available: boolean };
  reference: string | null;
  transactionId: number;
  provider: string;
  environment: string;
  amount: string;
  currency: string;
  agencyName: string;
  serviceName: string;
  payer: { name: string; email: string | null };
  paidAt: string;
  issuedAt: string;
  delivery: GovReceiptDelivery | null;
}

export interface GovReferenceLookup {
  transaction: GovTransactionRef;
  receipt: GovReceipt | null;
}

type ApiEnvelopeWithMeta<T> = ApiEnvelope<T> & {
  meta?: { pagination?: { page: number; limit: number; total: number; totalPages: number } };
};

/** Payer history (newest first) with receipt availability per row. */
export async function fetchGovPaymentHistory(filters: {
  status?: GovPaymentStatus;
  page?: number;
  limit?: number;
} = {}): Promise<GovHistoryPage> {
  const response = await api.get<ApiEnvelopeWithMeta<GovHistoryItem[]>>(
    `/government-services/payments/history${buildQuery({
      status: filters.status,
      page: filters.page,
      limit: filters.limit,
    })}`,
  );
  const pagination = response.data.meta?.pagination;
  return {
    items: response.data.data,
    total: pagination?.total ?? response.data.data.length,
    page: pagination?.page ?? filters.page ?? 1,
    limit: pagination?.limit ?? filters.limit ?? 20,
    totalPages: pagination?.totalPages ?? 1,
  };
}

/** The payer's WMPC confirmation receipt for one PAID transaction. */
export async function fetchGovReceipt(transactionId: number): Promise<GovReceipt> {
  return unwrap<GovReceipt>(api.get<ApiEnvelope<GovReceipt>>(`/government-services/payments/${transactionId}/receipt`));
}

/** Retrieve one of the payer's transactions by provider reference (RRR). */
export async function fetchGovPaymentByReference(reference: string): Promise<GovReferenceLookup> {
  return unwrap<GovReferenceLookup>(
    api.get<ApiEnvelope<GovReferenceLookup>>(
      `/government-services/payments/by-reference/${encodeURIComponent(reference)}`,
    ),
  );
}

/** Queue a fresh email delivery of the WMPC receipt; returns the updated receipt view. */
export async function resendGovReceipt(transactionId: number): Promise<GovReceipt> {
  return unwrap<GovReceipt>(api.post<ApiEnvelope<GovReceipt>>(`/government-services/payments/${transactionId}/receipt/resend`));
}

const GOV_PAYMENT_STATUS_LABELS: Record<GovPaymentStatus, string> = {
  CREATED: 'Created',
  PENDING: 'Awaiting payment',
  PAID: 'Paid',
  FAILED: 'Failed',
  EXPIRED: 'Expired',
};

/** Human label for a payment status code. Pure. */
export function govPaymentStatusLabel(status: GovPaymentStatus): string {
  return GOV_PAYMENT_STATUS_LABELS[status] ?? status;
}

/** Currency-formatted payment amount; falls back to the raw code + amount. Pure. */
export function formatGovPaymentAmount(amount: string, currency: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return `${currency} ${amount}`;
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN' }).format(value);
  } catch {
    return `${currency} ${amount}`;
  }
}

/** Locale date-time for receipt/history timestamps; verbatim ISO when unparseable. Pure. */
export function formatGovDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

/** True when an axios-style error is a 401 (session missing/expired). Pure. */
export function isUnauthenticatedError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { response?: { status?: unknown } }).response?.status === 401
  );
}

/** True when the API answered 409 RECEIPT_NOT_AVAILABLE. Pure. */
export function isReceiptUnavailableError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const response = (error as { response?: { status?: unknown; data?: { error?: { code?: unknown } } } }).response;
  return response?.status === 409 && response?.data?.error?.code === 'GOVERNMENT_RECEIPT_NOT_AVAILABLE';
}

/** Human label for a catalogue state code, e.g. LAGOS → Lagos, AKWA IBOM → Akwa Ibom. Pure. */
export function formatGovStateCode(code: string): string {
  return code
    .trim()
    .toLowerCase()
    .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
}

/** Amount line for a service card. Null amounts are provider-assessed, never invented. Pure. */
export function formatGovAmount(service: Pick<GovServiceListItem, 'amount' | 'amountLabel' | 'currency'>): string {
  if (service.amountLabel) return service.amountLabel;
  if (service.amount === null) return 'As assessed';
  const value = Number(service.amount);
  if (!Number.isFinite(value)) return 'As assessed';
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: service.currency || 'NGN' }).format(value);
  } catch {
    return `${service.currency} ${service.amount}`;
  }
}

/** Status pill copy derived from the server availability verdict. Pure. */
export function govAvailabilityLabel(availability: GovServiceListItem['availability']): string {
  return availability === 'AVAILABLE' ? 'Available' : 'Not available yet';
}

/** Honest provider connection line — never claims a live rail that is not configured/active. Pure. */
export function govProviderNotice(provider: GovCategories['provider']): string {
  if (provider.active) {
    return `Connected to the payment provider (${provider.environment.toLowerCase()}).`;
  }
  if (provider.configured) {
    return 'The payment provider is configured but not active, so listed services cannot be paid yet.';
  }
  return 'Government payments are not connected yet. Services below are shown for information only and cannot be paid here.';
}
