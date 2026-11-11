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
import { TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT, getTikTokMeasurementConsent } from '@/lib/tiktokPixel/consent';
import { loadTikTokPixelConfig } from '@/lib/tiktokPixel/sync';
import { getTrackerStopReason, hasDismissedConsentNotice } from '@/lib/visitorTracker';

/** A tab that comes back to the front re-reads the configuration if its copy is older than this. */
const CONFIG_MAX_AGE_MS = 5 * 60_000;

const NOT_LOADED: GoogleAnalyticsConfigAnswer = { config: DISABLED_GOOGLE_ANALYTICS_CONFIG, answered: false };

/**
 * The other integrations that put a consent question on the screen. This one
 * only looks at them to know whether their question is showing: is the
 * integration switched on, and has the person using this browser answered it.
 * Nothing else of theirs is used, and their answers are never read as an
 * answer to this question.
 */
const OTHER_PROMPTS = [
  { isOn: () => loadMetaPixelConfig().then((loaded) => loaded.enabled === true), choice: getMarketingConsent, changed: MARKETING_CONSENT_CHANGED_EVENT },
  { isOn: () => loadTikTokPixelConfig().then((loaded) => loaded.enabled === true), choice: getTikTokMeasurementConsent, changed: TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT },
] as const;

/**
 * Visitor Intelligence — the site's own visitor statistics
 * (lib/visitorTracker.ts) — is a different thing with a question of its own:
 * a bar across the bottom of the page whose button reads "Allow analytics".
 * It appears only where an admin has made those statistics need consent, and
 * only after its server has said so. Its answer is never read as an answer to
 * this question, and nothing else of it is used here.
 *
 * It announces nothing, so it is asked from time to time while this question
 * is waiting. Three answers:
 *   'showing'      its server refused for want of consent and the bar has not
 *                  been answered: it is on the screen, or will be in a moment;
 *   'not-showing'  the bar has been answered on this device (it is never shown
 *                  again), or its tracker stopped for another reason;
 *   'not-known'    its tracker is recording — or its server has not answered
 *                  yet. The two cannot be told apart from here.
 */
type VisitorNotice = 'showing' | 'not-showing' | 'not-known';

function visitorNotice(): VisitorNotice {
  if (hasDismissedConsentNotice()) return 'not-showing';
  const stopped = getTrackerStopReason();
  if (stopped === 'consent_required') return 'showing';
  return stopped === null ? 'not-known' : 'not-showing';
}

/** How long this question waits for Visitor Intelligence's server to say whether its bar will appear. */
export const VISITOR_NOTICE_SETTLE_MS = 3_000;
/** How often it looks while this question is waiting or open. */
export const VISITOR_NOTICE_POLL_MS = 500;

/**
 * Where the question sits on the screen.
 *
 * On a phone or tablet the site has a navigation bar fixed to the bottom of
 * every page (components/layout/MobileBottomNavigation.tsx, and the home-page
 * variants of it): 4rem tall plus the device's safe area, drawn above
 * everything else down there, and shown unless the device has a mouse or the
 * screen is wide — `lg` for most of them, `xl` for one. A box at the very
 * bottom of the screen ends up underneath it — and this question's two
 * buttons are at its bottom edge. So wherever one of those bars can be
 * showing, the question stands on top of it (4.5rem plus the safe area);
 * everywhere else it sits in the corner.
 *
 * It is never taller than the screen: the notice scrolls inside it, and the
 * two buttons stay in view below the notice.
 *
 * Found by the first run in a real browser at a phone's size (11 November
 * 2026). Until then both buttons lay under the navigation bar: on a phone the
 * question could be neither answered nor closed.
 */
