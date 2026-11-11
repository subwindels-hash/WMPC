'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSelector, useStore } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import { setCartObserver } from '@/lib/analytics/cartObserver';
import { DISABLED_GOOGLE_ANALYTICS_CONFIG } from '@/lib/analytics/config';
import {
  ANALYTICS_CONSENT_CHANGED_EVENT,
  analyticsConsentSubjectForSession,
  getAnalyticsConsent,
  setAnalyticsConsent,
  setAnalyticsConsentSubject,
  type AnalyticsConsent,
} from '@/lib/analytics/consent';
import { clearGoogleAnalyticsCookies } from '@/lib/analytics/gtag';
import {
  observeAnalyticsApiResponse,
  observeAnalyticsClick,
  observeCartChange,
  observeCartRestored,
} from '@/lib/analytics/observers';
import { classifyPath } from '@/lib/analytics/routes';
import {
  loadGoogleAnalyticsConfig,
  recordAnalyticsConsentGrant,
  requestGoogleAnalyticsSync,
  resolveAnalyticsPermission,
  setGoogleAnalyticsSessionActive,
  type GoogleAnalyticsConfigAnswer,
} from '@/lib/analytics/sync';
import { enterPage, setAnalyticsCartReader, setAnalyticsState } from '@/lib/analytics/tracker';
import { MARKETING_CONSENT_CHANGED_EVENT, getMarketingConsent } from '@/lib/metaPixel/consent';
import { loadMetaPixelConfig } from '@/lib/metaPixel/sync';

/** A tab that comes back to the front re-reads the configuration if its copy is older than this. */
const CONFIG_MAX_AGE_MS = 5 * 60_000;

const NOT_LOADED: GoogleAnalyticsConfigAnswer = { config: DISABLED_GOOGLE_ANALYTICS_CONFIG, answered: false };

function sameAnswer(a: GoogleAnalyticsConfigAnswer, b: GoogleAnalyticsConfigAnswer): boolean {
  return a.answered === b.answered
    && a.config.enabled === b.config.enabled
    && a.config.measurementId === b.config.measurementId
    && a.config.gtmContainerId === b.config.gtmContainerId;
}

/**
 * Google Analytics — mounted once for the whole app.
 *
 * Does nothing visible, and loads nothing from Google, until an admin has
 * switched Google Analytics on with a valid Measurement ID. Once it is on,
 * this component:
 *
 *   1. asks whoever is using this browser for permission — each person for
 *      themselves: the visitor who is not signed in, and each account;
 *   2. tells the tracker (lib/analytics/tracker.ts) who that is, what they
 *      chose, and which page is open. The tracker decides what may be sent;
 *      Google's script is loaded only after "Allow", and never on a page that
 *      is excluded from measurement;
 *   3. lets three passive observers notice what happens (API responses, cart
 *      changes, clicks on product links) and, for a signed-in account, asks
 *      the server which purchases and refunds it may report.
 *
 * No page, cart, checkout, sign-in or booking code calls into this component
 * or into the library behind it.
 */
