import api from './api';

export type TripGicEnvironment = 'sandbox' | 'live';
export interface TripGicService {
  key: string;
  label: string;
  primary: boolean;
  enabled: boolean;
  available: boolean;
  state: string;
  reason: string;
  blockers: string[];
  documentedPaths: string[];
  connectionTestSupported: boolean;
}
export interface TripGicOverview {
  activeEnvironment: TripGicEnvironment;
  environments: Array<{
    environment: TripGicEnvironment;
    configured: boolean;
    readable: boolean;
    baseUrl: string | null;
    fields: Array<{ name: string; configured: boolean; secret: boolean }>;
    rotatedAt: string | null;
  }>;
  services: TripGicService[];
  connection: { status: string | null; checkedAt: string | null; latencyMs: number | null };
  bookingCertified: boolean;
  policy: string;
}
export interface TripGicLog {
  id: number;
  service_key: string;
  environment: string;
  operation: string;
  endpoint: string;
  method: string;
  status: string;
  http_status: number | null;
  latency_ms: number | null;
  request_hash: string | null;
  response_hash: string | null;
  request_summary: Record<string, unknown>;
  response_summary: Record<string, unknown>;
  error_code: string | null;
  retryable: boolean;
  retry_count: number;
  retry_of: number | null;
  created_at: string;
  completed_at: string | null;
}
export interface TripGicMonitoring {
  bookingCount: number;
  failedRequests: number;
  bookings: Array<{ booking_ref: string; status: string; payment_status: string; charge_amount: string | number; charge_currency: string; supplier_order_id: string | null; failure_code: string | null; created_at: string }>;
  payments: Array<{ reference: string; method: string; amount: string | number; currency: string; status: string; verified_at: string | null }>;
  transactions: Array<{ id: number; operation: string; status: string; amount: string | number | null; currency: string | null; error_code: string | null; reconciliation_status: string }>;
  refunds: Array<{ id: number; type: string; status: string; approved_amount: string | number | null; currency: string }>;
}
const root = '/super-admin/tripgic';
async function get<T>(path: string, params?: Record<string, string>): Promise<T> {
  const { data } = await api.get(root + path, { params });
  return data.data;
}
export const getTripGicOverview = () => get<TripGicOverview>('');
export const getTripGicLogs = (service = '', status = '') => get<TripGicLog[]>('/logs', { ...(service ? { service } : {}), ...(status ? { status } : {}) });
export const getTripGicMonitoring = () => get<TripGicMonitoring>('/monitoring');
export async function setTripGicService(key: string, enabled: boolean) {
  const { data } = await api.patch(`${root}/services/${key}`, { enabled });
  return data.data as TripGicOverview;
}
export async function saveTripGicCredentials(environment: TripGicEnvironment, credentials: Record<string, string>) {
  const { data } = await api.put(`${root}/credentials/${environment}`, credentials);
  return data.data as TripGicOverview;
}
export async function selectTripGicEnvironment(environment: TripGicEnvironment, acknowledgeProduction: boolean) {
  const { data } = await api.patch(`${root}/environment`, { environment, acknowledgeProduction });
  return data.data as TripGicOverview;
}
export async function testTripGicConnection(key: string) {
  const { data } = await api.post(`${root}/services/${key}/test`);
  return data.data as { ok: boolean; detail?: string; latencyMs: number; bookingCertified: boolean };
}
export async function retryTripGicConnection(id: number) {
  const { data } = await api.post(`${root}/logs/${id}/retry`);
  return data.data;
}
export function tripgicError(error: unknown): string {
  return (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'TripGic administration is unavailable. No supplier action was confirmed.';
}

export interface TripGicPublicService { key: string; label: string; primary: boolean; enabled: boolean; available: boolean; state: string; reason: string; }
export async function getTripGicPublicServices() {
  const { data } = await api.get('/tripgic/services');
  return data.data as { bookingCertified: boolean; services: TripGicPublicService[] };
}
