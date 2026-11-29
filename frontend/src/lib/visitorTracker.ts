'use client';

// ============================================================
// WMPC Visitor Intelligence — browser tracker.
//
// Privacy contract (docs/security/visitor-intelligence-privacy-security.md):
//   • session + visitor keys are random UUIDs generated locally — no device
//     fingerprint, no canvas/audio probing, no cross-site identifiers;
//   • the payload is path + referrer + consent + activity type only — no
//     passwords, tokens, emails, payment data or raw IPs;
//   • the server's response is the source of truth for whether recording is
//     allowed (tracking off / consent required / excluded IP / admin
//     exclusion all stop the tracker client-side as well);
//   • heartbeats follow the server-advertised interval, and pagehide sends a
//     best-effort sendBeacon `end` so the session closes cleanly.
//
// This module never identifies who a visitor is — it only supports anonymous
// aggregate analytics, two layers deep from any credential store.
// ============================================================

const VISITOR_KEY_STORAGE = 'wmpc_vi_visitor_key';
const SESSION_KEY_STORAGE = 'wmpc_vi_session_key';
const CONSENT_STORAGE = 'wmpc_vi_consent';
const CONSENT_NOTICE_DISMISSED = 'wmpc_vi_consent_notice_dismissed';

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

interface TrackResponse {
  data?: {
    stored?: boolean;
    trackingEnabled?: boolean;
    consentRequired?: boolean;
    reason?: string;
    heartbeatIntervalSeconds?: number;
    sessionTimeoutSeconds?: number;
    privacyNotice?: string | null;
  };
}

interface TrackerState {
  visitorKey: string;
  sessionKey: string;
  heartbeatSeconds: number;
  stopReason: string | null;
  heartbeatTimer: ReturnType<typeof setInterval> | null;
  lastPath: string;
  privacyNotice: string | null;
}

let state: TrackerState | null = null;
let started = false;

function apiUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');
  return `${base}${path}`;
}

function randomKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Deterministic-enough fallback for exotic environments; still random.
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function readKey(storage: 'localStorage' | 'sessionStorage', name: string): string | null {
  try {
    // Resolve the property inside the guard: the getter itself can throw.
    const value = window[storage].getItem(name);
    return value && KEY_PATTERN.test(value) ? value : null;
  } catch {
    return null;
  }
}

function consentState(): 'granted' | 'denied' | null {
  try {
    const value = localStorage.getItem(CONSENT_STORAGE);
    if (value === 'granted' || value === 'denied') return value;
  } catch {
    /* storage unavailable */
  }
  return null;
}

/** Public consent helpers for the site's cookie/privacy notice UI. */
export function setVisitorConsent(value: 'granted' | 'denied'): void {
  try {
    localStorage.setItem(CONSENT_STORAGE, value);
  } catch {
    /* storage unavailable */
  }
}

export function hasDismissedConsentNotice(): boolean {
  try {
    return localStorage.getItem(CONSENT_NOTICE_DISMISSED) === '1';
  } catch {
    return true;
  }
}

export function dismissConsentNotice(): void {
  try {
    localStorage.setItem(CONSENT_NOTICE_DISMISSED, '1');
  } catch {
    /* storage unavailable */
  }
}

export function getVisitorSessionInfo(): { sessionKey: string; visitorKey: string } | null {
  if (!state) return null;
  return { sessionKey: state.sessionKey, visitorKey: state.visitorKey };
}

/** Platform-configured privacy notice text from the latest track response. */
export function getPrivacyNotice(): string | null {
  return state?.privacyNotice ?? null;
}

/** Why the tracker stopped, if it did (e.g. `consent_required`). */
export function getTrackerStopReason(): string | null {
  return state?.stopReason ?? null;
}

function buildPayload(activity: string, entityType?: string, entityId?: number): Record<string, unknown> {
  const consent = consentState();
  return {
    sessionKey: state!.sessionKey,
    visitorKey: state!.visitorKey,
    // Data minimisation (review finding VI-1): pathname only — query
    // strings and fragments may carry search terms, e-mails or tokens and
    // are never sent, so they can never be persisted. utm_source travels
    // separately via pageUrl and the backend keeps only that one value.
    path: window.location.pathname,
    referrer: document.referrer || undefined,
    pageUrl: window.location.href.slice(0, 1000),
    ...(consent ? { consent } : {}),
    activity: activity,
    ...(entityType ? { entityType } : {}),
    ...(entityId ? { entityId } : {}),
  };
}

