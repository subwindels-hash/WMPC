'use client';

// ============================================================
// WMPC — TikTok Pixel: loader and the single event dispatcher
//
// LOADER — the official base-code shape: a `ttq` stub whose methods queue
// until the `analytics.tiktok.com` script takes over. Three deliberate
// differences:
//   • it runs only for a valid Pixel ID and only after the person using this
//     browser granted TikTok measurement consent;
//   • the loader never sends an event. The only events that can leave leave
//     through the dispatcher below, and the two conversions it releases
//     (PlaceAnOrder / CompletePayment) come from the server after verification;
//   • it is idempotent: one script element, one pending `ttq.load`, however
//     often called.
//
// DISPATCHER — the only place in the web app that calls `ttq.track` /
// `ttq.page`. It refuses anything outside the nine-event browser allowlist,
// anything an admin has not enabled, anything without consent, and anything it
// has already sent. `place_order` / `complete_payment` are refused here by
// definition — they are server-released through the claim endpoint only.
// It never throws.
//
// WITHDRAWAL — the library cannot be unloaded from a page, so when consent is
// no longer granted (a withdrawal, or a different person taking over the
// browser) it is told to stop through TikTok's own consent switches where the
// library offers them (`ttq.revokeConsent()` / `ttq.grantConsent()`), falling
// back to `ttq.disableCookie()` / `ttq.enableCookie()`; on an explicit "no"
// TikTok's first-party cookie (`_ttp`) is removed as well.
//
// NO SECRETS — a Pixel ID is public by design. The web app holds no TikTok
// access token and makes no Events API request; the only thing it ever fetches
// from TikTok is the public script below.
// ============================================================

import { getTikTokMeasurementConsent, getTikTokMeasurementConsentSubject } from './consent';
import {
  TIKTOK_PIXEL_STANDARD_EVENTS,
  isBrowserDispatchableEvent,
  isTikTokPixelEventKey,
  isValidTikTokPixelId,
  sanitizeTikTokPixelParameters,
  type TikTokPixelConfig,
  type TikTokPixelConversion,
  type TikTokPixelEventKey,
  type TikTokPixelEventParameters,
} from './events';

const TIKTOK_SCRIPT_BASE = 'https://analytics.tiktok.com/i18n/pixel/events.js';
export const TIKTOK_PIXEL_SCRIPT_LIB = 'lib=ttq';
export const TIKTOK_PIXEL_SCRIPT_ID = 'wmpc-tiktok-pixel-script';
export const TIKTOK_PIXEL_SCRIPT_SRC = `${TIKTOK_SCRIPT_BASE}?${TIKTOK_PIXEL_SCRIPT_LIB}&sdkid=`;
const FIRED_KEY = 'wmpc:tiktok-pixel:fired:v1';
const MAX_REMEMBERED_EVENTS = 200;
const TTQ_METHODS = [
  'page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready',
  'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent',
] as const;

interface Ttq {
  (...args: unknown[]): void;
  queue: unknown[];
  methods: string[];
  setAndDefer?: (target: Ttq, method: string) => void;
  instance?: (pixelId: string) => Ttq;
  load?: (pixelId: string, options?: { partner?: string }) => void;
  page?: (...args: unknown[]) => void;
  track?: (...args: unknown[]) => void;
  identify?: (...args: unknown[]) => void;
  instances?: (...args: unknown[]) => void;
  debug?: (...args: unknown[]) => void;
  on?: (...args: unknown[]) => void;
  off?: (...args: unknown[]) => void;
  once?: (...args: unknown[]) => void;
  ready?: (...args: unknown[]) => void;
  alias?: (...args: unknown[]) => void;
  group?: (...args: unknown[]) => void;
  enableCookie?: (...args: unknown[]) => void;
  disableCookie?: (...args: unknown[]) => void;
  holdConsent?: (...args: unknown[]) => void;
  revokeConsent?: (...args: unknown[]) => void;
  grantConsent?: (...args: unknown[]) => void;
  /** Internal bookkeeping the official snippet keeps; used by the library. */
  _i?: Record<string, unknown[] & { _u?: string }>;
  _t?: Record<string, number>;
  _o?: Record<string, unknown>;
  version?: string;
}

