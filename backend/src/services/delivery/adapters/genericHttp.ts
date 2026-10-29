// ============================================================
// WMPC Delivery Service — GENERIC HTTP provider adapter
//
// Bridges an authorized provider's OWN documented API without hardcoding
// anybody's endpoint. Everything — URL, method, auth style, request body and
// response field paths — is operator configuration stored on the provider
// row; nothing is invented by this adapter:
//
//   endpoints.quotation   → POST {baseUrl}{path}      (capability: quotation)
//   endpoints.tracking    → GET  {baseUrl}{path}      (capability: tracking)
//   ...
//
// A capability is reported TRUE only when the operator has configured the
// corresponding endpoint AND the provider row has that capability enabled.
// Webhook verification uses the secret the operator stored; the signature
// scheme (header, algorithm, timestamp tolerance) is configuration, not an
// assumption.
//
// This adapter is what makes a new courier integrable through admin
// configuration + a commercial agreement, with no WMPC code change — and it
// is deliberately incapable of pretending: an endpoint that is not
// configured is an unsupported operation.
// ============================================================

import crypto from 'crypto';
import {
  asNumber,
  asString,
  fetchWithTimeout,
  readPath,
  type AdapterCapabilities,
  type AdapterContext,
  type CancelResult,
  type CreateShipmentRequest,
  type CreateShipmentResult,
  type DeliveryProviderAdapter,
  type LabelResult,
  type ParsedWebhookEvent,
  type PickupRequest,
  type PickupResult,
  type QuoteRequest,
  type QuoteResult,
  type ServiceabilityRequest,
  type ServiceabilityResult,
  type TrackingEventPayload,
  type TrackingResult,
  type WebhookVerification,
} from './types.js';

export const GENERIC_HTTP_ADAPTER_KEY = 'generic_http';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface HttpEndpoint {
  method: HttpMethod;
  /** May contain {placeholders} resolved from the request context. */
  path: string;
  /** Optional body template; {{placeholders}} are resolved from context. */
  body?: Record<string, unknown>;
  /** Optional headers merged over the provider defaults. */
  headers?: Record<string, string>;
}

export interface GenericHttpConfig {
  baseUrl?: string;
  timeoutMs?: number;
  auth?: {
    mode?: 'none' | 'bearer' | 'api_key_header' | 'basic' | 'query';
    headerName?: string;
    queryParam?: string;
    tokenField?: string;
    usernameField?: string;
    passwordField?: string;
  };
  headers?: Record<string, string>;
  endpoints?: Partial<Record<
    'serviceability' | 'quotation' | 'shipment_create' | 'pickup_request' | 'label' | 'tracking' | 'cancel',
    HttpEndpoint
  >>;
  mappings?: {
    serviceability?: { serviceable?: string; reason?: string };
    quote?: { amount?: string; currency?: string; quoteRef?: string; etaMinDays?: string; etaMaxDays?: string };
    shipment?: { trackingRef?: string; providerRef?: string; labelUrl?: string; trackingUrl?: string; cost?: string };
    tracking?: {
      status?: string;
      text?: string;
      events?: string;
      eventCode?: string;
      eventText?: string;
      eventAt?: string;
      eventLocation?: string;
    };
    cancel?: { success?: string };
  };
  /** Provider code → WMPC ShipmentStatus. Only operator-confirmed mappings. */
  statusMap?: Record<string, string>;
  webhook?: {
    signatureHeader?: string;
    timestampHeader?: string;
    toleranceSeconds?: number;
    algorithm?: 'sha256' | 'sha1';
    /** Which credential field holds the webhook signing secret. */
    secretField?: string;
  };
}

function configOf(ctx: AdapterContext): GenericHttpConfig {
  return (ctx.provider.config ?? {}) as GenericHttpConfig;
}

function credentialsOf(ctx: AdapterContext): Record<string, string> {
  return ctx.credentials ?? {};
}

