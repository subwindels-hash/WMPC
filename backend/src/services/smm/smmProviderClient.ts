import { createError } from '../../middleware/errorHandler.js';
import { normalizeProviderStatus, redactSmmPayload } from './smmRules.js';

// ============================================================
// Standard SMM provider API client (2026-08-19)
//
// The de-facto SMM panel API contract every provider implements:
//   POST <api_url>  (application/x-www-form-urlencoded)
//   key=<api key>&action=<services|add|status|orders|balance|refill|
//                          refill_status|cancel>
//
// This replaces the legacy `app/libraries/smms/standard.php` connector.
// Two deliberate differences from that PHP connector:
//   1. TLS verification is ALWAYS on. The PHP original shipped
//      CURLOPT_SSL_VERIFYPEER=0 / CURLOPT_SSL_VERIFYHOST=0, which makes every
//      provider call MITM-able — unacceptable for a money path.
//   2. Every request is bounded by an AbortController timeout, and the API key
//      is redacted out of anything we persist or log.
// ============================================================

export type FetchLike = (input: string, init?: Record<string, unknown>) => Promise<{
  ok: boolean; status: number; text: () => Promise<string>;
}>;

export interface SmmProviderCredentials {
  code: string;
  apiUrl: string;
  apiKey: string;
  timeoutMs: number;
  isSandbox: boolean;
}

export interface SmmProviderService {
  service: string;
  name: string;
  category: string;
  rate: number;
  min: number;
  max: number;
  type?: string;
  dripfeed?: boolean;
  refill?: boolean;
  cancel?: boolean;
}

export interface SmmAddOrderInput {
  service: string;
  link: string;
  quantity: number;
  comments?: string[];
  runs?: number | null;
  interval?: number | null;
}

export interface SmmStatusResult {
  status: string;
  charge?: number;
  startCount?: number;
  remains?: number;
  currency?: string;
}

/** Stable non-negative hash — the sandbox must be deterministic across runs. */
function seed(value: string, modulo: number): number {
  return String(value).split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % modulo, 7);
}

