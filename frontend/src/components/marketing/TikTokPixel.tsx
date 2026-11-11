'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import {
  TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT,
  getTikTokMeasurementConsent,
  tikTokMeasurementConsentSubjectForSession,
  setTikTokMeasurementConsent,
  setTikTokMeasurementConsentSubject,
  type TikTokMeasurementConsent,
} from '@/lib/tiktokPixel/consent';
import {
  DISABLED_TIKTOK_PIXEL_CONFIG,
  TIKTOK_PIXEL_BROWSER_EVENTS,
  type TikTokPixelConfig,
} from '@/lib/tiktokPixel/events';
import { applyTikTokPixelConsent, dispatchTikTokBrowserEvent } from '@/lib/tiktokPixel/pixel';
import {
  loadTikTokPixelConfig,
  loadTikTokPixelForCurrentSubject,
  observeApiResponse,
  recordTikTokMeasurementConsentGrant,
  requestTikTokPixelSync,
  setTikTokPixelSessionActive,
} from '@/lib/tiktokPixel/sync';

/** Prefixes of routes that must never send a PageView (or any browser event). */
const EXCLUDED_PATH_PREFIXES = [
  '/dashboard',
  '/admin',
  '/login',
  '/register',
  '/auth',
  '/checkout',
  '/messages',
  '/orders',
  '/wallet',
  '/account',
  '/settings',
  '/api',
] as const;

