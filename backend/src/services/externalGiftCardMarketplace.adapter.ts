import { createError } from '../middleware/errorHandler.js';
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
// Factory — resolve the adapter for a provider code.
// Credential-free: sandbox. Credentialed: reloadly (only when keys set).
// ------------------------------------------------------------------
export async function resolveProviderAdapter(providerCode: string): Promise<ExternalGiftCardProviderAdapter> {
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
  throw createError(404, 'UNKNOWN_PROVIDER', `No adapter registered for provider "${providerCode}"`);
}
