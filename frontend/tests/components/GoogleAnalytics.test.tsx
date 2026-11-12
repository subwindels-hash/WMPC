import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { analyze } from '../a11y/harness';
import { cartObserverMiddleware } from '@/lib/analytics/cartObserver';
import { getAnalyticsConsent, getAnalyticsConsentSubject, setAnalyticsConsent } from '@/lib/analytics/consent';
import { observeAnalyticsApiResponse } from '@/lib/analytics/observers';
import { getMarketingConsent, resetMarketingConsentForTests } from '@/lib/metaPixel/consent';
import { MARKETING_CONSENT_NOTICE_VERSION } from '@/lib/metaPixel/noticeVersion';
import { META_PIXEL_SCRIPT_ID, resetMetaPixelForTests } from '@/lib/metaPixel/pixel';
import { resetMetaPixelSyncForTests } from '@/lib/metaPixel/sync';
import { getTikTokMeasurementConsent, resetTikTokMeasurementConsentForTests } from '@/lib/tiktokPixel/consent';
import { TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION } from '@/lib/tiktokPixel/noticeVersion';
import { TIKTOK_PIXEL_SCRIPT_ID, resetTikTokPixelForTests } from '@/lib/tiktokPixel/pixel';
import { resetTikTokPixelSyncForTests } from '@/lib/tiktokPixel/sync';
import cartReducer, { addToCart } from '@/store/cartSlice';
import { dismissConsentNotice, getTrackerStopReason, hasDismissedConsentNotice, stopTracker } from '@/lib/visitorTracker';
import VisitorConsentNotice from '@/components/visitorIntelligence/VisitorConsentNotice';
import VisitorTracker from '@/components/visitorIntelligence/VisitorTracker';
import {
  MEASUREMENT_ID,
  ORIGIN,
  consentCalls,
  cookieNames,
  disableFlag,
  finishScriptLoad,
  googleScripts,
  resetGoogleAnalytics,
  sentEvents,
  sentNamed,
  sentNames,
  tagScripts,
} from '../lib/googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// <GoogleAnalytics /> is mounted once for the whole app, and
// <AnalyticsPreference /> sits on the Privacy page.
//
// What they must guarantee:
//   · while an admin has not switched Google Analytics on, nothing is
//     rendered, loaded or listened to — the app behaves as it did before;
//   · Google's script is requested only after the visitor chooses "Allow",
//     and never on a page that is excluded from measurement;
//   · "No thanks" is remembered and loads nothing;
//   · each person is asked for themselves: an account is not covered by a
//     "yes" given before it signed in, by another account on the same
//     browser, or on another device;
//   · every page is reported once, as a cleaned address;
//   · consent can be withdrawn as easily as it was given, and withdrawing
//     stops Google's tag on the page and removes its cookies.
//
// Google's script is never downloaded here (jsdom does not run external
// scripts); the tag's queue records what would have been sent.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({
  /** The current route. Components that read it are re-rendered when it changes, as with the real router. */
  pathname: { value: '/', listeners: new Set<() => void>() },
  use: vi.fn(),
  eject: vi.fn(),
  /** When set, reading the TikTok Pixel's configuration fails outright instead of answering. */
  tiktokConfigBroken: { value: false },
}));

vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (listener: () => void) => {
    mocks.pathname.listeners.add(listener);
    return () => { mocks.pathname.listeners.delete(listener); };
  };
  return { usePathname: () => useSyncExternalStore(subscribe, () => mocks.pathname.value) };
});
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock('@/lib/api', () => ({
  default: { interceptors: { response: { use: mocks.use, eject: mocks.eject } } },
}));
// The real module, except that one test can make the configuration read fail
// in a way the module itself never does (it answers "off" when the server
// cannot be reached).
vi.mock('@/lib/tiktokPixel/sync', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/tiktokPixel/sync')>();
  return {
    ...original,
    loadTikTokPixelConfig: (force?: boolean) =>
      (mocks.tiktokConfigBroken.value ? Promise.reject(new Error('configuration unreadable')) : original.loadTikTokPixelConfig(force)),
  };
});

const { default: GoogleAnalytics, PROMPT_PLACEMENT, VISITOR_NOTICE_POLL_MS, VISITOR_NOTICE_SETTLE_MS } = await import('@/components/analytics/GoogleAnalytics');
const AnalyticsPreference = (await import('@/components/analytics/AnalyticsPreference')).default;
const MetaPixel = (await import('@/components/marketing/MetaPixel')).default;
const TikTokPixel = (await import('@/components/marketing/TikTokPixel')).default;

const ENABLED = { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: null, consentVersion: 1 };
const META_ENABLED = { enabled: true, pixelId: '123456789012345', events: { sign_up: true, lead: true, purchase: true, booking: true }, consentVersion: MARKETING_CONSENT_NOTICE_VERSION };
const INTERCEPTOR_ID = 11;
const USER_ID = 42;
const CONSENT_STORAGE_KEY = 'wmpc:analytics-measurement-consent:v1';
const MARKETING_CONSENT_STORAGE_KEY = 'wmpc:marketing-measurement-consent:v2';
const TIKTOK_ENABLED = { enabled: true, pixelId: 'C4A1B2C3D4E5F6G7H8J9', events: { place_order: true, complete_payment: true }, consentVersion: TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION };
const TIKTOK_CONSENT_STORAGE_KEY = 'wmpc:tiktok-measurement-consent:v1';
const CHOSEN_AT = '2026-11-08T09:30:00.000Z';
const PURCHASE = {
  event: 'purchase', eventId: 'wmpc.purchase.0123456789abcdef01234567', transactionId: 'wmpc.0123456789abcdef01234567',
  value: 3000, currency: 'NGN', tax: 0, shipping: 200, items: [{ itemId: '5', itemName: 'Red shoes', quantity: 2, price: 1500 }],
};

type Choice = 'granted' | 'denied';

/** Put choices straight into this browser's storage, as an earlier visit would have left them. */
function seedConsent(choices: Partial<Record<'anon' | number, Choice>>) {
  const subjects: Record<string, { status: Choice; at: string; policyVersion: number }> = {};
  for (const [who, status] of Object.entries(choices)) {
    subjects[who === 'anon' ? 'anon' : `u:${who}`] = { status: status as Choice, at: CHOSEN_AT, policyVersion: 1 };
  }
  window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, subjects }));
}

function seedMarketingConsent(choices: Partial<Record<'anon' | number, Choice>>) {
  const subjects: Record<string, { status: Choice; at: string; policyVersion: number }> = {};
  for (const [who, status] of Object.entries(choices)) {
    subjects[who === 'anon' ? 'anon' : `u:${who}`] = { status: status as Choice, at: CHOSEN_AT, policyVersion: MARKETING_CONSENT_NOTICE_VERSION };
  }
  window.localStorage.setItem(MARKETING_CONSENT_STORAGE_KEY, JSON.stringify({ v: 2, subjects }));
}

function seedTikTokConsent(choices: Partial<Record<'anon' | number, Choice>>) {
  const subjects: Record<string, { status: Choice; at: string; policyVersion: number }> = {};
  for (const [who, status] of Object.entries(choices)) {
    subjects[who === 'anon' ? 'anon' : `u:${who}`] = { status: status as Choice, at: CHOSEN_AT, policyVersion: TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION };
  }
  window.localStorage.setItem(TIKTOK_CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, subjects }));
}

interface Call { url: string; method: string; body: any; headers: Record<string, string> }
interface AccountConsentRow { id: number; consent_type: string; status: string; version: number; expires_at: string | null }

function jsonResponse(data: unknown, ok = true) {
  return { ok, status: ok ? 200 : 400, json: async () => ({ success: ok, data }) } as Response;
}

/**
 * The server as the page sees it. `account` is what the Consent Center holds
 * for the signed-in account when the test starts; it is listed on GET and
 * updated on POST, and — like the real one — a consent that is already granted
 * is not granted again. `restricted` are the pharmacy products.
 */