declare global {
  interface Window {
    ttq?: Ttq;
    TiktokAnalyticsObject?: string;
  }
}

interface PixelState {
  /** The Pixel ID initialised on this page, if any. One page, one Pixel. */
  pixelId: string | null;
  /** Resolves true once `events.js` has actually loaded (false if blocked). */
  ready: Promise<boolean> | null;
  /** True while the library on this page has been told to stop. */
  revoked: boolean;
}

const state: PixelState = { pixelId: null, ready: null, revoked: false };

/** TikTok's first-party advertisement cookie. */
const TIKTOK_COOKIE_NAMES = ['_ttp'] as const;
const firedThisPage = new Set<string>();
/** Resolvers waiting on the script tag this module injected. */
const readyWaiters: Array<(loaded: boolean) => void> = [];

function settleReady(loaded: boolean): void {
  while (readyWaiters.length > 0) {
    const resolve = readyWaiters.pop();
    try { resolve?.(loaded); } catch { /* never break the caller */ }
  }
}

/** The official base-code stub, adjusted so this module learns when the script loads/fails. */
function installStub(): Ttq {
  const w = window as Window & { TiktokAnalyticsObject?: string };
  w.TiktokAnalyticsObject = 'ttq';

  const ttq = function ttqStub(...args: unknown[]) {
    ttq.queue.push(args);
  } as Ttq;
  ttq.methods = [...TTQ_METHODS];
  ttq.queue = [];
  ttq.version = '1.3';
  ttq.setAndDefer = (target: Ttq, method: string) => {
    (target as unknown as Record<string, unknown>)[method] = (...args: unknown[]) => {
      ttq.queue.push([method, ...args]);
    };
  };
  ttq.instance = (pixelId: string): Ttq => {
    const instance = (ttq._i?.[pixelId] ?? []) as unknown as Ttq;
    for (const method of ttq.methods) ttq.setAndDefer?.(instance as Ttq, method);
    return instance as Ttq;
  };
  ttq.load = (pixelId: string) => {
    const base = TIKTOK_SCRIPT_BASE;
    ttq._i = ttq._i ?? {};
    ttq._t = ttq._t ?? {};
    ttq._o = ttq._o ?? {};
    if (!Array.isArray(ttq._i[pixelId])) ttq._i[pixelId] = [] as never;
    (ttq._i[pixelId] as unknown as { _u?: string })._u = base;
    ttq._t[pixelId] = Date.now();
    ttq._o[pixelId] = {};
    const script = document.createElement('script');
    script.id = TIKTOK_PIXEL_SCRIPT_ID;
    script.type = 'text/javascript';
    script.async = true;
    script.src = `${TIKTOK_PIXEL_SCRIPT_SRC}${encodeURIComponent(pixelId)}`;
    script.onload = () => settleReady(true);
    // Blocked by the network or a content blocker: report "not ready" so no
    // conversion is claimed for a browser that cannot send it.
    script.onerror = () => settleReady(false);
    const first = document.getElementsByTagName('script')[0];
    if (first?.parentNode) first.parentNode.insertBefore(script, first);
    else document.head.appendChild(script);
  };
  for (const method of TTQ_METHODS) ttq.setAndDefer(ttq, method);
  w.ttq = ttq;
  return ttq;
}

/**
 * Load and initialise the Pixel once. Resolves true only when the library has
 * loaded for exactly this Pixel ID. Never rejects.
 */
export function ensureTikTokPixelLoaded(pixelId: string): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
    if (!isValidTikTokPixelId(pixelId)) return Promise.resolve(false);
    if (getTikTokMeasurementConsent() !== 'granted') return Promise.resolve(false);
    if (state.pixelId === pixelId && state.ready) {
      // Already on the page and consent is granted (again): lift a stop left
      // by an earlier withdrawal.
      if (state.revoked) applyTikTokPixelConsent();
      return state.ready;
    }
    // A different Pixel was already initialised on this page. Initialising a
    // second would report to both; the new one applies from the next page load.
    if (state.pixelId !== null) return Promise.resolve(false);

    const preexisting = typeof window.ttq === 'function' ? window.ttq : null;
    if (preexisting) {
      // A ttq is already on the page (for example hardcoded by an earlier
      // integration): use it as-is rather than loading the library twice.
      state.pixelId = pixelId;
      state.ready = Promise.resolve(typeof preexisting.track === 'function');
      return state.ready;
    }

    const existingScript = document.getElementById(TIKTOK_PIXEL_SCRIPT_ID);
    if (existingScript) {
      // The script is already on the page but module state was reset (or a
      // mount raced us): never add a second tag. If the library actually
      // took over, use it; otherwise report "not ready" rather than hang.
      state.pixelId = pixelId;
      state.ready = Promise.resolve(typeof window.ttq === 'function' && typeof window.ttq.track === 'function');
      return state.ready;
    }

    const ttq = installStub();
    state.pixelId = pixelId;
    state.ready = new Promise<boolean>((resolve) => {
      readyWaiters.push(resolve);
      try {
        ttq.load?.(pixelId);
      } catch {
        settleReady(false);
      }
    });
    return state.ready;
  } catch {
    return Promise.resolve(false);
  }
}

