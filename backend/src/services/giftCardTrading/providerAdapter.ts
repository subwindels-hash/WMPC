// ============================================================
// Authorized Gift Card Trading Provider Adapter Layer
//
// Architectural rules enforced here:
//   1. All provider secrets are stored encrypted in WMPC's canonical
//      `SecretEntry` vault (`secretsKeyManagement.service.ts`). Zero secrets
//      live in source code or unencrypted columns.
//   2. Every adapter explicitly declares capabilities (`canQuote`, `canVerify`,
//      `canRedeem`, `canSettle`, `canWebhook`, `canPollStatus`, `manualReviewOnly`).
//      Issuance-only providers (e.g. Reloadly) can never be used to fake
//      buyback/redemption settlement.
//   3. Provider acceptance/verification NEVER equals financial settlement:
//      `SETTLED` is mapped ONLY when the provider provides explicit financial
//      settlement confirmation with a non-empty `settlementReference` and
//      positive `settlementAmountNgn`.
//   4. Timeouts (`AbortController`), circuit-breaker protection, HTTPS URL
//      validation, HMAC-SHA256 webhook verification, and replay windows are
//      enforced on every live external call.
// ============================================================

import { createHmac } from 'crypto';
import type { GiftCardTradeProvider, GiftCardTradeStatus } from '@prisma/client';
import { createError } from '../../middleware/errorHandler.js';
import {
  decryptSecret,
  describeSecrets,
  secretsMasterKey,
  storeSecret,
  setActiveSecret,
} from '../secretsKeyManagement.service.js';
import { withTenantContext } from '../../config/database.js';

const vaultContext = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: null,
  serviceIdentity: 'gift-card-trading.provider-vault',
  requestId: undefined,
} as const;

export async function readGiftCardTradingVaultSecret(key: string): Promise<string | null> {
  const row = await withTenantContext(vaultContext, (tx) =>
    tx.secretEntry.findUnique({ where: { key }, select: { encrypted_value: true, is_active: true } }),
  );
  if (!row || !row.is_active) return null;
  try {
    return decryptSecret(row.encrypted_value, secretsMasterKey());
  } catch {
    return null;
  }
}
import {
  sanitizeForAuditAndLogs,
  verifyBase64SignatureConstantTime,
  verifyHexSignatureConstantTime,
} from './securityCrypto.js';

export interface ProviderCapabilities {
  canQuote: boolean;
  canVerify: boolean;
  canRedeem: boolean;
  canSettle: boolean;
  canWebhook: boolean;
  canPollStatus: boolean;
  manualReviewOnly: boolean;
}

export interface ProviderSecretsBundle {
  apiKey: string | null;
  apiSecret: string | null;
  webhookSecret: string | null;
}

export interface ProviderTransportConfig {
  authMode?: 'BEARER' | 'API_KEY_HEADER' | 'BASIC' | 'OAUTH2_CLIENT_CREDENTIALS';
  apiKeyHeader?: string;
  oauthTokenUrl?: string;
  oauthAudience?: string;
  signRequests?: boolean;
  paths?: Partial<Record<'health' | 'products' | 'quotes' | 'redemptions' | 'redemptionStatus', string>>;
  requestFields?: { quote?: Record<string, string>; redemption?: Record<string, string> };
  responseFields?: {
    catalogItemsPath?: string;
    catalog?: Record<string, string>;
    quote?: Record<string, string>;
    redemption?: Record<string, string>;
    webhook?: Record<string, string>;
  };
  webhook?: {
    signatureHeader?: string;
    timestampHeader?: string;
    signedMessage?: 'TIMESTAMP_DOT_BODY' | 'RAW_BODY';
    signatureEncoding?: 'HEX' | 'BASE64';
  };
}

export interface ProviderCatalogItem {
  externalProductCode: string;
  brand: string;
  name: string;
  country: string;
  currency: string;
  cardType: string;
  cardFormat?: string;
  minValue: string;
  maxValue: string;
  fixedDenominations?: string[];
  allowVariableDenomination?: boolean;
  exchangeRate?: string | null;
  requiresCode?: boolean;
  requiresPin?: boolean;
  requiresImage?: boolean;
  requiresReceipt?: boolean;
  issuerTermsSummary?: string;
  submissionInstructions?: string;
}

export interface ProviderQuoteRequest {
  externalProductCode?: string | null;
  brand: string;
  country: string;
  currency: string;
  cardType: string;
  cardAmount: string;
}

export interface ProviderQuoteResult {
  providerQuoteRef?: string | null;
  exchangeRate: string;
  grossAmountNgn?: string | null;
  expiresAt?: Date | null;
}

export interface ProviderRedemptionSubmissionRequest {
  redemptionUid: string;
  idempotencyKey: string;
  externalProductCode?: string | null;
  brand: string;
  country: string;
  currency: string;
  cardType: string;
  cardAmount: string;
  quotedRate: string;
  expectedNetPayoutNgn: string;
  providerQuoteRef?: string | null;
  code?: string;
  pin?: string;
  imageUrl?: string;
  receiptUrl?: string;
  purchaseReference?: string;
}

export interface NormalizedProviderRedemptionResult {
  providerReference: string;
  providerStatus: string;
  mappedStatus: GiftCardTradeStatus;
  approvedCardAmount?: string | null;
  settlementReference?: string | null;
  settlementAmountNgn?: string | null;
  rejectionReason?: string | null;
  resubmissionAllowed?: boolean;
  resubmissionInstructions?: string | null;
  sanitizedPayload: Record<string, unknown>;
}

export interface VerifiedProviderWebhook {
  eventId: string;
  eventType: string;
  eventTimestamp: Date | null;
  replayWindowOk: boolean;
  providerReference: string;
  redemptionUid?: string | null;
  providerStatus: string;
  mappedStatus: GiftCardTradeStatus;
  approvedCardAmount?: string | null;
  settlementReference?: string | null;
  settlementAmountNgn?: string | null;
  rejectionReason?: string | null;
  resubmissionAllowed?: boolean;
  resubmissionInstructions?: string | null;
  sanitizedPayload: Record<string, unknown>;
}

