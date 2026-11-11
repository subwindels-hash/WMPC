import crypto from 'node:crypto';
import { withFreshTenantContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { getGoogleAdsSettings, normalizeCustomerId, recordGoogleAdsVerification } from './googleAds.settings.js';

const OAUTH_SCOPE = 'https://www.googleapis.com/auth/adwords';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const API_VERSION = process.env.GOOGLE_ADS_API_VERSION || 'v23';
const API_BASE = `https://googleads.googleapis.com/${API_VERSION}`;

interface StoredTokens { refreshToken: string; accessToken: string; expiresAt: string }
interface OAuthState { adminId: number; customerId: string; nonce: string; exp: number }
interface CredentialRow {
  id: number; encrypted_payload: string; customer_id: string; scopes: string[];
  token_expires_at: Date | null; connected_by: number; connected_at: Date; refreshed_at: Date | null;
  last_error_code: string | null;
}
export class GoogleAdsApiError extends Error {
  constructor(public status: number, public code: string, message: string, public retryable = false) { super(message); }
}

function oauthContext() {
  return { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN' as const, tenantRole: null, serviceIdentity: 'googleAds.oauth', requestId: undefined };
}
function encryptionKey(): Buffer {
  const explicit = process.env.GOOGLE_ADS_TOKEN_ENCRYPTION_KEY;
  const master = explicit || process.env.SECRETS_MASTER_KEY || process.env.JWT_ACCESS_SECRET;
  if (!master || master.length < 32 || (process.env.NODE_ENV === 'production' && !explicit)) {
    throw createError(503, 'GOOGLE_ADS_ENCRYPTION_NOT_CONFIGURED', 'Set a dedicated GOOGLE_ADS_TOKEN_ENCRYPTION_KEY (32+ characters) before connecting Google Ads.');
  }
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(master), Buffer.alloc(0), Buffer.from('wmpc/google-ads/oauth/v1'), 32));
}
export function sealGoogleAdsTokens(tokens: StoredTokens): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
}
export function openGoogleAdsTokens(envelope: string): StoredTokens {
  const [version, iv, tag, body, extra] = envelope.split('.');
  if (version !== 'v1' || !iv || !tag || !body || extra) throw new Error('Invalid Google Ads credential envelope');
  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  const value = JSON.parse(Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8')) as Partial<StoredTokens>;
  if (!value.refreshToken || !value.accessToken || !value.expiresAt) throw new Error('Incomplete Google Ads credential envelope');
  return { refreshToken: value.refreshToken, accessToken: value.accessToken, expiresAt: value.expiresAt };
}
function stateSecret(): string {
  const secret = process.env.GOOGLE_ADS_OAUTH_STATE_SECRET || process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) throw createError(503, 'GOOGLE_ADS_OAUTH_NOT_CONFIGURED', 'OAuth signing is not configured.');
  return secret;
}
function encodeState(state: OAuthState): string {
  const body = Buffer.from(JSON.stringify(state)).toString('base64url');
  const signature = crypto.createHmac('sha256', stateSecret()).update(body).digest('base64url');
  return `${body}.${signature}`;
}
export function verifyGoogleAdsOAuthState(value: string): OAuthState {
  const [body, supplied, extra] = value.split('.');
  if (!body || !supplied || extra) throw createError(400, 'INVALID_OAUTH_STATE', 'Invalid Google Ads OAuth state.');
  const expected = crypto.createHmac('sha256', stateSecret()).update(body).digest();
  const actual = Buffer.from(supplied, 'base64url');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) throw createError(400, 'INVALID_OAUTH_STATE', 'Invalid Google Ads OAuth state.');
  const state = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as OAuthState;
  if (!Number.isInteger(state.adminId) || state.adminId < 1 || !Number.isInteger(state.exp) || state.exp < Date.now()
    || state.exp > Date.now() + 10 * 60_000 || !/^[a-f0-9]{48}$/.test(state.nonce) || !/^\d{10}$/.test(state.customerId)) {
    throw createError(400, 'EXPIRED_OAUTH_STATE', 'Google Ads authorization expired; start again.');
  }
  return state;
}
function requiredOAuthConfig() {
  const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_ADS_OAUTH_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri || !process.env.GOOGLE_ADS_DEVELOPER_TOKEN) {
    throw createError(503, 'GOOGLE_ADS_API_NOT_CONFIGURED', 'Google Ads API OAuth is not configured on this server. Tag tracking can still be configured independently.');
  }
  const parsed = new URL(redirectUri);
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') throw createError(503, 'GOOGLE_ADS_OAUTH_NOT_CONFIGURED', 'OAuth redirect URI must use HTTPS.');
  return { clientId, clientSecret, redirectUri, developerToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN };
}

