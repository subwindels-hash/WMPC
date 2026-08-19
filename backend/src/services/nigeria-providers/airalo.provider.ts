import { createError } from '../../middleware/errorHandler.js';
import { AIRALO_BASE_URL, getAiraloFullConfig, type AiraloFullConfig } from './airalo.config.js';
import type { Provider, ProviderQuote, ProviderQuoteInput, ProviderResult, PurchaseInput } from './types.js';

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
export interface AiraloDependencies { loadConfig?: () => Promise<AiraloFullConfig>; fetchFn?: FetchLike; now?: () => Date }
interface AiraloResponse { data?: unknown; meta?: { message?: string }; message?: string; errors?: unknown; [key: string]: unknown }
interface TokenCache { key: string; accessToken: string; expiresAt: number }
interface AiraloPackage { id: string; title?: string; price: number; currency: string; raw: Record<string, unknown> }
const PACKAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

function object(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function str(value: unknown): string | undefined { return typeof value === 'string' && value.trim() ? value.trim() : undefined; }
function num(value: unknown): number | undefined { const n = Number(value); return Number.isFinite(n) ? n : undefined; }
function packageId(input: { productCode?: string }): string {
  const id = input.productCode?.trim();
  if (!id || !PACKAGE_ID.test(id)) throw createError(400, 'AIRALO_PACKAGE_REQUIRED', 'A valid Airalo package ID is required');
  return id;
}
function assertConfig(config: AiraloFullConfig) {
  if (!config.enabled || !config.configured || !config.clientId || !config.clientSecret) throw createError(503, 'AIRALO_NOT_CONFIGURED', 'Airalo is disabled or its encrypted credentials are incomplete');
}

function collectPackages(value: unknown, out: AiraloPackage[] = [], seen = new Set<unknown>()): AiraloPackage[] {
  if (!value || typeof value !== 'object' || seen.has(value)) return out;
  seen.add(value);
  if (Array.isArray(value)) { for (const item of value) collectPackages(item, out, seen); return out; }
  const row = value as Record<string, unknown>;
  const id = str(row.id) ?? str(row.package_id) ?? str(row.slug);
  const price = num(row.net_price) ?? num(row.price);
  if (id && price !== undefined && price > 0) {
    out.push({ id, title: str(row.title) ?? str(row.name) ?? str(row.package), price, currency: (str(row.currency) ?? 'USD').toUpperCase(), raw: row });
  }
  for (const child of Object.values(row)) collectPackages(child, out, seen);
  return out;
}

class AiraloHttpError extends Error { constructor(message: string, readonly statusCode: number, readonly payload: AiraloResponse) { super(message); } }

class AiraloClient {
  private cache?: TokenCache;
  constructor(private readonly loadConfig: () => Promise<AiraloFullConfig>, private readonly fetchFn: FetchLike, private readonly now: () => Date) {}
  private async config() { const config = await this.loadConfig(); assertConfig(config); return config; }
  async token(): Promise<string> {
    const config = await this.config();
    const key = `${config.clientId}:${config.environment}`;
    if (this.cache?.key === key && this.cache.expiresAt > this.now().getTime() + 60_000) return this.cache.accessToken;
    const body = new FormData(); body.set('client_id', config.clientId!); body.set('client_secret', config.clientSecret!); body.set('grant_type', 'client_credentials');
    const response = await this.fetchFn(`${AIRALO_BASE_URL}/v2/token`, { method: 'POST', headers: { accept: 'application/json' }, body });
    const payload = await parse(response);
    if (!response.ok) throw new AiraloHttpError(payload.message ?? 'Airalo token request failed', response.status, payload);
    const data = object(payload.data); const accessToken = str(data.access_token); const expiresIn = num(data.expires_in) ?? 86_400;
    if (!accessToken) throw createError(502, 'AIRALO_TOKEN_INVALID', 'Airalo returned no access token');
    this.cache = { key, accessToken, expiresAt: this.now().getTime() + expiresIn * 1000 };
    return accessToken;
  }
  async request(path: string, method: 'GET' | 'POST', fields?: Record<string, string>): Promise<AiraloResponse> {
    const config = await this.config();
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const token = await this.token();
      let body: FormData | undefined;
      if (fields) { body = new FormData(); for (const [key, value] of Object.entries(fields)) body.set(key, value); }
      const response = await this.fetchFn(`${AIRALO_BASE_URL}${path}`, { method, headers: { accept: 'application/json', authorization: `Bearer ${token}` }, ...(body ? { body } : {}), signal: controller.signal });
      const payload = await parse(response);
      if (!response.ok) throw new AiraloHttpError(payload.message ?? payload.meta?.message ?? `Airalo HTTP ${response.status}`, response.status, payload);
      return payload;
    } finally { clearTimeout(timer); }
  }
}
async function parse(response: Response): Promise<AiraloResponse> { const text = await response.text(); try { return text ? JSON.parse(text) as AiraloResponse : {}; } catch { return { message: `Unreadable Airalo response (${response.status})` }; } }

