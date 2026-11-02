import crypto from 'node:crypto';
import { createError } from '../../middleware/errorHandler.js';
import { getTruphoneFullConfig, ONEGLOBAL_API_BASE, ONEGLOBAL_TOKEN_URL, type TruphoneFullConfig } from './truphone.config.js';
import type { Provider, ProviderQuote, ProviderQuoteInput, ProviderResult, PurchaseInput } from './types.js';

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
export interface TruphoneDependencies { loadConfig?: () => Promise<TruphoneFullConfig>; fetchFn?: FetchLike; now?: () => Date }
export interface OneGlobalResponse { id?: string; status?: string; detail?: string; title?: string; access_token?: string; expires_in?: number; _embedded?: Record<string, unknown>; _links?: Record<string, unknown>; [key: string]: unknown }
interface TokenCache { key: string; token: string; expiresAt: number }
const OFFERING = /^prdoff_[A-Za-z0-9_-]{10,100}$/;
function object(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function str(value: unknown): string | undefined { return typeof value === 'string' && value.trim() ? value.trim() : undefined; }
function offeringId(input: { productCode?: string }) { const id = input.productCode?.trim(); if (!id || !OFFERING.test(id)) throw createError(400, 'ONEGLOBAL_OFFERING_REQUIRED', 'A valid 1GLOBAL product offering ID is required'); return id; }
function assertConfig(config: TruphoneFullConfig) { if (!config.enabled || !config.configured || !config.clientId || !config.clientSecret) throw createError(503, 'ONEGLOBAL_NOT_CONFIGURED', '1GLOBAL Connect is disabled or credentials are incomplete'); }
export function oneGlobalCorrelationId(value: string): string { const hex = crypto.createHash('sha256').update(value).digest('hex').slice(0, 32); return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`; }
const correlationId = oneGlobalCorrelationId;
async function parse(response: Response): Promise<OneGlobalResponse> { const text = await response.text(); try { return text ? JSON.parse(text) as OneGlobalResponse : {}; } catch { return { detail: `Unreadable 1GLOBAL response (${response.status})` }; } }
class OneGlobalHttpError extends Error { constructor(message: string, readonly statusCode: number, readonly payload: OneGlobalResponse) { super(message); } }
class OneGlobalClient {
  private cache?: TokenCache;
  constructor(private readonly loadConfig: () => Promise<TruphoneFullConfig>, private readonly fetchFn: FetchLike, private readonly now: () => Date) {}
  async config() { const cfg = await this.loadConfig(); assertConfig(cfg); return cfg; }
  async token() {
    const cfg = await this.config(); const key = cfg.clientId!;
    if (this.cache?.key === key && this.cache.expiresAt > this.now().getTime() + 30_000) return this.cache.token;
    const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: cfg.clientId!, client_secret: cfg.clientSecret! });
    const response = await this.fetchFn(ONEGLOBAL_TOKEN_URL, { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    const payload = await parse(response); if (!response.ok) throw new OneGlobalHttpError(payload.detail ?? '1GLOBAL token request failed', response.status, payload);
    const token = str(payload.access_token); if (!token) throw createError(502, 'ONEGLOBAL_TOKEN_INVALID', '1GLOBAL returned no access token');
    this.cache = { key, token, expiresAt: this.now().getTime() + Number(payload.expires_in ?? 300) * 1000 }; return token;
  }
  async request(path: string, method: 'GET' | 'POST', body?: Record<string, unknown>, correlation?: string) {
    const cfg = await this.config(); const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
    const base = (cfg.apiBase || ONEGLOBAL_API_BASE).replace(/\/+$/, '');
    try {
      const token = await this.token();
      const response = await this.fetchFn(`${base}${path}`, { method, headers: { accept: 'application/hal+json, application/json', authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}), ...(correlation ? { 'Correlation-Id': correlation } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: controller.signal });
      const payload = await parse(response); if (!response.ok) throw new OneGlobalHttpError(payload.detail ?? payload.title ?? `1GLOBAL HTTP ${response.status}`, response.status, payload); return payload;
    } finally { clearTimeout(timer); }
  }
}
function firstPrice(row: Record<string, unknown>): { amount: number; currency: string } {
  const prices = Array.isArray(row.prices) ? row.prices.map(object) : [];
  const price = prices.find(item => item.type === 'one_time') ?? prices[0];
  const minor = Number(price?.unit_amount); const currency = String(price?.currency ?? 'EUR').toUpperCase();
  if (!Number.isFinite(minor) || minor <= 0) throw createError(422, 'ONEGLOBAL_PRICE_MISSING', '1GLOBAL offering has no purchasable price');
  // Connect API documents currency values in each currency's smallest unit.
  const zeroDecimal = new Set(['JPY', 'KRW', 'XOF', 'XAF']);
  return { amount: zeroDecimal.has(currency) ? minor : minor / 100, currency };
}
function offeringQuote(row: Record<string, unknown>): ProviderQuote {
  const id = str(row.id); if (!id) throw createError(502, 'ONEGLOBAL_OFFERING_INVALID', '1GLOBAL offering has no ID'); const price = firstPrice(row);
  return { faceValue: price.amount, currency: price.currency, productCode: id, label: str(row.name), details: { id, name: row.name, validity: row.validity, allowances: object(row._embedded).allowances, prices: row.prices, coverageArea: object(row._embedded).coverage_area } };
}
function activationInput(input: PurchaseInput, config: TruphoneFullConfig) {
  const firstName = str(input.metadata?.firstName); const lastName = str(input.metadata?.lastName); const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.destination) ? input.destination : str(input.metadata?.email);
  const country = str(input.metadata?.countryOfResidence)?.toUpperCase(); const purchaseLocation = str(input.metadata?.purchaseLocation)?.toUpperCase() ?? country;
  if (!firstName || !lastName || !email || !country || !purchaseLocation || !/^[A-Z]{2}$/.test(country) || !/^[A-Z]{2}$/.test(purchaseLocation)) throw createError(400, 'ONEGLOBAL_SUBSCRIBER_REQUIRED', '1GLOBAL requires firstName, lastName, customer email, countryOfResidence and purchaseLocation');
  const address: Record<string, string> = { country }; const state = str(input.metadata?.state); const postal = str(input.metadata?.postalCode); if (state) address.state = state; if (postal) address.postal_code = postal;
  return { type: 'activate_subscription', subscriber: { first_name: firstName, last_name: lastName, email, address }, purchase_location: purchaseLocation, sim_profile: { sim_type: 'esim' }, products: [{ activation_mode: config.activationMode, product_offering_id: offeringId(input) }] };
}
function deepFind(root: unknown, key: string): unknown {
  if (!root || typeof root !== 'object') return undefined; if (Array.isArray(root)) { for (const item of root) { const found = deepFind(item, key); if (found !== undefined) return found; } return undefined; }
  const row = root as Record<string, unknown>; if (row[key] !== undefined) return row[key]; for (const value of Object.values(row)) { const found = deepFind(value, key); if (found !== undefined) return found; } return undefined;
}
export function normalizeTruphoneOrder(response: OneGlobalResponse, fallback: string): ProviderResult {
  const id = response.id ?? fallback; const status = String(response.status ?? '').toLowerCase();
  if (status === 'completed') {
    const embeddedSubscription = object(object(response._embedded).subscription);
    const iccid = deepFind(response, 'iccid');
    const subscriptionId = str(embeddedSubscription.id) ?? deepFind(response, 'subscription_id') ?? deepFind(response, 'subscriptionId');
    const qrCodeUrl = deepFind(response, 'qr-code') ?? deepFind(response, '_qrcode'); const lpa = deepFind(response, 'lpa') ?? deepFind(response, '_lpa'); const matchingId = deepFind(response, 'matching_id');
    return { status: 'SUCCESS', externalRef: id, message: '1GLOBAL eSIM provisioned', raw: response, fulfillment: { providerOrderId: id, iccid, subscriptionId, qrCodeUrl: typeof qrCodeUrl === 'object' ? object(qrCodeUrl).href : qrCodeUrl, lpa: typeof lpa === 'object' ? object(lpa).href : lpa, matchingId } };
  }
  if (status === 'failed') return { status: 'FAILED', externalRef: id, message: '1GLOBAL order failed', raw: response };
  return { status: 'PROCESSING', externalRef: id, message: `1GLOBAL order ${status || 'processing'}`, raw: response };
}
export function createTruphoneProvider(dependencies: TruphoneDependencies = {}): Provider {
  const loadConfig = dependencies.loadConfig ?? getTruphoneFullConfig; const fetchFn = dependencies.fetchFn ?? globalThis.fetch.bind(globalThis); const now = dependencies.now ?? (() => new Date()); const client = new OneGlobalClient(loadConfig, fetchFn, now);
  return {
    name: 'TRUPHONE', supportedServices: ['ESIM'],
    async isConfigured() { try { const cfg = await loadConfig(); return cfg.enabled && cfg.configured; } catch { return false; } },
    validatePurchase(input) { if (input.serviceType !== 'ESIM') throw createError(400, 'ONEGLOBAL_SERVICE_UNSUPPORTED', '1GLOBAL adapter supports eSIM activation; top-up awaits a separately certified contract'); offeringId(input); },
    async quotePurchase(input: ProviderQuoteInput) { return offeringQuote(await client.request(`/product-offerings/${encodeURIComponent(offeringId(input))}`, 'GET')); },
    async preflightPurchase(input) { activationInput(input, await loadConfig()); },
    async purchase(input) {
      try { const response = await client.request('/orders', 'POST', activationInput(input, await loadConfig()), correlationId(input.requestId)); return normalizeTruphoneOrder(response, `ONEGLOBAL-${input.requestId}`); }
      catch (error) { if (error instanceof OneGlobalHttpError) return { status: 'FAILED', externalRef: `ONEGLOBAL-${input.requestId}`, message: error.message, raw: error.payload }; return { status: 'PROCESSING', externalRef: `ONEGLOBAL-UNCERTAIN-${input.orderId}`, message: `1GLOBAL outcome uncertain; reconciliation required (${error instanceof Error ? error.message : 'network error'})`, raw: { transportUncertain: true } }; }
    },
    /**
     * 1GLOBAL top-up: apply another data bundle to an existing eSIM. A
     * transport failure returns PROCESSING (not FAILED) with an UNCERTAIN
     * ref — the same posture as purchase, because a top-up that may have
     * landed must never be silently refunded.
     */
    async topUpResource(input): Promise<ProviderResult> {
      try {
        const response = await client.request(
          `/esims/${encodeURIComponent(input.resourceId)}/top-ups`,
          'POST',
          { productOfferingId: input.packageCode },
          correlationId(input.requestId),
        );
        return normalizeTruphoneOrder(response, `ONEGLOBAL-TOPUP-${input.requestId}`);
      } catch (error) {
        if (error instanceof OneGlobalHttpError) {
          return { status: 'FAILED', externalRef: `ONEGLOBAL-TOPUP-${input.requestId}`, message: error.message, raw: error.payload };
        }
        return {
          status: 'PROCESSING',
          externalRef: `ONEGLOBAL-TOPUP-UNCERTAIN-${input.orderId}`,
          message: `1GLOBAL top-up outcome uncertain; reconciliation required (${error instanceof Error ? error.message : 'network error'})`,
          raw: { transportUncertain: true },
        };
      }
    },
    async checkStatus(externalRef) { if (externalRef.startsWith('ONEGLOBAL-UNCERTAIN-')) return { status: 'PROCESSING', externalRef, message: '1GLOBAL order requires manual reconciliation' }; return normalizeTruphoneOrder(await client.request(`/orders/${encodeURIComponent(externalRef)}`, 'GET'), externalRef); },
  };
}
export const truphoneProvider = createTruphoneProvider();
export async function listTruphonePackages(query: { limit?: number } = {}, dependencies: TruphoneDependencies = {}) {
  const client = new OneGlobalClient(dependencies.loadConfig ?? getTruphoneFullConfig, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  const response = await client.request(`/product-offerings?limit=${Math.max(1, Math.min(40, query.limit ?? 40))}`, 'GET'); const embedded = object(response._embedded); const rows = Array.isArray(embedded['product-offerings']) ? embedded['product-offerings'] : [];
  return rows.map(item => offeringQuote(object(item)));
}
export async function getTruphoneOrder(orderId: string, dependencies: TruphoneDependencies = {}) { const client = new OneGlobalClient(dependencies.loadConfig ?? getTruphoneFullConfig, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date())); return client.request(`/orders/${encodeURIComponent(orderId)}`, 'GET'); }
export async function getTruphoneUsage(subscriptionId: string, dependencies: TruphoneDependencies = {}) {
  if (!/^subs_[A-Za-z0-9_-]{10,100}$/.test(subscriptionId)) throw createError(400, 'INVALID_SUBSCRIPTION_ID', 'Invalid 1GLOBAL subscription ID');
  const client = new OneGlobalClient(dependencies.loadConfig ?? getTruphoneFullConfig, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date())); return client.request(`/products?subscription-id=${encodeURIComponent(subscriptionId)}`, 'GET');
}
export async function testTruphoneConnection(dependencies: TruphoneDependencies = {}) { const packages = await listTruphonePackages({ limit: 1 }, dependencies); return { connected: true, offeringCount: packages.length }; }
