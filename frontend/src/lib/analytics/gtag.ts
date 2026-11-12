'use client';

// ============================================================
// WMPC — Google Analytics: the only code that talks to Google's tag.
//
// Within this integration nothing else loads Google's script, writes to
// `dataLayer` or calls `gtag` (a test checks that). What this module
// guarantees:
//
//   • Google's script is requested only after the person using this browser
//     has said yes, and never for an invalid Measurement ID.
//   • Consent Mode starts with everything denied; saying yes grants
//     `analytics_storage` and nothing else. This module never grants
//     advertising storage, ad user data or ad personalisation. Google signals
//     and ad personalisation signals are switched off for this property.
//   • Google's tag never sends a page view on its own (`send_page_view:
//     false`), and the address, referrer and title it is given are the
//     sanitised ones from lib/analytics/routes.ts — never the browser's.
//   • No user id is ever set.
//   • "Stop" is real: `window['ga-disable-<ID>'] = true` (Google's documented
//     off switch) is set together with consent denied, so nothing is sent —
//     not even the cookieless pings Consent Mode would otherwise send — and
//     Google Analytics' cookies are removed when the person says no.
//   • The off switch does not wait for this module to have started Google's
//     tag. While Google Analytics is switched on for the site and this
//     browser, or this page, may not be measured, the switch is set for the
//     configured property anyway — Google's tag may be on the page for
//     someone else (Google Ads), and it must not measure for this property.
//
// SHARING GOOGLE'S TAG WITH GOOGLE ADS
//
// Google's tag is one thing per page: one queue (`window.dataLayer`), one
// `gtag`, one Consent Mode state. The Google Ads integration
// (lib/googleAds/tag.ts) uses the same one, under a different permission
// (advertising measurement). Its code is not changed by this integration and
// knows nothing of it, so the rules that keep the two apart are all kept here:
//
//   1. Routing. Google Analytics is configured in a group of its own
//      (`groups`), and every event sent here names its destination
//      (`send_to`). Google's tag delivers an event that names no destination
//      to its `default` group only — which is how Google Ads sends — so
//      neither integration's events reach the other's destination.
//   2. Consent. This module writes one Consent Mode type, `analytics_storage`.
//      The three advertising types are Google Ads' to grant or deny; they
//      appear here once, denied, in the page's first default, and that default
//      is skipped when one is already queued.
//   3. `analytics_storage` follows the analytics choice. Google Ads writes
//      that type too — from the advertising choice, on every navigation, also
//      while Google Ads is switched off. While Google Analytics is measuring,
//      a command from anyone else that takes `analytics_storage` away is
//      noticed (see `installConsentGuard`) and the grant is stated again:
//      before the next thing handed over for this property, and in any case
//      as soon as the code that took it away has finished. When Google
//      Analytics is not measuring it has no say and adds nothing.
//   4. Nothing global. The page's address, referrer and title are given to
//      this property's configuration and to each event — never with
//      `gtag('set', …)`, which would rewrite them for Google Ads as well.
//
// How Google's tag behaves cannot be exercised from the test suite (it is
// Google's code, fetched from Google). The tests here check what is handed to
// it; docs/integrations/google-analytics-verification.md lists what still has
// to be confirmed against a real property — rule 1 above in particular.
// ============================================================

import { getAnalyticsConsent, getAnalyticsConsentSubject } from './consent';
import { isValidGtmContainerId, isValidMeasurementId, type GoogleAnalyticsConfig } from './config';

export const GOOGLE_TAG_SCRIPT_ID = 'wmpc-google-tag-script';
export const GOOGLE_TAG_SCRIPT_URL = 'https://www.googletagmanager.com/gtag/js';
export const GOOGLE_TAG_MANAGER_SCRIPT_URL = 'https://www.googletagmanager.com/gtm.js';
/** Per-browser switch: show this browser's events in Google Analytics' DebugView. */
export const GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY = 'wmpc:google-analytics:debug';
/**
 * The routing group Google Analytics is configured in. A destination that is
 * given a group is not in Google's `default` group, which is where an event
 * that names no destination goes (Google Ads' events, on the same queue).
 */