function stubServer(plan: {
  /**
   * What Visitor Intelligence's server answers its tracker (main's code, used as it is):
   * it records, it refuses for want of consent, or it is switched off. A number delays the
   * first answer by that many milliseconds.
   */
  visitor?: 'recording' | 'consent_required' | 'disabled';
  visitorDelayMs?: number;
  config?: unknown;
  failConfig?: boolean;
  meta?: unknown;
  tiktok?: unknown;
  account?: 'none' | 'granted' | 'revoked';
  failConsentRead?: boolean;
  claims?: unknown[];
  restricted?: number[];
} = {}) {
  const state = { ...plan };
  const claims = [...(plan.claims ?? [])];
  const calls: Call[] = [];
  const row = (status: string, version = 1): AccountConsentRow => ({ id: 1, consent_type: 'google_analytics_measurement', status, version, expires_at: null });
  let account: AccountConsentRow | null = plan.account === 'granted' ? row('GRANTED') : plan.account === 'revoked' ? row('REVOKED') : null;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method, body, headers: (init?.headers ?? {}) as Record<string, string> });
    if (url.includes('/visitor-intelligence/')) {
      if (state.visitorDelayMs) await new Promise((resolve) => setTimeout(resolve, state.visitorDelayMs));
      // Its server: with consent stated it records; without, it answers as planned.
      if (body?.consent === 'granted' || (state.visitor ?? 'recording') === 'recording') return jsonResponse({ stored: true });
      if (body?.consent === 'denied') return jsonResponse({ stored: false, reason: 'consent_denied' });
      return jsonResponse({ stored: false, reason: state.visitor });
    }
    if (url.endsWith('/analytics/google-analytics/config')) {
      if (state.failConfig) throw new Error('network down');
      return jsonResponse(state.config ?? { enabled: false });
    }
    if (url.endsWith('/analytics/meta-pixel/config')) return jsonResponse(state.meta ?? { enabled: false });
    if (url.endsWith('/analytics/tiktok-pixel/config')) return jsonResponse(state.tiktok ?? { enabled: false });
    if (url.includes('/analytics/google-analytics/products/screen')) {
      const ids = (new URL(url, ORIGIN).searchParams.get('ids') ?? '').split(',').filter(Boolean).map(Number);
      return jsonResponse({ restricted: ids.filter((id) => (state.restricted ?? []).includes(id)) });
    }
    if (url.endsWith('/analytics/google-analytics/events/claim')) {
      return jsonResponse(claims.length ? claims.shift() : { status: 'ok', consent: 'granted', events: [] });
    }
    if (url.endsWith('/consent-center/consents')) {
      if (method === 'GET') {
        if (state.failConsentRead) throw new Error('network down');
        return jsonResponse(account ? [account] : []);
      }
      if (body.consentType !== 'google_analytics_measurement') return jsonResponse({ id: 2 });
      if (body.status === 'GRANTED' && account?.status === 'GRANTED') return jsonResponse(null, false);
      account = row(body.status, body.version);
      return jsonResponse({ id: 1 });
    }
    return jsonResponse(null, false);
  }));
  const to = (part: string) => calls.filter((call) => call.url.includes(part));
  return {
    calls,
    /** Change what the server answers from now on. */
    set: (next: Partial<typeof plan>) => { Object.assign(state, next); },
    configCalls: () => to('/analytics/google-analytics/config'),
    claimCalls: () => to('/analytics/google-analytics/events/claim'),
    screenCalls: () => to('/analytics/google-analytics/products/screen'),
    /** Requests that change the account's analytics consent. */
    consentWrites: () => to('/consent-center/consents').filter((call) => call.method === 'POST' && call.body?.consentType === 'google_analytics_measurement'),
    /** Requests that only ask what the account's consent is. */
    consentReads: () => to('/consent-center/consents').filter((call) => call.method === 'GET'),
    /** What Visitor Intelligence's tracker sent. */
    visitorCalls: () => to('/visitor-intelligence/'),
    /** Everything this integration asked its own server, by path. */
    ownCalls: () => calls.filter((call) => call.url.includes('google-analytics') || call.url.includes('/consent-center/')),
    account: () => account,
  };
}

interface AuthState {
  hasInitialized: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  user: { id: number; email: string } | null;
}

const signedOut = (): AuthState => ({ hasInitialized: true, isLoading: false, isAuthenticated: false, user: null });
const signedInAs = (id: number): AuthState => ({ hasInitialized: true, isLoading: false, isAuthenticated: true, user: { id, email: `buyer${id}@example.test` } });
/** Page load with a stored token that has not been checked yet. */
const restoring = (): AuthState => ({ hasInitialized: false, isLoading: true, isAuthenticated: false, user: null });

function makeStore(initial: AuthState) {
  return configureStore({
    reducer: {
      auth: (state: AuthState = initial, action: { type: string; payload?: AuthState }) =>
        (action.type === 'auth/set' && action.payload ? action.payload : state),
      cart: cartReducer,
    },
    // As in the real store: the cart observer, after the default middleware.
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(cartObserverMiddleware),
  });
}

function renderWithStore(ui: React.ReactElement, { signedIn = false, auth }: { signedIn?: boolean; auth?: AuthState } = {}) {
  const initial = auth ?? (signedIn ? signedInAs(USER_ID) : signedOut());
  if (initial.user) window.localStorage.setItem('wmpc_access_token', 'token-abc');
  const store = makeStore(initial);
  const view = render(<Provider store={store}>{ui}</Provider>);
  /** Change who is using the browser, as a sign-in, sign-out or account switch does. */
  const setAuth = (next: AuthState) => act(() => { store.dispatch({ type: 'auth/set', payload: next }); });
  /** Move to another page, as the router does. */
  const goTo = (pathname: string) => act(() => {
    mocks.pathname.value = pathname;
    for (const listener of [...mocks.pathname.listeners]) listener();
  });
  return { ...view, store, setAuth, goTo };
}