function toNumber(value: unknown, fallback = 0): number {
  const parsed = Number(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  const key = String(value ?? '').toLowerCase();
  return key === '1' || key === 'true' || key === 'yes';
}

/**
 * Deterministic in-process provider. Lets an operator build the catalog,
 * place orders and watch the status machine run end-to-end with no external
 * account and no network egress — the same posture as the Nigerian services
 * SANDBOX adapter.
 */
export const sandboxSmmProvider = {
  async services(code: string): Promise<SmmProviderService[]> {
    const platforms = [
      { platform: 'Instagram', actions: ['Followers', 'Likes', 'Views', 'Comments'] },
      { platform: 'TikTok', actions: ['Followers', 'Likes', 'Views'] },
      { platform: 'YouTube', actions: ['Subscribers', 'Views', 'Likes'] },
      { platform: 'X (Twitter)', actions: ['Followers', 'Reposts'] },
    ];
    const services: SmmProviderService[] = [];
    for (const { platform, actions } of platforms) {
      for (const action of actions) {
        const id = `${seed(`${code}:${platform}:${action}`, 8999) + 1000}`;
        services.push({
          service: id,
          name: `${platform} ${action} — sandbox`,
          category: platform,
          rate: (seed(`${id}:rate`, 900) + 100) / 100, // 1.00 – 10.00
          min: 50,
          max: 100_000,
          type: action === 'Comments' ? 'Custom Comments' : 'Default',
          dripfeed: action !== 'Comments',
          refill: action === 'Followers',
          cancel: true,
        });
      }
    }
    return services;
  },

  async balance(code: string): Promise<{ balance: number; currency: string }> {
    return { balance: seed(`${code}:balance`, 90_000) / 100 + 100, currency: 'USD' };
  },

  async add(code: string, input: SmmAddOrderInput & { requestId: string }): Promise<{ order: string }> {
    // Deterministic per WMPC request id → a retry never creates a second order.
    return { order: `SBX-${input.requestId}` };
  },

  async status(providerOrderId: string, quantity: number): Promise<SmmStatusResult> {
    // Deterministic progression keyed by the provider order id.
    const bucket = seed(providerOrderId, 10);
    const status = bucket < 6 ? 'Completed' : bucket < 8 ? 'In progress' : bucket === 8 ? 'Partial' : 'Processing';
    const remains = status === 'Partial' ? Math.max(1, Math.floor(quantity / 4)) : status === 'Completed' ? 0 : quantity;
    return { status, startCount: seed(`${providerOrderId}:start`, 5000), remains };
  },
};

export class SmmProviderClient {
  constructor(
    private readonly credentials: SmmProviderCredentials,
    private readonly fetchFn: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {}

  private get sandbox(): boolean {
    return this.credentials.isSandbox;
  }

  /** Form-encoded body for the standard contract, with the key injected last. */
  buildBody(action: string, params: Record<string, unknown> = {}): URLSearchParams {
    const body = new URLSearchParams();
    body.set('key', this.credentials.apiKey);
    body.set('action', action);
    for (const [name, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === '') continue;
      body.set(name, String(value));
    }
    return body;
  }

  private async request(action: string, params: Record<string, unknown> = {}): Promise<unknown> {
    if (!/^https:\/\//i.test(this.credentials.apiUrl)) {
      // Plain http would put the API key on the wire in clear text.
      throw createError(400, 'SMM_PROVIDER_INSECURE_URL', 'The provider API URL must use https');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.credentials.timeoutMs);
    try {
      const response = await this.fetchFn(this.credentials.apiUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: this.buildBody(action, params).toString(),
        signal: controller.signal,
      });
      const text = await response.text();
      let parsed: unknown;
      try {
        parsed = text ? JSON.parse(text) : {};
      } catch {
        throw createError(502, 'SMM_PROVIDER_BAD_RESPONSE', `Provider returned an unreadable response (HTTP ${response.status})`);
      }
      const error = (parsed as { error?: unknown })?.error;
      if (error) {
        throw createError(502, 'SMM_PROVIDER_ERROR', String(error).slice(0, 300));
      }
      if (!response.ok) {
        throw createError(502, 'SMM_PROVIDER_ERROR', `Provider HTTP ${response.status}`);
      }
      return parsed;
    } catch (err) {
      if ((err as { name?: string }).name === 'AbortError') {
        throw createError(504, 'SMM_PROVIDER_TIMEOUT', `Provider did not respond within ${this.credentials.timeoutMs}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async services(): Promise<SmmProviderService[]> {
    if (this.sandbox) return sandboxSmmProvider.services(this.credentials.code);
    const raw = await this.request('services');
    if (!Array.isArray(raw)) throw createError(502, 'SMM_PROVIDER_BAD_RESPONSE', 'Provider did not return a service list');
    return raw.map((entry) => {
      const item = entry as Record<string, unknown>;
      return {
        service: String(item.service ?? ''),
        name: String(item.name ?? 'Unnamed service'),
        category: String(item.category ?? 'General'),
        rate: toNumber(item.rate),
        min: Math.max(1, Math.trunc(toNumber(item.min, 1))),
        max: Math.max(1, Math.trunc(toNumber(item.max, 100_000))),
        type: item.type === undefined ? undefined : String(item.type),
        dripfeed: toBool(item.dripfeed),
        refill: toBool(item.refill),
        cancel: toBool(item.cancel),
      };
    }).filter((service) => service.service.length > 0 && service.rate >= 0);
  }

  async balance(): Promise<{ balance: number; currency: string }> {
    if (this.sandbox) return sandboxSmmProvider.balance(this.credentials.code);
    const raw = await this.request('balance') as Record<string, unknown>;
    return { balance: toNumber(raw.balance), currency: String(raw.currency ?? 'USD').toUpperCase().slice(0, 3) };
  }

  async addOrder(input: SmmAddOrderInput & { requestId: string }): Promise<{ providerOrderId: string }> {
    if (this.sandbox) {
      const { order } = await sandboxSmmProvider.add(this.credentials.code, input);
      return { providerOrderId: order };
    }
    const raw = await this.request('add', {
      service: input.service,
      link: input.link,
      quantity: input.quantity,
      ...(input.comments?.length ? { comments: input.comments.join('\n') } : {}),
      ...(input.runs ? { runs: input.runs } : {}),
      ...(input.interval ? { interval: input.interval } : {}),
    }) as Record<string, unknown>;
    const providerOrderId = String(raw.order ?? '').trim();
    if (!providerOrderId) throw createError(502, 'SMM_PROVIDER_BAD_RESPONSE', 'Provider accepted the order without returning an order id');
    return { providerOrderId };
  }

  async orderStatus(providerOrderId: string, quantity: number): Promise<SmmStatusResult> {
    if (this.sandbox) return sandboxSmmProvider.status(providerOrderId, quantity);
    const raw = await this.request('status', { order: providerOrderId }) as Record<string, unknown>;
    return {
      status: String(raw.status ?? ''),
      charge: raw.charge === undefined ? undefined : toNumber(raw.charge),
      startCount: raw.start_count === undefined ? undefined : Math.trunc(toNumber(raw.start_count)),
      remains: raw.remains === undefined ? undefined : Math.trunc(toNumber(raw.remains)),
      currency: raw.currency === undefined ? undefined : String(raw.currency).toUpperCase().slice(0, 3),
    };
  }

  async cancel(providerOrderId: string): Promise<boolean> {
    if (this.sandbox) return true;
    const raw = await this.request('cancel', { order: providerOrderId });
    const entry = Array.isArray(raw) ? raw[0] as Record<string, unknown> : raw as Record<string, unknown>;
    return !entry?.error;
  }

  async refill(providerOrderId: string): Promise<string | null> {
    if (this.sandbox) return `SBX-REFILL-${providerOrderId}`;
    const raw = await this.request('refill', { order: providerOrderId }) as Record<string, unknown>;
    const refill = raw.refill ?? (Array.isArray(raw) ? undefined : undefined);
    return refill === undefined || refill === null ? null : String(refill);
  }

  async refillStatus(refillId: string): Promise<string> {
    if (this.sandbox) return 'Completed';
    const raw = await this.request('refill_status', { refill: refillId }) as Record<string, unknown>;
    return String(raw.status ?? '');
  }
}

/** Convenience: provider status → WMPC status, re-exported for callers. */
export { normalizeProviderStatus, redactSmmPayload };