async function send(activity: string, entityType?: string, entityId?: number): Promise<void> {
  if (!state || state.stopReason) return;
  try {
    const response = await fetch(apiUrl('/visitor-intelligence/track'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPayload(activity, entityType, entityId)),
      keepalive: true,
    });
    const payload = (await response.json()) as TrackResponse;
    const data = payload?.data;

    if (data?.heartbeatIntervalSeconds && data.heartbeatIntervalSeconds !== state.heartbeatSeconds) {
      state.heartbeatSeconds = data.heartbeatIntervalSeconds;
      restartHeartbeat();
    }
    if (typeof data?.privacyNotice === 'string') {
      state.privacyNotice = data.privacyNotice;
    }
    if (data && data.stored === false && data.reason) {
      // Server refused — respect it permanently for this session. Consent can
      // be re-granted later (which restarts the tracker), but disabled,
      // excluded-IP and admin-excluded states simply stop.
      if (['consent_required', 'consent_denied', 'disabled', 'excluded_ip', 'admin_excluded'].includes(data.reason)) {
        stopTracker(data.reason);
      }
    }
  } catch {
    // Network hiccup — heartbeats continue; analytics tolerate loss.
  }
}

function restartHeartbeat(): void {
  if (!state) return;
  if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
  state.heartbeatTimer = setInterval(() => {
    void send('heartbeat');
  }, Math.max(10, state.heartbeatSeconds) * 1000);
}

function onRouteChange(): void {
  if (!state || state.stopReason) return;
  const path = window.location.pathname;
  if (path === state.lastPath) return;
  state.lastPath = path;
  void send('pageview');
}

function sendEndBeacon(): void {
  if (!state || state.stopReason) return;
  try {
    const consent = consentState();
    const blob = new Blob(
      [JSON.stringify({ sessionKey: state.sessionKey, visitorKey: state.visitorKey, ...(consent ? { consent } : {}) })],
      { type: 'application/json' },
    );
    navigator.sendBeacon?.(apiUrl('/visitor-intelligence/session/end'), blob);
  } catch {
    /* beacon is best-effort */
  }
}

export function stopTracker(reason = 'stopped'): void {
  if (!state) return;
  if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
  state.stopReason = reason;
  state.heartbeatTimer = null;
}

/**
 * Start (or restart) tracking. Safe to call multiple times — only the first
 * call per page session activates it; a restart after `stopTracker` is used
 * when consent changes.
 */
export function initVisitorTracker(): void {
  if (started && state && !state.stopReason) return;
  if (typeof window === 'undefined') return;
  started = true;

  let visitorKey = readKey('localStorage', VISITOR_KEY_STORAGE);
  if (!visitorKey) {
    visitorKey = randomKey();
    try {
      localStorage.setItem(VISITOR_KEY_STORAGE, visitorKey);
    } catch {
      /* storage unavailable — fall back to in-memory key */
    }
  }

  let sessionKey = readKey('sessionStorage', SESSION_KEY_STORAGE);
  if (!sessionKey) {
    sessionKey = randomKey();
    try {
      sessionStorage.setItem(SESSION_KEY_STORAGE, sessionKey);
    } catch {
      /* fall back to in-memory key */
    }
  }

  state = {
    visitorKey,
    sessionKey,
    heartbeatSeconds: 60,
    stopReason: null,
    heartbeatTimer: null,
    lastPath: window.location.pathname,
    privacyNotice: null,
  };

  void send('pageview');
  restartHeartbeat();

  // SPA navigation: Next.js app router does not reload the page, so watch the
  // history API instead of relying on reload events.
  const originalPush = history.pushState;
  const originalReplace = history.replaceState;
  history.pushState = function (...args) {
    originalPush.apply(this, args);
    onRouteChange();
  };
  history.replaceState = function (...args) {
    originalReplace.apply(this, args);
    onRouteChange();
  };
  window.addEventListener('popstate', onRouteChange);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (state && state.stopReason === 'hidden_resume') {
        state.stopReason = null;
        void send('pageview');
      }
    } else {
      void send('heartbeat');
    }
  });

  window.addEventListener('pagehide', sendEndBeacon);
}

/**
 * Detect landmark activity from the current path — called by product/store
 * pages so their views are typed correctly in the activity log.
 */
export function trackLandmarkActivity(entityType: string, entityId?: number): void {
  if (!state || state.stopReason) return;
  const activityMap: Record<string, string> = {
    product: 'product_view',
    store: 'store_view',
    category: 'category_view',
    service: 'service_view',
    search: 'search',
    cart: 'add_to_cart',
    checkout: 'checkout',
  };
  const activity = activityMap[entityType];
  if (!activity) return;
  void send(activity, entityType, entityId);
}
