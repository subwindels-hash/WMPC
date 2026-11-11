'use client';

// ============================================================
// WMPC — Google Analytics: the only code that talks to Google's tag.
//
// Nothing else in the app loads Google's script, writes to `dataLayer` or
// calls `gtag` (a test checks that). What this module guarantees:
//
//   • Google's script is requested only after the person using this browser
//     has said yes, and never for an invalid Measurement ID.
//   • Consent Mode starts with everything denied; saying yes grants
//     `analytics_storage` and nothing else. Advertising storage, ad user data
//     and ad personalisation stay denied always. Google signals and ad
//     personalisation signals are switched off.
//   • Google's tag never sends a page view on its own (`send_page_view:
//     false`), and the address, referrer and title it is given are the
//     sanitised ones from lib/analytics/routes.ts — never the browser's.
//   • No user id is ever set.
//   • "Stop" is real: `window['ga-disable-<ID>'] = true` (Google's documented
//     off switch) is set together with consent denied, so nothing is sent —
//     not even the cookieless pings Consent Mode would otherwise send — and
//     Google Analytics' cookies are removed when the person says no.
//
// How Google's tag behaves cannot be exercised from the test suite (it is
// Google's code, fetched from Google). The tests here check what is handed to
// it; docs/integrations/google-analytics-verification.md lists what still has
// to be confirmed against a real property.
// ============================================================

import { getAnalyticsConsent, getAnalyticsConsentSubject } from './consent';
import { isValidGtmContainerId, isValidMeasurementId, type GoogleAnalyticsConfig } from './config';

export const GOOGLE_TAG_SCRIPT_ID = 'wmpc-google-tag-script';
export const GOOGLE_TAG_SCRIPT_URL = 'https://www.googletagmanager.com/gtag/js';
export const GOOGLE_TAG_MANAGER_SCRIPT_URL = 'https://www.googletagmanager.com/gtm.js';
/** Per-browser switch: show this browser's events in Google Analytics' DebugView. */
export const GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY = 'wmpc:google-analytics:debug';

/** The page as it is described to Google. Built by lib/analytics/routes.ts. */
export interface GoogleTagPage {
  location: string;
  referrer: string;
  title: string;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

interface TagState {
  /** The Measurement ID initialised on this page, if any. One page, one property. */
  measurementId: string | null;
  /** The Tag Manager container loaded instead of gtag.js, if one is configured. */
  containerId: string | null;
  /** Resolves true once Google's script has actually loaded (false if blocked). */
  ready: Promise<boolean> | null;
  /**
   * Whether Google's tag may send:
   *  - `sending` — yes;
   *  - `held`    — Google's off switch is set, briefly, while it is not yet
   *                known whether the page may be measured;
   *  - `stopped` — the off switch is set and consent is denied.
   */
  mode: 'sending' | 'held' | 'stopped';
}

const state: TagState = { measurementId: null, containerId: null, ready: null, mode: 'sending' };

/** Everything denied. Saying yes changes `analytics_storage` only. */
const CONSENT_DENIED = Object.freeze({
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
});

const GA_COOKIE_PATTERN = /^(_ga|_ga_.+|_gid|_gat|_gat_.+|_gac_.+)$/;

function disableKey(measurementId: string): string {
  return `ga-disable-${measurementId}`;
}

function setDisabled(measurementId: string, disabled: boolean): void {
  (window as unknown as Record<string, unknown>)[disableKey(measurementId)] = disabled;
}

/**
 * Google's own snippet. It must push the `arguments` object itself: Google's
 * tag ignores a plain array.
 */
function installGtag(): (...args: unknown[]) => void {
  window.dataLayer = Array.isArray(window.dataLayer) ? window.dataLayer : [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      (window.dataLayer as unknown[]).push(arguments);
    };
  }
  return window.gtag;
}

