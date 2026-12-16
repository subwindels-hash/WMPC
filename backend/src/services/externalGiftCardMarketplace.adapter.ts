import { createError } from '../middleware/errorHandler.js';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { decryptSecret, storeSecret } from './secretsKeyManagement.service.js';
import { withTenantContext } from '../config/database.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';

const prisma = new PrismaClient(prismaClientOptions());

/** Platform context for reading the encrypted SecretEntry (credential vault). */
function secretVaultContext() {
  return { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN' as const, tenantRole: null, serviceIdentity: 'egc.secret-vault', requestId: undefined };
}

// ============================================================
// EXTERNAL GIFT CARD MARKETPLACE — Provider Integration Layer
// (Session 36 addendum — SEPARATE system from the internal WMPC
// Gift Card platform). Provider-agnostic abstraction: WMPC never
// depends on one provider. New providers implement the adapter
// interface and register in the factory — no changes to the rest
// of the marketplace.
// ============================================================

/** A product line offered by a provider, as returned by its API. */
export interface ProviderCatalogProduct {
  externalId: string;
  brandExternalId: string;
  name: string;
  country?: string | null;
  currency: string;
  minDenomination: number;
  maxDenomination: number;
  fixedDenominations?: number[];
  variableDenominations: boolean;
  description?: string | null;
  imageUrl?: string | null;
  terms?: string | null;
  redemptionInstructions?: string | null;
  providerPrice: number;
  discountPct?: number;
  availability: string;
  status: string;
  deliveryMethods: string[];
}

export interface ProviderCatalog {
  brands: Array<{ externalId: string; name: string; logoUrl?: string | null; category?: string | null }>;
  products: ProviderCatalogProduct[];
}

export interface ProviderOrderResult {
  providerOrderId: string;
  status: string; // PENDING | PROCESSING | FULFILLED | FAILED
  code?: string;
  pin?: string;
  providerDeliveryId?: string;
  failureReason?: string;
}

export interface ProviderWebhookContext {
  eventId: string;
  eventType: string;
  providerOrderId?: string;
  wmpcOrderRef?: string;
  payload: Record<string, unknown>;
}

export interface ExternalGiftCardProviderAdapter {
  readonly code: string;
  /** Validate credentials/connectivity without side effects. */
  testConnection(): Promise<{ ok: boolean; detail?: string }>;
  /** Pull the full catalog the provider makes available to THIS account. */
  fetchCatalog(): Promise<ProviderCatalog>;
  /** Place an order with the provider (network I/O — call OUTSIDE tenant tx). */
  createOrder(input: {
    providerProductId: string;
    denomination: number;
    currency: string;
    recipient?: string;
    idempotencyKey: string;
  }): Promise<ProviderOrderResult>;
  /** Poll/read a provider order. */
  getOrder(providerOrderId: string): Promise<ProviderOrderResult>;
  /** Verify + normalize an inbound webhook payload. Throws on invalid signature. */
  verifyWebhook?(rawBody: string, headers: Record<string, string | undefined>): Promise<Record<string, unknown>>;
}

/** Resolve the AES master key used for provider credentials. */
function masterKey(): string {
  const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET;
  if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'Secrets master key is not configured');
  return key;
}

/** Credential namespaces — deliberately distinct from the WMPC gift-card config keys. */
export function egcSecretKey(providerCode: string, field: 'client_id' | 'client_secret' | 'api_key' | 'webhook_secret'): string {
  return `egc_provider_${providerCode}_${field}`;
}

export async function getEgcSecret(providerCode: string, field: 'client_id' | 'client_secret' | 'api_key' | 'webhook_secret'): Promise<string | null> {
  const row = await withTenantContext(secretVaultContext(), (tx) =>
    tx.secretEntry.findUnique({ where: { key: egcSecretKey(providerCode, field) } }),
  );
  if (!row) return null;
  try {
    return decryptSecret(row.encrypted_value, masterKey());
  } catch {
    return null;
  }
}

export async function setEgcSecret(providerCode: string, field: 'client_id' | 'client_secret' | 'api_key' | 'webhook_secret', plaintext: string): Promise<void> {
  await storeSecret(egcSecretKey(providerCode, field), plaintext, masterKey(), {
    description: `External gift card provider "${providerCode}" ${field}`,
    category: 'payment',
  });
}