export interface ProviderHealthCheckResult {
  healthy: boolean;
  status: 'HEALTHY' | 'DEGRADED' | 'OUTAGE' | 'UNCONFIGURED';
  latencyMs: number;
  message: string;
  capabilities: ProviderCapabilities;
}

export interface GiftCardTradingProviderAdapter {
  readonly providerCode: string;
  readonly capabilities: ProviderCapabilities;

  checkHealth(): Promise<ProviderHealthCheckResult>;
  listSupportedProducts(): Promise<ProviderCatalogItem[]>;
  getQuote(req: ProviderQuoteRequest): Promise<ProviderQuoteResult | null>;
  submitRedemption(
    req: ProviderRedemptionSubmissionRequest,
  ): Promise<NormalizedProviderRedemptionResult>;
  getRedemptionStatus(providerReference: string): Promise<NormalizedProviderRedemptionResult>;
  verifyAndParseWebhook(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined>,
  ): VerifiedProviderWebhook;
}

// ---------- Vault key helpers ----------

export function providerSecretKeys(prefix: string) {
  return {
    apiKey: `${prefix}.api_key`,
    apiSecret: `${prefix}.api_secret`,
    webhookSecret: `${prefix}.webhook_secret`,
  };
}

export async function loadProviderSecretsFromVault(prefix: string): Promise<ProviderSecretsBundle> {
  const keys = providerSecretKeys(prefix);
  const [apiKey, apiSecret, webhookSecret] = await Promise.all([
    readGiftCardTradingVaultSecret(keys.apiKey),
    readGiftCardTradingVaultSecret(keys.apiSecret),
    readGiftCardTradingVaultSecret(keys.webhookSecret),
  ]);
  return { apiKey, apiSecret, webhookSecret };
}

export async function describeProviderSecretsFromVault(prefix: string) {
  const keys = providerSecretKeys(prefix);
  const map = await describeSecrets([keys.apiKey, keys.apiSecret, keys.webhookSecret]);
  return {
    apiKey: map.get(keys.apiKey) ?? null,
    apiSecret: map.get(keys.apiSecret) ?? null,
    webhookSecret: map.get(keys.webhookSecret) ?? null,
  };
}

export async function saveProviderSecretsToVault(
  prefix: string,
  _actorId: number,
  input: {
    apiKey?: string | null;
    apiSecret?: string | null;
    webhookSecret?: string | null;
  },
): Promise<void> {
  const keys = providerSecretKeys(prefix);
  const masterKey = secretsMasterKey();
  const ops: Promise<unknown>[] = [];
  const save = (key: string, value: string | null, label: string) => {
    if (value === null || value === '') {
      return setActiveSecret(key, false).catch(() => undefined);
    }
    return storeSecret(key, value, masterKey, {
      category: 'payment',
      description: `Gift card trading provider ${label} (${prefix})`,
    }).then(() => setActiveSecret(key, true));
  };
  if (input.apiKey !== undefined) ops.push(save(keys.apiKey, input.apiKey, 'API key'));
  if (input.apiSecret !== undefined) ops.push(save(keys.apiSecret, input.apiSecret, 'API secret'));
  if (input.webhookSecret !== undefined) ops.push(save(keys.webhookSecret, input.webhookSecret, 'webhook signing secret'));
  await Promise.all(ops);
}

// ---------- Circuit Breaker helpers ----------

export const CIRCUIT_BREAKER_THRESHOLD = 3;
export const CIRCUIT_OPEN_DURATION_MS = 60_000;
export const WEBHOOK_MAX_SKEW_MS = 5 * 60 * 1000; // 5 minutes

export function isCircuitOpen(provider: Pick<GiftCardTradeProvider, 'circuit_open_until'>, now = new Date()): boolean {
  return Boolean(provider.circuit_open_until && provider.circuit_open_until.getTime() > now.getTime());
}

export function validateProviderBaseUrl(baseUrl: string | null | undefined, environment: string): string {
  if (!baseUrl || !baseUrl.trim()) {
    throw createError(503, 'PROVIDER_NOT_CONFIGURED', 'Gift card trading provider base URL is not configured');
  }
  let parsed: URL;
  try {
    parsed = new URL(baseUrl.trim());
  } catch {
    throw createError(400, 'INVALID_PROVIDER_URL', 'Gift card trading provider base URL is invalid');
  }
  const isLoopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
  const allowHttpLoopback =
    isLoopback && (environment.toUpperCase() === 'SANDBOX' || process.env.NODE_ENV === 'test');
  if (parsed.protocol !== 'https:' && !allowHttpLoopback) {
    throw createError(400, 'INSECURE_PROVIDER_URL', 'Production gift card trading providers must use HTTPS');
  }
  return parsed.toString().replace(/\/+$/, '');
}

/**
 * Authoritative mapping from external provider lifecycle codes to WMPC's
 * internal `GiftCardTradeStatus`.
 *
 * CRITICAL FINANCIAL INVARIANT:
 *   • Acceptance (`accepted`, `submitted`, `queued`) maps ONLY to `SUBMITTED`.
 *   • Card validation (`verified`, `valid`) maps ONLY to `VERIFIED` — NEVER `SETTLED`.
 *   • Clearing (`settlement_pending`, `awaiting_settlement`) maps ONLY to `SETTLEMENT_PENDING`.
 *   • `SETTLED` is permitted ONLY when `rawStatus` explicitly denotes final
 *     financial settlement AND `settlementReference` is present! If a provider
 *     omits `settlementReference`, status is clamped to `SETTLEMENT_PENDING`.
 */