function injectScript(src: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (document.getElementById(GOOGLE_TAG_SCRIPT_ID)) {
      // Already on the page from an earlier call; whether it loaded is not known here.
      resolve(false);
      return;
    }
    const script = document.createElement('script');
    script.id = GOOGLE_TAG_SCRIPT_ID;
    script.async = true;
    script.src = src;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

/** Whether this browser has DebugView switched on. Off unless an admin turned it on here. */
export function isGoogleAnalyticsDebugEnabled(): boolean {
  try { return window.localStorage.getItem(GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY) === '1'; } catch { return false; }
}

/** Switch DebugView on or off for this browser only. Takes effect on the next page load. */
export function setGoogleAnalyticsDebugEnabled(enabled: boolean): boolean {
  try {
    if (enabled) window.localStorage.setItem(GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY, '1');
    else window.localStorage.removeItem(GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

function pageParameters(page: GoogleTagPage): Record<string, string> {
  return { page_location: page.location, page_referrer: page.referrer, page_title: page.title };
}

/**
 * Load and initialise Google's tag once, for the page given. Resolves true
 * only when Google's script has loaded for exactly this configuration. Never
 * rejects.
 *
 * Call it only for a page that may be measured: it refuses without consent,
 * and the caller (lib/analytics/tracker.ts) never calls it inside an excluded
 * area.
 */
export function ensureGoogleTagLoaded(config: GoogleAnalyticsConfig, page: GoogleTagPage): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
    if (!config.enabled || !isValidMeasurementId(config.measurementId)) return Promise.resolve(false);
    if (config.gtmContainerId !== null && !isValidGtmContainerId(config.gtmContainerId)) return Promise.resolve(false);
    if (getAnalyticsConsent() !== 'granted') return Promise.resolve(false);
    if (state.measurementId !== null) {
      // One page, one property: a different one needs a fresh page load.
      if (state.measurementId !== config.measurementId || state.containerId !== config.gtmContainerId) return Promise.resolve(false);
      resumeGoogleTag();
      return state.ready ?? Promise.resolve(false);
    }

    const gtag = installGtag();
    setDisabled(config.measurementId, false);
    gtag('consent', 'default', { ...CONSENT_DENIED });
    gtag('consent', 'update', { analytics_storage: 'granted' });
    state.measurementId = config.measurementId;
    state.containerId = config.gtmContainerId;
    state.mode = 'sending';

    if (config.gtmContainerId) {
      // Tag Manager: the container holds the Google Analytics tag. It is given
      // the same sanitised page and must be set up not to send page views on
      // its own (see the runbook).
      (window.dataLayer as unknown[]).push({ ...pageParameters(page), wmpc_measurement_id: config.measurementId });
      (window.dataLayer as unknown[]).push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      state.ready = injectScript(`${GOOGLE_TAG_MANAGER_SCRIPT_URL}?id=${encodeURIComponent(config.gtmContainerId)}`).catch(() => false);
      return state.ready;
    }

    gtag('js', new Date());
    gtag('config', config.measurementId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...pageParameters(page),
      ...(isGoogleAnalyticsDebugEnabled() ? { debug_mode: true } : {}),
    });
    state.ready = injectScript(`${GOOGLE_TAG_SCRIPT_URL}?id=${encodeURIComponent(config.measurementId)}`).catch(() => false);
    return state.ready;
  } catch {
    return Promise.resolve(false);
  }
}

/** The Measurement ID initialised on this page, or null. */
export function initialisedMeasurementId(): string | null {
  return state.measurementId;
}

/**
 * True when Google's tag is on the page for exactly this configuration and
 * has not been told to hold or stop. One page, one property: after an admin
 * points the site at another property, a page that already initialised the
 * earlier one sends nothing more until it is reloaded.
 */
export function isGoogleTagSending(config: GoogleAnalyticsConfig): boolean {
  return state.measurementId !== null
    && state.mode === 'sending'
    && config.enabled
    && state.measurementId === config.measurementId
    && state.containerId === config.gtmContainerId;
}

/** Resolves true once Google's script has loaded; false when it has not been requested or was blocked. */
export function googleTagReady(): Promise<boolean> {
  return state.ready ?? Promise.resolve(false);
}

/** Tell Google's tag which page later events belong to. */
export function setGoogleTagPage(page: GoogleTagPage): void {
  try {
    if (state.measurementId === null || typeof window.gtag !== 'function') return;
    if (state.containerId) (window.dataLayer as unknown[]).push(pageParameters(page));
    else window.gtag('set', pageParameters(page));
  } catch { /* never affect the page */ }
}

/**
 * Hand one event to Google's tag. Returns true only if it was handed over.
 * Refuses when the tag is not on the page, has been told to stop, or the
 * person using the browser has not said yes. Never throws.
 */
export function sendGoogleTagEvent(name: string, parameters: Record<string, unknown>, page: GoogleTagPage): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (state.measurementId === null || state.mode !== 'sending' || typeof window.gtag !== 'function') return false;
    if (getAnalyticsConsent() !== 'granted') return false;
    if (state.containerId) {
      // Tag Manager's convention: clear the previous e-commerce object, then
      // push the event with its e-commerce data under `ecommerce`.
      const { items, value, currency, transaction_id: transactionId, tax, shipping, item_list_id: listId, item_list_name: listName, payment_type: paymentType, ...rest } = parameters;
      const ecommerce: Record<string, unknown> = {};
      for (const [key, entry] of Object.entries({ items, value, currency, transaction_id: transactionId, tax, shipping, item_list_id: listId, item_list_name: listName, payment_type: paymentType })) {
        if (entry !== undefined) ecommerce[key] = entry;
      }
      const dataLayer = window.dataLayer as unknown[];
      if (Object.keys(ecommerce).length > 0) dataLayer.push({ ecommerce: null });
      dataLayer.push({ event: name, ...pageParameters(page), ...rest, ...(Object.keys(ecommerce).length > 0 ? { ecommerce } : {}) });
      return true;
    }
    window.gtag('event', name, { ...parameters, ...pageParameters(page), send_to: state.measurementId });
    return true;
  } catch {
    return false;
  }
}