export default function GoogleAnalytics() {
  const pathname = usePathname();
  const store = useStore<RootState>();
  // Who is using the browser: 'anon', 'u:<id>', or null while the session is
  // still being worked out. A string, so it only changes when the person does.
  const subject = useSelector((state: RootState) => analyticsConsentSubjectForSession(state.auth));
  const isAuthenticated = subject !== null && subject !== 'anon';
  const [answer, setAnswer] = useState<GoogleAnalyticsConfigAnswer>(NOT_LOADED);
  const [consent, setConsent] = useState<AnalyticsConsent>('unknown');
  // The marketing-measurement prompt (another integration) is on screen, or may be: one question at a time.
  const [otherPromptOpen, setOtherPromptOpen] = useState(true);
  /** The person and configuration the tracker was last told "permitted" for. */
  const permittedFor = useRef<string | null>(null);
  const config = answer.config;

  // The admin's configuration: read once, and again when a tab that has been
  // in the background for a while comes back — an admin may have switched
  // Google Analytics off, or pointed it at another property, in the meantime.
  useEffect(() => {
    let alive = true;
    let loadedAt = 0;
    const load = (force: boolean) => {
      void loadGoogleAnalyticsConfig(force).then((loaded) => {
        if (!alive) return;
        loadedAt = Date.now();
        setAnswer((previous) => (sameAnswer(previous, loaded) ? previous : loaded));
      });
    };
    load(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - loadedAt >= CONFIG_MAX_AGE_MS) load(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Whose choice applies, and what it is. A change made elsewhere — the
  // Privacy page, another tab, a withdrawal the server reported — arrives
  // through the event.
  useEffect(() => {
    const read = () => setConsent(getAnalyticsConsent());
    setAnalyticsConsentSubject(subject);
    read();
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, [subject]);

  // Which page is open. The tracker is told about every page, also while
  // nothing is permitted: measurement starts with the page that is open when
  // somebody allows it. Only the campaign parameters of the query are ever used.
  useEffect(() => {
    enterPage(pathname, typeof window === 'undefined' ? '' : window.location.search);
  }, [pathname]);

  // May this person be measured? For a visitor that is their choice on this
  // device. For an account the server is asked as well, so that a withdrawal
  // made on another device keeps Google's script from loading here. Until the
  // answer is in — and whenever the person or the configuration changes —
  // nothing is permitted.
  useEffect(() => {
    let alive = true;
    const who = `${subject ?? ''}|${config.enabled ? `${config.measurementId}|${config.gtmContainerId ?? ''}` : 'off'}`;
    if (!config.enabled || subject === null || consent !== 'granted') {
      permittedFor.current = null;
      setAnalyticsState({ config, permitted: false });
      return undefined;
    }
    if (permittedFor.current !== who) setAnalyticsState({ config, permitted: false });
    void resolveAnalyticsPermission(config).then((permitted) => {
      if (!alive) return;
      permittedFor.current = permitted ? who : null;
      setAnalyticsState({ config, permitted });
    });
    return () => { alive = false; };
    // `pathname`: an account whose choice could not be checked is asked about again on the next page.
  }, [config, subject, consent, pathname]);

  // An explicit "off" from the server: nothing of Google Analytics stays in
  // this browser. (Not when the server merely could not be reached.)
  useEffect(() => {
    if (answer.answered && !answer.config.enabled) clearGoogleAnalyticsCookies();
  }, [answer]);

  // Ask for unreported purchases and refunds when the account, the page or
  // the choice changes. The request itself is debounced and rate-limited.
  useEffect(() => {
    const active = config.enabled && isAuthenticated;
    setGoogleAnalyticsSessionActive(active);
    if (active && consent === 'granted') requestGoogleAnalyticsSync();
  }, [config, isAuthenticated, consent, pathname]);

  // The observers, only while Google Analytics is switched on. They watch;
  // they never change a response, an action or a click.
  useEffect(() => {
    if (!config.enabled) return undefined;
    let interceptorId: number | null = null;
    try {
      interceptorId = api.interceptors?.response?.use(observeAnalyticsApiResponse) ?? null;
    } catch { /* observation is optional */ }
    setCartObserver({ onChange: observeCartChange, onRestored: observeCartRestored });
    setAnalyticsCartReader(() => store.getState().cart?.items);
    document.addEventListener('click', observeAnalyticsClick, true);
    const onVisible = () => {
      if (document.visibilityState === 'visible') requestGoogleAnalyticsSync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('click', observeAnalyticsClick, true);
      setAnalyticsCartReader(null);
      setCartObserver(null);
      try {
        if (interceptorId !== null) api.interceptors.response.eject(interceptorId);
      } catch { /* nothing to undo */ }
    };
  }, [config.enabled, store]);

  // Is the marketing-measurement prompt showing? It is asked first; this one
  // waits, so that nobody faces two questions at once.
  useEffect(() => {
    let alive = true;
    let otherEnabled: boolean | null = null;
    const read = () => {
      if (alive && otherEnabled !== null) setOtherPromptOpen(otherEnabled && getMarketingConsent() === 'unknown');
    };
    void loadMetaPixelConfig()
      .then((loaded) => { otherEnabled = loaded.enabled === true; })
      .catch(() => { otherEnabled = false; })
      .then(read);
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      alive = false;
      window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, [subject]);

  // Nothing is measured on an excluded page, so nobody is asked there.
  const measurablePage = useMemo(() => {
    try { return typeof pathname === 'string' && classifyPath(pathname).area !== 'excluded'; } catch { return false; }
  }, [pathname]);

  // Ask only when it is known who is being asked, they have not answered,
  // and the answer would make a difference on this page.
  if (!config.enabled || subject === null || consent !== 'unknown' || otherPromptOpen || !measurablePage) return null;

  const allow = () => {
    // A signed-in customer's choice is kept with their account as well, with
    // the time and the version of this notice. Anything that reads the
    // account's choice afterwards waits for this write (lib/analytics/sync.ts).
    if (isAuthenticated) void recordAnalyticsConsentGrant();
    setAnalyticsConsent('granted');
  };

  return (
    <section
      aria-label="Analytics consent"
      className="fixed inset-x-3 bottom-3 z-[60] rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-xl sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-sm"
    >
      <h2 className="text-sm font-bold text-gray-900">Allow analytics?</h2>
      {/*
        This wording is the consent notice. Changing what it says in substance
        means raising ANALYTICS_CONSENT_NOTICE_VERSION (lib/analytics/noticeVersion.ts)
        and the matching backend constant, so that everyone is asked again.
      */}
      <p className="mt-1">
        With your permission we use Google Analytics to see how this site is used — which pages are visited, what
        is searched for, which products are viewed, added to a cart or bought, and steps such as signing in or
        sending an enquiry — so that we can improve it. Once you allow it, Google&apos;s script loads in this
        browser and sets cookies, so Google also receives standard browser information such as your IP address,
        your browser and device type, and which page you are on.
      </p>
      <p className="mt-1">
        We do not send Google your name, email address, phone number or account number. Pharmacy and health pages
        and products, identity checks, staff areas and pages opened from a personal link (such as a password
        reset, an invoice or a parcel-tracking link) are not measured at all. Only what you do after you choose
        Allow is measured.
      </p>
      <p className="mt-1 text-xs text-gray-500">
        Nothing is loaded unless you choose Allow. Your answer applies to this device only. You can change it at
        any time on the <Link href="/privacy" className="font-semibold underline">Privacy</Link> page.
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
          onClick={() => setAnalyticsConsent('denied')}
          className="min-h-9 rounded-lg border border-gray-300 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          No thanks
        </button>
      </div>
    </section>
  );
}
