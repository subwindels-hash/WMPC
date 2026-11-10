// ============================================================
// WMPC — Google Analytics 4: read-only reporting and "Test connection".
//
// The admin dashboard shows Google Analytics figures without anyone having to
// leave WMPC. To read them the server calls Google's Analytics Data API as a
// service account the owner creates in Google Cloud and adds to the GA4
// property as a Viewer.
//
// SECRETS
//   The service-account key is the only secret in the Google Analytics
//   integration. It is uploaded once, stored encrypted in the existing secrets
//   vault (`secret_entries`, AES-256-GCM under SECRETS_MASTER_KEY), and is
//   write-only: no endpoint returns it, in whole or in part. Access tokens are
//   kept in this process's memory only and never cached in Redis, logged or
//   returned. Nothing in this file is ever sent to a browser except the
//   service account's e-mail address (an identifier, needed to grant it
//   access in Google Analytics) and aggregate report figures.
//
// WHAT "TEST CONNECTION" CAN AND CANNOT SHOW
//   It can show that Google accepts the credentials, that the Data API answers
//   for the configured property, whether the Measurement ID is one of that
//   property's web streams, and whether Google's own Realtime report recorded
//   activity ON THAT STREAM in the last 30 minutes. Activity elsewhere in the
//   property (another website, an app) is reported as such and is never
//   counted as this site's data arriving. Even activity on the right stream
//   cannot show WHICH site sent it, and the test cannot make a visitor's
//   browser send an event — so neither "connected" nor "receiving" means "the
//   tag on this site works". That is confirmed in Google's DebugView or Tag
//   Assistant (see the GA4 console runbook).
//
// The request and response shapes below follow Google's published v1beta
// Data API and Admin API. They were written without access to Google from the
// build environment and are exercised against a local stand-in only; the first
// real call is the owner's "Test connection" (see the GA4 console runbook).
// ============================================================

import { createPrivateKey, createSign } from 'node:crypto';
import { z } from 'zod';
import { getServiceContext, withTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import {
  getGoogleAnalyticsSettings,
  isValidMeasurementId,
  isValidPropertyId,
  recordGoogleAnalyticsVerification,
  type GoogleAnalyticsAdminView,
  type GoogleAnalyticsTestOutcome,
} from './googleAnalytics.service.js';
import { decryptSecret, removeSecret, secretsMasterKey, storeSecret } from './secretsKeyManagement.service.js';

export const GOOGLE_ANALYTICS_SERVICE_ACCOUNT_SECRET_KEY = 'google_analytics_service_account';
export const GOOGLE_ANALYTICS_CREDENTIALS_AUDIT_ACTION = 'google_analytics_credentials_update';

/** Read-only scope. The integration never asks for edit or manage-users access. */
export const GOOGLE_ANALYTICS_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_DATA_API = 'https://analyticsdata.googleapis.com';
const GOOGLE_ADMIN_API = 'https://analyticsadmin.googleapis.com';

const REQUEST_TIMEOUT_MS = 10_000;
const REPORT_CACHE_TTL_MS = 5 * 60_000;
const REPORT_CACHE_MAX_ENTRIES = 12;

export type GoogleFetch = (url: string, init: RequestInit) => Promise<Response>;

export interface GoogleDeps {
  fetch?: GoogleFetch;
  now?: Date;
  env?: NodeJS.ProcessEnv;
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

export interface GoogleEndpoints {
  token: string;
  data: string;
  admin: string;
  /** True when a local stand-in replaces Google (never in production). */
  standIn: boolean;
}

/**
 * Google's real endpoints — always, in production. Outside production, and
 * only for a loopback address, `WMPC_GOOGLE_API_STANDIN_URL` points all three
 * at a local stand-in so the dashboard can be exercised without Google. The
 * loopback restriction means the override can never be used to send a signed
 * assertion or a token to another host.
 */
export function googleEndpoints(env: NodeJS.ProcessEnv = process.env): GoogleEndpoints {
  const real: GoogleEndpoints = { token: GOOGLE_TOKEN_URL, data: GOOGLE_DATA_API, admin: GOOGLE_ADMIN_API, standIn: false };
  const override = env.WMPC_GOOGLE_API_STANDIN_URL;
  if (!override || env.NODE_ENV === 'production') return real;
  try {
    const url = new URL(override);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)) return real;
    const base = url.origin;
    return { token: `${base}/oauth2/token`, data: `${base}/analyticsdata`, admin: `${base}/analyticsadmin`, standIn: true };
  } catch {
    return real;
  }
}

// ---------------------------------------------------------------------------
// Service-account key (write-only vault)
// ---------------------------------------------------------------------------

const serviceAccountSchema = z.object({
  type: z.literal('service_account'),
  client_email: z.string().email().max(320),
  private_key: z.string().min(200).max(10_000),
  private_key_id: z.string().max(200).optional(),
  project_id: z.string().max(200).optional(),
});

export interface ServiceAccount {
  client_email: string;
  private_key: string;
  private_key_id?: string;
  project_id?: string;
}

/**
 * Parse an uploaded service-account JSON key and keep only the four fields the
 * integration needs. The file's own `token_uri` is ignored on purpose: tokens
 * are only ever requested from Google's fixed endpoint, so an edited key file
 * cannot redirect a signed assertion somewhere else.
 */