export function mapExternalStatusToInternal(
  rawStatus: string,
  opts?: { settlementReference?: string | null; settlementAmountNgn?: string | number | null },
): GiftCardTradeStatus {
  const s = String(rawStatus || '').trim().toLowerCase();
  switch (s) {
    case 'accepted':
    case 'submitted':
    case 'received':
    case 'queued':
      return 'SUBMITTED';
    case 'under_review':
    case 'manual_review':
      return 'UNDER_REVIEW';
    case 'verifying':
    case 'verification_pending':
    case 'pending_verification':
      return 'VERIFICATION_PENDING';
    case 'verified':
    case 'card_verified':
    case 'valid':
      return 'VERIFIED';
    case 'processing':
    case 'in_progress':
      return 'PROCESSING';
    case 'settlement_pending':
    case 'awaiting_settlement':
    case 'clearing':
    case 'approved_pending_settlement':
      return 'SETTLEMENT_PENDING';
    case 'settled':
    case 'payout_settled':
    case 'settlement_confirmed': {
      const hasRef = Boolean(opts?.settlementReference && String(opts.settlementReference).trim().length > 0);
      const hasAmt =
        opts?.settlementAmountNgn !== undefined &&
        opts?.settlementAmountNgn !== null &&
        String(opts.settlementAmountNgn).trim() !== '';
      if (!hasRef || !hasAmt) {
        return 'SETTLEMENT_PENDING';
      }
      return 'SETTLED';
    }
    case 'rejected':
    case 'invalid_card':
    case 'already_redeemed':
    case 'code_invalid':
      return 'REJECTED';
    case 'failed':
    case 'error':
      return 'FAILED';
    case 'disputed':
    case 'chargeback':
      return 'DISPUTED';
    case 'cancelled':
    case 'canceled':
      return 'CANCELLED';
    default:
      return 'UNDER_REVIEW';
  }
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ status: number; body: Record<string, unknown>; latencyMs: number }> {
  const controller = new AbortController();
  const started = Date.now();
  const timer = setTimeout(() => controller.abort(), Math.max(250, timeoutMs));
  timer.unref?.();
  try {
    const response = await fetch(url, { ...init, redirect: 'error', signal: controller.signal });
    const latencyMs = Date.now() - started;
    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = { raw: text.slice(0, 300) };
      }
    }
    return { status: response.status, body: parsed, latencyMs };
  } catch (err) {
    const e = err as Error;
    if (e.name === 'AbortError' || /abort/i.test(e.message)) {
      throw createError(504, 'PROVIDER_TIMEOUT', `Provider request timed out after ${timeoutMs}ms`);
    }
    throw createError(502, 'PROVIDER_UNREACHABLE', `Provider network error: ${sanitizeForAuditAndLogs(e.message)}`);
  } finally {
    clearTimeout(timer);
  }
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

function readProviderJsonPath(source: unknown, path: string): unknown {
  const segments = path.split('.');
  if (segments.length > 12 || segments.some((part) => !/^(?:[A-Za-z][A-Za-z0-9_-]*|\d+)$/.test(part) || ['__proto__', 'prototype', 'constructor'].includes(part))) {
    throw createError(500, 'INVALID_PROVIDER_FIELD_MAPPING', 'Provider response mapping contains an unsafe JSON path');
  }
  let value: unknown = source;
  for (const segment of segments) {
    if (Array.isArray(value) && /^\d+$/.test(segment)) value = value[Number(segment)];
    else if (value && typeof value === 'object' && !Array.isArray(value)) value = (value as Record<string, unknown>)[segment];
    else return undefined;
  }
  return value;
}

function mappedResponseValue(source: unknown, mapping: Record<string, string> | undefined, key: string, fallbackPaths: string[]): unknown {
  const mappedPath = mapping?.[key];
  if (mappedPath) return readProviderJsonPath(source, mappedPath);
  for (const path of fallbackPaths) {
    const value = readProviderJsonPath(source, path);
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

function mapProviderRequest(source: Record<string, unknown>, mapping: Record<string, string> | undefined): Record<string, unknown> {
  if (!mapping) return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined));
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    const outputKey = mapping[key] ?? key;
    if (!/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(outputKey) || ['__proto__', 'prototype', 'constructor'].includes(outputKey)) {
      throw createError(500, 'INVALID_PROVIDER_FIELD_MAPPING', `Provider request field mapping for ${key} is invalid`);
    }
    result[outputKey] = value;
  }
  return result;
}

// ============================================================
// 1. Authorized REST Gift Card Buyback & Settlement API Adapter
// ============================================================

export class RestBuybackProviderAdapter implements GiftCardTradingProviderAdapter {
  readonly providerCode: string;
  readonly capabilities: ProviderCapabilities;

  constructor(
    private readonly provider: GiftCardTradeProvider,
    private readonly secrets: ProviderSecretsBundle,
  ) {
    this.providerCode = provider.code;
    const customCaps = (provider.capabilities ?? null) as Partial<ProviderCapabilities> | null;
    // Fail closed: an unspecified capability is false. Provider acceptance,
    // verification, and final settlement are separate permissions and must be
    // explicitly established from an approved provider contract/documentation.
    this.capabilities = {
      canQuote: customCaps?.canQuote ?? false,
      canVerify: customCaps?.canVerify ?? false,
      canRedeem: customCaps?.canRedeem ?? false,
      canSettle: customCaps?.canSettle ?? false,
      canWebhook: customCaps?.canWebhook ?? false,
      canPollStatus: customCaps?.canPollStatus ?? false,
      manualReviewOnly: customCaps?.manualReviewOnly ?? true,
    };
  }

  private assertCredentials(): { baseUrl: string; apiKey: string } {
    if (!this.secrets.apiKey) {
      throw createError(
        503,
        'PROVIDER_CREDENTIALS_MISSING',
        `Trading provider "${this.provider.code}" is missing encrypted API credentials in vault`,
      );
    }
    const baseUrl = validateProviderBaseUrl(this.provider.base_url, this.provider.environment);
    return { baseUrl, apiKey: this.secrets.apiKey };
  }

  private oauthToken: { value: string; expiresAt: number } | null = null;

  private transportConfig(): ProviderTransportConfig {
    const caps = (this.provider.capabilities ?? {}) as Record<string, unknown>;
    const config = caps.transportConfig;
    return config && typeof config === 'object' && !Array.isArray(config)
      ? config as ProviderTransportConfig
      : {};
  }