export async function createGoogleAdsAuthorizationUrl(adminId: number): Promise<{ url: string; expiresInSeconds: number }> {
  const config = requiredOAuthConfig();
  encryptionKey();
  const settings = await getGoogleAdsSettings();
  if (!/^\d{10}$/.test(settings.accountCustomerId)) throw createError(400, 'GOOGLE_ADS_CUSTOMER_REQUIRED', 'Save the 10-digit Google Ads customer ID before connecting.');
  const state = encodeState({ adminId, customerId: settings.accountCustomerId, nonce: crypto.randomBytes(24).toString('hex'), exp: Date.now() + 10 * 60_000 });
  const query = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code', scope: OAUTH_SCOPE,
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
  });
  await recordAdminAudit(adminId, 'google_ads_oauth_started', 'google_ads_connection', null, { customerId: settings.accountCustomerId });
  return { url: `${AUTH_URL}?${query}`, expiresInSeconds: 600 };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 15_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { ...init, signal: controller.signal }); }
  catch (error) { throw new GoogleAdsApiError(503, 'GOOGLE_NETWORK_ERROR', 'Google could not be reached.', true); }
  finally { clearTimeout(timer); }
}
async function tokenRequest(body: URLSearchParams): Promise<StoredTokens & { scope?: string }> {
  const config = requiredOAuthConfig();
  body.set('client_id', config.clientId); body.set('client_secret', config.clientSecret);
  const response = await fetchWithTimeout(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  if (!response.ok) throw new GoogleAdsApiError(response.status, 'GOOGLE_OAUTH_EXCHANGE_FAILED', 'Google OAuth authorization failed. No credentials were saved.', response.status >= 500);
  const raw = await response.json() as Record<string, unknown>;
  if (typeof raw.access_token !== 'string' || typeof raw.expires_in !== 'number') throw new GoogleAdsApiError(502, 'GOOGLE_OAUTH_INVALID_RESPONSE', 'Google returned an incomplete OAuth response.');
  const existingRefresh = body.get('refresh_token');
  const refreshToken = typeof raw.refresh_token === 'string' ? raw.refresh_token : existingRefresh;
  if (!refreshToken) throw new GoogleAdsApiError(400, 'GOOGLE_REFRESH_TOKEN_MISSING', 'Google did not return a refresh token. Revoke the old WMPC grant in the Google account and connect again.');
  return { accessToken: raw.access_token, refreshToken, expiresAt: new Date(Date.now() + Math.max(60, raw.expires_in - 60) * 1000).toISOString(), scope: typeof raw.scope === 'string' ? raw.scope : undefined };
}

export async function completeGoogleAdsOAuth(code: string, stateValue: string) {
  const state = verifyGoogleAdsOAuthState(stateValue);
  const config = requiredOAuthConfig();
  const tokens = await tokenRequest(new URLSearchParams({ code, grant_type: 'authorization_code', redirect_uri: config.redirectUri }));
  const encrypted = sealGoogleAdsTokens(tokens);
  const scopes = (tokens.scope || OAUTH_SCOPE).split(/\s+/).filter((scope) => scope === OAUTH_SCOPE);
  if (!scopes.includes(OAUTH_SCOPE)) throw new GoogleAdsApiError(400, 'GOOGLE_ADS_SCOPE_MISSING', 'The Google Ads scope was not authorized.');
  await withFreshTenantContext(oauthContext(), async (tx) => {
    await tx.googleAdsOAuthCredential.upsert({
      where: { provider_key: 'google_ads' },
      update: { encrypted_payload: encrypted, customer_id: state.customerId, scopes, token_expires_at: new Date(tokens.expiresAt), connected_by: state.adminId, connected_at: new Date(), refreshed_at: new Date(), last_error_code: null },
      create: { provider_key: 'google_ads', encrypted_payload: encrypted, customer_id: state.customerId, scopes, token_expires_at: new Date(tokens.expiresAt), connected_by: state.adminId },
    });
  });
  await recordAdminAudit(state.adminId, 'google_ads_oauth_connected', 'google_ads_connection', null, { customerId: state.customerId, scopes });
  return { connected: true, customerId: state.customerId };
}

async function credential(): Promise<CredentialRow | null> {
  return withFreshTenantContext(oauthContext(), async (tx) => tx.googleAdsOAuthCredential.findUnique({ where: { provider_key: 'google_ads' } })) as Promise<CredentialRow | null>;
}
export async function getGoogleAdsConnectionStatus() {
  const row = await credential().catch(() => null);
  const config = requiredOAuthStatus();
  return row ? {
    configured: config, connected: true, customerId: row.customer_id, connectedAt: row.connected_at,
    tokenExpiresAt: row.token_expires_at, scopes: row.scopes, lastErrorCode: row.last_error_code,
  } : { configured: config, connected: false, customerId: null, connectedAt: null, tokenExpiresAt: null, scopes: [], lastErrorCode: null };
}
function requiredOAuthStatus(): boolean {
  return Boolean(process.env.GOOGLE_ADS_CLIENT_ID && process.env.GOOGLE_ADS_CLIENT_SECRET && process.env.GOOGLE_ADS_DEVELOPER_TOKEN
    && process.env.GOOGLE_ADS_OAUTH_REDIRECT_URI && (process.env.GOOGLE_ADS_TOKEN_ENCRYPTION_KEY || process.env.NODE_ENV !== 'production'));
}
export async function disconnectGoogleAds(adminId: number) {
  const row = await credential();
  if (row) {
    const tokens = openGoogleAdsTokens(row.encrypted_payload);
    // Revocation is best-effort; local access is removed even if Google is down.
    await fetchWithTimeout(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokens.refreshToken)}`, { method: 'POST' }, 8_000).catch(() => undefined);
  }
  await withFreshTenantContext(oauthContext(), async (tx) => { await tx.googleAdsOAuthCredential.deleteMany({ where: { provider_key: 'google_ads' } }); });
  await recordGoogleAdsVerification('FAILED', 'Google Ads API disconnected. Reporting and API conversion upload are unavailable.');
  await recordAdminAudit(adminId, 'google_ads_oauth_disconnected', 'google_ads_connection', null, { customerId: row?.customer_id ?? null });
  return { connected: false };
}

async function accessToken(forceRefresh = false): Promise<{ token: string; customerId: string }> {
  const row = await credential();
  if (!row) throw new GoogleAdsApiError(409, 'GOOGLE_ADS_NOT_CONNECTED', 'Connect a Google Ads account first.');
  let tokens = openGoogleAdsTokens(row.encrypted_payload);
  if (forceRefresh || Date.parse(tokens.expiresAt) <= Date.now() + 30_000) {
    try {
      const refreshed = await tokenRequest(new URLSearchParams({ refresh_token: tokens.refreshToken, grant_type: 'refresh_token' }));
      // Google normally omits refresh_token on refresh; preserve the original.
      tokens = { ...refreshed, refreshToken: refreshed.refreshToken || tokens.refreshToken };
      const encrypted = sealGoogleAdsTokens(tokens);
      await withFreshTenantContext(oauthContext(), async (tx) => {
        await tx.googleAdsOAuthCredential.update({ where: { id: row.id }, data: { encrypted_payload: encrypted, token_expires_at: new Date(tokens.expiresAt), refreshed_at: new Date(), last_error_code: null } });
      });
    } catch (error) {
      await withFreshTenantContext(oauthContext(), async (tx) => {
        await tx.googleAdsOAuthCredential.update({ where: { id: row.id }, data: { last_error_code: 'TOKEN_REFRESH_FAILED' } });
      }).catch(() => undefined);
      throw error;
    }
  }
  return { token: tokens.accessToken, customerId: row.customer_id };
}

export async function googleAdsApiRequest(path: string, body: Record<string, unknown>, retry = true): Promise<unknown> {
  const config = requiredOAuthConfig();
  const { token, customerId } = await accessToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`, 'developer-token': config.developerToken, 'Content-Type': 'application/json',
  };
  const manager = normalizeCustomerId(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID || '');
  if (/^\d{10}$/.test(manager)) headers['login-customer-id'] = manager;
  const response = await fetchWithTimeout(`${API_BASE}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (response.status === 401 && retry) {
    await accessToken(true);
    return googleAdsApiRequest(path, body, false);
  }
  if (!response.ok) {
    // Read only the bounded status taxonomy; never persist Google's raw body,
    // which may echo request data or account identifiers.
    const retryable = response.status === 429 || response.status >= 500;
    const retryAfter = Number(response.headers.get('retry-after'));
    const error = new GoogleAdsApiError(response.status, response.status === 401 || response.status === 403 ? 'GOOGLE_ADS_AUTHORIZATION_FAILED' : retryable ? 'GOOGLE_ADS_TEMPORARY_ERROR' : 'GOOGLE_ADS_REQUEST_REJECTED',
      response.status === 401 || response.status === 403 ? 'Google Ads authorization failed. Reconnect or check account access.' : retryable ? 'Google Ads is temporarily unavailable.' : 'Google rejected the request. Check the conversion action and account configuration.', retryable);
    if (Number.isFinite(retryAfter)) (error as GoogleAdsApiError & { retryAfter?: number }).retryAfter = retryAfter;
    throw error;
  }
  return response.json();
}

function digits(customerId: string) { return normalizeCustomerId(customerId); }
export async function verifyGoogleAdsConnection() {
  try {
    const row = await credential();
    if (!row) throw new GoogleAdsApiError(409, 'GOOGLE_ADS_NOT_CONNECTED', 'Connect a Google Ads account before verification.');
    await googleAdsApiRequest(`/customers/${digits(row.customer_id)}/googleAds:searchStream`, {
      query: 'SELECT customer.id, customer.currency_code, customer.time_zone FROM customer LIMIT 1',
    });
    await recordGoogleAdsVerification('VERIFIED', 'Google Ads API customer query succeeded. This does not verify browser tag delivery; use Tag Assistant separately.');
    return { verified: true, source: 'google_ads_api', verifiedAt: new Date().toISOString() };
  } catch (error) {
    const safe = error instanceof GoogleAdsApiError ? error.message : 'Google Ads verification failed.';
    await recordGoogleAdsVerification('FAILED', safe).catch(() => undefined);
    throw error;
  }
}

function asNumber(value: unknown): number { const number = Number(value); return Number.isFinite(number) ? number : 0; }
export async function getGoogleAdsReport(input: { from: string; to: string }) {
  const row = await credential();
  if (!row) return { available: false as const, reason: 'NOT_CONNECTED', metrics: null, daily: [], campaigns: [] };
  const raw = await googleAdsApiRequest(`/customers/${digits(row.customer_id)}/googleAds:searchStream`, {
    query: `SELECT campaign.id, campaign.name, campaign.status, customer.currency_code, segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions, metrics.conversions_value FROM campaign WHERE segments.date BETWEEN '${input.from}' AND '${input.to}' ORDER BY segments.date ASC`,
  });
  const batches = Array.isArray(raw) ? raw : [raw];
  const dailyMap = new Map<string, { date: string; impressions: number; clicks: number; cost: number; conversions: number; conversionValue: number }>();
  const campaignMap = new Map<string, { id: string; name: string; status: string; impressions: number; clicks: number; cost: number; conversions: number; conversionValue: number }>();
  let currency: string | null = null;
  for (const batch of batches) {
    const results = batch && typeof batch === 'object' && Array.isArray((batch as { results?: unknown[] }).results) ? (batch as { results: unknown[] }).results : [];
    for (const item of results) {
      if (!item || typeof item !== 'object') continue;
      const result = item as { campaign?: Record<string, unknown>; customer?: Record<string, unknown>; segments?: Record<string, unknown>; metrics?: Record<string, unknown> };
      const metrics = result.metrics || {}; const campaign = result.campaign || {}; const date = String(result.segments?.date || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      currency ||= typeof result.customer?.currencyCode === 'string' ? result.customer.currencyCode : typeof result.customer?.currency_code === 'string' ? result.customer.currency_code : null;
      const values = { impressions: asNumber(metrics.impressions), clicks: asNumber(metrics.clicks), cost: asNumber(metrics.costMicros ?? metrics.cost_micros) / 1_000_000, conversions: asNumber(metrics.conversions), conversionValue: asNumber(metrics.conversionsValue ?? metrics.conversions_value) };
      const day = dailyMap.get(date) || { date, impressions: 0, clicks: 0, cost: 0, conversions: 0, conversionValue: 0 };
      for (const key of ['impressions', 'clicks', 'cost', 'conversions', 'conversionValue'] as const) day[key] += values[key];
      dailyMap.set(date, day);
      const id = String(campaign.id ?? 'unknown');
      const entry = campaignMap.get(id) || { id, name: String(campaign.name || 'Unnamed campaign'), status: String(campaign.status || 'UNKNOWN'), impressions: 0, clicks: 0, cost: 0, conversions: 0, conversionValue: 0 };
      for (const key of ['impressions', 'clicks', 'cost', 'conversions', 'conversionValue'] as const) entry[key] += values[key];
      campaignMap.set(id, entry);
    }
  }
  const daily = [...dailyMap.values()];
  const totals = daily.reduce((sum, day) => ({ impressions: sum.impressions + day.impressions, clicks: sum.clicks + day.clicks, cost: sum.cost + day.cost, conversions: sum.conversions + day.conversions, conversionValue: sum.conversionValue + day.conversionValue }), { impressions: 0, clicks: 0, cost: 0, conversions: 0, conversionValue: 0 });
  return {
    available: true as const, source: 'google_ads_api', from: input.from, to: input.to, currency,
    metrics: { ...totals, ctr: totals.impressions ? totals.clicks / totals.impressions : null,
      conversionRate: totals.clicks ? totals.conversions / totals.clicks : null,
      costPerConversion: totals.conversions ? totals.cost / totals.conversions : null,
      roas: totals.cost ? totals.conversionValue / totals.cost : null },
    daily, campaigns: [...campaignMap.values()],
  };
}

export async function uploadGoogleAdsClickConversion(input: {
  customerId: string; conversionActionResource: string; transactionId: string; occurredAt: Date;
  value: number; currency: string; attribution: { gclid?: string; gbraid?: string; wbraid?: string };
}) {
  if (!input.attribution.gclid && !input.attribution.gbraid && !input.attribution.wbraid) throw new GoogleAdsApiError(422, 'CLICK_ID_REQUIRED', 'Server upload requires Google click attribution.');
  // googleads.googleapis.com REST JSON uses lowerCamelCase, not proto snake_case.
  const conversion: Record<string, unknown> = {
    conversionAction: input.conversionActionResource, conversionDateTime: input.occurredAt.toISOString().replace('T', ' ').replace('Z', '+00:00'),
    conversionValue: input.value, currencyCode: input.currency, orderId: input.transactionId,
  };
  if (input.attribution.gclid) conversion.gclid = input.attribution.gclid;
  if (input.attribution.gbraid) conversion.gbraid = input.attribution.gbraid;
  if (input.attribution.wbraid) conversion.wbraid = input.attribution.wbraid;
  return googleAdsApiRequest(`/customers/${digits(input.customerId)}:uploadClickConversions`, { conversions: [conversion], partialFailure: true, validateOnly: false });
}