/** Let the configuration request and the effects that follow it settle. */
async function settle() {
  await act(async () => {
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

const prompt = () => screen.queryByRole('region', { name: 'Google Analytics consent' });
/** Visitor Intelligence's own question: a bar across the bottom of the page (main's component). */
const visitorBar = () => screen.queryByRole('dialog', { name: 'Analytics privacy notice' });
const otherPrompt = () => screen.queryByRole('region', { name: 'Marketing measurement consent' });
const tiktokPrompt = () => screen.queryByRole('region', { name: 'TikTok measurement consent' });
const pageViews = () => sentNamed('page_view').map((event) => event.params.page_location);
const lastConsent = () => consentCalls().at(-1);

beforeEach(() => {
  // Visitor Intelligence's bar was answered on this device at some earlier time — the state in which
  // it has no say in when this question appears. The tests that are about that bar undo this.
  dismissConsentNotice();
  resetGoogleAnalytics();
  resetMetaPixelForTests();
  resetMetaPixelSyncForTests();
  resetMarketingConsentForTests();
  document.getElementById(META_PIXEL_SCRIPT_ID)?.remove();
  delete window.fbq;
  delete window._fbq;
  resetTikTokPixelForTests();
  resetTikTokPixelSyncForTests();
  resetTikTokMeasurementConsentForTests();
  document.getElementById(TIKTOK_PIXEL_SCRIPT_ID)?.remove();
  delete window.ttq;
  delete window.TiktokAnalyticsObject;
  mocks.tiktokConfigBroken.value = false;
  mocks.pathname.value = '/';
  mocks.pathname.listeners.clear();
  mocks.use.mockReset().mockReturnValue(INTERCEPTOR_ID);
  mocks.eject.mockReset();
});

afterEach(() => {
  stopTracker('test finished'); // Visitor Intelligence's tracker keeps its state in the module
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetGoogleAnalytics();
});

describe('<GoogleAnalytics /> while Google Analytics is not switched on', () => {
  it('renders nothing, loads nothing and listens to nothing', async () => {
    const server = stubServer({ config: { enabled: false } });
    const link = document.createElement('a');
    link.href = '/products/5';
    link.addEventListener('click', (event) => event.preventDefault());
    document.body.appendChild(link);
    try {
      const view = renderWithStore(<GoogleAnalytics />);
      await settle();

      expect(view.container).toBeEmptyDOMElement();
      expect(googleScripts()).toEqual([]);
      expect(window.dataLayer).toBeUndefined();
      expect(mocks.use).not.toHaveBeenCalled();
      // Nothing the visitor does is noticed.
      fireEvent.click(link);
      act(() => { view.store.dispatch(addToCart({ productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500 } as never)); });
      await settle();
      expect(server.ownCalls().map((call) => call.url)).toEqual(['/api/v1/analytics/google-analytics/config']);
      expect(window.dataLayer).toBeUndefined();
    } finally {
      link.remove();
    }
  });

  it('stays off for a visitor who allowed analytics earlier, and removes what Google Analytics left in the browser', async () => {
    seedConsent({ anon: 'granted' });
    document.cookie = '_ga=GA1.1.111.222; path=/';
    document.cookie = `_ga_${MEASUREMENT_ID.slice(2)}=GS1.1.333; path=/`;
    document.cookie = 'wmpc_theme=dark; path=/';
    stubServer({ config: { enabled: false } });
    renderWithStore(<GoogleAnalytics />);
    await settle();

    expect(googleScripts()).toEqual([]);
    expect(prompt()).not.toBeInTheDocument();
    expect(cookieNames()).toEqual(['wmpc_theme']);
  });

  it('treats a configuration that cannot be fetched as "off", shows no error, and leaves a consenting visitor\'s cookies alone', async () => {
    seedConsent({ anon: 'granted' });
    document.cookie = '_ga=GA1.1.111.222; path=/';
    stubServer({ failConfig: true });
    const view = renderWithStore(<GoogleAnalytics />);
    await settle();

    expect(view.container).toBeEmptyDOMElement();
    expect(googleScripts()).toEqual([]);
    expect(mocks.use).not.toHaveBeenCalled();
    expect(cookieNames()).toEqual(['_ga']);
  });

  it.each([
    ['no Measurement ID', { enabled: true, consentVersion: 1 }],
    ['a malformed Measurement ID', { ...ENABLED, measurementId: 'G-"><script>' }],
    ['a malformed container', { ...ENABLED, gtmContainerId: 'GTM-<x>' }],
    ['a consent notice this build does not carry', { ...ENABLED, consentVersion: 99 }],
    ['enabled as text', { ...ENABLED, enabled: 'true' }],
  ])('treats a configuration with %s as "off"', async (_label, config) => {
    seedConsent({ anon: 'granted' });
    stubServer({ config });
    const view = renderWithStore(<GoogleAnalytics />);
    await settle();

    expect(view.container).toBeEmptyDOMElement();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });
});

describe('<GoogleAnalytics /> consent prompt', () => {
  it('asks first: nothing from Google is requested before the visitor answers', async () => {
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);

    expect(await screen.findByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
    expect(prompt()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(cookieNames()).toEqual([]);
  });

  it('says what is measured, what is not, and what a yes sets in motion', async () => {
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);
    const text = ((await screen.findByRole('region', { name: 'Google Analytics consent' })).textContent ?? '').replace(/\s+/g, ' ');

    expect(text).toMatch(/Google Analytics/);
    expect(text).toMatch(/which pages are visited, what is searched for, which products are viewed, added to a cart or bought/);
    expect(text).toMatch(/Google.s script loads in this browser and sets cookies/);
    expect(text).toMatch(/your IP address/);
    expect(text).toMatch(/For Google Analytics we do not send Google your name, email address, phone number or account number/);
    expect(text).toMatch(/Pharmacy and health pages and products, identity checks, staff areas and pages opened from a personal link .* are left out of Google Analytics altogether/);
    expect(text).toMatch(/Google Analytics measures only what you do after you choose Allow/);
    expect(text).toMatch(/Google Analytics stays off unless you choose Allow/);
    expect(text).toMatch(/Your answer is about Google Analytics only and applies to this device only/);
    // It does not promise what the site does not do.
    expect(text).not.toMatch(/anonymous|anonymised|anonymized|never leaves|no cookies/i);
    // It speaks for Google Analytics only. Under the advertising permission Google's tag can be on every
    // page for Google Ads, and Google Ads can send Google hashed contact details: a sentence about
    // "Google" or "this site" as a whole would not be true.
    expect(text).not.toMatch(/Nothing is loaded|not measured at all|(?<!For Google Analytics )we do not send Google/i);
  });

  it('names Google Analytics every time: "analytics" alone would also mean the site\'s own visitor statistics', async () => {
    // Visitor Intelligence (lib/visitorTracker.ts) calls itself analytics, asks "Allow analytics" in a
    // bar of its own, and by default records page visits without this permission — on the pages left
    // out here as well. "Left out of analytics" or "only what you do after Allow is measured" would be
    // read as covering it, and would not be true.
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);
    const region = await screen.findByRole('region', { name: 'Google Analytics consent' });
    const text = (region.textContent ?? '').replace(/\s+/g, ' ');
    expect(screen.getByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
    expect(text.match(/analytics/gi)?.length).toBeGreaterThanOrEqual(6);
    expect(text.match(/(?<!Google )\banalytics\b/gi)).toBeNull();
    expect(text).not.toMatch(/is measured\b|are measured\b|nothing is recorded|we do not record/i);
    // Its landmark is not the one Visitor Intelligence's bar uses ("Analytics privacy notice").
    expect(screen.queryByRole('region', { name: 'Analytics consent' })).toBeNull();
  });

  it('on a phone the question stands on top of the site\'s bottom navigation, not underneath it', async () => {
    // A layout rule: what can be checked here is what the page is told. That the two buttons can then
    // be tapped is checked in a real browser at a phone's size (the browser run in the evidence folder),
    // which is how it was found that they could not.
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);
    const region = await screen.findByRole('region', { name: 'Google Analytics consent' });
    const classes = region.className.split(/\s+/);
    expect(region.className).toContain(PROMPT_PLACEMENT);
    // Unless the screen is wide or the device has a mouse: 4.5rem above the bottom, plus the safe area…
    expect(classes).toContain('bottom-[calc(4.5rem+env(safe-area-inset-bottom))]');
    // …and in the corner everywhere else.
    expect(classes).toContain('xl:bottom-4');
    expect(classes).toContain('[@media(hover:hover)_and_(pointer:fine)]:bottom-4');
    expect(classes.filter((name) => /(^|:)bottom-/.test(name))).toHaveLength(3);

    // The bars it has to clear. Every one of them: at the very bottom, 4rem tall plus the safe area,
    // and hidden exactly where the question goes back into the corner — on a wide screen (`lg` for
    // most, `xl` for one) or with a mouse. If one of them changes, the placement has to follow.
    const fs = await import('node:fs');
    const path = await import('node:path');
    const bars: string[] = [];
    const walk = (directory: string) => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.tsx') && fs.readFileSync(full, 'utf8').includes('aria-label="Mobile primary navigation"')) bars.push(full);
      }
    };
    walk(path.resolve('src/components'));
    expect(bars.map((file) => path.relative(path.resolve('src/components'), file).split(path.sep).join('/')).sort()).toEqual([
      'b2b-home/MobileB2BNav.tsx', 'christmas-home/MobileChristmas.tsx', 'commerce-home/MobileCommerceNav.tsx',
      'enterprise-home/MobileEnterpriseNav.tsx', 'layout/MobileBottomNavigation.tsx', 'marketplace-home/MobileMarketplaceNav.tsx',
      'sourcing-home/MobileSourcingNav.tsx',
    ]);
    for (const file of bars) {
      const source = fs.readFileSync(file, 'utf8').replace(/\s+/g, ' ');
      const nav = /<nav aria-label="Mobile primary navigation"[^>]*className="([^"]*)"/.exec(source)?.[1] ?? '';
      expect(nav, file).toMatch(/^fixed inset-x-0 bottom-0 z-\[8\d\] /);
      expect(nav, file).toContain('pb-[env(safe-area-inset-bottom)]');
      expect(nav, file).toMatch(/ (lg|xl):hidden \[@media\(hover:hover\)_and_\(pointer:fine\)\]:hidden$/);
      expect(source.slice(source.indexOf('aria-label="Mobile primary navigation"')), file).toMatch(/<div className="(mx-auto )?grid h-16 /);
    }
  });

  it('is never taller than the screen: the notice scrolls inside it, the two buttons do not', async () => {
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);
    const region = await screen.findByRole('region', { name: 'Google Analytics consent' });
    expect(region.className.split(/\s+/)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'max-h-[calc(100dvh_-_6rem_-_env(safe-area-inset-bottom))]']));
    const notice = within(region).getByTestId('google-analytics-notice');
    expect(notice.className.split(/\s+/)).toEqual(expect.arrayContaining(['min-h-0', 'overflow-y-auto']));
    // Everything there is to read is inside the part that scrolls; the buttons are outside it.
    expect(within(notice).getByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
    expect(within(notice).getByRole('link', { name: 'Privacy' })).toBeInTheDocument();
    expect(within(notice).queryAllByRole('button')).toEqual([]);
    const buttons = within(region).getAllByRole('button');
    expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Allow', 'No thanks']);
    const row = buttons[0].parentElement as HTMLElement;
    expect(buttons[1].parentElement).toBe(row);
    expect(row.parentElement).toBe(region);
    expect(notice.parentElement).toBe(region);
    expect(row.className.split(/\s+/)).toContain('shrink-0');
  });

  it('"Allow" records the choice, loads the script once, closes the prompt and reports the page that is open', async () => {
    mocks.pathname.value = '/products';
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);
    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));

    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(getAnalyticsConsent()).toBe('granted');
    expect(prompt()).not.toBeInTheDocument();
    expect(tagScripts()[0].src).toBe(`https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`);
    expect(sentEvents().map((event) => [event.name, event.params.page_location])).toEqual([['page_view', `${ORIGIN}/products`]]);
    await settle();
    expect(tagScripts()).toHaveLength(1);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('"Allow" from a signed-in customer is also stored with the account — before anything reads the account\'s earlier state', async () => {
    const server = stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />, { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));
    await waitFor(() => expect(tagScripts()).toHaveLength(1));

    expect(server.consentWrites().map((call) => call.body)).toEqual([{ consentType: 'google_analytics_measurement', status: 'GRANTED', version: 1, source: 'user' }]);
    expect(server.consentWrites()[0].headers).toMatchObject({ Authorization: 'Bearer token-abc' });
    const consentCallsInOrder = server.calls.filter((call) => call.url.endsWith('/consent-center/consents')).map((call) => call.method);
    expect(consentCallsInOrder).toEqual(['POST', 'GET']);
    expect(server.account()).toMatchObject({ status: 'GRANTED', version: 1 });
  });

  it('"No thanks" is remembered, loads nothing and — for an account — changes nothing on the server', async () => {
    const server = stubServer({ config: ENABLED, account: 'granted' });
    const view = renderWithStore(<GoogleAnalytics />, { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: 'No thanks' }));
    await settle();

    expect(getAnalyticsConsent()).toBe('denied');
    expect(prompt()).not.toBeInTheDocument();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(server.consentWrites()).toEqual([]);
    expect(server.claimCalls()).toEqual([]);

    // Still nothing on the next page, and on the next visit.
    view.goTo('/products');
    await settle();
    view.unmount();
    renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await settle();
    expect(prompt()).not.toBeInTheDocument();
    expect(googleScripts()).toEqual([]);
  });

  it('does not ask again once a choice exists, and loads the script for a returning visitor who allowed it', async () => {
    seedConsent({ anon: 'granted' });
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);

    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(prompt()).not.toBeInTheDocument();
    expect(pageViews()).toEqual([`${ORIGIN}/`]);
  });

  it('closes when the choice is made elsewhere (the Privacy page or another tab)', async () => {
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);
    await screen.findByRole('button', { name: 'Allow' });

    act(() => { setAnalyticsConsent('denied'); });
    expect(prompt()).not.toBeInTheDocument();
    expect(googleScripts()).toEqual([]);
  });

  it.each(['/dashboard/admin/settings', '/pos', '/pharmacy/medicines/55', '/health/consultations', '/reset-password', '/identity-verification', '/secrets'])(
    'does not ask on %s, where nothing is measured — and asks on the next page where it is',
    async (excluded) => {
      mocks.pathname.value = excluded;
      stubServer({ config: ENABLED });
      const view = renderWithStore(<GoogleAnalytics />);
      await settle();
      expect(prompt()).not.toBeInTheDocument();
      expect(googleScripts()).toEqual([]);

      view.goTo('/products');
      expect(await screen.findByRole('button', { name: 'Allow' })).toBeInTheDocument();
    },
  );

  it('has no WCAG A/AA violations and uses real buttons', async () => {
    stubServer({ config: ENABLED });
    const { container } = renderWithStore(<GoogleAnalytics />);
    await screen.findByRole('button', { name: 'Allow' });

    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
    for (const button of screen.getAllByRole('button')) expect(button).toHaveAttribute('type', 'button');
  });
});