function packageView(pkg: AiraloPackage): ProviderQuote {
  return { faceValue: pkg.price, currency: pkg.currency, productCode: pkg.id, label: pkg.title, details: { id: pkg.id, title: pkg.title, price: pkg.price, currency: pkg.currency, data: pkg.raw.data, validity: pkg.raw.validity, country: pkg.raw.country, countries: pkg.raw.countries } };
}
async function findPackage(client: AiraloClient, id: string): Promise<AiraloPackage> {
  const response = await client.request('/v2/packages?limit=500', 'GET');
  const found = collectPackages(response.data).find(pkg => pkg.id === id);
  if (!found) throw createError(404, 'AIRALO_PACKAGE_NOT_FOUND', `Airalo package ${id} is unavailable`);
  return found;
}
function fulfillment(data: Record<string, unknown>): Record<string, unknown> | undefined {
  const sims = Array.isArray(data.sims) ? data.sims : [];
  const sim = object(sims[0]);
  if (!Object.keys(sim).length) return undefined;
  return {
    providerOrderId: data.id, orderCode: data.code, iccid: sim.iccid, lpa: sim.lpa,
    matchingId: sim.matching_id, qrCode: sim.qrcode, qrCodeUrl: sim.qrcode_url,
    directAppleInstallationUrl: sim.direct_apple_installation_url, sharing: data.sharing,
    manualInstallation: data.manual_installation, installationGuides: data.installation_guides,
  };
}
function normalizeOrder(response: AiraloResponse, fallback: string): ProviderResult {
  const data = object(response.data); const status = String(data.status ?? '').toLowerCase(); const id = String(data.id ?? data.code ?? fallback);
  const provisioned = fulfillment(data);
  if (provisioned) return { status: 'SUCCESS', externalRef: id, message: 'Airalo eSIM provisioned', raw: response, fulfillment: provisioned };
  if (['failed', 'cancelled', 'canceled', 'refunded'].includes(status)) return { status: 'FAILED', externalRef: id, message: `Airalo order ${status}`, raw: response };
  return { status: 'PROCESSING', externalRef: id, message: `Airalo order ${status || 'processing'}`, raw: response };
}