export function parseServiceAccountKey(text: string): ServiceAccount {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw createError(400, 'INVALID_SERVICE_ACCOUNT_KEY', 'This is not a JSON key file. Download the JSON key for the service account from Google Cloud and upload it unchanged.');
  }
  const parsed = serviceAccountSchema.safeParse(raw);
  if (!parsed.success) {
    throw createError(400, 'INVALID_SERVICE_ACCOUNT_KEY', 'This is not a Google service-account key. It must be the JSON key of a service account (type "service_account").');
  }
  try {
    const key = createPrivateKey(parsed.data.private_key);
    if (key.asymmetricKeyType !== 'rsa') throw new Error('not rsa');
  } catch {
    throw createError(400, 'INVALID_SERVICE_ACCOUNT_KEY', 'The private key in this file cannot be read. Create a new JSON key for the service account and upload that.');
  }
  const { client_email, private_key, private_key_id, project_id } = parsed.data;
  return { client_email, private_key, ...(private_key_id ? { private_key_id } : {}), ...(project_id ? { project_id } : {}) };
}

export interface GoogleAnalyticsCredentialStatus {
  configured: boolean;
  /**
   * A key is stored but cannot be decrypted or parsed with the server's
   * current vault key (for example after SECRETS_MASTER_KEY changed). It
   * cannot be used and must be uploaded again.
   */
  unreadable: boolean;
  /** The service account's e-mail address: an identifier, not a credential. */
  clientEmail: string | null;
  projectId: string | null;
  /** Last four characters of the key's id — enough to tell two keys apart. */
  keyIdTail: string | null;
  updatedAt: string | null;
}

function noCredentials(unreadable = false): GoogleAnalyticsCredentialStatus {
  return { configured: false, unreadable, clientEmail: null, projectId: null, keyIdTail: null, updatedAt: null };
}

type StoredKey =
  | { state: 'none' }
  | { state: 'unreadable' }
  | { state: 'ok'; account: ServiceAccount; updatedAt: Date | null };

/**
 * Read the key from the vault. "No key", "a key that cannot be read" and "the
 * database could not be asked" are three different things: the first two are
 * returned, the third is thrown — a database failure is never reported to an
 * admin as "no key uploaded".
 */
async function readStoredKey(): Promise<StoredKey> {
  const row = await withTenantContext(getServiceContext('googleAnalyticsReporting.service'), (dbtx) =>
    dbtx.secretEntry.findUnique({
      where: { key: GOOGLE_ANALYTICS_SERVICE_ACCOUNT_SECRET_KEY },
      select: { encrypted_value: true, is_active: true, last_rotated: true },
    }),
  );
  if (!row || !row.is_active) return { state: 'none' };
  try {
    const stored = JSON.parse(decryptSecret(row.encrypted_value, secretsMasterKey())) as Record<string, unknown>;
    const account = parseServiceAccountKey(JSON.stringify({ ...stored, type: 'service_account' }));
    return { state: 'ok', account, updatedAt: row.last_rotated ?? null };
  } catch {
    return { state: 'unreadable' };
  }
}

const UNREADABLE_KEY_MESSAGE = 'A service-account key is stored, but the server cannot decrypt it with its current vault key. Upload the key again.';

export async function getGoogleAnalyticsCredentialStatus(): Promise<GoogleAnalyticsCredentialStatus> {
  const stored = await readStoredKey();
  if (stored.state !== 'ok') return noCredentials(stored.state === 'unreadable');
  return {
    configured: true,
    unreadable: false,
    clientEmail: stored.account.client_email,
    projectId: stored.account.project_id ?? null,
    keyIdTail: stored.account.private_key_id ? stored.account.private_key_id.slice(-4) : null,
    updatedAt: stored.updatedAt ? stored.updatedAt.toISOString() : null,
  };
}

/** Delete the vault row. "There was nothing to delete" is fine; any other failure is not swallowed. */
async function deleteStoredKey(): Promise<void> {
  try {
    await removeSecret(GOOGLE_ANALYTICS_SERVICE_ACCOUNT_SECRET_KEY, { hard: true });
  } catch (error) {
    if ((error as { code?: string } | null)?.code !== 'SECRET_NOT_FOUND') throw error;
  }
}

/** Store the key write-only. Returns its status, never the key. */
export async function saveGoogleAnalyticsServiceAccount(adminId: number, keyFileText: string): Promise<GoogleAnalyticsCredentialStatus> {
  const account = parseServiceAccountKey(keyFileText);
  // Resolve the vault key BEFORE touching the stored row: if the vault is not
  // configured, the upload is refused and the existing key is left alone.
  const masterKey = secretsMasterKey();
  // The vault's upsert does not re-activate a retired row, so the old row is
  // deleted first and the new one is always created active.
  await deleteStoredKey();
  await storeSecret(GOOGLE_ANALYTICS_SERVICE_ACCOUNT_SECRET_KEY, JSON.stringify(account), masterKey, {
    description: 'Google Analytics Data API service account (admin reporting dashboard, read-only scope)',
    category: 'analytics',
    rotationDays: 90,
  });
  forgetAccessToken();
  clearReportCache();
  const status = await getGoogleAnalyticsCredentialStatus();
  await recordAdminAudit(adminId, GOOGLE_ANALYTICS_CREDENTIALS_AUDIT_ACTION, 'secret_entry', null, {
    key: GOOGLE_ANALYTICS_SERVICE_ACCOUNT_SECRET_KEY,
    change: 'stored',
    clientEmail: account.client_email,
    keyIdTail: status.keyIdTail,
  });
  return status;
}