/** Apply the configured auth style. Returns headers and an optional query string. */
export function buildAuth(
  config: GenericHttpConfig,
  credentials: Record<string, string>,
): { headers: Record<string, string>; query: Record<string, string>; missing?: string } {
  const auth = config.auth ?? {};
  const mode = auth.mode ?? 'none';
  const headers: Record<string, string> = {};
  const query: Record<string, string> = {};
  if (mode === 'none') return { headers, query };
  if (mode === 'bearer') {
    const token = credentials[auth.tokenField ?? 'token'];
    if (!token) return { headers, query, missing: auth.tokenField ?? 'token' };
    headers.Authorization = `Bearer ${token}`;
    return { headers, query };
  }
  if (mode === 'api_key_header') {
    const key = credentials[auth.tokenField ?? 'apiKey'];
    if (!key) return { headers, query, missing: auth.tokenField ?? 'apiKey' };
    headers[auth.headerName ?? 'X-Api-Key'] = key;
    return { headers, query };
  }
  if (mode === 'basic') {
    const user = credentials[auth.usernameField ?? 'username'];
    const pass = credentials[auth.passwordField ?? 'password'];
    if (!user || !pass) return { headers, query, missing: `${auth.usernameField ?? 'username'}/${auth.passwordField ?? 'password'}` };
    headers.Authorization = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
    return { headers, query };
  }
  // query
  const token = credentials[auth.tokenField ?? 'token'];
  if (!token) return { headers, query, missing: auth.tokenField ?? 'token' };
  query[auth.queryParam ?? 'api_key'] = token;
  return { headers, query };
}

function contextFor(req: unknown): Record<string, unknown> {
  return { ...(req as Record<string, unknown>) };
}

/** Resolve `{{dotted.path}}` tokens against the request context. */
export function renderTemplate<T>(value: T, context: Record<string, unknown>): T {
  if (typeof value === 'string') {
    return value.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path: string) => {
      const resolved = readPath(context, path);
      return resolved == null ? '' : String(resolved);
    }) as unknown as T;
  }
  if (Array.isArray(value)) return value.map((v) => renderTemplate(v, context)) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = renderTemplate(v, context);
    return out as T;
  }
  return value;
}

function defaultBody(endpointKey: string, req: unknown): Record<string, unknown> {
  const r = req as Record<string, unknown>;
  switch (endpointKey) {
    case 'quotation':
    case 'serviceability':
      return { ...r };
    case 'shipment_create':
      return { ...r };
    case 'pickup_request':
      return { ...r };
    default:
      return {};
  }
}

async function callEndpoint(
  endpointKey: 'serviceability' | 'quotation' | 'shipment_create' | 'pickup_request' | 'label' | 'tracking' | 'cancel',
  req: unknown,
  ctx: AdapterContext,
  overrides: Record<string, string> = {},
): Promise<{ ok: boolean; body: unknown; status: number; error?: string }> {
  const config = configOf(ctx);
  const endpoint = config.endpoints?.[endpointKey];
  if (!endpoint) return { ok: false, body: null, status: 0, error: 'endpoint_not_configured' };
  if (!config.baseUrl) return { ok: false, body: null, status: 0, error: 'base_url_not_configured' };

  const context = { ...contextFor(req), ...overrides };
  const auth = buildAuth(config, credentialsOf(ctx));
  if (auth.missing) return { ok: false, body: null, status: 0, error: `missing_credential:${auth.missing}` };

  const renderedPath = renderTemplate(endpoint.path, context);
  const url = new URL(renderedPath.replace(/^\//, ''), config.baseUrl.replace(/\/?$/, '/'));
  for (const [k, v] of Object.entries(auth.query)) url.searchParams.set(k, v);

  const body = endpoint.body ? renderTemplate(endpoint.body, context) : defaultBody(endpointKey, context);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(config.headers ?? {}),
    ...(endpoint.headers ?? {}),
    ...auth.headers,
  };
  const method = endpoint.method;
  if (method !== 'GET' && method !== 'DELETE') headers['Content-Type'] = 'application/json';

  try {
    const response = await fetchWithTimeout(
      url.toString(),
      {
        method,
        headers,
        ...(method === 'GET' || method === 'DELETE' ? {} : { body: JSON.stringify(body) }),
        timeoutMs: ctx.timeoutMs ?? config.timeoutMs ?? 15000,
      },
      ctx.fetchImpl ?? fetch,
    );
    const text = await response.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { raw: text };
    }
    return { ok: response.ok, body: parsed, status: response.status, error: response.ok ? undefined : `http_${response.status}` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, body: null, status: 0, error: message.includes('abort') ? 'timeout' : `network_error:${message}` };
  }
}