describe('<GoogleAnalytics /> and the marketing-measurement prompt: one question at a time', () => {
  const both = <><MetaPixel /><GoogleAnalytics /></>;

  it('waits while the other question is on screen, and asks as soon as it has been answered', async () => {
    stubServer({ config: ENABLED, meta: META_ENABLED });
    renderWithStore(both);
    await settle();
    expect(otherPrompt()).toBeInTheDocument();
    expect(prompt()).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'No thanks' }));
    await settle();
    expect(otherPrompt()).not.toBeInTheDocument();
    expect(prompt()).toBeInTheDocument();
    // The answer to the other question is not an answer to this one.
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(googleScripts()).toEqual([]);
  });

  it('a yes to the other question is not a yes to this one — and the reverse', async () => {
    stubServer({ config: ENABLED, meta: META_ENABLED });
    renderWithStore(both);
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Allow' })); // marketing measurement
    await settle();
    expect(prompt()).toBeInTheDocument();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: 'No thanks' })); // analytics
    await settle();
    expect(getAnalyticsConsent()).toBe('denied');
    expect(googleScripts()).toEqual([]);
    expect(document.getElementById(META_PIXEL_SCRIPT_ID)).not.toBeNull();
  });

  it('asks straight away when the other question was answered on an earlier visit', async () => {
    seedMarketingConsent({ anon: 'denied' });
    stubServer({ config: ENABLED, meta: META_ENABLED });
    renderWithStore(both);

    expect(await screen.findByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
    expect(otherPrompt()).not.toBeInTheDocument();
  });

  it('asks straight away when the other integration is switched off', async () => {
    stubServer({ config: ENABLED, meta: { enabled: false } });
    renderWithStore(both);

    expect(await screen.findByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
  });

  it('waits until it is known whether the other question will be asked — no prompt flashes up and disappears', async () => {
    stubServer({ config: ENABLED, meta: { enabled: false } });
    const answerNormally = globalThis.fetch;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/analytics/meta-pixel/config')) await held;
      return answerNormally(input, init);
    }));
    renderWithStore(both);
    await settle();
    expect(prompt()).not.toBeInTheDocument();

    await act(async () => { release(); });
    expect(await screen.findByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
  });
});

describe('<GoogleAnalytics /> beside the Meta Pixel and the TikTok Pixel: one question at a time', () => {
  // As in app/Providers.tsx: the two pixels first, then Google Analytics.
  const all = <><MetaPixel /><TikTokPixel /><GoogleAnalytics /></>;
  const answer = (region: HTMLElement | null, choice: 'Allow' | 'No thanks') => {
    fireEvent.click(within(region as HTMLElement).getByRole('button', { name: choice }));
  };

  it('waits while TikTok\'s question is on screen, and asks as soon as it has been answered', async () => {
    stubServer({ config: ENABLED, tiktok: TIKTOK_ENABLED });
    renderWithStore(all);
    await settle();
    expect(tiktokPrompt()).toBeInTheDocument();
    expect(otherPrompt()).not.toBeInTheDocument();
    expect(prompt()).not.toBeInTheDocument();

    answer(tiktokPrompt(), 'No thanks');
    await settle();
    expect(tiktokPrompt()).not.toBeInTheDocument();
    expect(prompt()).toBeInTheDocument();
    // The answer to TikTok's question is not an answer to this one.
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(googleScripts()).toEqual([]);
  });

  it.each([
    ['Meta\'s first', otherPrompt, tiktokPrompt],
    ['TikTok\'s first', tiktokPrompt, otherPrompt],
  ])('with both pixels switched on it waits for both answers, whichever comes first (%s)', async (_order, first, second) => {
    stubServer({ config: ENABLED, meta: META_ENABLED, tiktok: TIKTOK_ENABLED });
    renderWithStore(all);
    await settle();
    expect(first()).toBeInTheDocument();
    expect(second()).toBeInTheDocument();
    expect(prompt()).not.toBeInTheDocument();

    answer(first(), 'No thanks');
    await settle();
    // One question is still on screen: this one keeps waiting.
    expect(first()).not.toBeInTheDocument();
    expect(second()).toBeInTheDocument();
    expect(prompt()).not.toBeInTheDocument();

    answer(second(), 'Allow');
    await settle();
    expect(second()).not.toBeInTheDocument();
    expect(prompt()).toBeInTheDocument();
    // Two answers were given, and neither was about Google Analytics.
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });

  it('a yes to TikTok is not a yes to analytics, and a no to analytics leaves TikTok\'s yes alone', async () => {
    stubServer({ config: ENABLED, tiktok: TIKTOK_ENABLED });
    renderWithStore(all);
    await settle();
    answer(tiktokPrompt(), 'Allow');
    await settle();
    expect(getTikTokMeasurementConsent()).toBe('granted');
    expect(prompt()).toBeInTheDocument();
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();

    answer(prompt(), 'No thanks');
    await settle();
    expect(getAnalyticsConsent()).toBe('denied');
    expect(getTikTokMeasurementConsent()).toBe('granted');
    expect(googleScripts()).toEqual([]);
  });

  it('a yes to analytics is not a yes to either pixel: their "no" stands and their scripts stay away', async () => {
    seedMarketingConsent({ anon: 'denied' });
    seedTikTokConsent({ anon: 'denied' });
    stubServer({ config: ENABLED, meta: META_ENABLED, tiktok: TIKTOK_ENABLED });
    renderWithStore(all);
    // Both were answered on an earlier visit, so this question is asked straight away.
    expect(await screen.findByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
    expect(otherPrompt()).not.toBeInTheDocument();
    expect(tiktokPrompt()).not.toBeInTheDocument();

    answer(prompt(), 'Allow');
    await settle();
    expect(getAnalyticsConsent()).toBe('granted');
    expect(googleScripts()).toHaveLength(1);
    expect(getMarketingConsent()).toBe('denied');
    expect(getTikTokMeasurementConsent()).toBe('denied');
    expect(document.getElementById(META_PIXEL_SCRIPT_ID)).toBeNull();
    expect(document.getElementById(TIKTOK_PIXEL_SCRIPT_ID)).toBeNull();
    expect(window.fbq).toBeUndefined();
    expect(window.ttq).toBeUndefined();
    // Neither pixel's storage was touched.
    expect(JSON.parse(window.localStorage.getItem(MARKETING_CONSENT_STORAGE_KEY) as string).subjects.anon.status).toBe('denied');
    expect(JSON.parse(window.localStorage.getItem(TIKTOK_CONSENT_STORAGE_KEY) as string).subjects.anon.status).toBe('denied');
  });

  it('one pixel answered earlier and the other not: it still waits for the open one', async () => {
    seedMarketingConsent({ anon: 'granted' });
    stubServer({ config: ENABLED, meta: META_ENABLED, tiktok: TIKTOK_ENABLED });
    renderWithStore(all);
    await settle();
    expect(otherPrompt()).not.toBeInTheDocument();
    expect(tiktokPrompt()).toBeInTheDocument();
    expect(prompt()).not.toBeInTheDocument();
  });

  it('waits until it is known whether TikTok\'s question will be asked — no prompt flashes up and disappears', async () => {
    stubServer({ config: ENABLED, meta: { enabled: false }, tiktok: TIKTOK_ENABLED });
    const answerNormally = globalThis.fetch;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/analytics/tiktok-pixel/config')) await held;
      return answerNormally(input, init);
    }));
    renderWithStore(all);
    await settle();
    // Meta's answer ("off") is in; TikTok's is not. Nothing is asked yet.
    expect(prompt()).not.toBeInTheDocument();
    expect(tiktokPrompt()).not.toBeInTheDocument();

    await act(async () => { release(); });
    await settle();
    // TikTok turned out to be on: its question comes first.
    expect(tiktokPrompt()).toBeInTheDocument();
    expect(prompt()).not.toBeInTheDocument();
  });

  it('asks straight away when neither pixel is switched on', async () => {
    stubServer({ config: ENABLED });
    renderWithStore(all);
    expect(await screen.findByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
  });

  it('a pixel whose server cannot be reached asks nothing, so this question is not held up', async () => {
    stubServer({ config: ENABLED });
    const answerNormally = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (/\/analytics\/(meta|tiktok)-pixel\/config$/.test(String(input))) throw new Error('network down');
      return answerNormally(input, init);
    }));
    renderWithStore(all);
    expect(await screen.findByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
    expect(otherPrompt()).not.toBeInTheDocument();
    expect(tiktokPrompt()).not.toBeInTheDocument();
  });

  it('nor is it held up if reading a pixel\'s configuration fails outright', async () => {
    // Mounted alone: the pixel's own component is not part of this case.
    mocks.tiktokConfigBroken.value = true;
    stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);
    expect(await screen.findByRole('heading', { name: 'Allow Google Analytics?' })).toBeInTheDocument();
  });
});

