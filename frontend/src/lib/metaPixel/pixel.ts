'use client';

// ============================================================
// WMPC — Meta Pixel: loader and the single event dispatcher
//
// LOADER — Meta's official base code (the `fbq` stub plus the async
// `fbevents.js` script), with three deliberate differences:
//   • it runs only for a valid Pixel ID and only after the person using this
//     browser granted marketing-measurement consent;
//   • it never sends PageView, and switches off Meta's automatic events
//     (`autoConfig`) and automatic SPA page views (`disablePushState`), so the
//     only events that can leave are the four dispatched below;
//   • it is idempotent: one script element, one `init`, however often called.
//
// DISPATCHER — the only place in the web app that calls `fbq('track…')`.
// It refuses anything outside the four-event allowlist, anything an admin has
// not enabled, anything without consent, and anything it has already sent.
// It never throws.
//
// WITHDRAWAL — the library cannot be unloaded from a page, so when consent is
// no longer granted (a withdrawal, or a different person taking over the
// browser) it is told to stop through Meta's own consent switch
// (`fbq('consent', 'revoke')`), on top of the dispatcher refusing to send.
// After an explicit "no", Meta's cookies are removed as well.
//
// NO SECRETS — a Pixel ID is public by design. The web app holds no Meta
// access token and makes no server-to-server (Conversions API) request; the
// only thing it ever fetches from Meta is the public script below.
// ============================================================

import { getMarketingConsent, getMarketingConsentSubject } from './consent';
import {
  META_PIXEL_STANDARD_EVENTS,
  isMetaPixelEventKey,
  isValidMetaPixelId,
  type MetaPixelConfig,
  type MetaPixelConversion,
} from './events';

export const META_PIXEL_SCRIPT_SRC = 'https://connect.facebook.net/en_US/fbevents.js';
export const META_PIXEL_SCRIPT_ID = 'wmpc-meta-pixel-script';
const FIRED_KEY = 'wmpc:meta-pixel:fired:v1';
const MAX_REMEMBERED_EVENTS = 200;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

interface Fbq {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: unknown;
  loaded: boolean;
  version: string;
  disablePushState?: boolean;
}

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

interface PixelState {
  /** The Pixel ID initialised on this page, if any. One page, one Pixel. */
  pixelId: string | null;
  /** Resolves true once `fbevents.js` has actually loaded (false if blocked). */
  ready: Promise<boolean> | null;
  /** True while the library on this page has been told to stop. */
  revoked: boolean;
}

const state: PixelState = { pixelId: null, ready: null, revoked: false };

/** First-party cookies Meta's library sets (browser id and ad-click id). */
const META_COOKIE_NAMES = ['_fbp', '_fbc'] as const;
const firedThisPage = new Set<string>();

/** Meta's base-code stub: queue calls until the library takes over. */
function installStub(): Fbq {
  const fbq = function fbqStub(...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  return fbq;
}

function injectScript(): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const existing = document.getElementById(META_PIXEL_SCRIPT_ID);
    if (existing) {
      // Already injected (for example by a previous mount): never add a second.
      resolve(typeof window.fbq?.callMethod === 'function');
      return;
    }
    const script = document.createElement('script');
    script.id = META_PIXEL_SCRIPT_ID;
    script.async = true;
    script.src = META_PIXEL_SCRIPT_SRC;
    script.onload = () => resolve(true);
    // Blocked by the network or a content blocker: report "not ready" so no
    // conversion is claimed for a browser that cannot send it.
    script.onerror = () => resolve(false);
    const first = document.getElementsByTagName('script')[0];
    if (first?.parentNode) first.parentNode.insertBefore(script, first);
    else document.head.appendChild(script);
  });
}

/**
 * Load and initialise the Pixel once. Resolves true only when the library has
 * loaded for exactly this Pixel ID. Never rejects.
 */
export function ensureMetaPixelLoaded(pixelId: string): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
    if (!isValidMetaPixelId(pixelId)) return Promise.resolve(false);
    if (getMarketingConsent() !== 'granted') return Promise.resolve(false);
    if (state.pixelId === pixelId && state.ready) {
      // Already on the page and consent is granted (again): lift a stop left
      // by an earlier withdrawal.
      if (state.revoked) applyMetaPixelConsent();
      return state.ready;
    }
    // A different Pixel was already initialised on this page. Initialising a
    // second would report to both; the new one applies from the next page load.
    if (state.pixelId !== null) return Promise.resolve(false);

    // Reuse an `fbq` that is already on the page rather than loading the
    // library twice.
    const preexisting = typeof window.fbq === 'function' ? window.fbq : null;
    const fbq = preexisting ?? installStub();
    // Meta options, set before `init`: no automatic page views on history
    // changes, and no automatically detected button/metadata events.
    fbq.disablePushState = true;
    fbq('set', 'autoConfig', false, pixelId);
    fbq('init', pixelId);
    state.pixelId = pixelId;
    state.ready = (preexisting ? Promise.resolve(typeof preexisting.callMethod === 'function') : injectScript())
      .catch(() => false);
    return state.ready;
  } catch {
    return Promise.resolve(false);
  }
}