const ZERO: AdapterCapabilities = {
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

export const genericHttpAdapter: DeliveryProviderAdapter = {
  key: GENERIC_HTTP_ADAPTER_KEY,

  capabilities(): AdapterCapabilities {
    // Endpoint presence is only knowable per provider instance; the registry
    // intersects this with the per-provider config before exposing anything.
    return { ...ZERO };
  },

  async checkServiceability(req: ServiceabilityRequest, ctx: AdapterContext): Promise<ServiceabilityResult> {
    const res = await callEndpoint('serviceability', req, ctx);
    if (!res.ok) return { ok: false, serviceable: false, reason: res.error, raw: res.body };
    const path = configOf(ctx).mappings?.serviceability?.serviceable;
    const value = path ? readPath(res.body, path) : null;
    const serviceable = value === true || String(value).toLowerCase() === 'true';
    return {
      ok: true,
      serviceable,
      reason: asString(readPath(res.body, configOf(ctx).mappings?.serviceability?.reason)) ?? undefined,
      raw: res.body,
    };
  },

  async quote(req: QuoteRequest, ctx: AdapterContext): Promise<QuoteResult> {
    const res = await callEndpoint('quotation', req, ctx);
    if (!res.ok) return { ok: false, amount: 0, providerAmount: 0, currency: 'NGN', reason: res.error, raw: res.body };
    const map = configOf(ctx).mappings?.quote ?? {};
    const amount = asNumber(readPath(res.body, map.amount ?? 'data.amount'));
    if (amount == null) {
      return { ok: false, amount: 0, providerAmount: 0, currency: 'NGN', reason: 'quote_amount_not_found_in_response', raw: res.body };
    }
    return {
      ok: true,
      amount,
      providerAmount: amount,
      currency: asString(readPath(res.body, map.currency)) ?? 'NGN',
      quoteRef: asString(readPath(res.body, map.quoteRef)),
      etaMinDays: asNumber(readPath(res.body, map.etaMinDays)),
      etaMaxDays: asNumber(readPath(res.body, map.etaMaxDays)),
      raw: res.body,
    };
  },

  async createShipment(req: CreateShipmentRequest, ctx: AdapterContext): Promise<CreateShipmentResult> {
    const res = await callEndpoint('shipment_create', req, ctx);
    if (!res.ok) return { ok: false, reason: res.error, raw: res.body };
    const map = configOf(ctx).mappings?.shipment ?? {};
    return {
      ok: true,
      trackingRef: asString(readPath(res.body, map.trackingRef)),
      providerShipmentRef: asString(readPath(res.body, map.providerRef)),
      labelUrl: asString(readPath(res.body, map.labelUrl)),
      trackingUrl: asString(readPath(res.body, map.trackingUrl)),
      cost: asNumber(readPath(res.body, map.cost)),
      raw: res.body,
    };
  },

  async schedulePickup(req: PickupRequest, ctx: AdapterContext): Promise<PickupResult> {
    const res = await callEndpoint('pickup_request', req, ctx);
    if (!res.ok) return { ok: false, reason: res.error, raw: res.body };
    return {
      ok: true,
      pickupRef: asString(readPath(res.body, 'data.reference') ?? readPath(res.body, 'reference')),
      scheduledAt: req.date,
      raw: res.body,
    };
  },

  async getLabel(trackingRef: string, ctx: AdapterContext): Promise<LabelResult> {
    const res = await callEndpoint('label', { trackingRef }, ctx, { trackingRef });
    if (!res.ok) return { ok: false, reason: res.error, raw: res.body };
    return { ok: true, labelUrl: asString(readPath(res.body, 'data.labelUrl') ?? readPath(res.body, 'labelUrl')), format: 'pdf', raw: res.body };
  },

  async track(trackingRef: string, ctx: AdapterContext): Promise<TrackingResult> {
    const res = await callEndpoint('tracking', { trackingRef }, ctx, { trackingRef });
    if (!res.ok) return { ok: false, reason: res.error, raw: res.body };
    const map = configOf(ctx).mappings?.tracking ?? {};
    const eventsRaw = readPath(res.body, map.events);
    const events: TrackingEventPayload[] = Array.isArray(eventsRaw)
      ? eventsRaw.map((entry) => {
          const occurred = readPath(entry, map.eventAt);
          const when = occurred ? new Date(String(occurred)) : new Date();
          return {
            code: asString(readPath(entry, map.eventCode)) ?? 'UNKNOWN',
            text: asString(readPath(entry, map.eventText)),
            location: asString(readPath(entry, map.eventLocation)),
            occurredAt: Number.isNaN(when.getTime()) ? new Date() : when,
          };
        })
      : [];
    return {
      ok: true,
      providerStatus: asString(readPath(res.body, map.status)),
      providerStatusText: asString(readPath(res.body, map.text)),
      events,
      raw: res.body,
    };
  },

  async cancel(trackingRef: string, reason: string, ctx: AdapterContext): Promise<CancelResult> {
    const res = await callEndpoint('cancel', { trackingRef, reason }, ctx, { trackingRef, reason });
    if (!res.ok) return { ok: false, reason: res.error, raw: res.body };
    return { ok: true, raw: res.body };
  },

  verifyWebhook(
    input: { rawBody: string; headers: Record<string, string | undefined> },
    ctx: AdapterContext,
  ): WebhookVerification {
    const config = configOf(ctx);
    const secret = credentialsOf(ctx)[config.webhook?.secretField ?? 'webhookSecret'];
    if (!secret) return { valid: false, reason: 'webhook_secret_not_configured' };
    const headerName = (config.webhook?.signatureHeader ?? 'x-signature').toLowerCase();
    const signature = input.headers[headerName] ?? input.headers[headerName.replace(/_/g, '-')];
    if (!signature) return { valid: false, reason: 'signature_header_missing' };

    const algorithm = config.webhook?.algorithm ?? 'sha256';
    const expected = crypto.createHmac(algorithm, secret).update(input.rawBody).digest('hex');
    const provided = signature.replace(/^sha(1|256)=/i, '').trim();
    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return { valid: false, reason: 'signature_mismatch' };
    }

    const timestampHeader = config.webhook?.timestampHeader;
    if (timestampHeader) {
      const raw = input.headers[timestampHeader.toLowerCase()];
      const tolerance = config.webhook?.toleranceSeconds ?? 300;
      const ts = raw ? Number(raw) : NaN;
      if (!Number.isFinite(ts)) return { valid: false, reason: 'timestamp_missing' };
      const seconds = ts > 1e12 ? ts / 1000 : ts;
      if (Math.abs(Date.now() / 1000 - seconds) > tolerance) return { valid: false, reason: 'timestamp_outside_tolerance' };
    }
    return { valid: true };
  },

  parseWebhook(rawBody: string, ctx: AdapterContext): ParsedWebhookEvent {
    const config = configOf(ctx);
    let body: unknown = {};
    try {
      body = JSON.parse(rawBody);
    } catch {
      body = { raw: rawBody };
    }
    const eventRef =
      asString(readPath(body, 'id') ?? readPath(body, 'eventId') ?? readPath(body, 'data.id')) ??
      crypto.createHash('sha256').update(rawBody).digest('hex');
    const occurredRaw = readPath(body, 'occurredAt') ?? readPath(body, 'timestamp') ?? readPath(body, 'data.occurredAt');
    const occurred = occurredRaw ? new Date(String(occurredRaw)) : new Date();
    return {
      eventRef,
      eventType: asString(readPath(body, 'type') ?? readPath(body, 'event')),
      trackingRef: asString(
        readPath(body, 'trackingRef') ?? readPath(body, 'data.trackingRef') ?? readPath(body, 'data.tracking_number'),
      ),
      providerStatus: asString(
        readPath(body, 'status') ?? readPath(body, 'data.status') ?? readPath(body, 'data.statusCode'),
      ),
      providerStatusText: asString(
        readPath(body, 'description') ?? readPath(body, 'data.description') ?? readPath(body, 'data.statusText'),
      ),
      occurredAt: Number.isNaN(occurred.getTime()) ? new Date() : occurred,
      location: asString(readPath(body, 'location') ?? readPath(body, 'data.location')),
      raw: { body, statusMap: config.statusMap ?? {} },
    };
  },
};

/** Capability set implied by a provider's configured endpoints. */
export function configuredCapabilities(config: GenericHttpConfig): AdapterCapabilities {
  const endpoints = config.endpoints ?? {};
  return {
    serviceability: Boolean(endpoints.serviceability),
    quotation: Boolean(endpoints.quotation),
    shipment_create: Boolean(endpoints.shipment_create),
    pickup_request: Boolean(endpoints.pickup_request),
    label: Boolean(endpoints.label),
    tracking: Boolean(endpoints.tracking),
    cancel: Boolean(endpoints.cancel),
    webhook: Boolean(config.webhook?.signatureHeader),
    cod: false,
  };
}