describe('<GoogleAnalytics /> beside Visitor Intelligence, the site\'s own visitor statistics: one question at a time', () => {
  // Visitor Intelligence (main's code, used here exactly as it is: its tracker, its bar) is a different
  // thing under a similar name. Where an admin has made it need consent, it asks in a bar across the
  // bottom of the page whose button reads "Allow analytics" — two seconds or so after the page appears,
  // once its server has refused. Two questions that both say "analytics" must not be on the screen
  // together, and neither answer is an answer to the other.
  const TIMERS = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] as const;
  /**
   * Let time pass — in short steps, each in its own act(), so that React renders between one timer
   * and the next as it does between tasks in a browser. (In one leap, every state change of the
   * whole stretch would be folded into a single render, and what was on the screen in between
   * would never have been there.)
   */
  const pass = async (ms: number) => {
    let left = ms;
    do {
      const step = Math.min(left, 250);
      await act(async () => { await vi.advanceTimersByTimeAsync(step); });
      left -= step;
    } while (left > 0);
  };
  /** Both on the page, as in app/Providers.tsx; the answers that are not delayed have arrived. */
  const both = async () => {
    const view = renderWithStore(<><VisitorTracker /><VisitorConsentNotice /><GoogleAnalytics /></>);
    await pass(0);
    return view;
  };

  beforeEach(() => {
    window.localStorage.clear(); // the bar has not been answered on this device
    expect(hasDismissedConsentNotice()).toBe(false);
    vi.useFakeTimers({ toFake: [...TIMERS] });
  });

  it('waits while that bar is on the screen — however long — and asks as soon as it has been answered', async () => {
    stubServer({ config: ENABLED, visitor: 'consent_required' });
    await both();
    await pass(0);
    expect(getTrackerStopReason()).toBe('consent_required');
    expect(prompt()).toBeNull();
    await pass(2_000);
    expect(visitorBar()).toBeInTheDocument();
    expect(prompt()).toBeNull();
    await pass(60_000);
    expect(visitorBar()).toBeInTheDocument();
    expect(prompt()).toBeNull();
    expect(googleScripts()).toEqual([]);

    fireEvent.click(within(visitorBar() as HTMLElement).getByRole('button', { name: 'Decline' }));
    await pass(VISITOR_NOTICE_POLL_MS);
    expect(visitorBar()).toBeNull();
    expect(prompt()).toBeInTheDocument();
  });

  it.each(['Allow analytics', 'Decline'])('"%s" on that bar is not an answer to this question', async (button) => {
    stubServer({ config: ENABLED, visitor: 'consent_required' });
    await both();
    await pass(2_000);
    fireEvent.click(within(visitorBar() as HTMLElement).getByRole('button', { name: button }));
    await pass(VISITOR_NOTICE_POLL_MS);

    expect(getAnalyticsConsent()).toBe('unknown');
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(prompt()).toBeInTheDocument();
    expect(window.localStorage.getItem('wmpc:analytics-measurement-consent:v1')).toBeNull();
  });

  it('an answer to this question is not an answer to that bar, and is not sent to its server', async () => {
    const server = stubServer({ config: ENABLED, visitor: 'consent_required', visitorDelayMs: 5_000 });
    await both();
    await pass(VISITOR_NOTICE_SETTLE_MS + VISITOR_NOTICE_POLL_MS);
    fireEvent.click(within(prompt() as HTMLElement).getByRole('button', { name: 'Allow' }));
    await pass(4_000); // Visitor Intelligence's server answers at last; its bar appears

    expect(getAnalyticsConsent()).toBe('granted');
    expect(hasDismissedConsentNotice()).toBe(false);
    expect(visitorBar()).toBeInTheDocument();
    // Its tracker said nothing about consent, before or after "Allow" here.
    expect(server.visitorCalls().length).toBeGreaterThan(0);
    for (const call of server.visitorCalls()) expect(call.body).not.toHaveProperty('consent');
  });

  it('does not ask until it is known that no bar is coming: it gives that server time to answer', async () => {
    // Recording without consent — the default — looks the same from here as "has not answered yet".
    stubServer({ config: ENABLED, visitor: 'recording' });
    await both();
    await pass(0);
    expect(getTrackerStopReason()).toBeNull();
    expect(prompt()).toBeNull();
    await pass(VISITOR_NOTICE_SETTLE_MS - VISITOR_NOTICE_POLL_MS - 1);
    expect(prompt()).toBeNull();
    await pass(2 * VISITOR_NOTICE_POLL_MS);
    expect(prompt()).toBeInTheDocument();
    expect(visitorBar()).toBeNull();
  });

  it('no question flashes up and disappears when that server takes a second to refuse', async () => {
    stubServer({ config: ENABLED, visitor: 'consent_required', visitorDelayMs: 1_200 });
    await both();
    const seen: boolean[] = [];
    for (let elapsed = 0; elapsed < 8_000; elapsed += 100) {
      await pass(100);
      seen.push(prompt() !== null);
    }
    expect(seen).not.toContain(true);
    expect(visitorBar()).toBeInTheDocument();
  });

  it.each(['disabled', 'admin_excluded'] as const)('does not wait when Visitor Intelligence has stopped for another reason (%s): it asks nothing', async (reason) => {
    stubServer({ config: ENABLED, visitor: reason as 'disabled' });
    await both();
    await pass(VISITOR_NOTICE_POLL_MS);
    expect(getTrackerStopReason()).toBe(reason);
    expect(prompt()).toBeInTheDocument();
    await pass(10_000);
    expect(visitorBar()).toBeNull();
    expect(prompt()).toBeInTheDocument();
  });

  it('does not wait when that bar was answered on this device before: it is never shown again', async () => {
    dismissConsentNotice();
    stubServer({ config: ENABLED, visitor: 'consent_required' });
    await both();
    await pass(0);
    expect(prompt()).toBeInTheDocument();
    await pass(10_000);
    expect(visitorBar()).toBeNull();
  });

  it('once on the screen it stays: a bar that appears late does not take this question from under a finger', async () => {
    // Its server answers after five seconds. By then this question has been showing for two.
    stubServer({ config: ENABLED, visitor: 'consent_required', visitorDelayMs: 5_000 });
    const view = await both();
    await pass(VISITOR_NOTICE_SETTLE_MS + VISITOR_NOTICE_POLL_MS);
    expect(prompt()).toBeInTheDocument();
    await pass(4_000);
    expect(getTrackerStopReason()).toBe('consent_required');
    expect(visitorBar()).toBeInTheDocument();
    expect(prompt()).toBeInTheDocument();
    await pass(30_000);
    expect(prompt()).toBeInTheDocument();
    // Also across pages, and back from one where nobody is asked.
    await view.goTo('/pharmacy');
    await pass(VISITOR_NOTICE_POLL_MS);
    expect(prompt()).toBeNull();
    await view.goTo('/products');
    await pass(0);
    expect(prompt()).toBeInTheDocument();

    // "No thanks" here leaves the other question open.
    fireEvent.click(within(prompt() as HTMLElement).getByRole('button', { name: 'No thanks' }));
    await pass(VISITOR_NOTICE_POLL_MS);
    expect(prompt()).toBeNull();
    expect(visitorBar()).toBeInTheDocument();
    expect(hasDismissedConsentNotice()).toBe(false);
  });

  it('the next person on this browser is not asked over an open bar either: the wait starts again for them', async () => {
    stubServer({ config: ENABLED, visitor: 'consent_required', visitorDelayMs: 5_000 });
    const view = await both();
    await pass(VISITOR_NOTICE_SETTLE_MS + VISITOR_NOTICE_POLL_MS);
    expect(prompt()).toBeInTheDocument(); // the visitor is asked before that server has answered
    await pass(4_000);
    expect(visitorBar()).toBeInTheDocument();

    window.localStorage.setItem('wmpc_access_token', 'token-abc');
    await view.setAuth(signedInAs(USER_ID));
    await pass(60_000);
    expect(visitorBar()).toBeInTheDocument();
    expect(prompt()).toBeNull();

    fireEvent.click(within(visitorBar() as HTMLElement).getByRole('button', { name: 'Decline' }));
    await pass(VISITOR_NOTICE_POLL_MS);
    expect(prompt()).toBeInTheDocument();
  });

  it('…nor on what was known about the bar when the person before them was asked', async () => {
    // The visitor is asked, and answers, before that server has said anything. Then its bar appears.
    stubServer({ config: ENABLED, visitor: 'consent_required', visitorDelayMs: 5_000 });
    const view = await both();
    await pass(VISITOR_NOTICE_SETTLE_MS + VISITOR_NOTICE_POLL_MS);
    fireEvent.click(within(prompt() as HTMLElement).getByRole('button', { name: 'Allow' }));
    await pass(4_000);
    expect(visitorBar()).toBeInTheDocument();
    expect(prompt()).toBeNull();

    // An account signs in on this browser and has to be asked for itself — but not over the open
    // bar, and not for an instant either: "no bar is coming" was true when the visitor was asked,
    // and is not carried over to the next person. (Shown once on that old answer, the question
    // would then stay, as every question does once it is on the screen.)
    window.localStorage.setItem('wmpc_access_token', 'token-abc');
    await view.setAuth(signedInAs(USER_ID));
    const seen: boolean[] = [prompt() !== null];
    for (let elapsed = 0; elapsed < 10_000; elapsed += 250) {
      await pass(250);
      seen.push(prompt() !== null);
    }
    expect(seen).not.toContain(true);
    expect(visitorBar()).toBeInTheDocument();

    fireEvent.click(within(visitorBar() as HTMLElement).getByRole('button', { name: 'Decline' }));
    await pass(VISITOR_NOTICE_POLL_MS);
    expect(prompt()).toBeInTheDocument();
  });

  it('keeps no timer running while Google Analytics is switched off', async () => {
    stubServer({ config: { enabled: false } });
    renderWithStore(<GoogleAnalytics />);
    await pass(0);
    await pass(10_000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('looks only while the question is open: no timer is left once it is answered, or when the page goes', async () => {
    dismissConsentNotice();
    stubServer({ config: ENABLED });
    const view = renderWithStore(<GoogleAnalytics />);
    await pass(0);
    await pass(1_000);
    expect(prompt()).toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(1);
    fireEvent.click(within(prompt() as HTMLElement).getByRole('button', { name: 'No thanks' }));
    await pass(1_000);
    expect(vi.getTimerCount()).toBe(0);
    view.unmount();
  });

  it('…and none is left behind by a page that goes while the question is still open', async () => {
    dismissConsentNotice();
    stubServer({ config: ENABLED });
    const view = renderWithStore(<GoogleAnalytics />);
    await pass(0);
    expect(prompt()).toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(1);
    view.unmount();
    await pass(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('the two questions cannot be mistaken for each other by name', async () => {
    stubServer({ config: ENABLED, visitor: 'consent_required', visitorDelayMs: 5_000 });
    await both();
    await pass(VISITOR_NOTICE_SETTLE_MS + VISITOR_NOTICE_POLL_MS + 4_000); // the late bar: both are on the screen
    const mine = prompt() as HTMLElement;
    const theirs = visitorBar() as HTMLElement;
    expect(mine.getAttribute('aria-label')).toBe('Google Analytics consent');
    expect(theirs.getAttribute('aria-label')).not.toMatch(/google/i);
    const myButtons = within(mine).getAllByRole('button').map((button) => button.textContent?.trim());
    const theirButtons = within(theirs).getAllByRole('button').map((button) => button.textContent?.trim());
    expect(myButtons).toEqual(['Allow', 'No thanks']);
    expect(theirButtons.filter((label) => myButtons.includes(label))).toEqual([]);
    // What says which is which: this one's heading and every sentence of it name Google Analytics.
    expect(within(mine).getByRole('heading').textContent).toBe('Allow Google Analytics?');
    expect((theirs.textContent ?? '')).not.toMatch(/Google/);
    // This question lies above that bar, so its buttons stay reachable where the two overlap.
    const layer = (element: HTMLElement) => Number(/(?:^|\s)z-\[?(\d+)\]?(?:\s|$)/.exec(element.className)?.[1]);
    expect(layer(mine)).toBeGreaterThan(layer(theirs));
  });
});

describe('<GoogleAnalytics /> asks each person for themselves', () => {
  it('waits until the session is known: no prompt, no script, no request about an account', async () => {
    seedConsent({ anon: 'granted', [USER_ID]: 'granted' });
    document.cookie = '_ga=GA1.1.111.222; path=/';
    const server = stubServer({ config: ENABLED, account: 'granted' });
    renderWithStore(<GoogleAnalytics />, { auth: restoring() });
    await settle();

    expect(getAnalyticsConsentSubject()).toBeNull();
    expect(prompt()).not.toBeInTheDocument();
    expect(googleScripts()).toEqual([]);
    expect(server.consentReads()).toEqual([]);
    expect(server.claimCalls()).toEqual([]);
    // What is in the browser is left alone until it is known whose it is.
    expect(cookieNames()).toEqual(['_ga']);
  });

  it('asks an account that signs in on a browser where the visitor had said yes, and stops the tag meanwhile', async () => {
    seedConsent({ anon: 'granted' });
    stubServer({ config: ENABLED });
    const view = renderWithStore(<GoogleAnalytics />);
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    document.cookie = '_ga=GA1.1.111.222; path=/'; // what Google's tag sets once it runs

    window.localStorage.setItem('wmpc_access_token', 'token-abc');
    view.setAuth(signedInAs(USER_ID));
    await settle();

    expect(prompt()).toBeInTheDocument();
    expect(disableFlag()).toBe(true);
    expect(lastConsent()).toEqual(['update', { analytics_storage: 'denied' }]);
    expect(cookieNames()).toEqual([]);
    view.goTo('/products');
    await settle();
    expect(pageViews()).toEqual([`${ORIGIN}/`]);
  });

  it('does not ask an account on a browser where the visitor had said no', async () => {
    seedConsent({ anon: 'denied' });
    const server = stubServer({ config: ENABLED, account: 'granted' });
    renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await settle();

    expect(prompt()).not.toBeInTheDocument();
    expect(googleScripts()).toEqual([]);
    expect(server.claimCalls()).toEqual([]);
  });

  it('asks on a second device: a consent the account gave elsewhere loads and claims nothing here', async () => {
    const server = stubServer({ config: ENABLED, account: 'granted', claims: [{ status: 'ok', consent: 'granted', events: [PURCHASE] }] });
    renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await settle();

    expect(prompt()).toBeInTheDocument();
    expect(googleScripts()).toEqual([]);
    expect(server.claimCalls()).toEqual([]);
  });

  it('asks the next account on a shared browser, stops the tag, and reports nothing under the first account\'s yes', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    const server = stubServer({ config: ENABLED, account: 'granted' });
    const view = renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(pageViews()).toEqual([`${ORIGIN}/`]);

    view.setAuth(signedInAs(77));
    await settle();
    view.goTo('/products');
    await settle();

    expect(prompt()).toBeInTheDocument();
    expect(disableFlag()).toBe(true);
    expect(pageViews()).toEqual([`${ORIGIN}/`]);
    expect(server.claimCalls().every((call) => call.body.deviceConsent.userId === USER_ID)).toBe(true);
  });

  it('a second account that also said yes here is not measured until its own account-wide choice has been checked', async () => {
    seedConsent({ [USER_ID]: 'granted', 77: 'granted' });
    stubServer({ config: ENABLED, account: 'granted' });
    const view = renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(pageViews()).toEqual([`${ORIGIN}/`]);

    // The second account signs in; the server takes its time to answer about it.
    const answerNormally = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => (
      String(input).endsWith('/consent-center/consents') ? new Promise<Response>(() => undefined) : answerNormally(input, init)
    )));
    view.setAuth(signedInAs(77));
    view.goTo('/products');
    await settle();

    expect(disableFlag()).toBe(true);
    expect(pageViews()).toEqual([`${ORIGIN}/`]);
    expect(prompt()).not.toBeInTheDocument();
  });

  it('a late answer about the account that just signed out does not switch off the visitor who follows', async () => {
    seedConsent({ [USER_ID]: 'granted', anon: 'granted' });
    stubServer({ config: ENABLED, account: 'granted' });
    const answerNormally = globalThis.fetch;
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/consent-center/consents')) await held;
      return answerNormally(input, init);
    }));
    const view = renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await settle();
    expect(googleScripts()).toEqual([]); // still waiting to hear about the account

    view.setAuth(signedOut());
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(pageViews()).toEqual([`${ORIGIN}/`]);

    await act(async () => { release(); });
    await settle();
    expect(disableFlag()).toBe(false);
    view.goTo('/products');
    await settle();
    expect(pageViews()).toEqual([`${ORIGIN}/`, `${ORIGIN}/products`]);
  });

  it('stops the tag and removes Google Analytics\' cookies when the customer signs out', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    stubServer({ config: ENABLED, account: 'granted' });
    const view = renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    document.cookie = '_ga=GA1.1.111.222; path=/';
    document.cookie = 'wmpc_theme=dark; path=/';

    view.setAuth(signedOut());
    await settle();

    expect(disableFlag()).toBe(true);
    expect(cookieNames()).toEqual(['wmpc_theme']);
    // The signed-out visitor has not answered for themselves: they are asked.
    expect(prompt()).toBeInTheDocument();
  });

  it('keeps a consenting customer\'s cookies across a page load, while the session is being restored', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    document.cookie = '_ga=GA1.1.111.222; path=/';
    stubServer({ config: ENABLED, account: 'granted' });
    const view = renderWithStore(<GoogleAnalytics />, { auth: restoring() });
    await settle();
    expect(cookieNames()).toEqual(['_ga']);

    window.localStorage.setItem('wmpc_access_token', 'token-abc');
    view.setAuth(signedInAs(USER_ID));
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(cookieNames()).toEqual(['_ga']);
  });

  it('a withdrawal made on another device keeps Google\'s script from loading here, and turns this device off', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    document.cookie = '_ga=GA1.1.111.222; path=/';
    const server = stubServer({ config: ENABLED, account: 'revoked' });
    renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await settle();

    expect(server.consentReads()).toHaveLength(1);
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(getAnalyticsConsent()).toBe('denied');
    expect(cookieNames()).toEqual([]);
    expect(prompt()).not.toBeInTheDocument();
    expect(server.claimCalls()).toEqual([]);
  });

  it('loads nothing for a signed-in customer while the account\'s choice cannot be checked — and checks again on the next page', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    const server = stubServer({ config: ENABLED, account: 'granted', failConsentRead: true });
    const view = renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(getAnalyticsConsent()).toBe('granted'); // the device choice is left alone

    server.set({ failConsentRead: false });
    view.goTo('/products');
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(pageViews()).toEqual([`${ORIGIN}/products`]);
  });

  it('asks the server about the account first, and only then lets Google\'s script onto the page', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    const server = stubServer({ config: ENABLED, account: 'granted' });
    const order: string[] = [];
    const observer = new MutationObserver(() => { if (tagScripts().length > 0 && !order.includes('script')) order.push('script'); });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    const originalFetch = globalThis.fetch;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/consent-center/consents')) order.push(tagScripts().length > 0 ? 'read-after-script' : 'read');
      return originalFetch(input, init);
    }));
    renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    await settle();
    observer.disconnect();

    expect(order).toEqual(['read', 'script']);
    expect(server.consentReads()).toHaveLength(1);
  });

  it('never asks the server about an account on behalf of a visitor who is not signed in', async () => {
    seedConsent({ anon: 'granted' });
    window.localStorage.setItem('wmpc_access_token', 'left-behind-token');
    const server = stubServer({ config: ENABLED, account: 'granted', claims: [{ status: 'ok', consent: 'granted', events: [PURCHASE] }] });
    const view = renderWithStore(<GoogleAnalytics />);
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    finishScriptLoad(true);
    view.goTo('/orders');
    await settle();

    expect(server.consentReads()).toEqual([]);
    expect(server.claimCalls()).toEqual([]);
    expect(JSON.stringify(server.calls.map((call) => call.headers))).not.toContain('left-behind-token');
  });
});