function isExcludedPath(pathname: string | null): boolean {
  if (!pathname) return true;
  const path = pathname.toLowerCase();
  return EXCLUDED_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * TikTok Pixel — mounted once for the whole app.
 *
 * Does nothing at all until an admin has enabled the Pixel with a valid ID:
 * no script, no prompt, no listeners. Once enabled it (1) asks whoever is
 * using this browser for permission, (2) loads TikTok's script only after
 * "Allow", (3) fires PageView on public route changes, and (4) for a
 * signed-in account that has itself said yes on this device, asks the server
 * which conversions it may report.
 *
 * The question is put to each person separately: the anonymous visitor, and
 * each account that signs in on this browser. One person's "Allow" is never
 * applied to another (see lib/tiktokPixel/consent.ts).
 *
 * No sign-up, checkout, payment, order or messaging code calls into this
 * component. PlaceAnOrder / CompletePayment leave only after the server has
 * verified the underlying record (see lib/tiktokPixel/sync.ts).
 */
export default function TikTokPixel() {
  const pathname = usePathname();
  // Who is using the browser: 'anon', 'u:<id>', or null while the session is
  // still being worked out. A string, so it only changes when the person does.
  const subject = useSelector((state: RootState) => tikTokMeasurementConsentSubjectForSession(state.auth));
  const isAuthenticated = subject !== null && subject !== 'anon';
  const [config, setConfig] = useState<TikTokPixelConfig>(DISABLED_TIKTOK_PIXEL_CONFIG);
  const [consent, setConsent] = useState<TikTokMeasurementConsent>('unknown');
  // The last path a PageView was sent for, so back/forward navigations and
  // effect re-runs do not double-fire.
  const lastPageViewPath = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadTikTokPixelConfig().then((loaded) => { if (alive) setConfig(loaded); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const read = () => setConsent(getTikTokMeasurementConsent());
    // Whose choice applies. Changing it re-reads the choice through the event.
    setTikTokMeasurementConsentSubject(subject);
    read();
    window.addEventListener(TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, [subject]);

  // Load TikTok's script only when it is switched on AND the person using this
  // browser said yes — and, for a signed-in account, the account-wide choice
  // still stands (checked with the server first). When that stops being true
  // — a withdrawal, a sign-out, another account — a library already on the
  // page is told to stop.
  useEffect(() => {
    if (!config.enabled) return;
    if (consent === 'granted') {
      void loadTikTokPixelForCurrentSubject(config).then((loaded) => {
        // Fire the PageView for the entry page once the script is actually
        // ready (the route-change effect below covers later navigations).
        if (loaded && pathname && !isExcludedPath(pathname) && lastPageViewPath.current !== pathname) {
          if (dispatchTikTokBrowserEvent('page_view', config)) lastPageViewPath.current = pathname;
        }
      });
    }
    applyTikTokPixelConsent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, consent, subject]);

  // Fire PageView for public routes once the pixel is live. Admin, auth,
  // checkout, messages and account routes are excluded by design: nothing
  // there is measurement-relevant and several carry personal data.
  useEffect(() => {
    if (!config.enabled || consent !== 'granted') return;
    if (isExcludedPath(pathname)) return;
    const path = pathname as string;
    if (lastPageViewPath.current === path) return;
    if (!TIKTOK_PIXEL_BROWSER_EVENTS.includes('page_view')) return;
    const sent = dispatchTikTokBrowserEvent('page_view', config);
    if (sent) lastPageViewPath.current = path;
  }, [config, consent, pathname]);

  // Ask for unreported conversions when the account, the route or the consent
  // changes. The request itself is debounced and rate-limited.
  useEffect(() => {
    const active = config.enabled && isAuthenticated;
    setTikTokPixelSessionActive(active);
    if (active && consent === 'granted') requestTikTokPixelSync();
  }, [config, isAuthenticated, consent, pathname]);

  useEffect(() => {
    if (!config.enabled) return undefined;
    let interceptorId: number | null = null;
    try {
      interceptorId = api.interceptors?.response?.use(observeApiResponse) ?? null;
    } catch { /* observation is optional */ }
    const onVisible = () => {
      if (document.visibilityState === 'visible') requestTikTokPixelSync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      try {
        if (interceptorId !== null) api.interceptors.response.eject(interceptorId);
      } catch { /* nothing to undo */ }
    };
  }, [config.enabled]);

  // Ask only when it is known who is being asked, and they have not answered.
  if (!config.enabled || subject === null || consent !== 'unknown') return null;

  const allow = () => {
    setTikTokMeasurementConsent('granted');
    // A signed-in customer's choice is kept with their account as well, with
    // the time and the version of this notice.
    if (isAuthenticated) void recordTikTokMeasurementConsentGrant();
  };

  return (
    <section
      aria-label="TikTok measurement consent"
      className="fixed inset-x-3 bottom-3 z-[60] rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:max-w-sm"
    >
      <h2 className="text-sm font-bold text-gray-900">Allow TikTok measurement?</h2>
      {/*
        This wording is the consent notice. Changing what it says in substance
        means raising TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION
        (lib/tiktokPixel/noticeVersion.ts) and the matching backend constant,
        so that everyone is asked again.
      */}
      <p className="mt-1">
        With your permission we use the TikTok Pixel to tell TikTok when you purchase on WMPC or complete a payment we
        can verify, so we can measure our advertising. If the site owner switches on page-view reporting (a separate
        setting, off by default), we also tell TikTok when you view a public page — checkout, sign-in, account, admin
        or dashboard pages are never reported, and no other browsing activity is. Only what you do after you choose
        Allow is shared; nothing you did before is. For a purchase we share the order value and currency. Once you
        allow it, TikTok&apos;s script loads in this browser, so TikTok also receives standard browser information such
        as cookies, your IP address and the page address.
      </p>
      <p className="mt-1 text-xs text-gray-500">
        Nothing is shared unless you choose Allow. Your answer applies to this device only. You can change it at any
        time on the <Link href="/privacy" className="font-semibold underline">Privacy</Link> page.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={allow}
          className="min-h-9 rounded-lg bg-gray-900 px-4 text-sm font-bold text-white hover:bg-gray-800"
        >
          Allow
        </button>
        <button
          type="button"
          onClick={() => setTikTokMeasurementConsent('denied')}
          className="min-h-9 rounded-lg border border-gray-300 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          No thanks
        </button>
      </div>
    </section>
  );
}