// ------------------------------------------------------------------
// SANDBOX provider — deterministic, credential-free. Used for tests,
// demos and the catalog/order/webhook flows until a live provider is
// configured. Its catalog is a SMALL curated sample — never the real
// brand list; real catalogs always come from the provider API.
// ------------------------------------------------------------------
const SANDBOX_BRANDS: ProviderCatalog['brands'] = [
  { externalId: 'sb-amazon', name: 'Amazon', category: 'shopping' },
  { externalId: 'sb-apple', name: 'Apple', category: 'entertainment' },
  { externalId: 'sb-google', name: 'Google Play', category: 'gaming' },
  { externalId: 'sb-netflix', name: 'Netflix', category: 'entertainment' },
  { externalId: 'sb-spotify', name: 'Spotify', category: 'entertainment' },
  { externalId: 'sb-uber', name: 'Uber', category: 'travel' },
  { externalId: 'sb-playstation', name: 'PlayStation', category: 'gaming' },
  { externalId: 'sb-steam', name: 'Steam', category: 'gaming' },
];

function sandboxProducts(): ProviderCatalogProduct[] {
  const mk = (brandExternalId: string, name: string, country: string | null, currency: string, fixed: number[], discount = 0, extra: Partial<ProviderCatalogProduct> = {}): ProviderCatalogProduct => ({
    externalId: `${brandExternalId}-${currency}${country ?? 'WW'}`,
    brandExternalId,
    name,
    country,
    currency,
    minDenomination: Math.min(...fixed),
    maxDenomination: Math.max(...fixed),
    fixedDenominations: fixed,
    variableDenominations: false,
    providerPrice: Math.min(...fixed),
    discountPct: discount,
    availability: 'AVAILABLE',
    status: 'ACTIVE',
    deliveryMethods: ['EMAIL'],
    ...extra,
  });
  return [
    mk('sb-amazon', 'Amazon US Gift Card', 'US', 'USD', [5, 10, 25, 50, 100], 0, { description: 'Shop millions of items on Amazon.com', redemptionInstructions: 'Redeem at amazon.com/gc' }),
    mk('sb-amazon', 'Amazon UK Gift Card', 'GB', 'GBP', [5, 10, 25, 50], 0, { description: 'Amazon.co.uk gift card' }),
    mk('sb-apple', 'Apple Gift Card US', 'US', 'USD', [10, 25, 50, 100], 0, { description: 'App Store, iTunes, Apple products' }),
    mk('sb-google', 'Google Play US', 'US', 'USD', [10, 25, 50], 0, { description: 'Apps, games, movies on Google Play' }),
    mk('sb-netflix', 'Netflix Gift Card US', 'US', 'USD', [25, 50], 0, { description: 'Streaming subscription credit' }),
    mk('sb-spotify', 'Spotify Gift Card US', 'US', 'USD', [10, 30], 0, { description: 'Premium music subscription credit' }),
    mk('sb-uber', 'Uber Gift Card US', 'US', 'USD', [25, 50, 100], 0, { description: 'Rides and Uber Eats' }),
    mk('sb-playstation', 'PlayStation Store US', 'US', 'USD', [10, 25, 50, 100], 0, { description: 'Games and add-ons on PlayStation Store' }),
    mk('sb-steam', 'Steam Wallet US', 'US', 'USD', [10, 20, 50, 100], 0, { description: 'Games on Steam' }),
    mk('sb-amazon', 'Amazon NG Gift Card', 'NG', 'NGN', [5000, 10000, 25000, 50000], 0, { description: 'Amazon gift card priced for the Nigerian market', deliveryMethods: ['EMAIL', 'CODE'] }),
    mk('sb-google', 'Google Play NG', 'NG', 'NGN', [1000, 2000, 5000, 10000], 2, { description: 'Google Play credit for Nigeria', deliveryMethods: ['EMAIL', 'CODE'] }),
    mk('sb-steam', 'Steam Wallet NG', 'NG', 'NGN', [2500, 5000, 10000], 0, { description: 'Steam credit for Nigeria', deliveryMethods: ['EMAIL', 'CODE'] }),
  ];
}

class SandboxProviderAdapter implements ExternalGiftCardProviderAdapter {
  readonly code = 'sandbox';
  async testConnection() {
    return { ok: true, detail: 'sandbox provider is always available' };
  }
  async fetchCatalog(): Promise<ProviderCatalog> {
    return { brands: SANDBOX_BRANDS, products: sandboxProducts() };
  }
  async createOrder(input: { providerProductId: string; denomination: number; currency: string; idempotencyKey: string }): Promise<ProviderOrderResult> {
    // Deterministic code derived from the idempotency key — replay-safe.
    const seed = input.idempotencyKey.replace(/[^a-z0-9]/gi, '').slice(-8) || 'SANDBOX';
    const code = `SB-${input.currency}-${seed.toUpperCase()}`;
    return {
      providerOrderId: `sb-order-${seed.toLowerCase()}`,
      status: 'FULFILLED',
      code,
      providerDeliveryId: `sb-delivery-${seed.toLowerCase()}`,
    };
  }
  async getOrder(providerOrderId: string): Promise<ProviderOrderResult> {
    return { providerOrderId, status: 'FULFILLED', providerDeliveryId: `delivery-of-${providerOrderId}` };
  }
  // No verifyWebhook on the sandbox adapter: the marketplace service applies
  // the generic HMAC-SHA256 check when a webhook_secret is configured, and
  // falls back to JSON parsing otherwise. Live providers may override with
  // their own signature scheme.
}