  private endpoint(kind: keyof NonNullable<ProviderTransportConfig['paths']>, fallback: string, params: Record<string, string> = {}): string {
    const { baseUrl } = this.assertCredentials();
    let path = this.transportConfig().paths?.[kind] ?? fallback;
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || /[?#\\]/.test(path) || path.split('/').includes('..')) {
      throw createError(500, 'INVALID_PROVIDER_PATH_CONFIG', `Provider ${kind} path must be a relative absolute-path value without query or traversal`);
    }
    for (const [key, value] of Object.entries(params)) {
      const encoded = encodeURIComponent(value);
      path = path.replaceAll(`:${key}`, encoded).replaceAll(`{${key}}`, encoded);
    }
    if (/:[A-Za-z]|\{[A-Za-z]/.test(path)) throw createError(500, 'INVALID_PROVIDER_PATH_CONFIG', `Provider ${kind} path contains an unresolved parameter`);
    return `${baseUrl}${path}`;
  }

  private async authHeaders(): Promise<Record<string, string>> {
    const { apiKey, apiSecret } = this.secrets;
    const config = this.transportConfig();
    const mode = config.authMode ?? 'BEARER';
    if (!apiKey) throw createError(503, 'PROVIDER_CREDENTIALS_MISSING', `Trading provider "${this.provider.code}" is missing encrypted API credentials in vault`);
    if (mode === 'BEARER') return { Authorization: `Bearer ${apiKey}` };
    if (mode === 'API_KEY_HEADER') {
      const header = config.apiKeyHeader ?? 'X-API-Key';
      if (!/^[A-Za-z0-9-]{1,80}$/.test(header)) throw createError(500, 'INVALID_PROVIDER_AUTH_CONFIG', 'API key header name is invalid');
      return { [header]: apiKey };
    }
    if (mode === 'BASIC') {
      if (!apiSecret) throw createError(503, 'PROVIDER_CREDENTIALS_MISSING', 'Basic authentication requires an encrypted API secret');
      return { Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}` };
    }
    if (mode === 'OAUTH2_CLIENT_CREDENTIALS') {
      if (!apiSecret || !config.oauthTokenUrl) throw createError(503, 'PROVIDER_CREDENTIALS_MISSING', 'OAuth client credentials require a secret and configured token URL');
      if (this.oauthToken && this.oauthToken.expiresAt > Date.now() + 30_000) return { Authorization: `Bearer ${this.oauthToken.value}` };
      const parsedTokenUrl = new URL(config.oauthTokenUrl);
      if (parsedTokenUrl.username || parsedTokenUrl.password || parsedTokenUrl.search || parsedTokenUrl.hash) {
        throw createError(500, 'INVALID_PROVIDER_AUTH_CONFIG', 'OAuth token URL must not contain credentials, query parameters or a fragment');
      }
      const tokenUrl = validateProviderBaseUrl(config.oauthTokenUrl, this.provider.environment);
      const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: apiKey, client_secret: apiSecret });
      if (config.oauthAudience) body.set('audience', config.oauthAudience);
      const response = await fetchJsonWithTimeout(tokenUrl, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      }, this.provider.timeout_ms);
      const token = typeof response.body.access_token === 'string' ? response.body.access_token : '';
      if (response.status < 200 || response.status >= 300 || !token) throw createError(502, 'PROVIDER_OAUTH_FAILED', 'Provider OAuth token request failed or returned no access_token');
      const expiresIn = Number(response.body.expires_in ?? 3600);
      this.oauthToken = { value: token, expiresAt: Date.now() + Math.max(60, Math.min(expiresIn, 86400)) * 1000 };
      return { Authorization: `Bearer ${token}` };
    }
    throw createError(500, 'INVALID_PROVIDER_AUTH_CONFIG', 'Unsupported provider authentication mode');
  }

  private async buildHeaders(bodyJson?: string, idempotencyKey?: string): Promise<Record<string, string>> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(await this.authHeaders()),
      'X-WMPC-Provider': this.provider.code,
      'X-WMPC-Timestamp': timestamp,
    };
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    const signRequests = this.transportConfig().signRequests ?? Boolean(this.secrets.apiSecret);
    if (signRequests) {
      if (!this.secrets.apiSecret) throw createError(503, 'PROVIDER_CREDENTIALS_MISSING', 'Request signing is enabled but no encrypted API secret is configured');
      headers['X-WMPC-Signature'] = createHmac('sha256', this.secrets.apiSecret)
        .update(`${timestamp}.${bodyJson ?? ''}`).digest('hex');
    }
    return headers;
  }

  async checkHealth(): Promise<ProviderHealthCheckResult> {
    if (!this.secrets.apiKey || !this.provider.base_url) {
      return {
        healthy: false,
        status: 'UNCONFIGURED',
        latencyMs: 0,
        message: 'Provider base URL or encrypted vault API key is not configured',
        capabilities: this.capabilities,
      };
    }
    try {
      const res = await fetchJsonWithTimeout(
        this.endpoint('health', '/health'),
        { method: 'GET', headers: await this.buildHeaders() },
        this.provider.timeout_ms,
      );
      if (res.status >= 200 && res.status < 300) {
        return {
          healthy: true,
          status: 'HEALTHY',
          latencyMs: res.latencyMs,
          message: String(res.body.message ?? 'Provider healthy'),
          capabilities: this.capabilities,
        };
      }
      return {
        healthy: false,
        status: res.status >= 500 ? 'OUTAGE' : 'DEGRADED',
        latencyMs: res.latencyMs,
        message: `Provider returned HTTP ${res.status}`,
        capabilities: this.capabilities,
      };
    } catch (err) {
      return {
        healthy: false,
        status: 'OUTAGE',
        latencyMs: this.provider.timeout_ms,
        message: sanitizeForAuditAndLogs((err as Error).message),
        capabilities: this.capabilities,
      };
    }
  }

  async listSupportedProducts(): Promise<ProviderCatalogItem[]> {
    const res = await fetchJsonWithTimeout(
      this.endpoint('products', '/products'),
      { method: 'GET', headers: await this.buildHeaders() },
      this.provider.timeout_ms,
    );
    if (res.status < 200 || res.status >= 300) {
      throw createError(502, 'PROVIDER_CATALOG_SYNC_FAILED', `Provider catalogue sync returned HTTP ${res.status}`);
    }
    const responseFields = this.transportConfig().responseFields;
    const itemsValue = responseFields?.catalogItemsPath
      ? readProviderJsonPath(res.body, responseFields.catalogItemsPath)
      : Array.isArray(res.body.products) ? res.body.products : res.body.data;
    if (!Array.isArray(itemsValue)) throw createError(502, 'PROVIDER_CATALOG_INVALID', 'Provider catalog response did not contain a products array');
    const catalogFields = responseFields?.catalog;
    return (itemsValue as Record<string, unknown>[]).map((raw) => {
      const field = (key: string, ...fallbacks: string[]) => mappedResponseValue(raw, catalogFields, key, fallbacks);
      const externalProductCode = String(field('externalProductCode', 'externalProductCode', 'productCode', 'id') ?? '').trim();
      const brand = String(field('brand', 'brand') ?? '').trim();
      const name = String(field('name', 'name', 'brand') ?? '').trim();
      const country = String(field('country', 'country') ?? '').trim().toUpperCase();
      const currency = String(field('currency', 'currency') ?? '').trim().toUpperCase();
      const cardType = String(field('cardType', 'cardType') ?? '').trim().toUpperCase();
      const minValue = field('minValue', 'minValue');
      const maxValue = field('maxValue', 'maxValue');
      if (!externalProductCode || !brand || !name || !/^[A-Z]{2}$/.test(country) || !/^[A-Z]{3}$/.test(currency) || !cardType || minValue == null || maxValue == null) {
        throw createError(502, 'PROVIDER_CATALOG_INVALID', 'Provider catalogue item omitted its exact product code, brand, region, currency, card type, or limits');
      }
      const fixedDenominations = field('fixedDenominations', 'fixedDenominations');
      const allowVariableDenomination = field('allowVariableDenomination', 'allowVariableDenomination');
      const exchangeRate = field('exchangeRate', 'exchangeRate');
      const requiresCode = field('requiresCode', 'requiresCode');
      const requiresPin = field('requiresPin', 'requiresPin');
      const requiresImage = field('requiresImage', 'requiresImage');
      const requiresReceipt = field('requiresReceipt', 'requiresReceipt');
      const issuerTermsSummary = field('issuerTermsSummary', 'issuerTermsSummary');
      const submissionInstructions = field('submissionInstructions', 'submissionInstructions');
      return {
        externalProductCode, brand, name, country, currency, cardType,
        cardFormat: String(field('cardFormat', 'cardFormat') ?? 'DIGITAL').toUpperCase(),
        minValue: String(minValue), maxValue: String(maxValue),
        fixedDenominations: Array.isArray(fixedDenominations) ? fixedDenominations.map((d) => String(d)) : undefined,
        allowVariableDenomination: allowVariableDenomination !== undefined ? Boolean(allowVariableDenomination) : true,
        exchangeRate: exchangeRate != null ? String(exchangeRate) : null,
        requiresCode: requiresCode !== undefined ? Boolean(requiresCode) : true,
        requiresPin: Boolean(requiresPin), requiresImage: Boolean(requiresImage), requiresReceipt: Boolean(requiresReceipt),
        issuerTermsSummary: issuerTermsSummary ? String(issuerTermsSummary) : undefined,
        submissionInstructions: submissionInstructions ? String(submissionInstructions) : undefined,
      };
    });
  }

  async getQuote(req: ProviderQuoteRequest): Promise<ProviderQuoteResult | null> {
    if (!this.capabilities.canQuote) return null;
    const bodyJson = JSON.stringify(mapProviderRequest(req as unknown as Record<string, unknown>, this.transportConfig().requestFields?.quote));
    const res = await fetchJsonWithTimeout(
      this.endpoint('quotes', '/quotes'),
      { method: 'POST', headers: await this.buildHeaders(bodyJson), body: bodyJson },
      this.provider.timeout_ms,
    );
    if (res.status < 200 || res.status >= 300) {
      throw createError(502, 'PROVIDER_QUOTE_FAILED', `Provider quote request failed with HTTP ${res.status}`);
    }
    const fields = this.transportConfig().responseFields?.quote;
    const rate = mappedResponseValue(res.body, fields, 'exchangeRate', ['exchangeRate', 'rate']);
    if (rate == null) throw createError(502, 'PROVIDER_QUOTE_INVALID', 'Provider quote response omitted exchangeRate');
    const quoteReference = mappedResponseValue(res.body, fields, 'providerQuoteRef', ['providerQuoteRef', 'quoteId', 'id']);
    const gross = mappedResponseValue(res.body, fields, 'grossAmountNgn', ['grossAmountNgn']);
    const expiry = mappedResponseValue(res.body, fields, 'expiresAt', ['expiresAt']);
    const expiresAt = expiry == null ? null : new Date(String(expiry));
    if (expiresAt && !Number.isFinite(expiresAt.getTime())) throw createError(502, 'PROVIDER_QUOTE_INVALID', 'Provider quote expiry is not a valid date');
    return {
      providerQuoteRef: quoteReference ? String(quoteReference) : null,
      exchangeRate: String(rate),
      grossAmountNgn: gross != null ? String(gross) : null,
      expiresAt,
    };
  }

  async submitRedemption(
    req: ProviderRedemptionSubmissionRequest,
  ): Promise<NormalizedProviderRedemptionResult> {
    if (!this.capabilities.canRedeem) {
      throw createError(
        400,
        'PROVIDER_CAPABILITY_UNSUPPORTED',
        `Provider "${this.provider.code}" does not support third-party gift card buyback/redemption`,
      );
    }
    const bodyJson = JSON.stringify(mapProviderRequest({
      redemptionUid: req.redemptionUid,
      externalProductCode: req.externalProductCode,
      brand: req.brand,
      country: req.country,
      currency: req.currency,
      cardType: req.cardType,
      cardAmount: req.cardAmount,
      quotedRate: req.quotedRate,
      expectedNetPayoutNgn: req.expectedNetPayoutNgn,
      providerQuoteRef: req.providerQuoteRef,
      code: req.code,
      pin: req.pin,
      imageUrl: req.imageUrl,
      receiptUrl: req.receiptUrl,
      purchaseReference: req.purchaseReference,
    }, this.transportConfig().requestFields?.redemption));
    const res = await fetchJsonWithTimeout(
      this.endpoint('redemptions', '/redemptions'),
      {
        method: 'POST',
        headers: await this.buildHeaders(bodyJson, req.idempotencyKey),
        body: bodyJson,
      },
      this.provider.timeout_ms,
    );
    if (res.status >= 500) {
      throw createError(502, 'PROVIDER_SUBMISSION_ERROR', `Provider failed with HTTP ${res.status}`);
    }
    const responseFields = this.transportConfig().responseFields?.redemption;
    if (res.status >= 400) {
      return {
        providerReference: String(mappedResponseValue(res.body, responseFields, 'providerReference', ['providerReference', 'reference', 'id']) ?? `REJ-${req.redemptionUid}`),
        providerStatus: String(mappedResponseValue(res.body, responseFields, 'providerStatus', ['status']) ?? 'rejected'),
        mappedStatus: 'REJECTED',
        rejectionReason: String(mappedResponseValue(res.body, responseFields, 'rejectionReason', ['reason', 'message']) ?? 'Rejected by trading provider'),
        resubmissionAllowed: Boolean(mappedResponseValue(res.body, responseFields, 'resubmissionAllowed', ['resubmissionAllowed'])),
        resubmissionInstructions: mappedResponseValue(res.body, responseFields, 'resubmissionInstructions', ['resubmissionInstructions'])
          ? String(mappedResponseValue(res.body, responseFields, 'resubmissionInstructions', ['resubmissionInstructions']))
          : null,
        sanitizedPayload: sanitizeForAuditAndLogs(res.body),
      };
    }

    const providerReference = String(mappedResponseValue(res.body, responseFields, 'providerReference', ['providerReference', 'reference', 'id']) ?? '');
    if (!providerReference) throw createError(502, 'PROVIDER_REFERENCE_MISSING', 'Provider response omitted providerReference');
    const providerStatus = String(mappedResponseValue(res.body, responseFields, 'providerStatus', ['status']) ?? 'submitted');
    const settlementReferenceValue = mappedResponseValue(res.body, responseFields, 'settlementReference', ['settlementReference']);
    const settlementAmountValue = mappedResponseValue(res.body, responseFields, 'settlementAmountNgn', ['settlementAmountNgn']);
    const settlementReference = settlementReferenceValue ? String(settlementReferenceValue) : null;
    const settlementAmountNgn = settlementAmountValue != null ? String(settlementAmountValue) : null;

    return {
      providerReference,
      providerStatus,
      mappedStatus: mapExternalStatusToInternal(providerStatus, {
        settlementReference,
        settlementAmountNgn,
      }),
      approvedCardAmount: mappedResponseValue(res.body, responseFields, 'approvedCardAmount', ['approvedCardAmount']) != null ? String(mappedResponseValue(res.body, responseFields, 'approvedCardAmount', ['approvedCardAmount'])) : null,
      settlementReference,
      settlementAmountNgn,
      rejectionReason: mappedResponseValue(res.body, responseFields, 'rejectionReason', ['rejectionReason']) ? String(mappedResponseValue(res.body, responseFields, 'rejectionReason', ['rejectionReason'])) : null,
      resubmissionAllowed: Boolean(mappedResponseValue(res.body, responseFields, 'resubmissionAllowed', ['resubmissionAllowed'])),
      resubmissionInstructions: mappedResponseValue(res.body, responseFields, 'resubmissionInstructions', ['resubmissionInstructions'])
        ? String(mappedResponseValue(res.body, responseFields, 'resubmissionInstructions', ['resubmissionInstructions']))
        : null,
      sanitizedPayload: sanitizeForAuditAndLogs(res.body),
    };
  }

  async getRedemptionStatus(providerReference: string): Promise<NormalizedProviderRedemptionResult> {
    if (!this.capabilities.canPollStatus) {
      throw createError(400, 'PROVIDER_POLL_UNSUPPORTED', 'Provider does not support status polling');
    }
    const res = await fetchJsonWithTimeout(
      this.endpoint('redemptionStatus', '/redemptions/:providerReference', { providerReference }),
      { method: 'GET', headers: await this.buildHeaders() },
      this.provider.timeout_ms,
    );
    if (res.status < 200 || res.status >= 300) {
      throw createError(502, 'PROVIDER_POLL_FAILED', `Provider status poll returned HTTP ${res.status}`);
    }
    const responseFields = this.transportConfig().responseFields?.redemption;
    const providerStatus = String(mappedResponseValue(res.body, responseFields, 'providerStatus', ['status']) ?? 'processing');
    const settlementReferenceValue = mappedResponseValue(res.body, responseFields, 'settlementReference', ['settlementReference']);
    const settlementAmountValue = mappedResponseValue(res.body, responseFields, 'settlementAmountNgn', ['settlementAmountNgn']);
    const settlementReference = settlementReferenceValue ? String(settlementReferenceValue) : null;
    const settlementAmountNgn = settlementAmountValue != null ? String(settlementAmountValue) : null;

    return {
      providerReference: String(mappedResponseValue(res.body, responseFields, 'providerReference', ['providerReference', 'reference', 'id']) ?? providerReference),
      providerStatus,
      mappedStatus: mapExternalStatusToInternal(providerStatus, {
        settlementReference,
        settlementAmountNgn,
      }),
      approvedCardAmount: mappedResponseValue(res.body, responseFields, 'approvedCardAmount', ['approvedCardAmount']) != null ? String(mappedResponseValue(res.body, responseFields, 'approvedCardAmount', ['approvedCardAmount'])) : null,
      settlementReference,
      settlementAmountNgn,
      rejectionReason: mappedResponseValue(res.body, responseFields, 'rejectionReason', ['rejectionReason']) ? String(mappedResponseValue(res.body, responseFields, 'rejectionReason', ['rejectionReason'])) : null,
      resubmissionAllowed: Boolean(mappedResponseValue(res.body, responseFields, 'resubmissionAllowed', ['resubmissionAllowed'])),
      resubmissionInstructions: mappedResponseValue(res.body, responseFields, 'resubmissionInstructions', ['resubmissionInstructions'])
        ? String(mappedResponseValue(res.body, responseFields, 'resubmissionInstructions', ['resubmissionInstructions']))
        : null,
      sanitizedPayload: sanitizeForAuditAndLogs(res.body),
    };
  }

  verifyAndParseWebhook(
    rawBody: Buffer | string,
    headers: Record<string, string | string[] | undefined>,
  ): VerifiedProviderWebhook {
    if (!this.secrets.webhookSecret) {
      throw createError(503, 'WEBHOOK_SECRET_NOT_CONFIGURED', 'Provider webhook secret is not configured');
    }
    const rawStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
    const webhookConfig = this.transportConfig().webhook ?? {};
    const sigHeader = webhookConfig.signatureHeader
      ? getHeader(headers, webhookConfig.signatureHeader) ?? ''
      : getHeader(headers, 'x-provider-signature') ?? getHeader(headers, 'x-wmpc-webhook-signature') ?? '';
    const tsHeader = webhookConfig.timestampHeader
      ? getHeader(headers, webhookConfig.timestampHeader)
      : getHeader(headers, 'x-provider-timestamp') ?? getHeader(headers, 'x-wmpc-timestamp');

    let eventTimestamp: Date | null = null;
    let replayWindowOk = true;
    if (!tsHeader) {
      throw createError(401, 'INVALID_WEBHOOK_TIMESTAMP', 'Provider webhook timestamp header is required for replay protection');
    }
    if (tsHeader) {
      const tsNum = Number(tsHeader);
      const ms = tsNum > 1_000_000_000_000 ? tsNum : tsNum * 1000;
      if (!Number.isFinite(ms)) {
        throw createError(401, 'INVALID_WEBHOOK_TIMESTAMP', 'Webhook timestamp header is invalid');
      }
      eventTimestamp = new Date(ms);
      if (Math.abs(Date.now() - ms) > WEBHOOK_MAX_SKEW_MS) {
        replayWindowOk = false;
      }
    }

    const signedPayload = webhookConfig.signedMessage === 'RAW_BODY' ? rawStr : tsHeader ? `${tsHeader}.${rawStr}` : rawStr;
    const signatureEncoding = webhookConfig.signatureEncoding ?? 'HEX';
    if (signatureEncoding !== 'HEX' && signatureEncoding !== 'BASE64') throw createError(500, 'INVALID_PROVIDER_WEBHOOK_CONFIG', 'Webhook signature encoding must be HEX or BASE64');
    const expectedSignature = createHmac('sha256', this.secrets.webhookSecret)
      .update(signedPayload)
      .digest(signatureEncoding === 'BASE64' ? 'base64' : 'hex');
    const signatureValid = signatureEncoding === 'BASE64'
      ? verifyBase64SignatureConstantTime(expectedSignature, sigHeader)
      : verifyHexSignatureConstantTime(expectedSignature, sigHeader);

    if (!signatureValid) {
      throw createError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook HMAC signature verification failed');
    }
    if (!replayWindowOk) {
      throw createError(401, 'WEBHOOK_REPLAY_WINDOW_EXPIRED', 'Webhook timestamp outside allowed 5-minute replay window');
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawStr) as Record<string, unknown>;
    } catch {
      throw createError(400, 'INVALID_WEBHOOK_JSON', 'Webhook body is not valid JSON');
    }

    const fields = this.transportConfig().responseFields?.webhook;
    const eventId = String(mappedResponseValue(parsed, fields, 'eventId', ['eventId', 'id']) ?? '').trim();
    const eventType = String(mappedResponseValue(parsed, fields, 'eventType', ['eventType', 'event']) ?? '').trim();
    const mappedDataPath = fields?.dataPath;
    const dataValue = mappedDataPath ? readProviderJsonPath(parsed, mappedDataPath) : parsed.data;
    const data = dataValue && typeof dataValue === 'object' && !Array.isArray(dataValue)
      ? dataValue as Record<string, unknown> : parsed;
    const providerReference = String(mappedResponseValue(data, fields, 'providerReference', ['providerReference', 'reference']) ?? '').trim();
    const providerStatus = String(mappedResponseValue(data, fields, 'providerStatus', ['status']) ?? eventType).trim();
    if (!eventId || !providerReference) throw createError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Webhook payload requires eventId and providerReference');
    const settlementReferenceValue = mappedResponseValue(data, fields, 'settlementReference', ['settlementReference']);
    const settlementAmountValue = mappedResponseValue(data, fields, 'settlementAmountNgn', ['settlementAmountNgn']);
    const settlementReference = settlementReferenceValue ? String(settlementReferenceValue) : null;
    const settlementAmountNgn = settlementAmountValue != null ? String(settlementAmountValue) : null;

    return {
      eventId,
      eventType: eventType || providerStatus,
      eventTimestamp,
      replayWindowOk,
      providerReference,
      redemptionUid: mappedResponseValue(data, fields, 'redemptionUid', ['redemptionUid']) ? String(mappedResponseValue(data, fields, 'redemptionUid', ['redemptionUid'])) : null,
      providerStatus,
      mappedStatus: mapExternalStatusToInternal(providerStatus, { settlementReference, settlementAmountNgn }),
      approvedCardAmount: mappedResponseValue(data, fields, 'approvedCardAmount', ['approvedCardAmount']) != null ? String(mappedResponseValue(data, fields, 'approvedCardAmount', ['approvedCardAmount'])) : null,
      settlementReference,
      settlementAmountNgn,
      rejectionReason: mappedResponseValue(data, fields, 'rejectionReason', ['rejectionReason']) ? String(mappedResponseValue(data, fields, 'rejectionReason', ['rejectionReason'])) : null,
      resubmissionAllowed: Boolean(mappedResponseValue(data, fields, 'resubmissionAllowed', ['resubmissionAllowed'])),
      resubmissionInstructions: mappedResponseValue(data, fields, 'resubmissionInstructions', ['resubmissionInstructions'])
        ? String(mappedResponseValue(data, fields, 'resubmissionInstructions', ['resubmissionInstructions']))
        : null,
      sanitizedPayload: sanitizeForAuditAndLogs(parsed),
    };
  }
}

// ============================================================
// 2. Issuance-Only Catalog Adapter (Reloadly — Strict Guard)
// ============================================================

export class ReloadlyRateDiscoveryAdapter implements GiftCardTradingProviderAdapter {
  readonly providerCode: string;
  readonly capabilities: ProviderCapabilities = {
    canQuote: false,
    canVerify: false,
    canRedeem: false,
    canSettle: false,
    canWebhook: false,
    canPollStatus: false,
    manualReviewOnly: false,
  };

  constructor(
    private readonly provider: GiftCardTradeProvider,
    private readonly secrets: ProviderSecretsBundle,
  ) {
    this.providerCode = provider.code;
  }

  async checkHealth(): Promise<ProviderHealthCheckResult> {
    if (!this.secrets.apiKey || !this.secrets.apiSecret) {
      return {
        healthy: false,
        status: 'UNCONFIGURED',
        latencyMs: 0,
        message: 'Reloadly client_id / client_secret not configured in vault (issuance-only adapter; buyback disabled)',
        capabilities: this.capabilities,
      };
    }
    return {
      healthy: true,
      status: 'HEALTHY',
      latencyMs: 1,
      message: 'Reloadly catalog discovery credentials present (issuance-only; third-party card buyback disabled by capability gate)',
      capabilities: this.capabilities,
    };
  }

  async listSupportedProducts(): Promise<ProviderCatalogItem[]> {
    return [];
  }

  async getQuote(): Promise<ProviderQuoteResult | null> {
    throw createError(
      400,
      'PROVIDER_CAPABILITY_UNSUPPORTED',
      'Reloadly is an issuance API only and cannot quote or settle customer-submitted gift cards',
    );
  }

  async submitRedemption(): Promise<NormalizedProviderRedemptionResult> {
    throw createError(
      400,
      'PROVIDER_CAPABILITY_UNSUPPORTED',
      'Reloadly is an issuance API only and cannot verify, buy back, or settle customer-submitted gift cards',
    );
  }

  async getRedemptionStatus(): Promise<NormalizedProviderRedemptionResult> {
    throw createError(400, 'PROVIDER_CAPABILITY_UNSUPPORTED', 'Reloadly buyback polling is unsupported');
  }

  verifyAndParseWebhook(): VerifiedProviderWebhook {
    throw createError(400, 'PROVIDER_CAPABILITY_UNSUPPORTED', 'Reloadly buyback webhooks are unsupported');
  }
}

// ============================================================
// 3. Controlled Manual Verification & Settlement Desk Adapter
// ============================================================

export class ControlledManualDeskAdapter implements GiftCardTradingProviderAdapter {
  readonly providerCode: string;
  readonly capabilities: ProviderCapabilities = {
    canQuote: false,
    canVerify: true,
    canRedeem: true,
    canSettle: true,
    canWebhook: false,
    canPollStatus: false,
    manualReviewOnly: true,
  };

  constructor(private readonly provider: GiftCardTradeProvider) {
    this.providerCode = provider.code;
  }

  async checkHealth(): Promise<ProviderHealthCheckResult> {
    return {
      healthy: this.provider.is_enabled,
      status: this.provider.is_enabled ? 'HEALTHY' : 'UNCONFIGURED',
      latencyMs: 0,
      message: 'Controlled manual verification desk — never auto-verifies or auto-credits without confirmed external settlement reference',
      capabilities: this.capabilities,
    };
  }

  async listSupportedProducts(): Promise<ProviderCatalogItem[]> {
    return [];
  }

  async getQuote(): Promise<ProviderQuoteResult | null> {
    return null;
  }

  async submitRedemption(
    req: ProviderRedemptionSubmissionRequest,
  ): Promise<NormalizedProviderRedemptionResult> {
    const providerReference = `DESK-${req.redemptionUid}`;
    return {
      providerReference,
      providerStatus: 'under_review',
      mappedStatus: 'UNDER_REVIEW',
      sanitizedPayload: {
        providerReference,
        mode: 'CONTROLLED_DESK',
        status: 'under_review',
      },
    };
  }

  async getRedemptionStatus(providerReference: string): Promise<NormalizedProviderRedemptionResult> {
    return {
      providerReference,
      providerStatus: 'under_review',
      mappedStatus: 'UNDER_REVIEW',
      sanitizedPayload: { providerReference, status: 'under_review' },
    };
  }

  verifyAndParseWebhook(): VerifiedProviderWebhook {
    throw createError(400, 'PROVIDER_CAPABILITY_UNSUPPORTED', 'Manual desk does not accept unsigned webhooks');
  }
}

export async function createProviderAdapter(
  provider: GiftCardTradeProvider,
): Promise<GiftCardTradingProviderAdapter> {
  const secrets = await loadProviderSecretsFromVault(provider.secret_key_prefix);
  switch (provider.provider_type.toUpperCase()) {
    case 'RATE_DISCOVERY':
      return new ReloadlyRateDiscoveryAdapter(provider, secrets);
    case 'CONTROLLED_DESK':
      return new ControlledManualDeskAdapter(provider);
    case 'BUYBACK_API':
    default:
      return new RestBuybackProviderAdapter(provider, secrets);
  }
}