describe('<GoogleAnalytics /> pages', () => {
  it('reports each page once as the visitor moves through the site, as a cleaned address', async () => {
    seedConsent({ anon: 'granted' });
    stubServer({ config: ENABLED });
    window.history.replaceState(null, '', '/?utm_source=newsletter&email=ada%40example.com&token=abc');
    try {
      const view = renderWithStore(<GoogleAnalytics />);
      await waitFor(() => expect(tagScripts()).toHaveLength(1));
      view.goTo('/dashboard/invoices/98765');
      view.goTo('/dashboard/invoices/98765');
      view.goTo('/stores/9');
      view.goTo('/no-such-page/5678');
      await settle();

      // An account page is reported as the kind of page it is, never with its number.
      expect(sentNamed('page_view').map((event) => [event.params.page_location, event.params.page_referrer, event.params.page_title])).toEqual([
        [`${ORIGIN}/?utm_source=newsletter`, '', 'Home'],
        [`${ORIGIN}/dashboard/invoices/[id]?utm_source=newsletter`, `${ORIGIN}/?utm_source=newsletter`, expect.any(String)],
        [`${ORIGIN}/stores/9?utm_source=newsletter`, `${ORIGIN}/dashboard/invoices/[id]?utm_source=newsletter`, 'Store'],
        [`${ORIGIN}/(not-found)?utm_source=newsletter`, `${ORIGIN}/stores/9?utm_source=newsletter`, 'Page not found'],
      ]);
      expect(JSON.stringify(window.dataLayer)).not.toMatch(/ada%40|ada@|example\.com|token|98765|5678/);
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('switches Google\'s tag off inside an excluded area and on again after it, without naming the excluded page', async () => {
    seedConsent({ anon: 'granted' });
    stubServer({ config: ENABLED });
    const view = renderWithStore(<GoogleAnalytics />);
    await waitFor(() => expect(tagScripts()).toHaveLength(1));

    view.goTo('/pharmacy/prescriptions');
    await settle();
    expect(disableFlag()).toBe(true);
    expect(lastConsent()?.[1]).toMatchObject({ analytics_storage: 'denied' });

    view.goTo('/cart');
    await settle();
    expect(disableFlag()).toBe(false);
    expect(sentNamed('page_view').map((event) => [event.params.page_location, event.params.page_referrer])).toEqual([
      [`${ORIGIN}/`, ''],
      [`${ORIGIN}/cart`, `${ORIGIN}/`],
    ]);
    expect(JSON.stringify(window.dataLayer)).not.toMatch(/pharmacy|prescriptions/);
  });

  it('checks a product page against the pharmacy records before anything is loaded or sent for it', async () => {
    seedConsent({ anon: 'granted' });
    mocks.pathname.value = '/products/777';
    const server = stubServer({ config: ENABLED, restricted: [777] });
    const view = renderWithStore(<GoogleAnalytics />);
    await settle();
    expect(server.screenCalls()).toHaveLength(1);
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();

    view.goTo('/products/5');
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(pageViews()).toEqual([`${ORIGIN}/products/5`]);
    expect(JSON.stringify(window.dataLayer)).not.toContain('777');
  });
});

describe('<GoogleAnalytics /> observers', () => {
  it('watches API responses only while switched on, without altering them, and stops on unmount', async () => {
    seedConsent({ anon: 'granted' });
    stubServer({ config: ENABLED });
    const view = renderWithStore(<GoogleAnalytics />);
    await waitFor(() => expect(mocks.use).toHaveBeenCalledTimes(1));

    // Success handler only: failed requests keep their normal handling.
    expect(mocks.use).toHaveBeenCalledWith(observeAnalyticsApiResponse);
    const response = { status: 201, data: { ok: true }, config: { method: 'post', url: '/orders' } };
    expect(observeAnalyticsApiResponse(response)).toBe(response);

    view.unmount();
    expect(mocks.eject).toHaveBeenCalledWith(INTERCEPTOR_ID);
  });

  it('survives an API client that cannot be observed', async () => {
    mocks.use.mockImplementation(() => { throw new Error('interceptors unavailable'); });
    stubServer({ config: ENABLED });
    const view = renderWithStore(<GoogleAnalytics />);

    expect(await screen.findByRole('button', { name: 'Allow' })).toBeInTheDocument();
    expect(() => view.unmount()).not.toThrow();
    expect(mocks.eject).not.toHaveBeenCalled();
  });

  it('notices a product added to the cart and a product link followed — and nothing once it is unmounted', async () => {
    seedConsent({ anon: 'granted' });
    mocks.pathname.value = '/products';
    stubServer({ config: ENABLED });
    // A product link somewhere on the page — not part of this component.
    const link = document.createElement('a');
    link.href = '/products/5';
    link.textContent = 'Red shoes';
    link.addEventListener('click', (event) => event.preventDefault());
    document.body.appendChild(link);
    try {
      const view = renderWithStore(<GoogleAnalytics />);
      await waitFor(() => expect(tagScripts()).toHaveLength(1));

      act(() => { view.store.dispatch(addToCart({ productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500, quantity: 2 } as never)); });
      fireEvent.click(link);
      await settle();
      expect(sentNames()).toEqual(['page_view', 'add_to_cart', 'select_item']);
      expect(sentNamed('add_to_cart')[0].params).toMatchObject({ items: [{ item_id: '5', item_name: 'Red shoes', quantity: 2 }] });
      expect(sentNamed('select_item')[0].params).toMatchObject({ items: [{ item_id: '5' }] });

      view.unmount();
      fireEvent.click(link);
      act(() => { view.store.dispatch(addToCart({ productId: 6, vendorId: 9, vendorName: 'Acme Store', name: 'Blue hat', price: 250 } as never)); });
      await settle();
      expect(sentNames()).toEqual(['page_view', 'add_to_cart', 'select_item']);
    } finally {
      link.remove();
    }
  });

  it('reports the cart when the cart page opens', async () => {
    seedConsent({ anon: 'granted' });
    stubServer({ config: ENABLED });
    const view = renderWithStore(<GoogleAnalytics />);
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    act(() => { view.store.dispatch(addToCart({ productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500, quantity: 2 } as never)); });
    await settle();

    view.goTo('/cart');
    await settle();
    expect(sentNames()).toEqual(['page_view', 'add_to_cart', 'page_view', 'view_cart']);
    expect(sentNamed('view_cart')[0].params).toMatchObject({ items: [{ item_id: '5', quantity: 2 }], page_location: `${ORIGIN}/cart` });
  });
});

describe('<GoogleAnalytics /> purchases', () => {
  it('claims the signed-in customer\'s purchases from the server and sends each one once', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    seedConsent({ [USER_ID]: 'granted' });
    mocks.pathname.value = '/orders';
    const server = stubServer({
      config: ENABLED,
      account: 'granted',
      claims: [{ status: 'ok', consent: 'granted', events: [PURCHASE] }, { status: 'ok', consent: 'granted', events: [PURCHASE] }],
    });
    const view = renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptLoad(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

    expect(server.claimCalls()).toHaveLength(1);
    expect(server.claimCalls()[0].body).toMatchObject({ measurementId: MEASUREMENT_ID, deviceConsent: { userId: USER_ID, grantedAt: CHOSEN_AT, policyVersion: 1 } });
    expect(sentNamed('purchase')).toHaveLength(1);
    expect(sentNamed('purchase')[0].params).toMatchObject({ transaction_id: PURCHASE.transactionId, value: 3000, currency: 'NGN' });

    // The server repeating itself after a route change does not produce a second purchase.
    view.goTo('/wallet');
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(server.claimCalls()).toHaveLength(2);
    expect(sentNamed('purchase')).toHaveLength(1);
  });

  it('asks for purchases promptly once the customer allows — the wait before that does not count against it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    mocks.pathname.value = '/orders';
    const server = stubServer({ config: ENABLED, claims: [{ status: 'ok', consent: 'granted', events: [PURCHASE] }] });
    renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); }); // the configuration has arrived; the question is on screen
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); }); // the customer takes a while to answer
    expect(server.claimCalls()).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptLoad(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(server.claimCalls()).toHaveLength(1);
    expect(sentNamed('purchase')).toHaveLength(1);
  });

  it.each([
    ['before the customer has answered the prompt', () => undefined, true],
    ['when Google\'s script is blocked', () => seedConsent({ [USER_ID]: 'granted' }), false],
  ])('claims nothing %s, so no purchase is used up', async (_label, arrange, loaded) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    arrange();
    mocks.pathname.value = '/orders';
    const server = stubServer({ config: ENABLED, account: 'granted', claims: [{ status: 'ok', consent: 'granted', events: [PURCHASE] }] });
    renderWithStore(<GoogleAnalytics />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptLoad(loaded);
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });

    expect(server.claimCalls()).toEqual([]);
    expect(sentNamed('purchase')).toEqual([]);
  });
});