export const GOOGLE_ANALYTICS_TAG_GROUP = 'wmpc_analytics';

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
  /** The page this property's configuration was last given. */
  page: GoogleTagPage | null;
  /**
   * Someone else took `analytics_storage` away while Google Analytics was
   * measuring, and it has not been granted again since (see the guard). Set
   * by the guard, cleared by the next grant written here, and acted on only
   * while Google Analytics is measuring.
   */
  overruled: boolean;
  /** When the guard answered on its own, to notice being drawn into a loop. */
  answers: number[];
  /** The guard answered too often in a short time and no longer answers on its own on this page load. */
  guardTripped: boolean;
}

const state: TagState = {
  measurementId: null, containerId: null, ready: null, mode: 'sending', page: null,
  overruled: false, answers: [], guardTripped: false,
};

/**
 * The page's first Consent Mode default: everything denied. The three
 * advertising types are named here and nowhere else in this module — after
 * this, it writes `analytics_storage` only.
 */
const CONSENT_DEFAULT = Object.freeze({
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
});
const ANALYTICS_GRANTED = Object.freeze({ analytics_storage: 'granted' });
const ANALYTICS_DENIED = Object.freeze({ analytics_storage: 'denied' });

/** The guard stops answering on its own after this many answers within this many milliseconds. */
export const CONSENT_GUARD_LIMIT = 20;
export const CONSENT_GUARD_WINDOW_MS = 10_000;
const CONSENT_GUARD_MARK = '__wmpcAnalyticsConsentGuard';

/**
 * Google Analytics' own cookies. `_gac_<property>` is one of them; `_gac_gb_…`
 * is not — Google's tag sets that one for Google Ads, under the advertising
 * permission, like the `_gcl_…` cookies. It is Google Ads' to keep or remove.
 */
const GA_COOKIE_PATTERN = /^(_ga|_ga_.+|_gid|_gat|_gat_.+|_gac_(?!gb_).+)$/;

function disableKey(measurementId: string): string {
  return `ga-disable-${measurementId}`;
}

function setDisabled(measurementId: string, disabled: boolean): void {
  (window as unknown as Record<string, unknown>)[disableKey(measurementId)] = disabled;
}

/**
 * Google's off switch for the property the admin configured, set whether or
 * not this module ever started Google's tag on this page.
 *
 * Google's tag can be on the page without this module: the Google Ads
 * integration loads it under the advertising permission, and what a Google
 * tag measures for is decided in Google's own settings as well (two tags can
 * be combined there, and a Tag Manager container can hold a Google Analytics
 * tag). The switch is a property of the page, read by Google's tag whoever
 * loaded it. Setting it loads nothing, sends nothing and queues nothing.
 */