/** Delete the key from the vault. Reports "removed" only if the deletion did not fail. */
export async function removeGoogleAnalyticsServiceAccount(adminId: number): Promise<GoogleAnalyticsCredentialStatus> {
  await deleteStoredKey();
  forgetAccessToken();
  clearReportCache();
  await recordAdminAudit(adminId, GOOGLE_ANALYTICS_CREDENTIALS_AUDIT_ACTION, 'secret_entry', null, {
    key: GOOGLE_ANALYTICS_SERVICE_ACCOUNT_SECRET_KEY,
    change: 'removed',
  });
  return noCredentials();
}

// ---------------------------------------------------------------------------
// Google API access
// ---------------------------------------------------------------------------

/** A failure talking to Google, with a code and a message that are safe to show an admin. */
export class GoogleApiError extends Error {
  constructor(public readonly code: string, public readonly httpStatus: number | null, message: string) {
    super(message);
    this.name = 'GoogleApiError';
  }
}

const SAFE_MESSAGES: Readonly<Record<string, string>> = Object.freeze({
  network_error: 'Google could not be reached from the server. Check the server\'s outbound internet access and try again.',
  timeout: 'Google did not answer in time. Try again.',
  credentials_rejected: 'Google rejected the service-account key. It may have been deleted or disabled in Google Cloud. Create a new key and upload it.',
  permission_denied: 'The service account is not allowed to read this property. In Google Analytics → Admin → Property access management, add the service account\'s e-mail address with the Viewer role.',
  api_disabled: 'The Google Analytics Data API is not enabled for the service account\'s Google Cloud project. Enable it in Google Cloud → APIs & Services, wait a few minutes, and try again.',
  property_not_found: 'Google has no property with this Property ID. Use the numeric ID from Google Analytics → Admin → Property details (not the Measurement ID).',
  quota_exceeded: 'Google\'s request limit for this property was reached. Try again later.',
  invalid_request: 'Google did not accept the request. This is a problem in WMPC, not in your settings.',
  google_error: 'Google returned an error. Try again later.',
});

function safeMessage(code: string): string {
  return SAFE_MESSAGES[code] ?? SAFE_MESSAGES.google_error;
}

/** Map a Google error response to one of our own codes. Google's wording is never passed on. */
export function classifyGoogleError(status: number, body: unknown): string {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  // OAuth token endpoint: { error: 'invalid_grant', error_description: '…' }.
  // A 5xx there is Google's outage, not a verdict on the key.
  if (typeof record.error === 'string') return status >= 500 ? 'google_error' : 'credentials_rejected';
  const error = record.error && typeof record.error === 'object' ? (record.error as Record<string, unknown>) : {};
  const googleStatus = typeof error.status === 'string' ? error.status : '';
  const details = Array.isArray(error.details) ? error.details : [];
  const reasons = details.map((detail) => (detail && typeof detail === 'object' ? String((detail as Record<string, unknown>).reason ?? '') : ''));
  if (reasons.includes('SERVICE_DISABLED') || reasons.includes('ACCESS_NOT_CONFIGURED')) return 'api_disabled';
  if (status === 401 || googleStatus === 'UNAUTHENTICATED') return 'credentials_rejected';
  if (status === 403 || googleStatus === 'PERMISSION_DENIED') return 'permission_denied';
  if (status === 404 || googleStatus === 'NOT_FOUND') return 'property_not_found';
  if (status === 429 || googleStatus === 'RESOURCE_EXHAUSTED') return 'quota_exceeded';
  if (status === 400 || googleStatus === 'INVALID_ARGUMENT') return 'invalid_request';
  return 'google_error';
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

/**
 * The signed assertion exchanged for an access token (RFC 7523). Its audience
 * is always Google's real token endpoint, so it is useless anywhere else.
 */
export function buildServiceAccountAssertion(account: ServiceAccount, now: Date = new Date()): string {
  const header = { alg: 'RS256', typ: 'JWT', ...(account.private_key_id ? { kid: account.private_key_id } : {}) };
  const issuedAt = Math.floor(now.getTime() / 1000);
  const claims = { iss: account.client_email, scope: GOOGLE_ANALYTICS_SCOPE, aud: GOOGLE_TOKEN_URL, iat: issuedAt, exp: issuedAt + 3600 };
  const unsigned = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(account.private_key);
  return `${unsigned}.${base64url(signature)}`;
}

async function requestJson(deps: GoogleDeps, url: string, init: RequestInit): Promise<{ status: number; ok: boolean; body: unknown }> {
  const doFetch: GoogleFetch = deps.fetch ?? ((target, options) => fetch(target, options));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    // Never follow a redirect: a bearer token must not travel to another host.
    const response = await doFetch(url, { ...init, redirect: 'error', signal: controller.signal });
    const text = await response.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = null; }
    return { status: response.status, ok: response.ok, body };
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    throw new GoogleApiError(aborted ? 'timeout' : 'network_error', null, safeMessage(aborted ? 'timeout' : 'network_error'));
  } finally {
    clearTimeout(timer);
  }
}

