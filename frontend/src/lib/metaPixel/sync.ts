'use client';

// ============================================================
// WMPC — Meta Pixel: configuration and conversion sync
//
// The browser never decides that a conversion happened. It asks the server
// "which of my conversions may I report?" and dispatches what comes back. The
// server derives the answer from stored records (an account, a sourcing
// request, an order marked paid, a confirmed booking) and releases each one
// exactly once, so a refresh, a second tab, another device, a payment retry or
// a webhook replay cannot produce a duplicate.
//
// This module is deliberately isolated from the rest of the app:
//   • it uses its own `fetch`, not the shared API client, so a failed tracking
//     request can never trigger a token refresh or a redirect to /login;
//   • every exported function swallows its errors;
//   • sign-up, enquiry, checkout and booking code do not import it.
// ============================================================

import { getMarketingConsent, setMarketingConsent } from './consent';
import {
  DISABLED_META_PIXEL_CONFIG,
  normalizeMetaPixelConfig,
  parseMetaPixelConversion,
  type MetaPixelConfig,
} from './events';
import { dispatchMetaPixelEvent, ensureMetaPixelLoaded } from './pixel';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
const CONFIG_PATH = '/analytics/meta-pixel/config';
const CLAIM_PATH = '/analytics/meta-pixel/conversions/claim';
const CONSENT_PATH = '/consent-center/consents';
export const META_PIXEL_CONSENT_TYPE = 'marketing';

/** Wait this long after a trigger so the server has finished its own write. */
const SYNC_DEBOUNCE_MS = 1_500;
/** Never ask the server more often than this. */
const SYNC_MIN_INTERVAL_MS = 15_000;
const REQUEST_TIMEOUT_MS = 10_000;

let configPromise: Promise<MetaPixelConfig> | null = null;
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
export function loadMetaPixelConfig(force = false): Promise<MetaPixelConfig> {
  if (typeof window === 'undefined') return Promise.resolve(DISABLED_META_PIXEL_CONFIG);
  if (!configPromise || force) {
    configPromise = request(CONFIG_PATH, { method: 'GET' })
      .then(normalizeMetaPixelConfig)
      .catch(() => DISABLED_META_PIXEL_CONFIG);
  }
  return configPromise;
}

/** Tell the sync engine whether a server-verified account is signed in. */
export function setMetaPixelSessionActive(active: boolean): void {
  sessionActive = active;
}

/**
 * Record this device's explicit "Allow" against the signed-in account, in the
 * existing Consent Center. Best-effort: "already granted" is not an error.
 */
export async function recordMarketingConsentGrant(): Promise<void> {
  try {
    const token = accessToken();
    if (!token) return;
    await request(CONSENT_PATH, { method: 'POST', token, body: { consentType: META_PIXEL_CONSENT_TYPE, status: 'GRANTED' } });
  } catch { /* consent is re-checked by the server on every claim */ }
}

/** Record a withdrawal against the signed-in account. Best-effort. */
export async function recordMarketingConsentWithdrawal(): Promise<void> {
  try {
    const token = accessToken();
    if (!token) return;
    await request(CONSENT_PATH, { method: 'POST', token, body: { consentType: META_PIXEL_CONSENT_TYPE, status: 'REVOKED' } });
  } catch { /* the device-level choice already stops the Pixel here */ }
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
  const config = await loadMetaPixelConfig();
  if (!config.enabled) return 0;
  if (getMarketingConsent() !== 'granted') return 0;
  const token = accessToken();
  if (!token) return 0;
  // Claim only from a browser that can actually send: the library must have
  // loaded. A blocked script therefore never consumes a conversion.
  if (!(await ensureMetaPixelLoaded(config.pixelId))) return 0;

  let claim = parseClaim(await request(CLAIM_PATH, { method: 'POST', token, body: { pixelId: config.pixelId } }));
  if (claim?.status === 'consent_required' && claim.consent === 'none') {
    // The visitor allowed measurement on this device before the account had a
    // consent record. Record that explicit choice, then ask once more.
    await recordMarketingConsentGrant();
    claim = parseClaim(await request(CLAIM_PATH, { method: 'POST', token, body: { pixelId: config.pixelId } }));
  }
  if (!claim) return 0;
  if (claim.status === 'consent_required') {
    // The account-level choice wins: consent was withdrawn in the Consent Center.
    if (claim.consent === 'withdrawn') setMarketingConsent('denied');
    return 0;
  }
  if (claim.status !== 'ok') {
    // Disabled or re-pointed by an admin since this page loaded.
    configPromise = null;
    return 0;
  }

  let dispatched = 0;
  for (const raw of claim.events) {
    const conversion = parseMetaPixelConversion(raw);
    if (conversion && dispatchMetaPixelEvent(conversion, config)) dispatched += 1;
  }
  return dispatched;
}

/**
 * Ask the server for unreported conversions and dispatch them. Concurrent
 * calls share one request. Never rejects.
 */
export function syncMetaPixelConversions(): Promise<number> {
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
export function requestMetaPixelSync(): void {
  try {
    if (typeof window === 'undefined' || !sessionActive || syncTimer) return;
    const wait = Math.max(SYNC_DEBOUNCE_MS, lastSyncAt + SYNC_MIN_INTERVAL_MS - Date.now());
    syncTimer = setTimeout(() => {
      syncTimer = null;
      void syncMetaPixelConversions();
    }, wait);
  } catch { /* tracking must never affect the caller */ }
}

/**
 * Passive observer for the shared API client: after any successful write
 * (the moment a sourcing request, booking, order or payment may just have been
 * stored) schedule a sync. It only observes — the response is returned
 * untouched and nothing here can throw, so it cannot affect the request it
 * watches. It is registered only while the Pixel is active.
 */
export function observeApiResponse<T>(response: T): T {
  try {
    const config = (response as { config?: { method?: unknown; url?: unknown } } | null | undefined)?.config;
    const method = typeof config?.method === 'string' ? config.method.toLowerCase() : '';
    const url = typeof config?.url === 'string' ? config.url : '';
    if ((method === 'post' || method === 'put' || method === 'patch') && !url.includes('/meta-pixel/')) {
      requestMetaPixelSync();
    }
  } catch { /* observation only */ }
  return response;
}

/** Test hook: forget cached configuration, timers and session state. */
export function resetMetaPixelSyncForTests(): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = null;
  configPromise = null;
  syncInFlight = null;
  lastSyncAt = 0;
  sessionActive = false;
}