function switchOffConfigured(config: GoogleAnalyticsConfig | undefined): void {
  if (config && config.enabled && isValidMeasurementId(config.measurementId)) setDisabled(config.measurementId, true);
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
 * This property's configuration, complete every time it is given: its own
 * routing group, no automatic page view, Google's advertising features off,
 * and the sanitised page.
 */
function tagConfig(page: GoogleTagPage): Record<string, unknown> {
  return {
    groups: GOOGLE_ANALYTICS_TAG_GROUP,
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    ...pageParameters(page),
    ...(isGoogleAnalyticsDebugEnabled() ? { debug_mode: true } : {}),
  };
}

/** Read an entry of Google's queue as a Consent Mode command, if it is one. */
function consentCommand(entry: unknown): { kind: string; settings: Record<string, unknown> } | null {
  if (entry === null || typeof entry !== 'object') return null;
  const command = entry as ArrayLike<unknown>;
  if (command[0] !== 'consent' || typeof command[1] !== 'string') return null;
  const settings = command[2];
  if (settings === null || typeof settings !== 'object') return null;
  return { kind: command[1], settings: settings as Record<string, unknown> };
}

/** True when a Consent Mode default is already on the queue (Google Ads queues one when it loads first). */
function consentDefaultQueued(): boolean {
  return (window.dataLayer as unknown[]).some((entry) => consentCommand(entry)?.kind === 'default');
}

/**
 * Whether Google Analytics needs `analytics_storage` granted right now: its
 * tag is on the page, it has not been stopped, and the person using this
 * browser still says yes. Otherwise it has no say in that setting.
 */
function analyticsStorageWanted(): boolean {
  return state.measurementId !== null && state.mode !== 'stopped' && getAnalyticsConsent() === 'granted';
}

/** A command from someone else that leaves `analytics_storage` anything but granted, while it is wanted. */
function takesAnalyticsStorageAway(entry: unknown): boolean {
  const command = consentCommand(entry);
  if (command === null || (command.kind !== 'update' && command.kind !== 'default')) return false;
  if (!('analytics_storage' in command.settings) || command.settings.analytics_storage === 'granted') return false;
  return analyticsStorageWanted();
}

/**
 * Say that `analytics_storage` is granted. The note that it was taken away is
 * cleared first: if something answers this very command with a denial — from
 * inside the push — that is noticed afresh.
 */
function grantAnalyticsStorage(): void {
  state.overruled = false;
  if (typeof window.gtag === 'function') window.gtag('consent', 'update', { ...ANALYTICS_GRANTED });
}

/**
 * Before anything is handed to Google's tag for this property: if someone
 * else took `analytics_storage` away since it was last granted, grant it
 * again first. Google Ads writes its settings when the visitor moves to a new
 * page, in the same moment in which the page view is handed over here — the
 * page view must not be read while the setting still says "denied".
 */
function restoreAnalyticsStorage(): void {
  if (state.overruled && analyticsStorageWanted()) grantAnalyticsStorage();
}

/**
 * Grant `analytics_storage` again once the code that took it away has
 * finished, if nothing handed over in the meantime has already done so — for
 * what Google's tag sends by itself (time spent on a page, for one).
 *
 * Not in the same call: Google's tag wraps the queue's `push` and works
 * through an entry after the wrapped `push` returns, so an answer pushed from
 * inside it would be read first and then overruled by the very command it
 * answers.
 */
function answerLater(): void {
  if (state.guardTripped) return;
  const answer = () => {
    try {
      // Nothing to do if it was granted again in the meantime, or Google Analytics no longer has a say.
      if (!state.overruled || !analyticsStorageWanted() || typeof window.gtag !== 'function') return;
      const now = Date.now();
      state.answers = state.answers.filter((at) => now - at < CONSENT_GUARD_WINDOW_MS);
      if (state.answers.length >= CONSENT_GUARD_LIMIT) {
        // Something answers every answer. Stop answering on its own rather
        // than loop; the setting is still restored before each thing handed
        // over for this property.
        state.guardTripped = true;
        return;
      }
      state.answers.push(now);
      grantAnalyticsStorage();
    } catch { /* never affect the page */ }
  };
  if (typeof queueMicrotask === 'function') queueMicrotask(answer);
  else void Promise.resolve().then(answer);
}

/**
 * Keep `analytics_storage` in line with the analytics choice while Google
 * Analytics is measuring.
 *
 * Google Ads writes all four Consent Mode types from the advertising choice,
 * on every navigation and also while it is switched off — `analytics_storage`
 * among them. Left alone, a person who allowed analytics and not advertising
 * would be measured without cookies from the second page on. The queue's
 * `push` is therefore watched (the same way Google's own tag watches it): a
 * command from anyone else that takes `analytics_storage` away while it is
 * wanted is noted, and the grant is stated again — before the next thing
 * handed over for this property (`restoreAnalyticsStorage`), and otherwise as
 * soon as the code that took it away has finished (`answerLater`). Nothing is
 * removed, reordered or changed, and no other setting is touched. Installed
 * once per queue; it is never taken off again (whoever wrapped `push` after it
 * would be cut out), it simply has nothing to say when Google Analytics is not
 * measuring. Never throws.
 */
function installConsentGuard(): void {
  try {
    const queue = window.dataLayer as unknown[];
    if ((queue as unknown as Record<string, unknown>)[CONSENT_GUARD_MARK] === true) return;
    const inner = queue.push;
    const guarded = function push(this: unknown[], ...entries: unknown[]): number {
      const length = inner.apply(this, entries);
      try {
        if (entries.some(takesAnalyticsStorageAway)) {
          state.overruled = true;
          answerLater();
        }
      } catch { /* never affect whoever pushed */ }
      return length;
    };
    Object.defineProperty(queue, 'push', { value: guarded, writable: true, configurable: true, enumerable: false });
    Object.defineProperty(queue, CONSENT_GUARD_MARK, { value: true, writable: false, configurable: true, enumerable: false });
  } catch { /* the setting is still stated at start and on resume */ }
}

/** Whether the guard has stopped answering on its own on this page load (see `CONSENT_GUARD_LIMIT`). */
export function hasConsentGuardStoodDown(): boolean {
  return state.guardTripped;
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
      installConsentGuard();
      resumeGoogleTag();
      return state.ready ?? Promise.resolve(false);
    }

    const gtag = installGtag();
    installConsentGuard();
    setDisabled(config.measurementId, false);
    // One default per page, everything denied. If Google Ads queued it first, it is not repeated.
    if (!consentDefaultQueued()) gtag('consent', 'default', { ...CONSENT_DEFAULT });
    grantAnalyticsStorage();
    state.measurementId = config.measurementId;
    state.containerId = config.gtmContainerId;
    state.mode = 'sending';
    state.page = page;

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
    gtag('config', config.measurementId, tagConfig(page));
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

/**
 * Tell Google's tag which page this property is on now. Every event sent
 * here carries its page as well; this is for what Google's tag sends by
 * itself (time spent on a page, for one).
 *
 * It is given as this property's configuration, not with `gtag('set', …)`:
 * a `set` is global to the queue and would hand Google Ads the sanitised
 * address in place of the real one. Whether Google's tag takes a second
 * configuration for the same property is a setting of the tag ("Ignore
 * duplicate instances of on-page configuration", see the runbook); if it does
 * not, it keeps the first page it was given — which is a sanitised address of
 * a page that may be measured, never a real one.
 */
export function setGoogleTagPage(page: GoogleTagPage): void {
  try {
    if (state.measurementId === null || typeof window.gtag !== 'function') return;
    if (state.page !== null && state.page.location === page.location && state.page.referrer === page.referrer && state.page.title === page.title) return;
    state.page = page;
    restoreAnalyticsStorage();
    if (state.containerId) (window.dataLayer as unknown[]).push(pageParameters(page));
    else window.gtag('config', state.measurementId, tagConfig(page));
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
    restoreAnalyticsStorage();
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
 * Given the site's configuration, the switch is set for that property even
 * when Google's tag was not started here (see `switchOffConfigured`).
 * Never throws.
 */
export function holdGoogleTag(config?: GoogleAnalyticsConfig): void {
  try {
    if (typeof window === 'undefined') return;
    switchOffConfigured(config);
    if (state.measurementId === null) return;
    setDisabled(state.measurementId, true);
    if (state.mode === 'sending') state.mode = 'held';
  } catch { /* the dispatcher still refuses to send */ }
}

/**
 * Tell Google's tag to send nothing: Google's off switch for this property,
 * and `analytics_storage` denied. Used inside excluded areas and whenever the
 * person using the browser has not said yes. The advertising types are not
 * touched: they are not this integration's.
 *
 * Given the site's configuration, the off switch is set for that property
 * even when Google's tag was not started here (see `switchOffConfigured`);
 * in that case nothing is written to the queue — this module has no say in
 * consent it never asked Google's tag to act on. Never throws.
 */
export function stopGoogleTag(config?: GoogleAnalyticsConfig): void {
  try {
    if (typeof window === 'undefined') return;
    switchOffConfigured(config);
    if (state.measurementId === null) return;
    const was = state.mode;
    // First: from here on Google Analytics has no say in the setting, and the guard nothing to answer.
    state.mode = 'stopped';
    setDisabled(state.measurementId, true);
    if (was !== 'stopped' && typeof window.gtag === 'function') window.gtag('consent', 'update', { ...ANALYTICS_DENIED });
  } catch { /* the dispatcher still refuses to send */ }
}

/** Undo `holdGoogleTag` / `stopGoogleTag` — only while the person using the browser still says yes. */
export function resumeGoogleTag(): void {
  try {
    if (typeof window === 'undefined' || state.measurementId === null || state.mode === 'sending') return;
    if (getAnalyticsConsent() !== 'granted') return;
    const was = state.mode;
    // First: from here on Google Analytics has a say again, so a denial from inside this very push is noticed.
    state.mode = 'sending';
    try {
      if (was === 'stopped') grantAnalyticsStorage();
      else restoreAnalyticsStorage();
      setDisabled(state.measurementId, false);
    } catch (error) {
      state.mode = was;
      throw error;
    }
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
  state.page = null;
  state.overruled = false;
  state.answers = [];
  state.guardTripped = false;
}