let cachedToken: { for: string; token: string; expiresAt: number } | null = null;

export function forgetAccessToken(): void {
  cachedToken = null;
}

/** An access token for the service account, kept in this process's memory until shortly before it expires. */
export async function getAccessToken(account: ServiceAccount, deps: GoogleDeps = {}): Promise<string> {
  const now = deps.now ?? new Date();
  const endpoints = googleEndpoints(deps.env);
  const cacheKey = `${endpoints.token}|${account.client_email}|${account.private_key_id ?? ''}`;
  if (cachedToken && cachedToken.for === cacheKey && cachedToken.expiresAt > now.getTime() + 60_000) return cachedToken.token;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: buildServiceAccountAssertion(account, now),
  });
  const response = await requestJson(deps, endpoints.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const record = response.body && typeof response.body === 'object' ? (response.body as Record<string, unknown>) : {};
  if (!response.ok || typeof record.access_token !== 'string' || record.access_token === '') {
    const code = response.ok ? 'google_error' : classifyGoogleError(response.status, response.body);
    throw new GoogleApiError(code, response.status, safeMessage(code));
  }
  const lifetime = typeof record.expires_in === 'number' && record.expires_in > 0 ? record.expires_in : 3600;
  cachedToken = { for: cacheKey, token: record.access_token, expiresAt: now.getTime() + lifetime * 1000 };
  return record.access_token;
}

async function googleCall(deps: GoogleDeps, token: string, method: 'GET' | 'POST', url: string, payload?: unknown): Promise<Record<string, unknown>> {
  const response = await requestJson(deps, url, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
  });
  if (!response.ok) {
    const code = classifyGoogleError(response.status, response.body);
    if (code === 'credentials_rejected') forgetAccessToken();
    throw new GoogleApiError(code, response.status, safeMessage(code));
  }
  return response.body && typeof response.body === 'object' ? (response.body as Record<string, unknown>) : {};
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export interface ReportTable {
  columns: Array<{ name: string; kind: 'dimension' | 'metric' }>;
  rows: string[][];
}

/** Flatten a Data API report response into columns and rows of strings. Pure. */
export function toReportTable(body: Record<string, unknown>): ReportTable {
  const headers = (key: string) => (Array.isArray(body[key]) ? (body[key] as unknown[]) : [])
    .map((header) => (header && typeof header === 'object' ? String((header as Record<string, unknown>).name ?? '') : ''));
  const dimensions = headers('dimensionHeaders');
  const metrics = headers('metricHeaders');
  const values = (row: Record<string, unknown>, key: string, count: number) => {
    const list = Array.isArray(row[key]) ? (row[key] as unknown[]) : [];
    return Array.from({ length: count }, (_unused, index) => {
      const cell = list[index];
      return cell && typeof cell === 'object' ? String((cell as Record<string, unknown>).value ?? '') : '';
    });
  };
  const rows = (Array.isArray(body.rows) ? (body.rows as unknown[]) : [])
    .filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
    .map((row) => [...values(row, 'dimensionValues', dimensions.length), ...values(row, 'metricValues', metrics.length)]);
  return {
    columns: [
      ...dimensions.map((name) => ({ name, kind: 'dimension' as const })),
      ...metrics.map((name) => ({ name, kind: 'metric' as const })),
    ],
    rows,
  };
}

interface SectionRequest {
  dimensions?: string[];
  metrics: string[];
  orderByMetricDesc?: string;
  orderByDimension?: string;
  limit?: number;
}

/**
 * The reports the dashboard shows. Each is requested on its own, so one that
 * Google rejects is shown as unavailable without hiding the others.
 */
export const GOOGLE_ANALYTICS_REPORT_SECTIONS: Readonly<Record<string, SectionRequest>> = Object.freeze({
  totals: { metrics: ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'eventCount', 'engagementRate'] },
  timeline: { dimensions: ['date'], metrics: ['activeUsers', 'sessions', 'screenPageViews'], orderByDimension: 'date', limit: 100 },
  pages: { dimensions: ['pagePath'], metrics: ['screenPageViews', 'activeUsers'], orderByMetricDesc: 'screenPageViews', limit: 15 },
  channels: { dimensions: ['sessionDefaultChannelGroup'], metrics: ['sessions', 'activeUsers'], orderByMetricDesc: 'sessions', limit: 10 },
  countries: { dimensions: ['country'], metrics: ['activeUsers', 'sessions'], orderByMetricDesc: 'activeUsers', limit: 10 },
  devices: { dimensions: ['deviceCategory'], metrics: ['activeUsers', 'sessions'], orderByMetricDesc: 'activeUsers', limit: 5 },
  events: { dimensions: ['eventName'], metrics: ['eventCount', 'totalUsers'], orderByMetricDesc: 'eventCount', limit: 30 },
  // Event-scoped metrics only: Google rejects a request that mixes them with item-scoped ones.
  ecommerce: { metrics: ['ecommercePurchases', 'purchaseRevenue', 'addToCarts', 'checkouts'] },
});

export const GOOGLE_ANALYTICS_REPORT_RANGES = [7, 28, 90] as const;
export type GoogleAnalyticsReportRange = (typeof GOOGLE_ANALYTICS_REPORT_RANGES)[number];