export const PROMPT_PLACEMENT = [
  'fixed inset-x-3 z-[60] sm:inset-x-auto sm:left-4 sm:max-w-sm',
  'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] xl:bottom-4 [@media(hover:hover)_and_(pointer:fine)]:bottom-4',
  'flex max-h-[calc(100dvh_-_6rem_-_env(safe-area-inset-bottom))] flex-col',
].join(' ');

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
  // Another integration's question is on screen, or may still appear: one question at a time.
  const [otherPromptOpen, setOtherPromptOpen] = useState(true);
  // Visitor Intelligence's bar is not on the screen and is not about to be.
  const [visitorNoticeClear, setVisitorNoticeClear] = useState(false);
  /** The person this question has been put to on this page. Once on the screen it stays there until answered. */
  const askedOf = useRef<string | null>(null);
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

  // Is another integration's question showing (Meta's or TikTok's)? Those are
  // asked first; this one waits, so that it never covers another question or
  // is covered by one. Until it is known for every one of them whether it is
  // switched on, a question may still appear — so this one waits for that too.
  useEffect(() => {
    let alive = true;
    const on: Array<boolean | null> = OTHER_PROMPTS.map(() => null);
    const read = () => {
      if (!alive || on.includes(null)) return;
      setOtherPromptOpen(OTHER_PROMPTS.some((other, index) => on[index] === true && other.choice() === 'unknown'));
    };
    OTHER_PROMPTS.forEach((other, index) => {
      void other.isOn()
        .then((isOn) => { on[index] = isOn; })
        // An integration whose configuration cannot be read asks nothing.
        .catch(() => { on[index] = false; })
        .then(read);
      window.addEventListener(other.changed, read);
    });
    window.addEventListener('storage', read);
    return () => {
      alive = false;
      OTHER_PROMPTS.forEach((other) => window.removeEventListener(other.changed, read));
      window.removeEventListener('storage', read);
    };
  }, [subject]);

  // Nothing is measured on an excluded page, so nobody is asked there.
  const measurablePage = useMemo(() => {
    try { return typeof pathname === 'string' && classifyPath(pathname).area !== 'excluded'; } catch { return false; }
  }, [pathname]);

  // Visitor Intelligence's bar goes first as well: two questions that both say
  // "analytics" must not be on the screen together. This one waits while that
  // bar is showing, and — because that bar appears a moment after the page
  // does — until it is known that it will not, or VISITOR_NOTICE_SETTLE_MS have
  // passed without its server refusing. No timer runs once this question has
  // been answered or while Google Analytics is switched off.
  const unanswered = config.enabled && subject !== null && consent === 'unknown';
  useEffect(() => {
    if (!unanswered) return undefined;
    const since = Date.now();
    const read = () => {
      const notice = visitorNotice();
      setVisitorNoticeClear(notice === 'not-showing' || (notice === 'not-known' && Date.now() - since >= VISITOR_NOTICE_SETTLE_MS));
    };
    read();
    const timer = window.setInterval(read, VISITOR_NOTICE_POLL_MS);
    return () => {
      window.clearInterval(timer);
      // The next time this question is open it waits afresh, rather than showing for an instant on the old answer.
      setVisitorNoticeClear(false);
    };
  }, [unanswered]);

  // Ask only when it is known who is being asked, they have not answered,
  // and the answer would make a difference on this page.
  //
  // Once this question is on the screen it does not step back for Visitor
  // Intelligence's bar, should that still appear: a question that vanishes
  // under somebody's finger hands their tap to whatever is beneath it — and
  // beneath it would be a button that reads "Allow analytics". This question
  // lies above that bar, so its own buttons stay reachable.
  const asking = unanswered && !otherPromptOpen && measurablePage && (visitorNoticeClear || askedOf.current === subject);
  useEffect(() => {
    if (asking) askedOf.current = subject;
  }, [asking, subject]);
  if (!asking) return null;

  const allow = () => {
    // A signed-in customer's choice is kept with their account as well, with
    // the time and the version of this notice. Anything that reads the
    // account's choice afterwards waits for this write (lib/analytics/sync.ts).
    if (isAuthenticated) void recordAnalyticsConsentGrant();
    setAnalyticsConsent('granted');
  };

  return (
    <section
      aria-label="Google Analytics consent"
      className={`${PROMPT_PLACEMENT} rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-xl`}
    >
      {/* The notice scrolls when the screen is short; the buttons below it never leave the screen. */}
      <div className="min-h-0 overflow-y-auto" data-testid="google-analytics-notice">
        <h2 className="text-sm font-bold text-gray-900">Allow Google Analytics?</h2>
        {/*
          This wording is the consent notice. Changing what it says in substance
          means raising ANALYTICS_CONSENT_NOTICE_VERSION (lib/analytics/noticeVersion.ts)
          and the matching backend constant, so that everyone is asked again.

          It speaks for Google Analytics only, and by name ("For Google Analytics
          we do not send…", "left out of Google Analytics", "Google Analytics
          measures only…", "Google Analytics stays off"). Two reasons:

          Other integrations have their own question and their own notice: under
          the advertising permission Google's tag can be on the page for Google
          Ads, on every page, and Google Ads can send Google hashed contact
          details. A sentence here that spoke for "Google" or "this site" as a
          whole would not be true.

          And "analytics" alone no longer means this: the site keeps visitor
          statistics of its own (Visitor Intelligence), which calls itself
          analytics too, has its own switch, and by default records page visits —
          on every page, the ones left out here included — without this
          permission. A sentence here about "analytics" would be read as covering
          those, and would not be true either.
        */}
        <p className="mt-1">
          With your permission we use Google Analytics to see how this site is used — which pages are visited, what
          is searched for, which products are viewed, added to a cart or bought, and steps such as signing in or
          sending an enquiry — so that we can improve it. Once you allow it, Google&apos;s script loads in this
          browser and sets cookies, so Google also receives standard browser information such as your IP address,
          your browser and device type, and which page you are on.
        </p>
        <p className="mt-1">
          For Google Analytics we do not send Google your name, email address, phone number or account number.
          Pharmacy and health pages and products, identity checks, staff areas and pages opened from a personal
          link (such as a password reset, an invoice or a parcel-tracking link) are left out of Google Analytics
          altogether. Google Analytics measures only what you do after you choose Allow.
        </p>
        <p className="mt-1 text-xs text-gray-500">
          Google Analytics stays off unless you choose Allow. Your answer is about Google Analytics only and
          applies to this device only. You can change it at any time on
          the <Link href="/privacy" className="font-semibold underline">Privacy</Link> page.
        </p>
      </div>
      <div className="mt-3 flex shrink-0 flex-wrap gap-2">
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