/** The Pixel ID initialised on this page, or null. */
export function initialisedTikTokPixelId(): string | null {
  return state.pixelId;
}

/** Remove TikTok's `_ttp` cookie from this site. Best-effort; never throws. */
function clearTikTokPixelCookies(): void {
  try {
    if (!TIKTOK_COOKIE_NAMES.some((name) => document.cookie.includes(`${name}=`))) return;
    // The library scopes its cookie to the registrable domain, which cannot
    // be known for certain here, so expire it on every parent of this host.
    const labels = window.location.hostname.split('.');
    const domains: Array<string | null> = [null];
    for (let index = 0; index < labels.length - 1; index += 1) domains.push(`.${labels.slice(index).join('.')}`);
    for (const name of TIKTOK_COOKIE_NAMES) {
      for (const domain of domains) {
        document.cookie = `${name}=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain ? `; domain=${domain}` : ''}`;
      }
    }
  } catch { /* cookies unavailable: nothing to remove */ }
}

/**
 * Bring TikTok's library in line with the current choice. Call whenever the
 * choice, or the person using the browser, changes.
 *  - not granted and the library is on the page → `ttq.revokeConsent()` where
 *    the deployed library offers it, otherwise `ttq.disableCookie()`;
 *  - granted again → `ttq.grantConsent()` / `ttq.enableCookie()` when offered;
 *  - TikTok's cookie stays in the browser only while the person using it has
 *    said yes: it is removed on an explicit "no", and also as soon as the
 *    browser is known to be used by someone who has not answered (after a
 *    sign-out, or when another account signs in). While the session is still
 *    being restored nobody is known yet, so nothing is removed.
 * Never throws.
 */