// ------------------------------------------------------------------
// RELOADLY provider adapter — live shape per Reloadly's public API
// (OAuth2 client-credentials → /products + /orders). Only activated
// when EGC_RELOADLY_CLIENT_ID/SECRET are configured; otherwise the
// factory never returns it (fail-closed, no half-configured state).
// NOTE: live credentials are not present in this sandbox — the HTTP
// shape follows the documented API but is not exercised against the
// real service until staging credentials are provisioned.
// ------------------------------------------------------------------
class ReloadlyProviderAdapter implements ExternalGiftCardProviderAdapter {
  readonly code = 'reloadly';
  private clientId = '';
  private clientSecret = '';
  private token: { access_token: string; expires_at: number } | null = null;

  constructor(clientId: string, clientSecret: string) {
    this.clientId = clientId;
    this.clientSecret = clientSecret;
  }

  private baseUrl(): string {
    return process.env.EGC_RELOADLY_URL ?? 'https://giftcards.reloadly.com';
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expires_at > Date.now() + 60_000) return this.token.access_token;
    const res = await fetch('https://auth.reloadly.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        grant_type: 'client_credentials',
        audience: 'https://giftcards.reloadly.com',
      }),
    });
    if (!res.ok) throw createError(502, 'RELOADLY_AUTH_FAILED', `Reloadly auth failed (${res.status})`);
    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw createError(502, 'RELOADLY_AUTH_FAILED', 'Reloadly auth returned no token');
    this.token = { access_token: json.access_token, expires_at: Date.now() + (json.expires_in ?? 3600) * 1000 };
    return json.access_token;
  }

  private async get<T>(path: string): Promise<T> {
    const token = await this.accessToken();
    const res = await fetch(`${this.baseUrl()}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw createError(502, 'RELOADLY_API_ERROR', `Reloadly ${path} failed (${res.status})`);
    return (await res.json()) as T;
  }

  async testConnection() {
    try {
      await this.accessToken();
      return { ok: true, detail: 'reloadly authentication succeeded' };
    } catch (e) {
      return { ok: false, detail: e instanceof Error ? e.message : String(e) };
    }
  }

  async fetchCatalog(): Promise<ProviderCatalog> {
    const products = await this.get<Array<Record<string, unknown>>>('/products?page=1&size=50');
    const brands = await this.get<Array<Record<string, unknown>>>('/brands?page=1&size=50');
    return {
      brands: brands.map((b) => ({
        externalId: String(b.id),
        name: String(b.name ?? ''),
        logoUrl: (b.logoUrls as Record<string, unknown> | undefined)?.['PNG'] as string | undefined ?? null,
        category: (b.category as string | undefined) ?? null,
      })),
      products: products.map((p) => ({
        externalId: String(p.id),
        brandExternalId: String((p.brand as Record<string, unknown> | undefined)?.id ?? ''),
        name: String(p.name ?? ''),
        country: (p.country as Record<string, unknown> | undefined)?.isoName as string | undefined ?? null,
        currency: String(p.currencyCode ?? 'USD'),
        minDenomination: Number(p.minAmount ?? 0),
        maxDenomination: Number(p.maxAmount ?? 0),
        fixedDenominations: Array.isArray(p.fixedRecipientDenominations) ? (p.fixedRecipientDenominations as number[]) : [],
        variableDenominations: Boolean(p.variableAmounts),
        description: (p.description as string | undefined) ?? null,
        imageUrl: (p.logoUrls as Record<string, unknown> | undefined)?.['PNG'] as string | undefined ?? null,
        terms: (p.termsAndConditions as string | undefined) ?? null,
        redemptionInstructions: (p.redemptionInstructions as string | undefined) ?? null,
        providerPrice: Number((p.fixedRecipientDenominations as number[] | undefined)?.[0] ?? p.minAmount ?? 0),
        discountPct: Number(p.discountPercentage ?? 0),
        availability: (p.availability as string | undefined) ?? 'AVAILABLE',
        status: 'ACTIVE',
        deliveryMethods: ['EMAIL'],
      })),
    };
  }

  async createOrder(input: { providerProductId: string; denomination: number; currency: string; idempotencyKey: string }): Promise<ProviderOrderResult> {
    const token = await this.accessToken();
    const res = await fetch(`${this.baseUrl()}/orders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: Number(input.providerProductId),
        quantity: 1,
        unitPrice: input.denomination,
        currencyCode: input.currency,
        customIdentifier: input.idempotencyKey,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw createError(502, 'RELOADLY_ORDER_FAILED', `Reloadly order failed (${res.status}): ${body.slice(0, 200)}`);
    }
    const json = (await res.json()) as Record<string, unknown>;
    return {
      providerOrderId: String(json.transactionId ?? ''),
      status: String(json.status ?? 'PENDING').toUpperCase(),
      providerDeliveryId: json.transactionId ? `delivery-${json.transactionId}` : undefined,
    };
  }

  async getOrder(providerOrderId: string): Promise<ProviderOrderResult> {
    const json = await this.get<Record<string, unknown>>(`/orders/transactions/${providerOrderId}`);
    return {
      providerOrderId,
      status: String(json.status ?? 'PENDING').toUpperCase(),
      code: (json.card as Record<string, unknown> | undefined)?.cardNumber as string | undefined,
      pin: (json.card as Record<string, unknown> | undefined)?.pin as string | undefined,
    };
  }
}