export function createAiraloProvider(dependencies: AiraloDependencies = {}): Provider {
  const loadConfig = dependencies.loadConfig ?? getAiraloFullConfig; const fetchFn = dependencies.fetchFn ?? globalThis.fetch.bind(globalThis); const now = dependencies.now ?? (() => new Date());
  const client = new AiraloClient(loadConfig, fetchFn, now);
  return {
    name: 'AIRALO', supportedServices: ['ESIM', 'DATA'],
    async isConfigured() { try { const config = await loadConfig(); return config.enabled && config.configured; } catch { return false; } },
    validatePurchase(input) {
      packageId(input);
      if (!['ESIM', 'DATA'].includes(input.serviceType)) throw createError(400, 'AIRALO_SERVICE_UNSUPPORTED', `Airalo does not support ${input.serviceType}`);
      if (input.serviceType === 'DATA' && !/^\d{18,22}$/.test(input.destination)) throw createError(400, 'AIRALO_ICCID_REQUIRED', 'Airalo top-up requires the target ICCID as destination');
    },
    async quotePurchase(input) { return packageView(await findPackage(client, packageId(input))); },
    async preflightPurchase() { assertConfig(await loadConfig()); },
    async purchase(input) {
      const id = packageId(input);
      try {
        if (input.serviceType === 'DATA') {
          const response = await client.request('/v2/orders/topups', 'POST', { package_id: id, iccid: input.destination, description: input.requestId });
          return normalizeOrder(response, `AIRALO-${input.requestId}`);
        }
        const fields: Record<string, string> = { quantity: '1', package_id: id, type: 'sim', description: input.requestId };
        const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.destination) ? input.destination : str(input.metadata?.toEmail);
        if (email) fields.to_email = email;
        const config = await loadConfig(); if (config.brandSettingsName) fields.brand_settings_name = config.brandSettingsName;
        const response = await client.request('/v2/orders', 'POST', fields);
        return normalizeOrder(response, `AIRALO-${input.requestId}`);
      } catch (error) {
        if (error instanceof AiraloHttpError) return { status: 'FAILED', externalRef: `AIRALO-${input.requestId}`, message: error.message, raw: error.payload };
        return { status: 'PROCESSING', externalRef: `AIRALO-UNCERTAIN-${input.orderId}`, message: `Airalo order outcome uncertain; reconciliation required (${error instanceof Error ? error.message : 'network error'})`, raw: { transportUncertain: true } };
      }
    },
    /**
     * Airalo refund/cancellation. Airalo only voids an order while it is
     * still refundable, so an explicit refusal comes back as FAILED and the
     * caller must NOT credit the wallet. A transport failure returns
     * PROCESSING so the refund is retried rather than double-credited.
     */
    async refundOrder(input): Promise<ProviderResult> {
      try {
        const response = await client.request('/v2/orders/refunds', 'POST', {
          order_id: input.externalRef.replace(/^AIRALO-/, ''),
          reason: input.reason.slice(0, 120),
        });
        const normalized = normalizeOrder(response, `AIRALO-REFUND-${input.requestId}`);
        return { ...normalized, message: normalized.message ?? 'Airalo refund accepted' };
      } catch (error) {
        if (error instanceof AiraloHttpError) {
          return { status: 'FAILED', externalRef: `AIRALO-REFUND-${input.requestId}`, message: error.message, raw: error.payload };
        }
        return {
          status: 'PROCESSING',
          externalRef: `AIRALO-REFUND-UNCERTAIN-${input.orderId}`,
          message: `Airalo refund outcome uncertain; reconciliation required (${error instanceof Error ? error.message : 'network error'})`,
          raw: { transportUncertain: true },
        };
      }
    },
    async checkStatus(externalRef) {
      if (externalRef.startsWith('AIRALO-UNCERTAIN-')) return { status: 'PROCESSING', externalRef, message: 'Airalo order requires manual reconciliation' };
      return normalizeOrder(await client.request(`/v2/orders/${encodeURIComponent(externalRef)}`, 'GET'), externalRef);
    },
  };
}
export const airaloProvider = createAiraloProvider();

export async function listAiraloPackages(query: { country?: string; limit?: number } = {}, dependencies: AiraloDependencies = {}) {
  const client = new AiraloClient(dependencies.loadConfig ?? getAiraloFullConfig, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  const response = await client.request(`/v2/packages?limit=${Math.max(1, Math.min(500, query.limit ?? 100))}`, 'GET');
  const packages = collectPackages(response.data).map(packageView);
  if (!query.country) return packages;
  const country = query.country.toUpperCase();
  return packages.filter(pkg => JSON.stringify(pkg.details ?? {}).toUpperCase().includes(country));
}
export async function getAiraloUsage(iccid: string, dependencies: AiraloDependencies = {}) {
  if (!/^\d{18,22}$/.test(iccid)) throw createError(400, 'INVALID_ICCID', 'Invalid Airalo ICCID');
  const client = new AiraloClient(dependencies.loadConfig ?? getAiraloFullConfig, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  return (await client.request(`/v2/sims/${iccid}/usage`, 'GET')).data;
}
export async function getAiraloInstructions(iccid: string, language = 'en', dependencies: AiraloDependencies = {}) {
  if (!/^\d{18,22}$/.test(iccid)) throw createError(400, 'INVALID_ICCID', 'Invalid Airalo ICCID');
  const client = new AiraloClient(dependencies.loadConfig ?? getAiraloFullConfig, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  // Airalo supports Accept-Language, while this minimal client uses the default
  // English response. The language is validated now for a future header option.
  if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(language)) throw createError(400, 'INVALID_LANGUAGE', 'Invalid instruction language');
  return (await client.request(`/v2/sims/${iccid}/instructions`, 'GET')).data;
}
export async function testAiraloConnection(dependencies: AiraloDependencies = {}) {
  const client = new AiraloClient(dependencies.loadConfig ?? getAiraloFullConfig, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  const response = await client.request('/v2/balance', 'GET');
  return { connected: true, balance: response.data };
}
