'use client';

// ============================================================
// WMPC — Google Analytics: configuration, account consent and the purchase /
// refund sync.
//
// The browser never decides that a purchase happened. It asks the server
// "which of my events may I report?" and hands on what comes back. The server
// derives the answer from stored records (an order the payment layer marked
// paid, a completed refund) and releases each one exactly once, so a refresh,
// a second tab, another device, a payment retry or a webhook replay cannot
// produce a duplicate.
//
// The same isolation rules as the other measurement integration, written out
// here so that neither depends on the other:
//   • its own `fetch`, not the shared API client, so a failed tracking
//     request can never trigger a token refresh or a redirect to /login;
//   • every exported function swallows its errors;
//   • sign-up, checkout and booking code do not import it.
// ============================================================

import {
  getAnalyticsConsent,
  getAnalyticsConsentRecord,
  getAnalyticsConsentSubject,
  setAnalyticsConsent,
  type AnalyticsConsentSubject,
} from './consent';
import { DISABLED_GOOGLE_ANALYTICS_CONFIG, normalizeGoogleAnalyticsConfig, type GoogleAnalyticsConfig } from './config';
import { parseReleasedEvent } from './events';
import { googleTagReady } from './gtag';
import { ANALYTICS_CONSENT_NOTICE_VERSION } from './noticeVersion';
import { canReportPurchases, dispatchReleasedEvent } from './tracker';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
const CONFIG_PATH = '/analytics/google-analytics/config';
const CLAIM_PATH = '/analytics/google-analytics/events/claim';
const CONSENT_PATH = '/consent-center/consents';
/**
 * Consent Center type for this purpose only. Not `marketing` (messages) and
 * not the advertising-measurement purpose: each is asked for, stored and
 * withdrawn on its own.
 */
export const GOOGLE_ANALYTICS_CONSENT_TYPE = 'google_analytics_measurement';

/** Wait this long after a trigger so the server has finished its own write. */
const SYNC_DEBOUNCE_MS = 1_500;
/** Never ask the server more often than this. */
const SYNC_MIN_INTERVAL_MS = 15_000;
const REQUEST_TIMEOUT_MS = 10_000;

/**
 * What the Consent Center holds for the signed-in account:
 *  - granted   — a current "Allow";
 *  - withdrawn — revoked or expired, on this or any other device;
 *  - outdated  — an "Allow" given under an older notice;
 *  - none      — no record;
 *  - unknown   — it could not be checked.
 */
export type AnalyticsAccountConsentState = 'granted' | 'withdrawn' | 'outdated' | 'none' | 'unknown';

export interface GoogleAnalyticsConfigAnswer {
  config: GoogleAnalyticsConfig;
  /**
   * True when the server itself answered, on or off. False when it could not
   * be asked — which also reads as "disabled", but is no reason to remove
   * anything from the browser.
   */
  answered: boolean;
}

let configPromise: Promise<GoogleAnalyticsConfigAnswer> | null = null;
/** Consent writes for the account, in the order they were made. Reads wait for them. */
let consentWrites: Promise<void> = Promise.resolve();
/** The server's answer about one account's consent, kept for this page. */
let accountCheck: { subject: AnalyticsConsentSubject; state: Promise<AnalyticsAccountConsentState> } | null = null;
let syncInFlight: Promise<number> | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastSyncAt = 0;
let sessionActive = false;

function accessToken(): string | null {
  try { return window.localStorage.getItem('wmpc_access_token'); } catch { return null; }
}

function requestHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const tenantId = window.localStorage.getItem('wmpc_tenant_id');
    if (tenantId && tenantId.trim()) headers['X-Tenant-ID'] = tenantId.trim();
  } catch { /* privacy mode */ }
  return headers;
}

async function request(path: string, init: { method: 'GET' | 'POST'; token?: string | null; body?: unknown }): Promise<unknown> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: init.method,
      headers: requestHeaders(init.token ?? null),
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      credentials: 'omit',
      signal: controller?.signal,
    });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    return payload && typeof payload === 'object' ? (payload as { data?: unknown }).data ?? null : null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * The public configuration, fetched once per page load. Never rejects: any
 * failure means "disabled".
 */
export function loadGoogleAnalyticsConfig(force = false): Promise<GoogleAnalyticsConfigAnswer> {
  const unanswered: GoogleAnalyticsConfigAnswer = { config: DISABLED_GOOGLE_ANALYTICS_CONFIG, answered: false };
  if (typeof window === 'undefined') return Promise.resolve(unanswered);
  if (!configPromise || force) {
    configPromise = request(CONFIG_PATH, { method: 'GET' })
      .then((raw): GoogleAnalyticsConfigAnswer => ({
        config: normalizeGoogleAnalyticsConfig(raw),
        answered: raw !== null && typeof raw === 'object' && typeof (raw as { enabled?: unknown }).enabled === 'boolean',
      }))
      .catch(() => unanswered);
  }
  return configPromise;
}

/** Tell the sync engine whether a server-verified account is signed in. */
export function setGoogleAnalyticsSessionActive(active: boolean): void {
  sessionActive = active;
}