// ------------------------------------------------------------------
// Configurable REST adapter for suppliers whose official API can be mapped
// onto this normalized contract. It does not claim a vendor-specific API shape.
// ------------------------------------------------------------------
export interface ExternalRestProviderConfig {
  adapter: 'REST_GIFT_CARD_V1';
  transport?: {
    authMode?: 'BEARER' | 'API_KEY_HEADER' | 'BASIC' | 'OAUTH2_CLIENT_CREDENTIALS';
    apiKeyHeader?: string;
    oauthTokenUrl?: string;
    oauthAudience?: string;
    paths?: { health?: string; brands?: string; products?: string; orders?: string; orderStatus?: string };
    requestFields?: Record<string, string>;
    responseFields?: {
      brandsPath?: string; productsPath?: string; brand?: Record<string, string>;
      product?: Record<string, string>; order?: Record<string, string>; webhook?: Record<string, string>;
    };
    webhook?: {
      signatureHeader?: string; timestampHeader?: string;
      signedMessage?: 'TIMESTAMP_DOT_BODY' | 'RAW_BODY'; signatureEncoding?: 'HEX' | 'BASE64';
    };
  };
}

function readExternalPath(source: unknown, path: string | undefined): unknown {
  if (!path) return undefined;
  const parts = path.split('.');
  if (parts.length > 12 || parts.some((part) => !/^(?:[A-Za-z][A-Za-z0-9_-]*|\d+)$/.test(part) || ['__proto__', 'prototype', 'constructor'].includes(part))) {
    throw createError(500, 'INVALID_PROVIDER_MAPPING', 'Provider response mapping path is invalid');
  }
  let current: unknown = source;
  for (const part of parts) {
    if (Array.isArray(current) && /^\d+$/.test(part)) current = current[Number(part)];
    else if (current && typeof current === 'object' && !Array.isArray(current)) current = (current as Record<string, unknown>)[part];
    else return undefined;
  }
  return current;
}