function reportBody(section: SectionRequest, days: number): Record<string, unknown> {
  return {
    dateRanges: [{ startDate: `${days - 1}daysAgo`, endDate: 'today' }],
    metrics: section.metrics.map((name) => ({ name })),
    ...(section.dimensions ? { dimensions: section.dimensions.map((name) => ({ name })) } : {}),
    ...(section.orderByMetricDesc ? { orderBys: [{ metric: { metricName: section.orderByMetricDesc }, desc: true }] } : {}),
    ...(section.orderByDimension ? { orderBys: [{ dimension: { dimensionName: section.orderByDimension } }] } : {}),
    ...(section.limit ? { limit: String(section.limit) } : {}),
  };
}

export type ReportSection = ({ ok: true } & ReportTable) | { ok: false; code: string; message: string };

export type GoogleAnalyticsReport =
  | { available: false; reason: string; message: string }
  | {
      available: true;
      propertyId: string;
      days: number;
      generatedAt: string;
      /** True when these figures were read from Google earlier and reused. */
      cached: boolean;
      /** True when the figures came from a local stand-in, not from Google (never in production). */
      standIn: boolean;
      /** The property's own reporting currency and time zone, as Google reports them. */
      currencyCode: string | null;
      timeZone: string | null;
      sections: Record<string, ReportSection>;
      /** Active users in the last 30 minutes, from Google's Realtime report. */
      realtime: { ok: true; activeUsers: number } | { ok: false; code: string; message: string };
    };

const reportCache = new Map<string, { at: number; value: GoogleAnalyticsReport }>();
/** Loads in progress, so two admins opening the dashboard together share one set of requests. */
const reportsInFlight = new Map<string, Promise<GoogleAnalyticsReport>>();

export function clearReportCache(): void {
  reportCache.clear();
  reportsInFlight.clear();
}

function unavailable(reason: string, message: string): GoogleAnalyticsReport {
  return { available: false, reason, message };
}

function sectionFailure(error: unknown): { ok: false; code: string; message: string } {
  if (error instanceof GoogleApiError) return { ok: false, code: error.code, message: error.message };
  return { ok: false, code: 'google_error', message: safeMessage('google_error') };
}

function metricNumber(table: ReportTable, metric: string): number {
  const index = table.columns.findIndex((column) => column.name === metric);
  const value = index >= 0 ? Number(table.rows[0]?.[index]) : Number.NaN;
  return Number.isFinite(value) ? value : 0;
}

/**
 * Run tasks a few at a time, keeping their order. Google limits how many
 * requests a property may have in flight; the dashboard stays well under it
 * even when several admins load different date ranges at once.
 */
async function inBatches<T, R>(items: readonly T[], size: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let index = 0; index < items.length; index += size) {
    results.push(...await Promise.all(items.slice(index, index + size).map(task)));
  }
  return results;
}

const REPORT_CONCURRENCY = 3;

async function loadReport(
  days: GoogleAnalyticsReportRange,
  propertyId: string,
  account: ServiceAccount,
  endpoints: GoogleEndpoints,
  now: Date,
  deps: GoogleDeps,
): Promise<GoogleAnalyticsReport> {
  let token: string;
  try {
    token = await getAccessToken(account, deps);
  } catch (error) {
    const failure = sectionFailure(error);
    return unavailable(failure.code, failure.message);
  }

  const property = `properties/${propertyId}`;
  let currencyCode: string | null = null;
  let timeZone: string | null = null;
  const entries = await inBatches(Object.entries(GOOGLE_ANALYTICS_REPORT_SECTIONS), REPORT_CONCURRENCY, async ([name, section]): Promise<[string, ReportSection]> => {
    try {
      const body = await googleCall(deps, token, 'POST', `${endpoints.data}/v1beta/${property}:runReport`, reportBody(section, days));
      const metadata = body.metadata && typeof body.metadata === 'object' ? (body.metadata as Record<string, unknown>) : {};
      if (typeof metadata.currencyCode === 'string') currencyCode = metadata.currencyCode;
      if (typeof metadata.timeZone === 'string') timeZone = metadata.timeZone;
      return [name, { ok: true, ...toReportTable(body) }];
    } catch (error) {
      return [name, sectionFailure(error)];
    }
  });
  const sections = Object.fromEntries(entries);

  // Every section failing the same way means the connection itself is the problem.
  const failures = entries.map(([, section]) => section).filter((section): section is { ok: false; code: string; message: string } => !section.ok);
  if (failures.length === entries.length) return unavailable(failures[0].code, failures[0].message);

  let realtime: { ok: true; activeUsers: number } | { ok: false; code: string; message: string };
  try {
    const body = await googleCall(deps, token, 'POST', `${endpoints.data}/v1beta/${property}:runRealtimeReport`, { metrics: [{ name: 'activeUsers' }] });
    realtime = { ok: true, activeUsers: metricNumber(toReportTable(body), 'activeUsers') };
  } catch (error) {
    realtime = sectionFailure(error);
  }

  return {
    available: true,
    propertyId,
    days,
    generatedAt: now.toISOString(),
    cached: false,
    standIn: endpoints.standIn,
    currencyCode,
    timeZone,
    sections,
    realtime,
  };
}