describe('<GoogleAnalytics /> when an admin changes the configuration', () => {
  const comeBack = async () => {
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);
    });
  };

  it('a tab that comes back after a while re-reads it: switched off means the tag stops and its cookies go', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2026-11-10T10:00:00Z') });
    seedConsent({ anon: 'granted' });
    const server = stubServer({ config: ENABLED });
    const view = renderWithStore(<GoogleAnalytics />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(tagScripts()).toHaveLength(1);
    document.cookie = '_ga=GA1.1.111.222; path=/';

    server.set({ config: { enabled: false } });
    // Soon after: the copy it has is still used.
    vi.setSystemTime(new Date('2026-11-10T10:04:00Z'));
    await comeBack();
    expect(server.configCalls()).toHaveLength(1);
    expect(disableFlag()).toBe(false);

    vi.setSystemTime(new Date('2026-11-10T10:06:00Z'));
    await comeBack();
    expect(server.configCalls()).toHaveLength(2);
    expect(disableFlag()).toBe(true);
    expect(cookieNames()).toEqual([]);
    expect(mocks.eject).toHaveBeenCalledWith(INTERCEPTOR_ID);
    view.goTo('/products');
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(pageViews()).toEqual([`${ORIGIN}/`]);
  });

  it('a server that cannot be reached at that moment switches it off for now, and leaves the cookies', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date('2026-11-10T10:00:00Z') });
    seedConsent({ anon: 'granted' });
    const server = stubServer({ config: ENABLED });
    renderWithStore(<GoogleAnalytics />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    document.cookie = '_ga=GA1.1.111.222; path=/';

    server.set({ failConfig: true });
    vi.setSystemTime(new Date('2026-11-10T10:06:00Z'));
    await comeBack();
    expect(disableFlag()).toBe(true);
    expect(cookieNames()).toEqual(['_ga']);
  });
});