/** Remove Google Analytics' cookies from this site. Best-effort; never throws. */
export function clearGoogleAnalyticsCookies(): void {
  try {
    const names = document.cookie.split(';').map((part) => part.trim().split('=')[0]).filter((name) => GA_COOKIE_PATTERN.test(name));
    if (names.length === 0) return;
    const labels = window.location.hostname.split('.');
    const domains: Array<string | null> = [null];
    for (let index = 0; index < labels.length - 1; index += 1) domains.push(`.${labels.slice(index).join('.')}`);
    for (const name of names) {
      for (const domain of domains) {
        document.cookie = `${name}=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain ? `; domain=${domain}` : ''}`;
      }
    }
  } catch { /* cookies unavailable: nothing to remove */ }
}

/**
 * Set Google's off switch for this property, without touching consent. For
 * the short moment in which it is not yet known whether a page may be
 * measured (a product page being checked against the pharmacy records).
 * Never throws.
 */
export function holdGoogleTag(): void {
  try {
    if (typeof window === 'undefined' || state.measurementId === null) return;
    setDisabled(state.measurementId, true);
    if (state.mode === 'sending') state.mode = 'held';
  } catch { /* the dispatcher still refuses to send */ }
}

/**
 * Tell Google's tag to send nothing: Google's off switch for this property,
 * and consent denied. Used inside excluded areas and whenever the person
 * using the browser has not said yes. Never throws.
 */
export function stopGoogleTag(): void {
  try {
    if (typeof window === 'undefined' || state.measurementId === null) return;
    setDisabled(state.measurementId, true);
    if (state.mode !== 'stopped' && typeof window.gtag === 'function') window.gtag('consent', 'update', { ...CONSENT_DENIED });
    state.mode = 'stopped';
  } catch { /* the dispatcher still refuses to send */ }
}

/** Undo `holdGoogleTag` / `stopGoogleTag` — only while the person using the browser still says yes. */
export function resumeGoogleTag(): void {
  try {
    if (typeof window === 'undefined' || state.measurementId === null || state.mode === 'sending') return;
    if (getAnalyticsConsent() !== 'granted') return;
    if (state.mode === 'stopped' && typeof window.gtag === 'function') window.gtag('consent', 'update', { analytics_storage: 'granted' });
    setDisabled(state.measurementId, false);
    state.mode = 'sending';
  } catch { /* stays as it was */ }
}

/**
 * Bring Google's tag in line with the current choice. Call whenever the
 * choice, or the person using the browser, changes.
 *  - not granted and the tag is on the page → stopped;
 *  - Google Analytics' cookies stay in the browser only while the person
 *    using it has said yes: they are removed on an explicit "no", and as soon
 *    as the browser is known to be used by someone who has not answered
 *    (after a sign-out, or when another account signs in). While the session
 *    is still being restored nobody is known yet, so nothing is removed.
 * Resuming is left to the tracker, which knows whether the current page may
 * be measured. Never throws.
 */
export function applyGoogleTagConsent(): void {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const consent = getAnalyticsConsent();
    if (consent !== 'granted') stopGoogleTag();
    if (consent === 'denied' || (consent === 'unknown' && getAnalyticsConsentSubject() !== null)) clearGoogleAnalyticsCookies();
  } catch { /* the dispatcher still refuses to send without consent */ }
}

/** Test hook: forget page-level state (does not remove an injected script). */
export function resetGoogleTagForTests(): void {
  if (typeof window !== 'undefined' && state.measurementId !== null) {
    delete (window as unknown as Record<string, unknown>)[disableKey(state.measurementId)];
  }
  state.measurementId = null;
  state.containerId = null;
  state.ready = null;
  state.mode = 'sending';
}