function consentBody(status: 'GRANTED' | 'REVOKED'): Record<string, unknown> {
  // `version` is the consent notice that was on screen; the Consent Center
  // stamps the time itself.
  return { consentType: GOOGLE_ANALYTICS_CONSENT_TYPE, status, version: ANALYTICS_CONSENT_NOTICE_VERSION, source: 'user' };
}

/**
 * Consent writes go to the server one at a time, in the order the person made
 * them, and anything that reads the account's consent waits for them. Without
 * this an "Allow" could be overtaken by a request that still sees the earlier
 * withdrawal, and be undone by it.
 *
 * Best-effort and never rejects: the device-level choice already applies here,
 * and the server re-checks consent on every claim.
 */
function queueConsentWrite(write: () => Promise<void>): Promise<void> {
  // What was known about the account is about to change.
  accountCheck = null;
  consentWrites = consentWrites.then(write).catch(() => undefined);
  return consentWrites;
}

/**
 * Record the signed-in account's explicit "Allow" in the Consent Center, with
 * the notice version it was given under. Call it only for a choice that this
 * account itself made on this device.
 *
 * `replaceOutdated` is for an account whose stored consent predates the
 * current notice: the Consent Center does not re-grant a consent that is
 * already granted, so the old one is withdrawn first and the new one stored.
 */
export function recordAnalyticsConsentGrant(options: { replaceOutdated?: boolean } = {}): Promise<void> {
  return queueConsentWrite(async () => {
    const token = accessToken();
    if (!token) return;
    if (options.replaceOutdated) await request(CONSENT_PATH, { method: 'POST', token, body: consentBody('REVOKED') });
    await request(CONSENT_PATH, { method: 'POST', token, body: consentBody('GRANTED') });
  });
}

/**
 * Record a withdrawal against the signed-in account. This is account-wide:
 * the server then releases nothing to any device. Best-effort.
 */
export function recordAnalyticsConsentWithdrawal(): Promise<void> {
  return queueConsentWrite(async () => {
    const token = accessToken();
    if (!token) return;
    await request(CONSENT_PATH, { method: 'POST', token, body: consentBody('REVOKED') });
  });
}

/** Read the Consent Center's answer for this purpose out of the account's consent list. */
export function parseAnalyticsAccountConsent(raw: unknown, now: number = Date.now()): AnalyticsAccountConsentState {
  if (!Array.isArray(raw)) return 'unknown';
  let latest: { id: number; status: unknown; version: unknown; expiresAt: unknown } | null = null;
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (row.consent_type !== GOOGLE_ANALYTICS_CONSENT_TYPE) continue;
    const id = typeof row.id === 'number' ? row.id : 0;
    if (!latest || id > latest.id) latest = { id, status: row.status, version: row.version, expiresAt: row.expires_at };
  }
  if (!latest) return 'none';
  if (latest.status !== 'GRANTED') return 'withdrawn';
  if (latest.expiresAt !== null && latest.expiresAt !== undefined) {
    const expires = typeof latest.expiresAt === 'string' ? Date.parse(latest.expiresAt) : Number.NaN;
    // An expiry that cannot be read is treated as passed.
    if (!Number.isFinite(expires) || expires < now) return 'withdrawn';
  }
  return typeof latest.version === 'number' && latest.version >= ANALYTICS_CONSENT_NOTICE_VERSION ? 'granted' : 'outdated';
}

/**
 * Ask the server what the signed-in account's consent is. Asked once per page
 * and account; asked again after a consent change, a change of account, or a
 * failed attempt. Never rejects.
 */
export function loadAnalyticsAccountConsentState(): Promise<AnalyticsAccountConsentState> {
  const subject = getAnalyticsConsentSubject();
  if (typeof window === 'undefined' || subject === null || subject === 'anon') return Promise.resolve('unknown');
  if (accountCheck && accountCheck.subject === subject) return accountCheck.state;
  const state: Promise<AnalyticsAccountConsentState> = consentWrites
    .then(async () => {
      const token = accessToken();
      if (!token) return 'unknown' as const;
      return parseAnalyticsAccountConsent(await request(CONSENT_PATH, { method: 'GET', token }));
    })
    .catch(() => 'unknown' as const);
  accountCheck = { subject, state };
  // A failed check is not remembered: the next attempt asks again.
  void state.then((value) => { if (value === 'unknown') accountCheck = null; });
  return state;
}

/**
 * May the person using this browser be measured?
 *
 *  • A visitor who is not signed in: their choice on this device is all there is.
 *  • A signed-in account: its choice on this device AND the account-wide
 *    choice. The server is asked first, so a withdrawal made on another device
 *    keeps Google's script from loading here at all — and turns this device
 *    off. If the server cannot be asked, the answer is no.
 *
 * Never rejects.
 */