/** The Pixel ID initialised on this page, or null. */
export function initialisedMetaPixelId(): string | null {
  return state.pixelId;
}

/** Remove Meta's cookies from this site. Best-effort; never throws. */
function clearMetaPixelCookies(): void {
  try {
    if (!META_COOKIE_NAMES.some((name) => document.cookie.includes(`${name}=`))) return;
    // The library scopes its cookies to the registrable domain, which cannot
    // be known for certain here, so expire them on every parent of this host.
    const labels = window.location.hostname.split('.');
    const domains: Array<string | null> = [null];
    for (let index = 0; index < labels.length - 1; index += 1) domains.push(`.${labels.slice(index).join('.')}`);
    for (const name of META_COOKIE_NAMES) {
      for (const domain of domains) {
        document.cookie = `${name}=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain ? `; domain=${domain}` : ''}`;
      }
    }
  } catch { /* cookies unavailable: nothing to remove */ }
}

/**
 * Bring Meta's library in line with the current choice. Call whenever the
 * choice, or the person using the browser, changes.
 *  - not granted and the library is on the page → `fbq('consent', 'revoke')`;
 *  - granted again → `fbq('consent', 'grant')`;
 *  - Meta's cookies stay in the browser only while the person using it has
 *    said yes: they are removed on an explicit "no", and also as soon as the
 *    browser is known to be used by someone who has not answered (after a
 *    sign-out, or when another account signs in). While the session is still
 *    being restored nobody is known yet, so nothing is removed.
 * Never throws.
 */
export function applyMetaPixelConsent(): void {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const consent = getMarketingConsent();
    if (state.pixelId !== null && typeof window.fbq === 'function') {
      const revoke = consent !== 'granted';
      if (revoke !== state.revoked) {
        // Recorded first, so a throwing library cannot leave it marked as granted.
        state.revoked = revoke;
        window.fbq('consent', revoke ? 'revoke' : 'grant');
      }
    }
    if (consent === 'denied' || (consent === 'unknown' && getMarketingConsentSubject() !== null)) clearMetaPixelCookies();
  } catch { /* the dispatcher still refuses to send without consent */ }
}

function readFired(): string[] {
  try {
    const raw = window.localStorage.getItem(FIRED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function hasFired(eventId: string): boolean {
  return firedThisPage.has(eventId) || readFired().includes(eventId);
}

function rememberFired(eventId: string): void {
  firedThisPage.add(eventId);
  try {
    const next = [...readFired().filter((item) => item !== eventId), eventId].slice(-MAX_REMEMBERED_EVENTS);
    window.localStorage.setItem(FIRED_KEY, JSON.stringify(next));
  } catch { /* storage unavailable: the in-memory set still covers this page */ }
}

/** Purchase carries value and currency. Nothing else is ever attached to any event. */
function eventParameters(conversion: MetaPixelConversion): Record<string, unknown> | null {
  if (conversion.event !== 'purchase') return {};
  const { value, currency } = conversion;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  if (typeof currency !== 'string' || !CURRENCY_PATTERN.test(currency)) return null;
  return { value, currency };
}

/**
 * Send one conversion to Meta. Returns true only if it was handed to `fbq`.
 * Every refusal is silent and every failure is swallowed: tracking must never
 * affect the page it runs on.
 */
export function dispatchMetaPixelEvent(conversion: MetaPixelConversion, config: MetaPixelConfig): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (!conversion || !isMetaPixelEventKey(conversion.event)) return false;
    if (!config.enabled || !isValidMetaPixelId(config.pixelId) || config.events[conversion.event] !== true) return false;
    if (getMarketingConsent() !== 'granted') return false;
    if (state.pixelId !== config.pixelId || typeof window.fbq !== 'function' || state.revoked) return false;
    const eventId = conversion.eventId;
    if (typeof eventId !== 'string' || eventId.length === 0 || eventId.length > 128) return false;
    if (hasFired(eventId)) return false;
    const parameters = eventParameters(conversion);
    if (parameters === null) return false;

    // Recorded before the call so that an exception inside `fbq` can never
    // lead to the same conversion being sent again.
    rememberFired(eventId);
    window.fbq('trackSingle', config.pixelId, META_PIXEL_STANDARD_EVENTS[conversion.event], parameters, { eventID: eventId });
    return true;
  } catch {
    return false;
  }
}

/** Test hook: forget page-level state (does not remove an injected script). */
export function resetMetaPixelForTests(): void {
  state.pixelId = null;
  state.ready = null;
  state.revoked = false;
  firedThisPage.clear();
}