/**
 * Read the dashboard figures for the configured property. Aggregates only —
 * the Data API returns no per-person rows for these requests — reused for
 * five minutes within this process.
 */
export async function getGoogleAnalyticsReport(days: GoogleAnalyticsReportRange, deps: GoogleDeps = {}): Promise<GoogleAnalyticsReport> {
  const settings = await getGoogleAnalyticsSettings();
  if (!isValidPropertyId(settings.propertyId)) {
    return unavailable('property_id_missing', 'Enter the numeric GA4 Property ID in Settings → Integrations → Google Analytics to see reports here.');
  }
  // Always asked first, even when figures are cached: once the key has been
  // removed, no pod keeps showing reports from memory.
  const stored = await readStoredKey();
  if (stored.state === 'unreadable') return unavailable('credentials_unreadable', UNREADABLE_KEY_MESSAGE);
  if (stored.state === 'none') {
    return unavailable('credentials_missing', 'Upload a service-account key in Settings → Integrations → Google Analytics to see reports here.');
  }

  const now = deps.now ?? new Date();
  const endpoints = googleEndpoints(deps.env);
  const cacheKey = `${endpoints.data}|${settings.propertyId}|${stored.account.client_email}|${stored.account.private_key_id ?? ''}|${days}`;
  const hit = reportCache.get(cacheKey);
  if (hit && now.getTime() - hit.at < REPORT_CACHE_TTL_MS && hit.value.available) return { ...hit.value, cached: true };

  const running = reportsInFlight.get(cacheKey);
  if (running) return running;

  const load = loadReport(days, settings.propertyId, stored.account, endpoints, now, deps)
    .then((report) => {
      // Only a usable report is kept: a failure is retried on the next request.
      if (report.available && reportsInFlight.get(cacheKey) === load) {
        if (reportCache.size >= REPORT_CACHE_MAX_ENTRIES) reportCache.clear();
        reportCache.set(cacheKey, { at: now.getTime(), value: report });
      }
      return report;
    })
    .finally(() => {
      if (reportsInFlight.get(cacheKey) === load) reportsInFlight.delete(cacheKey);
    });
  reportsInFlight.set(cacheKey, load);
  return load;
}

// ---------------------------------------------------------------------------
// Test connection
// ---------------------------------------------------------------------------

export interface GoogleAnalyticsTestStep {
  step: 'credentials' | 'data_api' | 'stream' | 'realtime' | 'page_change_tracking';
  /** `null` = the step could not run, or could not reach a conclusion. */
  ok: boolean | null;
  message: string;
}

export interface GoogleAnalyticsTestResult {
  outcome: GoogleAnalyticsTestOutcome;
  steps: GoogleAnalyticsTestStep[];
  /** True when a local stand-in answered instead of Google (never in production). */
  standIn: boolean;
  settings: GoogleAnalyticsAdminView;
}

function failed(code: string, message: string): GoogleAnalyticsTestOutcome {
  return { ok: false, code, message, apiReached: false, streamMatched: null, deliverySeen: false };
}

export interface GoogleWebStream {
  measurementId: string;
  /** Numeric id from the stream's resource name, or `null` if it could not be read. */
  streamId: string | null;
}

/** The property's web data streams, from the Admin API. */
export async function listWebStreams(deps: GoogleDeps, token: string, endpoints: GoogleEndpoints, propertyId: string): Promise<GoogleWebStream[]> {
  const body = await googleCall(deps, token, 'GET', `${endpoints.admin}/v1beta/properties/${propertyId}/dataStreams?pageSize=200`);
  const streams = Array.isArray(body.dataStreams) ? (body.dataStreams as unknown[]) : [];
  const out: GoogleWebStream[] = [];
  for (const stream of streams) {
    if (!stream || typeof stream !== 'object') continue;
    const record = stream as Record<string, unknown>;
    const web = record.webStreamData && typeof record.webStreamData === 'object' ? (record.webStreamData as Record<string, unknown>) : null;
    if (!web || typeof web.measurementId !== 'string') continue;
    // Resource name: properties/{property}/dataStreams/{stream}
    const streamId = typeof record.name === 'string' ? (record.name.match(/\/dataStreams\/(\d+)$/)?.[1] ?? null) : null;
    out.push({ measurementId: web.measurementId, streamId });
  }
  return out;
}

/**
 * Is Google's own "Page changes based on browser history events" option on
 * for this web stream? Read from the Admin API's enhanced-measurement settings
 * (a v1alpha resource). `true` only when enhanced measurement as a whole and
 * the page-change option are both on; `null` when the answer does not say.
 */
export async function readGooglePageChangeTracking(deps: GoogleDeps, token: string, endpoints: GoogleEndpoints, propertyId: string, streamId: string): Promise<boolean | null> {
  const body = await googleCall(deps, token, 'GET', `${endpoints.admin}/v1alpha/properties/${propertyId}/dataStreams/${streamId}/enhancedMeasurementSettings`);
  if (body.streamEnabled === false) return false;
  if (typeof body.pageChangesEnabled !== 'boolean') return null;
  return body.pageChangesEnabled;
}

export interface RealtimeActivity {
  /** Active users in the last 30 minutes across the whole property. */
  propertyActiveUsers: number;
  /** Active users per data stream id, or `null` when Google did not give a per-stream breakdown. */
  byStream: ReadonlyMap<string, number> | null;
}