export async function resolveAnalyticsPermission(config: GoogleAnalyticsConfig): Promise<boolean> {
  try {
    // Nobody known yet means no consent, so that case ends here too.
    if (!config.enabled || getAnalyticsConsent() !== 'granted') return false;
    const subject = getAnalyticsConsentSubject();
    if (subject === 'anon') return true;
    const account = await loadAnalyticsAccountConsentState();
    // Someone else took over the browser while the server was being asked.
    if (getAnalyticsConsentSubject() !== subject) return false;
    if (account === 'withdrawn') {
      setAnalyticsConsent('denied');
      return false;
    }
    if (account === 'unknown') return false;
    return getAnalyticsConsent() === 'granted';
  } catch {
    return false;
  }
}

export interface AnalyticsDeviceConsent {
  userId: number;
  grantedAt: string;
  policyVersion: number;
}

/**
 * The opt-in this browser holds for the signed-in account: that account's own
 * "Allow" on this device, with its time and notice version. Null when there
 * is none — an inherited or anonymous choice is never presented as one.
 */
export function currentAnalyticsDeviceConsent(): AnalyticsDeviceConsent | null {
  const subject = getAnalyticsConsentSubject();
  if (subject === null || subject === 'anon') return null;
  const record = getAnalyticsConsentRecord();
  if (!record || record.status !== 'granted') return null;
  return { userId: Number(subject.slice(2)), grantedAt: record.at, policyVersion: record.policyVersion };
}

interface ClaimResponse {
  status: string;
  consent: string;
  events: unknown[];
}

function parseClaim(raw: unknown): ClaimResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const body = raw as Record<string, unknown>;
  if (typeof body.status !== 'string') return null;
  return {
    status: body.status,
    consent: typeof body.consent === 'string' ? body.consent : 'unknown',
    events: Array.isArray(body.events) ? body.events : [],
  };
}

async function runSync(): Promise<number> {
  if (typeof window === 'undefined' || !sessionActive) return 0;
  const { config } = await loadGoogleAnalyticsConfig();
  if (!config.enabled) return 0;
  // The account must have said yes itself, on this device. A yes given before
  // signing in, or by another account on this browser, is not enough.
  const subject = getAnalyticsConsentSubject();
  const deviceConsent = currentAnalyticsDeviceConsent();
  if (!deviceConsent) return 0;
  const token = accessToken();
  if (!token) return 0;
  // Ask only from a browser that can actually send, right now: Google's
  // script has loaded and the page may be measured. A blocked script, or a
  // visit to an excluded page, therefore never uses up a purchase.
  if (!(await googleTagReady())) return 0;
  if (getAnalyticsConsentSubject() !== subject || !canReportPurchases()) return 0;

  const body = { measurementId: config.measurementId, deviceConsent };
  let claim = parseClaim(await request(CLAIM_PATH, { method: 'POST', token, body }));
  if (claim?.status === 'consent_required' && (claim.consent === 'none' || claim.consent === 'outdated')) {
    // This account said yes on this device (`deviceConsent` is its own record)
    // but the Consent Center holds no current record of it: the request that
    // stores it failed, or it was stored under an older notice. Store it,
    // then ask once more.
    await recordAnalyticsConsentGrant({ replaceOutdated: claim.consent === 'outdated' });
    claim = parseClaim(await request(CLAIM_PATH, { method: 'POST', token, body }));
  }
  if (!claim) return 0;
  // Someone else took over the browser while the request was in flight.
  if (getAnalyticsConsentSubject() !== subject) return 0;
  if (claim.status === 'consent_required') {
    // The account-level choice wins: consent was withdrawn in the Consent Center.
    if (claim.consent === 'withdrawn') setAnalyticsConsent('denied');
    return 0;
  }
  if (claim.status !== 'ok') {
    // Disabled or re-pointed by an admin since this page loaded.
    configPromise = null;
    return 0;
  }

  let dispatched = 0;
  for (const raw of claim.events) {
    const released = parseReleasedEvent(raw);
    if (released && dispatchReleasedEvent(released)) dispatched += 1;
  }
  return dispatched;
}

/**
 * Ask the server for unreported purchases and refunds and hand them on.
 * Concurrent calls share one request. Never rejects.
 */
export function syncGoogleAnalyticsEvents(): Promise<number> {
  if (syncInFlight) return syncInFlight;
  lastSyncAt = Date.now();
  syncInFlight = runSync()
    .catch(() => 0)
    .finally(() => { syncInFlight = null; });
  return syncInFlight;
}

/**
 * Schedule a sync soon. Coalesces bursts and respects the minimum interval.
 * Safe to call from anywhere, any number of times; never throws.
 */
export function requestGoogleAnalyticsSync(): void {
  try {
    if (typeof window === 'undefined' || !sessionActive || syncTimer) return;
    const wait = Math.max(SYNC_DEBOUNCE_MS, lastSyncAt + SYNC_MIN_INTERVAL_MS - Date.now());
    syncTimer = setTimeout(() => {
      syncTimer = null;
      void syncGoogleAnalyticsEvents();
    }, wait);
  } catch { /* tracking must never affect the caller */ }
}

/** Test hook: forget cached configuration, timers and session state. */
export function resetGoogleAnalyticsSyncForTests(): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = null;
  configPromise = null;
  consentWrites = Promise.resolve();
  accountCheck = null;
  syncInFlight = null;
  lastSyncAt = 0;
  sessionActive = false;
}