export function applyTikTokPixelConsent(): void {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const consent = getTikTokMeasurementConsent();
    if (state.pixelId !== null && typeof window.ttq === 'function') {
      const revoke = consent !== 'granted';
      if (revoke !== state.revoked) {
        // Recorded first, so a throwing library cannot leave it marked as granted.
        state.revoked = revoke;
        const ttq = window.ttq;
        if (revoke) {
          if (typeof ttq.revokeConsent === 'function') ttq.revokeConsent();
          else if (typeof ttq.disableCookie === 'function') ttq.disableCookie();
        } else {
          if (typeof ttq.grantConsent === 'function') ttq.grantConsent();
          else if (typeof ttq.enableCookie === 'function') ttq.enableCookie();
        }
      }
    }
    if (consent === 'denied' || (consent === 'unknown' && getTikTokMeasurementConsentSubject() !== null)) {
      clearTikTokPixelCookies();
    }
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

/**
 * Reduce requested parameters to the TikTok-safe subset. Unknown keys are
 * dropped; anything malformed refuses the send.
 */
function buildEventParameters(conversion: { event: TikTokPixelEventKey } & TikTokPixelEventParameters): Record<string, unknown> | null {
  const { event } = conversion;
  const sanitized = sanitizeTikTokPixelParameters(event, conversion);
  if (sanitized === null) return null;
  const out: Record<string, unknown> = {};
  if (sanitized.value !== undefined) out.value = sanitized.value;
  if (sanitized.currency !== undefined) out.currency = sanitized.currency;
  if (sanitized.content_id !== undefined) {
    out.contents = [{ content_id: sanitized.content_id, content_type: sanitized.content_type ?? 'product', quantity: sanitized.quantity ?? 1 }];
    out.content_type = sanitized.content_type ?? 'product';
  } else if (sanitized.content_type !== undefined) {
    out.content_type = sanitized.content_type;
  } else if (sanitized.quantity !== undefined) {
    out.quantity = sanitized.quantity;
  }
  return out;
}

/**
 * Browser-side event ids for non-conversion events. These carry no server
 * meaning; they exist to make `ttq.debug` traces readable and to future-proof
 * dedupe if events later move server-side.
 */
function localEventId(): string {
  const bytes = new Uint8Array(16);
  try {
    window.crypto?.getRandomValues?.(bytes);
  } catch {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `wmpc.browser.${hex}`;
}

interface DispatchOptions {
  /** Parameters for a browser-origin intent event. */
  parameters?: TikTokPixelEventParameters;
  /** Event id used for dedupe; a local one is generated if absent. */
  eventId?: string;
}

/**
 * Send one browser-origin intent event to TikTok. Returns true only if it was
 * handed to `ttq`. Every refusal is silent and every failure is swallowed:
 * tracking must never affect the page it runs on.
 *
 * `page_view` fires through `ttq.page()`; everything else through `ttq.track()`.
 * `place_order` / `complete_payment` are refused here by design; use
 * `dispatchClaimedTikTokConversion` for server-released conversions.
 */
export function dispatchTikTokBrowserEvent(event: TikTokPixelEventKey, config: TikTokPixelConfig, options: DispatchOptions = {}): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (!isBrowserDispatchableEvent(event)) return false;
    if (!config.enabled || !isValidTikTokPixelId(config.pixelId) || config.events[event] !== true) return false;
    if (getTikTokMeasurementConsent() !== 'granted') return false;
    if (state.pixelId !== config.pixelId || typeof window.ttq !== 'function' || state.revoked) return false;
    const eventId = typeof options.eventId === 'string' && options.eventId.length > 0 && options.eventId.length <= 128 ? options.eventId : localEventId();
    if (hasFired(eventId)) return false;
    const params = buildEventParameters({ event, ...(options.parameters ?? {}) });
    if (params === null) return false;

    rememberFired(eventId);
    if (event === 'page_view' && typeof window.ttq.page === 'function') {
      window.ttq.page();
      return true;
    }
    if (typeof window.ttq.track === 'function') {
      window.ttq.track(TIKTOK_PIXEL_STANDARD_EVENTS[event], params, { event_id: eventId });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Send one server-released conversion to TikTok. Returns true only if it was
 * handed to `ttq`. Used exclusively for PlaceAnOrder / CompletePayment after
 * the claim endpoint releases them; the browser never originates these.
 */
export function dispatchClaimedTikTokConversion(conversion: TikTokPixelConversion, config: TikTokPixelConfig): boolean {
  try {
    if (typeof window === 'undefined') return false;
    if (!conversion || !isTikTokPixelEventKey(conversion.event)) return false;
    if (conversion.event !== 'place_order' && conversion.event !== 'complete_payment') return false;
    if (!config.enabled || !isValidTikTokPixelId(config.pixelId) || config.events[conversion.event] !== true) return false;
    if (getTikTokMeasurementConsent() !== 'granted') return false;
    if (state.pixelId !== config.pixelId || typeof window.ttq !== 'function' || state.revoked) return false;
    const eventId = conversion.eventId;
    if (typeof eventId !== 'string' || eventId.length === 0 || eventId.length > 128) return false;
    if (hasFired(eventId)) return false;
    const params = buildEventParameters(conversion);
    if (params === null) return false;

    rememberFired(eventId);
    if (typeof window.ttq.track === 'function') {
      window.ttq.track(TIKTOK_PIXEL_STANDARD_EVENTS[conversion.event], params, { event_id: eventId });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Same job as `dispatchClaimedTikTokConversion`, kept under the name the Meta
 * module uses so callers mirroring that integration read the same.
 */
export const dispatchTikTokPixelEvent = dispatchClaimedTikTokConversion;

/** Test hook: forget page-level state (does not remove an injected script). */
export function resetTikTokPixelForTests(): void {
  state.pixelId = null;
  state.ready = null;
  state.revoked = false;
  firedThisPage.clear();
  readyWaiters.length = 0;
}