/**
 * Activity in the last 30 minutes, per data stream when Google will say.
 * A property can hold several streams (another website, an app); only a
 * per-stream figure can be attributed to a Measurement ID. If Google does not
 * accept the per-stream request, the property-wide figure is read instead and
 * is reported as exactly that.
 */
export async function readRealtimeActivity(deps: GoogleDeps, token: string, endpoints: GoogleEndpoints, propertyId: string): Promise<RealtimeActivity> {
  const url = `${endpoints.data}/v1beta/properties/${propertyId}:runRealtimeReport`;
  try {
    const table = toReportTable(await googleCall(deps, token, 'POST', url, { dimensions: [{ name: 'streamId' }], metrics: [{ name: 'activeUsers' }] }));
    const streamColumn = table.columns.findIndex((column) => column.name === 'streamId');
    const usersColumn = table.columns.findIndex((column) => column.name === 'activeUsers');
    // Each row must name its stream; without that the figure cannot be attributed.
    if (table.rows.length > 0 && (streamColumn < 0 || usersColumn < 0)) throw new GoogleApiError('invalid_request', null, safeMessage('invalid_request'));
    const byStream = new Map<string, number>();
    let propertyActiveUsers = 0;
    for (const row of table.rows) {
      const users = Number(row[usersColumn]);
      if (!Number.isFinite(users) || users <= 0) continue;
      byStream.set(row[streamColumn], (byStream.get(row[streamColumn]) ?? 0) + users);
      propertyActiveUsers += users;
    }
    return { propertyActiveUsers, byStream };
  } catch (error) {
    if (!(error instanceof GoogleApiError) || error.code !== 'invalid_request') throw error;
    const table = toReportTable(await googleCall(deps, token, 'POST', url, { metrics: [{ name: 'activeUsers' }] }));
    return { propertyActiveUsers: metricNumber(table, 'activeUsers'), byStream: null };
  }
}

/**
 * Check, from the server, how far the connection to Google actually goes, and
 * store the outcome with the settings. Runs five steps and reports each:
 *   1. credentials — Google accepts the service-account key;
 *   2. data_api    — the Data API answers for the configured property;
 *   3. stream      — the Measurement ID is a web stream of that property;
 *   4. realtime    — Google recorded activity on that stream in the last 30 min;
 *   5. page_change_tracking — Google's own page-change tracking is off for the
 *      stream (while it is on, Google's tag sends extra page views with full
 *      page addresses that WMPC cannot clean). A finding, not a pass/fail of
 *      the connection: it is reported and stored, and shown as a warning.
 * A step that cannot reach a conclusion is reported as inconclusive (`null`),
 * never as passed. "Receiving" requires steps 3 and 4 to both be positive:
 * activity that cannot be tied to this Measurement ID's stream does not count.
 */
