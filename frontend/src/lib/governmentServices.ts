import api from '@/lib/api';

/**
 * Government Services & Payments — public catalogue client (issue #225).
 *
 * Types mirror the Slice 1 backend contract under
 * `/api/v1/government-services/*`. Availability is derived server-side
 * (agency ∧ service ∧ provider-active); DEV_FIXTURE rows are labelled
 * development examples and never purchasable. No payment helpers exist in
 * this slice — payments arrive in Slice 3 behind server-side verification.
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
