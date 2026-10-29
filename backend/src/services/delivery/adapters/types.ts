// ============================================================
// WMPC Delivery Service — provider adapter contract
//
// A provider integration is an adapter that declares which operations it
// ACTUALLY supports. The registry refuses to call an operation the adapter
// does not implement, and the admin UI renders only the declared
// capabilities — so the platform never pretends a courier can do something
// it cannot.
//
// No adapter invents endpoints: `genericHttp` maps only the endpoints an
// operator has configured from a provider's own documented contract, and
// `manual` performs no network calls at all.
// ============================================================

export type AdapterOperation =
  | 'serviceability'
  | 'quotation'
  | 'shipment_create'
  | 'pickup_request'
  | 'label'
  | 'tracking'
  | 'cancel'
  | 'webhook'
  | 'cod';

export interface AdapterCapabilities {
  serviceability: boolean;
  quotation: boolean;
  shipment_create: boolean;
  pickup_request: boolean;
  label: boolean;
  tracking: boolean;
  cancel: boolean;
  webhook: boolean;
  cod: boolean;
}

export interface ProviderDescriptor {
  id: number;
  code: string;
  name: string;
  kind: string;
  adapter: string;
  isSandbox: boolean;
  config: Record<string, unknown>;
}

export interface AdapterContext {
  provider: ProviderDescriptor;
  /** Decrypted credentials. Never logged, never returned to a client. */
  credentials: Record<string, string> | null;
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface AddressPayload {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  postcode?: string | null;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ParcelPayload {
  weightGrams: number;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  size?: string | null;
  description?: string | null;
  quantity?: number | null;
  declaredValue?: number | null;
}

export interface ServiceabilityRequest {
  origin: AddressPayload;
  destination: AddressPayload;
  method: string;
  serviceLevel?: string | null;
  parcels: ParcelPayload[];
}

export interface ServiceabilityResult {
  ok: boolean;
  serviceable: boolean;
  reason?: string;
  raw?: unknown;
}

export interface QuoteRequest extends ServiceabilityRequest {
  declaredValue?: number | null;
  codAmount?: number | null;
  reference?: string | null;
}

export interface QuoteResult {
  ok: boolean;
  amount: number;
  providerAmount: number;
  currency: string;
  quoteRef?: string | null;
  etaMinDays?: number | null;
  etaMaxDays?: number | null;
  breakdown?: Array<{ label: string; amount: number }>;
  reason?: string;
  raw?: unknown;
}

export interface CreateShipmentRequest {
  reference: string;
  origin: AddressPayload;
  destination: AddressPayload;
  parcels: ParcelPayload[];
  method: string;
  serviceLevel?: string | null;
  codAmount?: number | null;
  declaredValue?: number | null;
  instructions?: string | null;
  quoteRef?: string | null;
}

export interface CreateShipmentResult {
  ok: boolean;
  providerShipmentRef?: string | null;
  trackingRef?: string | null;
  labelUrl?: string | null;
  trackingUrl?: string | null;
  cost?: number | null;
  reason?: string;
  raw?: unknown;
}

export interface TrackingEventPayload {
  code: string;
  text?: string | null;
  occurredAt: Date;
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** Set when the provider itself supplies a normalized status. */
  statusHint?: string | null;
}

export interface TrackingResult {
  ok: boolean;
  providerStatus?: string | null;
  providerStatusText?: string | null;
  events?: TrackingEventPayload[];
  reason?: string;
  raw?: unknown;
}

export interface CancelResult {
  ok: boolean;
  reason?: string;
  raw?: unknown;
}

export interface PickupRequest {
  reference: string;
  date: Date;
  windowStart?: string | null;
  windowEnd?: string | null;
  address: AddressPayload;
  parcelCount: number;
  notes?: string | null;
}

export interface PickupResult {
  ok: boolean;
  pickupRef?: string | null;
  scheduledAt?: Date | null;
  windowStart?: string | null;
  windowEnd?: string | null;
  reason?: string;
  raw?: unknown;
}

export interface LabelResult {
  ok: boolean;
  labelUrl?: string | null;
  format?: string | null;
  reason?: string;
  raw?: unknown;
}

export interface WebhookVerification {
  valid: boolean;
  reason?: string;
}

export interface ParsedWebhookEvent {
  /** Provider's event id, used for deduplication. */
  eventRef: string;
  eventType?: string | null;
  trackingRef?: string | null;
  providerStatus?: string | null;
  providerStatusText?: string | null;
  occurredAt: Date;
  location?: string | null;
  raw: unknown;
}

export interface DeliveryProviderAdapter {
  /** Stable key used in `delivery_providers.adapter`. */
  readonly key: string;
  capabilities(): AdapterCapabilities;
  checkServiceability?(req: ServiceabilityRequest, ctx: AdapterContext): Promise<ServiceabilityResult>;
  quote?(req: QuoteRequest, ctx: AdapterContext): Promise<QuoteResult>;
  createShipment?(req: CreateShipmentRequest, ctx: AdapterContext): Promise<CreateShipmentResult>;
  schedulePickup?(req: PickupRequest, ctx: AdapterContext): Promise<PickupResult>;
  getLabel?(trackingRef: string, ctx: AdapterContext): Promise<LabelResult>;
  track?(trackingRef: string, ctx: AdapterContext): Promise<TrackingResult>;
  cancel?(trackingRef: string, reason: string, ctx: AdapterContext): Promise<CancelResult>;
  verifyWebhook?(input: { rawBody: string; headers: Record<string, string | undefined> }, ctx: AdapterContext): WebhookVerification;
  parseWebhook?(rawBody: string, ctx: AdapterContext): ParsedWebhookEvent;
}

/** Error raised when an operation is requested that the adapter cannot do. */
export class ProviderOperationUnsupportedError extends Error {
  constructor(public readonly providerCode: string, public readonly operation: AdapterOperation) {
    super(`Provider ${providerCode} does not support ${operation}`);
    this.name = 'ProviderOperationUnsupportedError';
  }
}

export const NO_CAPABILITIES: AdapterCapabilities = {
  serviceability: false,
  quotation: false,
  shipment_create: false,
  pickup_request: false,
  label: false,
  tracking: false,
  cancel: false,
  webhook: false,
  cod: false,
};

/** Fetch with a hard timeout; adapters must never hang a checkout request. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number },
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), init.timeoutMs ?? 15000);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

/** Read a dotted path (`data.shipment.tracking`) out of an unknown JSON body. */
export function readPath(source: unknown, path: string | null | undefined): unknown {
  if (!path) return undefined;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    const index = Number(key);
    if (Array.isArray(acc) && Number.isInteger(index)) return acc[index];
    return undefined;
  }, source);
}

export function asNumber(value: unknown): number | null {
  if (value == null) return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function asString(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value);
  return s.trim() ? s : null;
}