export async function testGoogleAnalyticsConnection(adminId: number, deps: GoogleDeps = {}): Promise<GoogleAnalyticsTestResult> {
  const settings = await getGoogleAnalyticsSettings();
  const tested = { measurementId: settings.measurementId, propertyId: settings.propertyId };
  const endpoints = googleEndpoints(deps.env);
  const steps: GoogleAnalyticsTestStep[] = [];
  let outcome: GoogleAnalyticsTestOutcome;

  const stored = await readStoredKey();
  if (!isValidMeasurementId(settings.measurementId)) {
    outcome = failed('measurement_id_missing', 'Save a Measurement ID first.');
  } else if (!isValidPropertyId(settings.propertyId)) {
    outcome = failed('property_id_missing', 'Enter the numeric GA4 Property ID to test the connection. Without it the site can still send data to Google, but nothing here can confirm that it arrives.');
  } else if (stored.state === 'unreadable') {
    outcome = failed('credentials_unreadable', UNREADABLE_KEY_MESSAGE);
  } else if (stored.state === 'none') {
    outcome = failed('credentials_missing', 'Upload a service-account key to test the connection. Without it the site can still send data to Google, but nothing here can confirm that it arrives.');
  } else {
    const { measurementId, propertyId } = settings;
    try {
      const token = await getAccessToken(stored.account, deps);
      steps.push({ step: 'credentials', ok: true, message: 'Google accepted the service-account key.' });

      await googleCall(deps, token, 'POST', `${endpoints.data}/v1beta/properties/${propertyId}:runReport`, {
        dateRanges: [{ startDate: '6daysAgo', endDate: 'today' }],
        metrics: [{ name: 'activeUsers' }],
        limit: '1',
      });
      steps.push({ step: 'data_api', ok: true, message: `Google's Data API answered for property ${propertyId}.` });

      // Step 3 — does the Measurement ID belong to this property?
      let streamMatched: boolean | null = null;
      let streamId: string | null = null;
      let streamMessage: string;
      try {
        const streams = await listWebStreams(deps, token, endpoints, propertyId);
        const match = streams.find((stream) => stream.measurementId === measurementId);
        streamMatched = match !== undefined;
        streamId = match?.streamId ?? null;
        streamMessage = streamMatched
          ? `${measurementId} is a web data stream of this property.`
          : `${measurementId} is not a web data stream of property ${propertyId}. The site would send its data to a different property than the one read here.`;
      } catch (error) {
        const failure = sectionFailure(error);
        // A mismatch found by an earlier test is still the last thing known.
        if (settings.verification.streamMatched === false) {
          streamMatched = false;
          streamMessage = `An earlier test found that ${measurementId} is not a web data stream of property ${propertyId}, and this test could not check again (${failure.code}).`;
        } else {
          streamMessage = `Could not check that ${measurementId} belongs to this property (${failure.code}). Enable the Google Analytics Admin API in the service account's Google Cloud project to allow this check, or compare the two IDs yourself in Google Analytics → Admin → Data streams.`;
        }
      }
      steps.push({ step: 'stream', ok: streamMatched, message: streamMessage });

      // Step 4 — did Google record activity on THAT stream?
      let deliverySeen = false;
      let unattributedActivity = false;
      let realtimeRead = true;
      try {
        const activity = await readRealtimeActivity(deps, token, endpoints, propertyId);
        const onStream = streamMatched === true && streamId !== null && activity.byStream !== null ? (activity.byStream.get(streamId) ?? 0) : null;
        if (onStream !== null && onStream > 0) {
          deliverySeen = true;
          steps.push({ step: 'realtime', ok: true, message: `Google's Realtime report shows activity on ${measurementId}'s stream in the last 30 minutes. It cannot show which site sent it: confirm this site in DebugView.` });
        } else if (onStream === 0 && activity.propertyActiveUsers > 0) {
          steps.push({ step: 'realtime', ok: false, message: `The property shows activity in the last 30 minutes, but none of it on ${measurementId}'s stream.` });
        } else if (activity.propertyActiveUsers > 0) {
          unattributedActivity = true;
          steps.push({ step: 'realtime', ok: null, message: `The property shows activity in the last 30 minutes, but it could not be tied to ${measurementId}'s stream, so it does not confirm that this site's data is arriving.` });
        } else {
          steps.push({ step: 'realtime', ok: false, message: 'Google\'s Realtime report shows no activity in the last 30 minutes. Open the site in another browser, accept analytics cookies, browse a few pages, and test again.' });
        }
      } catch (error) {
        const failure = sectionFailure(error);
        realtimeRead = false;
        steps.push({ step: 'realtime', ok: null, message: `The Realtime report could not be read (${failure.code}), so it is not known whether data arrived recently.` });
      }

      // Step 5 — is Google's own page-change tracking off for the stream?
      let googlePageChangeTracking: boolean | null = null;
      const manualCheck = 'In Google Analytics → Admin → Data streams → your web stream → Enhanced measurement → Page views → advanced settings, make sure "Page changes based on browser history events" is switched off.';
      if (streamMatched === true && streamId !== null) {
        try {
          googlePageChangeTracking = await readGooglePageChangeTracking(deps, token, endpoints, propertyId, streamId);
        } catch {
          googlePageChangeTracking = null;
        }
      }
      if (streamMatched !== false) {
        steps.push(googlePageChangeTracking === false
          ? { step: 'page_change_tracking', ok: true, message: 'Google\'s own page-change tracking is off for this stream: only the page views WMPC sends are recorded.' }
          : googlePageChangeTracking === true
            ? { step: 'page_change_tracking', ok: false, message: `Google's own page-change tracking is ON for this stream. Google's tag will record an extra page view on every navigation, with the page's full address, which WMPC cannot clean. ${manualCheck}` }
            : { step: 'page_change_tracking', ok: null, message: `Could not check Google's own page-change tracking for this stream. ${manualCheck}` });
      }

      if (streamMatched === false) {
        outcome = { ok: false, code: 'stream_mismatch', message: streamMessage, apiReached: true, streamMatched, deliverySeen: false };
      } else if (deliverySeen) {
        outcome = { ok: true, code: 'receiving', message: `Connected. Google recorded activity on ${measurementId}'s stream in the last 30 minutes.`, apiReached: true, streamMatched, deliverySeen, googlePageChangeTracking };
      } else if (unattributedActivity) {
        outcome = { ok: true, code: 'connected_activity_unattributed', message: `Connected to the property. It shows activity in the last 30 minutes, but that activity could not be tied to ${measurementId}.`, apiReached: true, streamMatched, deliverySeen, googlePageChangeTracking };
      } else if (!realtimeRead) {
        outcome = { ok: true, code: 'connected_realtime_unavailable', message: 'Connected to the property. The Realtime report could not be read, so it is not known whether data arrived recently.', apiReached: true, streamMatched, deliverySeen, googlePageChangeTracking };
      } else {
        outcome = { ok: true, code: 'connected_no_recent_data', message: `Connected to the property. Google has not recorded activity on ${measurementId}'s stream in the last 30 minutes.`, apiReached: true, streamMatched, deliverySeen, googlePageChangeTracking };
      }
    } catch (error) {
      const failure = sectionFailure(error);
      const step = steps.length === 0 ? 'credentials' : 'data_api';
      steps.push({ step, ok: false, message: failure.message });
      outcome = failed(failure.code, failure.message);
    }
  }

  const view = await recordGoogleAnalyticsVerification(adminId, tested, outcome, deps.now ?? new Date());
  return { outcome, steps, standIn: endpoints.standIn, settings: view };
}