describe('<GoogleAnalytics /> mounting', () => {
  it('injects one script and reports the page once under StrictMode double-mounting', async () => {
    seedConsent({ anon: 'granted' });
    const server = stubServer({ config: ENABLED });
    renderWithStore(<StrictMode><GoogleAnalytics /></StrictMode>);

    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    await settle();
    expect(tagScripts()).toHaveLength(1);
    expect(pageViews()).toEqual([`${ORIGIN}/`]);
    expect(server.configCalls()).toHaveLength(1);
    expect(mocks.use.mock.calls.length - mocks.eject.mock.calls.length).toBe(1);
  });
});

describe('<AnalyticsPreference />', () => {
  const page = <><GoogleAnalytics /><AnalyticsPreference /></>;
  const preference = () => screen.queryByRole('region', { name: 'Google Analytics preference' });

  it('renders nothing while Google Analytics is not switched on, or before it is known whose choice this is', async () => {
    stubServer({ config: { enabled: false } });
    const off = renderWithStore(<AnalyticsPreference />);
    await settle();
    expect(off.container).toBeEmptyDOMElement();
    off.unmount();

    resetGoogleAnalytics();
    stubServer({ config: ENABLED });
    const unknown = renderWithStore(<AnalyticsPreference />, { auth: restoring() });
    await settle();
    expect(unknown.container).toBeEmptyDOMElement();
  });

  it('shows the current choice and lets the visitor turn analytics off: the tag stops and its cookies go', async () => {
    seedConsent({ anon: 'granted' });
    mocks.pathname.value = '/privacy';
    stubServer({ config: ENABLED });
    renderWithStore(page);
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    document.cookie = '_ga=GA1.1.111.222; path=/';

    expect(screen.getByRole('status')).toHaveTextContent('Allowed on this device.');
    expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await settle();

    expect(getAnalyticsConsent()).toBe('denied');
    expect(screen.getByRole('status')).toHaveTextContent('Turned off on this device.');
    expect(disableFlag()).toBe(true);
    expect(cookieNames()).toEqual([]);
    expect(prompt()).not.toBeInTheDocument();
  });

  it('for a signed-in customer, turning it off also withdraws the permission stored with the account', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    mocks.pathname.value = '/privacy';
    const server = stubServer({ config: ENABLED, account: 'granted' });
    renderWithStore(page, { signedIn: true });
    await waitFor(() => expect(tagScripts()).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await settle();
    expect(server.consentWrites().map((call) => call.body.status)).toEqual(['REVOKED']);
    expect(server.account()).toMatchObject({ status: 'REVOKED' });
    expect(disableFlag()).toBe(true);
  });

  it('saying yes again after a withdrawal elsewhere stores the new answer before anything reads the old one', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    mocks.pathname.value = '/privacy';
    const server = stubServer({ config: ENABLED, account: 'revoked' });
    renderWithStore(page, { signedIn: true });
    await settle();
    expect(getAnalyticsConsent()).toBe('denied'); // turned off by the withdrawal made elsewhere
    expect(googleScripts()).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(getAnalyticsConsent()).toBe('granted');
    expect(server.account()).toMatchObject({ status: 'GRANTED' });
    const afterTheFirstRead = server.calls.filter((call) => call.url.endsWith('/consent-center/consents')).map((call) => call.method).slice(1);
    expect(afterTheFirstRead).toEqual(['POST', 'GET']);
  });

  it('lets a visitor who declined change their mind, and shows when the choice was made and under which notice', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    seedConsent({ anon: 'denied' });
    mocks.pathname.value = '/privacy';
    stubServer({ config: ENABLED });
    renderWithStore(page);
    await waitFor(() => expect(preference()).toBeInTheDocument());
    expect(screen.getByTestId('analytics-consent-recorded')).toHaveTextContent(/Chosen on .*2026.* · consent notice version 1\./);
    expect(screen.queryByRole('button', { name: 'Turn off' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await waitFor(() => expect(tagScripts()).toHaveLength(1));
    expect(screen.getByRole('status')).toHaveTextContent('Allowed on this device.');
    expect(pageViews()).toEqual([`${ORIGIN}/privacy`]);
  });

  it('shows the signed-in account its own choice, never one left by someone else on this browser', async () => {
    seedConsent({ anon: 'granted', 77: 'granted' });
    stubServer({ config: ENABLED });
    renderWithStore(<AnalyticsPreference />, { signedIn: true });
    await waitFor(() => expect(preference()).toBeInTheDocument());

    expect(screen.getByRole('status')).toHaveTextContent('Not chosen yet on this device.');
    expect(screen.queryByTestId('analytics-consent-recorded')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn off' })).toBeInTheDocument();
  });

  it('works out by itself whose choice to show — it does not rely on another component having done so', async () => {
    seedConsent({ anon: 'granted', [USER_ID]: 'denied' });
    stubServer({ config: ENABLED });
    renderWithStore(<AnalyticsPreference />, { signedIn: true });
    await waitFor(() => expect(preference()).toBeInTheDocument());

    expect(screen.getByRole('status')).toHaveTextContent('Turned off on this device.');
    expect(screen.getByTestId('analytics-consent-recorded')).toBeInTheDocument();
  });

  it('says what each choice covers: this device for a yes, the whole account for a signed-in withdrawal', async () => {
    stubServer({ config: ENABLED });
    const visitor = renderWithStore(<AnalyticsPreference />);
    await waitFor(() => expect(preference()).toBeInTheDocument());
    const visitorText = (preference()?.textContent ?? '').replace(/\s+/g, ' ');
    expect(visitorText).toMatch(/Google Analytics measures how the site is used/);
    expect(visitorText).toMatch(/It measures only what you do after allowing it; nothing from before\./);
    expect(visitorText).toMatch(/Allowing it applies to this device only/);
    expect(visitorText).toMatch(/Turning it off stops Google Analytics on this device straight away and removes its cookies from it\./);
    // By name, every time: the site's own visitor statistics are called analytics too.
    expect(visitorText.match(/(?<!Google )\banalytics\b/gi)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Google Analytics' })).toBeInTheDocument();
    expect(visitorText).not.toMatch(/your other devices/);
    visitor.unmount();

    resetGoogleAnalytics();
    stubServer({ config: ENABLED });
    renderWithStore(<AnalyticsPreference />, { signedIn: true });
    await waitFor(() => expect(preference()).toBeInTheDocument());
    expect((preference()?.textContent ?? '').replace(/\s+/g, ' ')).toMatch(/withdraws the permission stored with your account so that it stops on your other devices too/);
  });

  it('has no WCAG A/AA violations', async () => {
    stubServer({ config: ENABLED });
    const { container } = renderWithStore(<AnalyticsPreference />);
    await waitFor(() => expect(preference()).toBeInTheDocument());
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
    for (const button of screen.getAllByRole('button')) expect(button).toHaveAttribute('type', 'button');
  });
});

describe('the Privacy Policy states the same rules as the prompt', () => {
  it('has a Google Analytics section that says what is measured, what never is, and how to withdraw', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const policy = fs.readFileSync(path.resolve('src/app/privacy/page.tsx'), 'utf8').replace(/\s+/g, ' ');

    expect(policy).toContain("heading: 'Google Analytics'");
    expect(policy).not.toContain("heading: 'Analytics'");
    expect(policy).toContain('<AnalyticsPreference />');
    expect(policy).toContain('we use Google Analytics — but only if you allow it');
    expect(policy).toContain('For Google Analytics we do not send Google your name, email address, phone number, account number, password, PIN or payment details');
    expect(policy).toContain('Some parts of the site are left out of Google Analytics altogether, whatever you choose: pharmacy and health pages and products (including searches that return them and orders that contain them), identity checks, staff areas, and pages opened from a personal link');
    expect(policy).toContain('Google Analytics is not loaded on those pages, and is switched off there if it was loaded earlier.');
    // The section speaks for analytics only: the advertising section above it covers Google's tag for
    // Google Ads, which is not kept off those pages and can send hashed contact details.
    const analytics = policy.slice(policy.indexOf("heading: 'Google Analytics'"));
    expect(analytics).not.toMatch(/not measured at all|Google&apos;s script is not loaded|<p>We do not send Google/);
    expect(policy).toContain('Google Analytics measures only what you do after you allow it; nothing from before.');
    expect(policy).toContain('After that Google Analytics measures nothing further, its cookies are removed from this site on that device');
    // By name, every time. The site keeps visitor statistics of its own (Visitor Intelligence), which
    // this policy section does not describe and must not appear to: "left out of analytics" or "nothing
    // further is measured" would be read as covering them.
    const section = analytics.slice(0, analytics.indexOf('<AnalyticsPreference />'));
    expect(section).toContain('This section is about Google Analytics only.');
    expect(section.match(/(?<!Google )\banalytics\b/gi)).toBeNull();
    expect(section).not.toMatch(/nothing further is measured|is measured; nothing/);
    expect(policy).toContain('this choice is separate from every other permission you have given us, including advertising measurement');
    expect(policy).toContain('a withdrawal made while signed in applies to your account on every device');
    // The advertising-measurement section is unchanged and still says what it said.
    expect(policy).toContain('Only actions you take after you allow it are shared. Nothing you did before is reported');
  });
});