function externalMappedValue(source: unknown, mapping: Record<string, string> | undefined, field: string, fallback: string[] = [field]): unknown {
  const path = mapping?.[field];
  if (path) return readExternalPath(source, path);
  for (const candidate of fallback) {
    const value = readExternalPath(source, candidate);
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

function validateExternalProviderBaseUrl(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw createError(400, 'INVALID_PROVIDER_URL', 'Provider API base URL is invalid'); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || isIP(host) || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw createError(400, 'INVALID_PROVIDER_URL', 'Provider API base URL must be an HTTPS public hostname without credentials, query, or fragment');
  }
  return url.toString().replace(/\/+$/, '');
}

export class ConfigurableRestGiftCardProviderAdapter implements ExternalGiftCardProviderAdapter {
  private token: { value: string; expiresAt: number } | null = null;
  constructor(
    readonly code: string,
    private readonly baseUrl: string,
    private readonly clientId: string | null,
    private readonly clientSecret: string | null,
    private readonly apiKey: string | null,
    private readonly webhookSecret: string | null,
    private readonly config: ExternalRestProviderConfig,
  ) {}

  private transport() { return this.config.transport ?? {}; }
  private safePath(name: 'health' | 'brands' | 'products' | 'orders' | 'orderStatus', fallback: string, params: Record<string, string> = {}) {
    let path = this.transport().paths?.[name] ?? fallback;
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('..') || /[?#\\]/.test(path)) throw createError(500, 'INVALID_PROVIDER_PATH_CONFIG', 'Provider endpoint path is invalid');
    for (const [key, value] of Object.entries(params)) path = path.replaceAll(`:${key}`, encodeURIComponent(value)).replaceAll(`{${key}}`, encodeURIComponent(value));
    if (/:[A-Za-z]|\{[A-Za-z]/.test(path)) throw createError(500, 'INVALID_PROVIDER_PATH_CONFIG', 'Provider endpoint has unresolved path parameters');
    return `${validateExternalProviderBaseUrl(this.baseUrl)}${path}`;
  }

  private async authHeaders(): Promise<Record<string, string>> {
    const config = this.transport();
    const mode = config.authMode ?? 'BEARER';
    if (mode === 'API_KEY_HEADER') {
      const header = config.apiKeyHeader ?? 'X-API-Key';
      if (!/^[A-Za-z0-9-]{1,80}$/.test(header) || !this.apiKey) throw createError(503, 'PROVIDER_CREDENTIALS_MISSING', 'API key header authentication is not configured');
      return { [header]: this.apiKey };
    }
    if (mode === 'BASIC') {
      if (!this.clientId || !this.clientSecret) throw createError(503, 'PROVIDER_CREDENTIALS_MISSING', 'Basic provider authentication requires client ID and secret');
      return { Authorization: `Basic ${Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64')}` };
    }
    if (mode === 'OAUTH2_CLIENT_CREDENTIALS') {
      if (!this.clientId || !this.clientSecret || !config.oauthTokenUrl) throw createError(503, 'PROVIDER_CREDENTIALS_MISSING', 'OAuth provider authentication is not fully configured');
      if (this.token && this.token.expiresAt > Date.now() + 30_000) return { Authorization: `Bearer ${this.token.value}` };
      let tokenUrl: URL;
      try { tokenUrl = new URL(config.oauthTokenUrl); } catch { throw createError(500, 'INVALID_PROVIDER_AUTH_CONFIG', 'OAuth token URL is invalid'); }
      if (tokenUrl.protocol !== 'https:' || tokenUrl.username || tokenUrl.password || tokenUrl.search || tokenUrl.hash) throw createError(500, 'INVALID_PROVIDER_AUTH_CONFIG', 'OAuth token endpoint must be HTTPS and contain no credentials or query data');
      const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: this.clientId, client_secret: this.clientSecret });
      if (config.oauthAudience) body.set('audience', config.oauthAudience);
      validateExternalProviderBaseUrl(tokenUrl.toString());
      const response = await this.request(tokenUrl.toString(), { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
      const accessToken = response.body.access_token;
      if (response.status < 200 || response.status >= 300 || typeof accessToken !== 'string' || !accessToken) throw createError(502, 'PROVIDER_OAUTH_FAILED', 'Provider OAuth request did not return an access token');
      this.token = { value: accessToken, expiresAt: Date.now() + Math.max(60, Math.min(Number(response.body.expires_in ?? 3600), 86400)) * 1000 };
      return { Authorization: `Bearer ${accessToken}` };
    }
    if (!this.apiKey) throw createError(503, 'PROVIDER_CREDENTIALS_MISSING', 'Provider API key is not configured');
    return { Authorization: `Bearer ${this.apiKey}` };
  }

  private async request(url: string, init: RequestInit = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    timeout.unref?.();
    try {
      const response = await fetch(validateExternalProviderBaseUrl(url), { ...init, redirect: 'error', signal: controller.signal });
      const text = await response.text();
      let body: Record<string, unknown> = {};
      if (text) { try { body = JSON.parse(text) as Record<string, unknown>; } catch { body = { raw: text.slice(0, 300) }; } }
      return { status: response.status, body };
    } catch (error) {
      throw createError(502, 'PROVIDER_NETWORK_ERROR', error instanceof Error && error.name === 'AbortError' ? 'Provider request timed out' : 'Provider network request failed');
    } finally { clearTimeout(timeout); }
  }

  private async get(path: string) {
    const headers = await this.authHeaders();
    const response = await this.request(path, { method: 'GET', headers: { Accept: 'application/json', ...headers } });
    if (response.status < 200 || response.status >= 300) throw createError(502, 'PROVIDER_API_ERROR', `Provider API returned HTTP ${response.status}`);
    return response.body;
  }

  async testConnection() {
    try { await this.get(this.safePath('health', '/health')); return { ok: true, detail: 'Provider health endpoint responded successfully' }; }
    catch (error) { return { ok: false, detail: error instanceof Error ? error.message : 'Provider health check failed' }; }
  }

  async fetchCatalog(): Promise<ProviderCatalog> {
    const [brandsBody, productsBody] = await Promise.all([
      this.get(this.safePath('brands', '/brands')),
      this.get(this.safePath('products', '/products')),
    ]);
    const maps = this.transport().responseFields;
    const brandsRaw = readExternalPath(brandsBody, maps?.brandsPath) ?? brandsBody.brands ?? brandsBody.data;
    const productsRaw = readExternalPath(productsBody, maps?.productsPath) ?? productsBody.products ?? productsBody.data;
    if (!Array.isArray(brandsRaw) || !Array.isArray(productsRaw)) throw createError(502, 'PROVIDER_CATALOG_INVALID', 'Provider catalog did not include brands and products arrays');
    const brands = (brandsRaw as Record<string, unknown>[]).map((row) => {
      const id = externalMappedValue(row, maps?.brand, 'externalId', ['externalId', 'id', 'code']);
      const name = externalMappedValue(row, maps?.brand, 'name', ['name', 'label']);
      if (!id || !name) throw createError(502, 'PROVIDER_CATALOG_INVALID', 'Provider brand is missing its stable ID or display name');
      const logo = externalMappedValue(row, maps?.brand, 'logoUrl', ['logoUrl', 'image']);
      const category = externalMappedValue(row, maps?.brand, 'category', ['category']);
      return { externalId: String(id), name: String(name), logoUrl: logo ? String(logo) : null, category: category ? String(category) : null };
    });
    const products = (productsRaw as Record<string, unknown>[]).map((row) => {
      const f = (key: string, ...fallback: string[]) => externalMappedValue(row, maps?.product, key, fallback);
      const externalId = f('externalId', 'externalId', 'productId', 'id');
      const brandExternalId = f('brandExternalId', 'brandExternalId', 'brand.id', 'brandId');
      const name = f('name', 'name', 'title');
      const currency = f('currency', 'currency', 'currencyCode');
      const min = f('minDenomination', 'minDenomination', 'minAmount');
      const max = f('maxDenomination', 'maxDenomination', 'maxAmount');
      if (!externalId || !brandExternalId || !name || !currency || min == null || max == null) throw createError(502, 'PROVIDER_CATALOG_INVALID', 'Provider product is missing its exact ID, brand, name, currency or denomination limits');
      const country = f('country', 'country', 'countryCode');
      const fixed = f('fixedDenominations', 'fixedDenominations', 'denominations');
      const providerPrice = f('providerPrice', 'providerPrice', 'price', 'minAmount');
      const discount = f('discountPct', 'discountPct', 'discountPercentage');
      const status = f('status', 'status', 'availability');
      const methods = f('deliveryMethods', 'deliveryMethods');
      const minAmount = Number(min);
      const maxAmount = Number(max);
      const providerCost = Number(providerPrice ?? min);
      const discountPct = Number(discount ?? 0);
      const currencyCode = String(currency).toUpperCase();
      const fixedValues = Array.isArray(fixed) ? fixed.map(Number) : undefined;
      const variableValue = f('variableDenominations', 'variableDenominations', 'variableAmounts');
      const variableDenominations = variableValue === true || variableValue === 1 || variableValue === 'true';
      if (!Number.isFinite(minAmount) || !Number.isFinite(maxAmount) || minAmount <= 0 || maxAmount < minAmount || !/^[A-Z]{3}$/.test(currencyCode) || !Number.isFinite(providerCost) || providerCost < 0 || !Number.isFinite(discountPct) || discountPct < 0 || discountPct > 100 || fixedValues?.some((amount) => !Number.isFinite(amount) || amount <= 0)) {
        throw createError(502, 'PROVIDER_CATALOG_INVALID', 'Provider product contains invalid currency, pricing, denomination limits, or fixed amounts');
      }
      return {
        externalId: String(externalId), brandExternalId: String(brandExternalId), name: String(name),
        country: country ? String(country).toUpperCase() : null, currency: currencyCode,
        minDenomination: minAmount, maxDenomination: maxAmount,
        fixedDenominations: fixedValues,
        variableDenominations,
        description: f('description', 'description') ? String(f('description', 'description')) : null,
        imageUrl: f('imageUrl', 'imageUrl', 'image') ? String(f('imageUrl', 'imageUrl', 'image')) : null,
        terms: f('terms', 'terms', 'termsAndConditions') ? String(f('terms', 'terms', 'termsAndConditions')) : null,
        redemptionInstructions: f('redemptionInstructions', 'redemptionInstructions') ? String(f('redemptionInstructions', 'redemptionInstructions')) : null,
        providerPrice: providerCost, discountPct,
        availability: String(status ?? 'AVAILABLE'), status: String(status ?? 'ACTIVE'),
        deliveryMethods: Array.isArray(methods) ? methods.map(String) : ['EMAIL'],
      };
    });
    return { brands, products };
  }

  async createOrder(input: { providerProductId: string; denomination: number; currency: string; recipient?: string; idempotencyKey: string }): Promise<ProviderOrderResult> {
    const fieldNames = this.transport().requestFields ?? {};
    const source: Record<string, unknown> = { providerProductId: input.providerProductId, denomination: input.denomination, currency: input.currency, recipient: input.recipient, idempotencyKey: input.idempotencyKey };
    const requestBody: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(source)) {
      if (value === undefined) continue;
      const field = fieldNames[key] ?? key;
      if (!/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(field)) throw createError(500, 'INVALID_PROVIDER_MAPPING', 'Order request field name is invalid');
      requestBody[field] = value;
    }
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json', ...(await this.authHeaders()), 'Idempotency-Key': input.idempotencyKey };
    const response = await this.request(this.safePath('orders', '/orders'), { method: 'POST', headers, body: JSON.stringify(requestBody) });
    if (response.status < 200 || response.status >= 300) throw createError(502, 'PROVIDER_ORDER_FAILED', `Provider order returned HTTP ${response.status}`);
    const mapping = this.transport().responseFields?.order;
    const orderId = externalMappedValue(response.body, mapping, 'providerOrderId', ['providerOrderId', 'transactionId', 'id']);
    const status = externalMappedValue(response.body, mapping, 'status', ['status']);
    if (!orderId) throw createError(502, 'PROVIDER_ORDER_INVALID', 'Provider order response omitted its transaction ID');
    const code = externalMappedValue(response.body, mapping, 'code', ['code', 'cardNumber']);
    const pin = externalMappedValue(response.body, mapping, 'pin', ['pin']);
    const delivery = externalMappedValue(response.body, mapping, 'providerDeliveryId', ['providerDeliveryId', 'deliveryId']);
    return { providerOrderId: String(orderId), status: String(status ?? 'PENDING').toUpperCase(), code: code ? String(code) : undefined, pin: pin ? String(pin) : undefined, providerDeliveryId: delivery ? String(delivery) : undefined };
  }

  async getOrder(providerOrderId: string): Promise<ProviderOrderResult> {
    const response = await this.get(this.safePath('orderStatus', '/orders/:providerOrderId', { providerOrderId }));
    const mapping = this.transport().responseFields?.order;
    const status = externalMappedValue(response, mapping, 'status', ['status']);
    const id = externalMappedValue(response, mapping, 'providerOrderId', ['providerOrderId', 'transactionId', 'id']);
    const code = externalMappedValue(response, mapping, 'code', ['code', 'cardNumber']);
    const pin = externalMappedValue(response, mapping, 'pin', ['pin']);
    const delivery = externalMappedValue(response, mapping, 'providerDeliveryId', ['providerDeliveryId', 'deliveryId']);
    return { providerOrderId: String(id ?? providerOrderId), status: String(status ?? 'PENDING').toUpperCase(), code: code ? String(code) : undefined, pin: pin ? String(pin) : undefined, providerDeliveryId: delivery ? String(delivery) : undefined };
  }

  async verifyWebhook(rawBody: string, headers: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    if (!this.webhookSecret) throw createError(503, 'WEBHOOK_SECRET_MISSING', 'Provider webhook secret is not configured');
    const config = this.transport().webhook ?? {};
    const findHeader = (key: string) => Object.entries(headers).find(([name]) => name.toLowerCase() === key.toLowerCase())?.[1];
    const signature = findHeader(config.signatureHeader ?? 'x-provider-signature') ?? findHeader('x-egc-signature');
    const timestamp = findHeader(config.timestampHeader ?? 'x-provider-timestamp');
    if (!signature) throw createError(401, 'WEBHOOK_SIGNATURE_INVALID', 'Provider webhook signature header is missing');
    if (timestamp) {
      const time = Number(timestamp);
      const milliseconds = time > 1_000_000_000_000 ? time : time * 1000;
      if (!Number.isFinite(milliseconds) || Math.abs(Date.now() - milliseconds) > 5 * 60 * 1000) throw createError(401, 'WEBHOOK_TIMESTAMP_INVALID', 'Provider webhook timestamp is invalid or outside the replay window');
    }
    const message = config.signedMessage === 'RAW_BODY' || !timestamp ? rawBody : `${timestamp}.${rawBody}`;
    const encoding = config.signatureEncoding ?? 'HEX';
    const digest = createHmac('sha256', this.webhookSecret).update(message).digest(encoding === 'BASE64' ? 'base64' : 'hex');
    const received = signature.trim().replace(/^sha256=/i, '');
    const expectedBytes = Buffer.from(digest, encoding === 'BASE64' ? 'base64' : 'hex');
    const receivedBytes = Buffer.from(received, encoding === 'BASE64' ? 'base64' : 'hex');
    if (!expectedBytes.length || expectedBytes.length !== receivedBytes.length || !timingSafeEqual(expectedBytes, receivedBytes)) throw createError(401, 'WEBHOOK_SIGNATURE_INVALID', 'Provider webhook signature mismatch');
    let parsed: Record<string, unknown>;
    try { parsed = JSON.parse(rawBody) as Record<string, unknown>; }
    catch { throw createError(400, 'INVALID_WEBHOOK', 'Provider webhook body is not valid JSON'); }
    const mapping = this.transport().responseFields?.webhook;
    const eventId = externalMappedValue(parsed, mapping, 'eventId', ['eventId', 'id']);
    const eventType = externalMappedValue(parsed, mapping, 'eventType', ['eventType', 'type']);
    const dataPath = mapping?.dataPath;
    const dataValue = dataPath ? readExternalPath(parsed, dataPath) : parsed.data;
    const data = dataValue && typeof dataValue === 'object' && !Array.isArray(dataValue) ? dataValue as Record<string, unknown> : parsed;
    const field = (name: string, ...fallback: string[]) => externalMappedValue(data, mapping, name, fallback);
    const providerOrderId = field('providerOrderId', 'providerOrderId', 'orderId', 'transactionId');
    const wmpcOrderRef = field('wmpcOrderRef', 'wmpcOrderRef', 'customIdentifier', 'orderRef');
    if (!eventId || !eventType || (!providerOrderId && !wmpcOrderRef)) throw createError(400, 'INVALID_WEBHOOK', 'Provider webhook requires event ID, event type, and a supported order reference');
    const normalizedPayload: Record<string, unknown> = { ...data };
    for (const name of ['code', 'pin', 'providerDeliveryId', 'reason']) {
      const value = field(name, name);
      if (value !== undefined && value !== null) normalizedPayload[name] = value;
    }
    return { eventId: String(eventId), eventType: String(eventType), ...(providerOrderId ? { providerOrderId: String(providerOrderId) } : {}), ...(wmpcOrderRef ? { wmpcOrderRef: String(wmpcOrderRef) } : {}), payload: normalizedPayload };
  }
}

// ------------------------------------------------------------------
// Factory — resolve the adapter for a provider code.
// Credential-free: sandbox. Credentialed: reloadly (only when keys set).
// ------------------------------------------------------------------
export async function resolveProviderAdapter(providerCode: string, providerConfig?: unknown, baseUrl?: string | null): Promise<ExternalGiftCardProviderAdapter> {
  const code = providerCode.toLowerCase();
  if (code === 'sandbox') return new SandboxProviderAdapter();
  if (code === 'reloadly') {
    const clientId = await getEgcSecret(code, 'client_id');
    const clientSecret = await getEgcSecret(code, 'client_secret');
    if (!clientId || !clientSecret) {
      throw createError(400, 'PROVIDER_NOT_CONFIGURED', `Provider "${code}" has no stored credentials — configure them in Admin → External Gift Cards`);
    }
    return new ReloadlyProviderAdapter(clientId, clientSecret);
  }
  const config = providerConfig && typeof providerConfig === 'object' && !Array.isArray(providerConfig)
    ? providerConfig as Record<string, unknown> : {};
  const { NAMED_EXTERNAL_GIFT_CARD_PROVIDER_ADAPTERS } = await import('./externalGiftCardProviders.js');
  const namedFactory = NAMED_EXTERNAL_GIFT_CARD_PROVIDER_ADAPTERS[code];
  if (namedFactory && config.adapter !== 'REST_GIFT_CARD_V1') {
    throw createError(409, 'PROVIDER_ADAPTER_CONFIG_REQUIRED', `Provider "${code}" has a named adapter module but requires an official-docs-based REST transport configuration before use`);
  }
  if (config.adapter === 'REST_GIFT_CARD_V1') {
    if (!baseUrl) throw createError(400, 'PROVIDER_NOT_CONFIGURED', `Provider "${code}" has no configured REST API base URL`);
    const transport = config.transport && typeof config.transport === 'object' && !Array.isArray(config.transport)
      ? config.transport as ExternalRestProviderConfig['transport'] : {};
    const [clientId, clientSecret, apiKey, webhookSecret] = await Promise.all([
      getEgcSecret(code, 'client_id'), getEgcSecret(code, 'client_secret'), getEgcSecret(code, 'api_key'), getEgcSecret(code, 'webhook_secret'),
    ]);
    if ((transport?.authMode === 'OAUTH2_CLIENT_CREDENTIALS' || transport?.authMode === 'BASIC') && (!clientId || !clientSecret)) {
      throw createError(400, 'PROVIDER_NOT_CONFIGURED', `Provider "${code}" requires encrypted client ID and secret credentials`);
    }
    if ((!transport?.authMode || transport.authMode === 'BEARER' || transport.authMode === 'API_KEY_HEADER') && !apiKey) {
      throw createError(400, 'PROVIDER_NOT_CONFIGURED', `Provider "${code}" requires an encrypted API key`);
    }
    const restConfig: ExternalRestProviderConfig = { adapter: 'REST_GIFT_CARD_V1', transport };
    const credentials = { clientId, clientSecret, apiKey, webhookSecret };
    if (namedFactory) return namedFactory(baseUrl, credentials, restConfig);
    return new ConfigurableRestGiftCardProviderAdapter(code, baseUrl, clientId, clientSecret, apiKey, webhookSecret, restConfig);
  }
  throw createError(404, 'UNKNOWN_PROVIDER', `No adapter registered for provider "${providerCode}"`);
}
