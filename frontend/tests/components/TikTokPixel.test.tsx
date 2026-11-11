import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { analyze } from '../a11y/harness';
import {
  getTikTokMeasurementConsent,
  getTikTokMeasurementConsentSubject,
  resetTikTokMeasurementConsentForTests,
  setTikTokMeasurementConsent,
} from '@/lib/tiktokPixel/consent';
import { TIKTOK_PIXEL_SCRIPT_ID, TIKTOK_PIXEL_SCRIPT_SRC, resetTikTokPixelForTests } from '@/lib/tiktokPixel/pixel';
import { observeApiResponse, resetTikTokPixelSyncForTests } from '@/lib/tiktokPixel/sync';

// ---------------------------------------------------------------------------
// <TikTokPixel /> is mounted once for the whole app, and
// <TikTokMeasurementPreference /> sits on the Privacy page.
//
// What they must guarantee:
//   · while an admin has not enabled the Pixel, nothing is rendered, loaded or
//     listened to — the app behaves exactly as it did before the feature;
//   · TikTok's script is requested only after the visitor chooses "Allow";
//   · "No thanks" is remembered and loads nothing;
//   · each person is asked for themselves: an account is not covered by a
//     "yes" given before it signed in, by another account on the same
//     browser, or on another device;
//   · a signed-in customer who has said yes on this device has their
//     conversions claimed from the server, each sent once, however often the
//     component mounts;
//   · consent can be withdrawn as easily as it was given, and withdrawing
//     stops TikTok's library on the page.
//
// `events.js` is never downloaded here (jsdom does not run external
// scripts); the `ttq` stub's queue records what would have been sent.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({
  pathname: { value: '/' },
  use: vi.fn(),
  eject: vi.fn(),
}));

vi.mock('next/navigation', () => ({ usePathname: () => mocks.pathname.value }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock('@/lib/api', () => ({
  default: { interceptors: { response: { use: mocks.use, eject: mocks.eject } } },
}));

const TikTokPixel = (await import('@/components/marketing/TikTokPixel')).default;
const TikTokMeasurementPreference = (await import('@/components/marketing/TikTokMeasurementPreference')).default;

const PIXEL_ID = 'CVQT4GJC77U89V958HM0';
const ALL_ON = {
  page_view: true, view_content: true, search: true, add_to_cart: true, remove_from_cart: true,
  initiate_checkout: true, add_payment_info: true, place_order: true, complete_payment: true,
  contact: true, submit_form: true,
};
const ENABLED = { enabled: true, pixelId: PIXEL_ID, events: ALL_ON, consentVersion: 1 };
const INTERCEPTOR_ID = 7;
const USER_ID = 42;
const CONSENT_STORAGE_KEY = 'wmpc:tiktok-measurement-consent:v1';
const CHOSEN_AT = '2026-11-08T09:30:00.000Z';

type Choice = 'granted' | 'denied';

/**
 * Put choices straight into this browser's storage, as an earlier visit would
 * have left them: `anon` for the signed-out visitor, a number for an account.
 */
function seedConsent(choices: Partial<Record<'anon' | number, Choice>>) {
  const subjects: Record<string, { status: Choice; at: string; policyVersion: number }> = {};
  for (const [who, status] of Object.entries(choices)) {
    subjects[who === 'anon' ? 'anon' : `u:${who}`] = { status: status as Choice, at: CHOSEN_AT, policyVersion: 1 };
  }
  window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, subjects }));
}

interface Call { url: string; method: string; body: any; headers: Record<string, string> }

function jsonResponse(data: unknown, ok = true) {
  return { ok, json: async () => ({ success: ok, data }) } as Response;
}

interface AccountConsentRow { id: number; consent_type: string; status: string; version: number; expires_at: string | null }

/**
 * The server as the page sees it. `account` is what the Consent Center holds
 * for the signed-in account when the test starts (default: no record); it is
 * listed on GET and updated on POST, and — like the real one — a consent that
 * is already granted is not granted again.
 */
function stubFetch(plan: { config?: unknown; claims?: unknown[]; failConfig?: boolean; account?: 'none' | 'granted' | 'revoked'; failConsentRead?: boolean }) {
  const claims = [...(plan.claims ?? [])];
  const calls: Call[] = [];
  const row = (status: string, version = 1): AccountConsentRow => ({ id: 1, consent_type: 'tiktok_measurement', status, version, expires_at: null });
  let account: AccountConsentRow | null = plan.account === 'granted' ? row('GRANTED') : plan.account === 'revoked' ? row('REVOKED') : null;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({
      url,
      method: init?.method ?? 'GET',
      body,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    if (url.endsWith('/analytics/tiktok-pixel/config')) {
      if (plan.failConfig) throw new Error('network down');
      return jsonResponse(plan.config ?? { enabled: false });
    }
    if (url.endsWith('/analytics/tiktok-pixel/conversions/claim')) {
      return jsonResponse(claims.length ? claims.shift() : { status: 'ok', consent: 'granted', events: [] });
    }
    if (url.endsWith('/consent-center/consents')) {
      if ((init?.method ?? 'GET') === 'GET') {
        if (plan.failConsentRead) throw new Error('network down');
        return jsonResponse(account ? [account] : []);
      }
      if (body.status === 'GRANTED' && account?.status === 'GRANTED') return jsonResponse(null, false);
      account = row(body.status, body.version);
      return jsonResponse({ id: 1 });
    }
    return jsonResponse(null, false);
  });
  vi.stubGlobal('fetch', fetchMock);
  const to = (suffix: string) => calls.filter((call) => call.url.endsWith(suffix));
  return {
    calls,
    fetchMock,
    configCalls: () => to('/analytics/tiktok-pixel/config'),
    claimCalls: () => to('/analytics/tiktok-pixel/conversions/claim'),
    /** Requests that change the account's consent. */
    consentCalls: () => to('/consent-center/consents').filter((call) => call.method === 'POST'),
    /** Requests that only ask what the account's consent is. */
    consentReads: () => to('/consent-center/consents').filter((call) => call.method === 'GET'),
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
    },
  });
}

function renderWithStore(ui: React.ReactElement, { signedIn = false, auth }: { signedIn?: boolean; auth?: AuthState } = {}) {
  const initial = auth ?? (signedIn ? signedInAs(USER_ID) : signedOut());
  if (initial.user) window.localStorage.setItem('wmpc_access_token', 'token-abc');
  const store = makeStore(initial);
  const view = render(<Provider store={store}>{ui}</Provider>);
  /** Change who is using the browser, as a sign-in, sign-out or account switch does. */
  const setAuth = (next: AuthState) => act(() => { store.dispatch({ type: 'auth/set', payload: next }); });
  return { ...view, store, setAuth };
}

/** Let the configuration request and the effects that follow it settle. */
async function settle() {
  await act(async () => {
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

const scripts = () => Array.from(document.querySelectorAll(`script[src^="${TIKTOK_PIXEL_SCRIPT_SRC}"]`));
const queue = (): unknown[][] => ((window.ttq?.queue ?? []) as unknown[][]);
const sent = () => queue().filter((call) => String(call[0]).startsWith('track'));
const prompt = () => screen.queryByRole('region', { name: 'TikTok measurement consent' });
/** Simulate `events.js` finishing its download. */
const finishScriptDownload = () => {
  const script = document.getElementById(TIKTOK_PIXEL_SCRIPT_ID) as HTMLScriptElement | null;
  script?.onload?.(new Event('load'));
};

beforeEach(() => {
  resetTikTokPixelForTests();
  resetTikTokPixelSyncForTests();
  resetTikTokMeasurementConsentForTests();
  document.getElementById(TIKTOK_PIXEL_SCRIPT_ID)?.remove();
  delete window.ttq;
  delete window.TiktokAnalyticsObject;
  mocks.pathname.value = '/';
  mocks.use.mockReset().mockReturnValue(INTERCEPTOR_ID);
  mocks.eject.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('<TikTokPixel /> while the Pixel is not enabled', () => {
  it('renders nothing, loads nothing and listens to nothing', async () => {
    const api = stubFetch({ config: { enabled: false } });
    const { container } = renderWithStore(<TikTokPixel />, { signedIn: true });
    await settle();

    expect(api.configCalls()).toHaveLength(1);
    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
    expect(mocks.use).not.toHaveBeenCalled();
    expect(api.claimCalls()).toHaveLength(0);
    expect(api.consentCalls()).toHaveLength(0);
  });

  it('stays off even for a customer who allowed measurement on this device earlier', async () => {
    seedConsent({ anon: 'granted', [USER_ID]: 'granted' });
    const api = stubFetch({ config: { enabled: false, pixelId: PIXEL_ID } });
    const { container } = renderWithStore(<TikTokPixel />, { signedIn: true });
    await settle();

    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
    expect(api.claimCalls()).toHaveLength(0);
  });

  it('treats a configuration that cannot be fetched as "off" and shows no error', async () => {
    stubFetch({ failConfig: true });
    const { container } = renderWithStore(<TikTokPixel />);
    await settle();

    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(mocks.use).not.toHaveBeenCalled();
  });

  it.each([
    ['a malformed Pixel ID', { ...ENABLED, pixelId: 'abc' }],
    ['no event switched on', { ...ENABLED, events: Object.fromEntries(Object.keys(ALL_ON).map((key) => [key, false])) }],
    ['an unexpected payload', 'enabled'],
    ['an answer without a consent notice version', { enabled: true, pixelId: PIXEL_ID, events: ENABLED.events }],
    ['a consent notice newer than this build carries', { ...ENABLED, consentVersion: 2 }],
  ])('treats %s as "off"', async (_label, config) => {
    seedConsent({ anon: 'granted' });
    stubFetch({ config });
    const { container } = renderWithStore(<TikTokPixel />);
    await settle();

    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
  });
});

describe('<TikTokPixel /> consent prompt', () => {
  it('asks first: nothing from TikTok is requested before the visitor answers', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<TikTokPixel />);

    expect(await screen.findByRole('heading', { name: 'Allow TikTok measurement?' })).toBeInTheDocument();
    expect(prompt()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(getTikTokMeasurementConsent()).toBe('unknown');
    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
  });

  it('names what is shared, and nothing more', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<TikTokPixel />);
    const text = (await screen.findByRole('region', { name: 'TikTok measurement consent' })).textContent ?? '';

    expect(text).toMatch(/purchase on WMPC/i);
    expect(text).toMatch(/complete a payment we can verify/i);
    expect(text).toMatch(/order value and\s+currency/i);
    expect(text).not.toMatch(/booking/i);
    expect(text).not.toMatch(/sign up/i);
    expect(text).not.toMatch(/sourcing request/i);
    expect(text).toMatch(/Nothing is shared unless you choose Allow/);
    // The page-view disclosure is part of what a yes covers, stated before it
    // is given: only if the site owner switches on page-view reporting, and
    // never on sensitive routes.
    expect(text).toMatch(/page-view reporting/i);
    expect(text).toMatch(/off by default/i);
    expect(text).toMatch(/checkout, sign-in, account, admin/i);
    expect(text).toMatch(/no other browsing activity/i);
    // What a yes covers, stated before it is given: only what happens from now
    // on, TikTok's script loading in this browser, and this device only.
    expect(text).toMatch(/Only what you do after you choose Allow is\s+shared; nothing you did before is\./);
    expect(text).not.toMatch(/last\s+3 days|three days|72 hours/i);
    expect(text).toMatch(/TikTok.s script loads in\s+this browser/i);
    expect(text).toMatch(/Your answer applies to this device only/);
  });

  it('"Allow" records the choice, loads the script once and closes the prompt', async () => {
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<TikTokPixel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));

    await waitFor(() => expect(scripts()).toHaveLength(1));
    expect(getTikTokMeasurementConsent()).toBe('granted');
    expect(prompt()).not.toBeInTheDocument();
    // The loader itself sends nothing. The entry route's PageView leaves
    // through the dispatcher once the script is ready — exactly once.
    expect(sent()).toEqual([]);
    expect(queue().filter((call) => call[0] === 'page')).toHaveLength(1);
    // A visitor who is not signed in has no account to record the choice on.
    expect(api.consentCalls()).toHaveLength(0);
    expect(api.claimCalls()).toHaveLength(0);
  });

  it('"Allow" from a signed-in customer is also recorded in the Consent Center', async () => {
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<TikTokPixel />, { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));

    await waitFor(() => expect(api.consentCalls()).toHaveLength(1));
    const [call] = api.consentCalls();
    expect(call.method).toBe('POST');
    // Its own consent type (not the one that permits marketing messages), with
    // the version of the notice that was on screen.
    expect(call.body).toEqual({ consentType: 'tiktok_measurement', status: 'GRANTED', version: 1, source: 'user' });
    expect(call.headers.Authorization).toBe('Bearer token-abc');
    // …and on this device, against this account, with the time of the click.
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}');
    expect(Object.keys(stored.subjects)).toEqual([`u:${USER_ID}`]);
    expect(stored.subjects[`u:${USER_ID}`]).toMatchObject({ status: 'granted', policyVersion: 1 });
    expect(Number.isFinite(Date.parse(stored.subjects[`u:${USER_ID}`].at))).toBe(true);
  });

  it('"No thanks" is remembered and loads nothing', async () => {
    const api = stubFetch({ config: ENABLED });
    const first = renderWithStore(<TikTokPixel />, { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: 'No thanks' }));
    await settle();

    expect(getTikTokMeasurementConsent()).toBe('denied');
    expect(prompt()).not.toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
    expect(api.consentCalls()).toHaveLength(0);
    expect(api.claimCalls()).toHaveLength(0);

    // A later page load does not ask again and still loads nothing.
    first.unmount();
    resetTikTokPixelSyncForTests();
    const second = renderWithStore(<TikTokPixel />, { signedIn: true });
    await settle();
    expect(second.container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
  });

  it('does not ask again once a choice exists, and loads the script for a returning visitor who allowed it', async () => {
    seedConsent({ anon: 'granted' });
    stubFetch({ config: ENABLED });
    const { container } = renderWithStore(<TikTokPixel />);

    await waitFor(() => expect(scripts()).toHaveLength(1));
    expect(container).toBeEmptyDOMElement();
  });

  it('closes when the choice is made elsewhere (the Privacy page or another tab)', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<TikTokPixel />);
    await screen.findByRole('button', { name: 'Allow' });

    act(() => { setTikTokMeasurementConsent('denied'); });

    expect(prompt()).not.toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
  });

  it('has no WCAG A/AA violations and uses real buttons', async () => {
    stubFetch({ config: ENABLED });
    const { container } = renderWithStore(<TikTokPixel />);
    await screen.findByRole('button', { name: 'Allow' });

    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
    for (const button of screen.getAllByRole('button')) expect(button).toHaveAttribute('type', 'button');
  });
});

describe('<TikTokPixel /> asks each person for themselves', () => {
  const PLACE = { event: 'place_order', eventId: 'wmpc.place_order.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', value: 2500, currency: 'NGN' };
  const RELEASE = { status: 'ok', consent: 'granted', events: [PLACE] };
  const consentSwitches = () => queue().filter((call) => ['revokeConsent', 'grantConsent'].includes(String(call[0])));

  it('waits until the session is known: no prompt, no script, no request while a stored token is being checked', async () => {
    vi.useFakeTimers();
    seedConsent({ anon: 'granted', [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [RELEASE] });
    const view = renderWithStore(<TikTokPixel />, { auth: restoring() });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(getTikTokMeasurementConsentSubject()).toBeNull();
    expect(view.container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
    expect(api.claimCalls()).toHaveLength(0);
  });

  it('asks an account that signs in on a browser where the anonymous visitor had said yes', async () => {
    vi.useFakeTimers();
    seedConsent({ anon: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [RELEASE] });
    renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(prompt()).toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
    // Nothing is claimed, and nothing is written to the account, on the
    // strength of somebody else's click.
    expect(api.claimCalls()).toHaveLength(0);
    expect(api.consentCalls()).toHaveLength(0);
  });

  it('does not ask an account again on a browser where the visitor had said no', async () => {
    seedConsent({ anon: 'denied' });
    const api = stubFetch({ config: ENABLED });
    const { container } = renderWithStore(<TikTokPixel />, { signedIn: true });
    await settle();

    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(api.claimCalls()).toHaveLength(0);
  });

  it('asks on a second device: an account-level consent given elsewhere loads and claims nothing here', async () => {
    vi.useFakeTimers();
    // Empty storage = a browser this account has never used. The server would
    // release (the account consented on another device) — it is never asked.
    const api = stubFetch({ config: ENABLED, account: 'granted', claims: [RELEASE] });
    renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(prompt()).toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
    expect(api.claimCalls()).toHaveLength(0);
    // The account's consent is not even looked up: it could not authorise this browser anyway.
    expect(api.consentReads()).toHaveLength(0);
    expect(sent()).toEqual([]);

    // Only this device's own yes changes that.
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

    expect(api.consentCalls().map((call) => call.body.status)).toEqual(['GRANTED']);
    expect(api.claimCalls()).toHaveLength(1);
    expect(api.claimCalls()[0].body.deviceConsent).toMatchObject({ userId: USER_ID, policyVersion: 1 });
    expect(sent()).toEqual([['track', 'PlaceAnOrder', { value: 2500, currency: 'NGN' }, { event_id: PLACE.eventId }]]);
  });

  it('asks the next account on a shared browser, stops TikTok\'s library, and claims nothing for it', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [RELEASE, { status: 'ok', consent: 'granted', events: [{ ...PLACE, eventId: 'wmpc.place_order.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }] }] });
    const view = renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(api.claimCalls()).toHaveLength(1);
    expect(sent()).toHaveLength(1);
    expect(prompt()).not.toBeInTheDocument();

    // The first customer signs out and a different account signs in, without a reload.
    view.setAuth(signedOut());
    view.setAuth(signedInAs(43));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(getTikTokMeasurementConsentSubject()).toBe('u:43');
    expect(prompt()).toBeInTheDocument();
    expect(consentSwitches()).toEqual([['revokeConsent']]);
    expect(api.claimCalls()).toHaveLength(1);
    expect(api.consentCalls()).toHaveLength(0);
    expect(sent()).toHaveLength(1);

    // The first customer's own choice is intact when they return.
    view.setAuth(signedOut());
    view.setAuth(signedInAs(USER_ID));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(prompt()).not.toBeInTheDocument();
    expect(consentSwitches()).toEqual([['revokeConsent'], ['grantConsent']]);
  });

  it('stops TikTok\'s library when the customer signs out', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();

    view.setAuth(signedOut());
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });

    expect(consentSwitches()).toEqual([['revokeConsent']]);
    // The signed-out visitor has not answered for themselves: they are asked.
    expect(prompt()).toBeInTheDocument();
  });

  it('removes TikTok\'s cookies when the customer signs out, so they are not left for the next person', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    document.cookie = '_ttp=tt.1.1700000000000.777; path=/'; // what TikTok's library sets once it runs
    document.cookie = 'wmpc_theme=dark; path=/';

    view.setAuth(signedOut());
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });

    expect(document.cookie).not.toContain('_ttp=');
    expect(document.cookie).toContain('wmpc_theme=dark');
    document.cookie = 'wmpc_theme=; Max-Age=0; path=/';
  });

  it('keeps a consenting customer\'s cookies across a page load, while the session is being restored', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    document.cookie = '_ttp=tt.1.1700000000000.778; path=/';
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<TikTokPixel />, { auth: restoring() });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(document.cookie).toContain('_ttp=tt.1.1700000000000.778');

    view.setAuth(signedInAs(USER_ID));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(document.cookie).toContain('_ttp=tt.1.1700000000000.778');
    document.cookie = '_ttp=; Max-Age=0; path=/';
  });

  it('withdrawal on the Privacy page stops the library on the page and ends claiming', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [RELEASE, RELEASE] });
    renderWithStore(<><TikTokPixel /><TikTokMeasurementPreference /></>, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(sent()).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    observeApiResponse({ config: { method: 'post', url: '/orders' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(consentSwitches()).toEqual([['revokeConsent']]);
    expect(api.consentCalls().map((call) => call.body.status)).toEqual(['REVOKED']);
    expect(api.claimCalls()).toHaveLength(1);
    expect(sent()).toHaveLength(1);
    expect(prompt()).not.toBeInTheDocument();
  });

  it('a withdrawal made on another device keeps TikTok\'s script from loading here, and turns this device off', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' }); // this browser said yes on an earlier visit…
    const api = stubFetch({ config: ENABLED, account: 'revoked', claims: [RELEASE] }); // …and the account has since been turned off elsewhere
    renderWithStore(<><TikTokPixel /><TikTokMeasurementPreference /></>, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
    expect(api.consentReads()).toHaveLength(1);
    expect(api.claimCalls()).toHaveLength(0);
    expect(api.consentCalls()).toHaveLength(0);
    expect(getTikTokMeasurementConsent()).toBe('denied');
    // The person is not asked again (they said no); the Privacy page lets them change their mind.
    expect(prompt()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn off' })).not.toBeInTheDocument();
  });

  it('a device turned off by a withdrawal elsewhere can be turned on again from the Privacy page', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, account: 'revoked', claims: [RELEASE] });
    renderWithStore(<><TikTokPixel /><TikTokMeasurementPreference /></>, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(getTikTokMeasurementConsent()).toBe('denied');
    expect(scripts()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

    expect(getTikTokMeasurementConsent()).toBe('granted');
    expect(api.account()).toMatchObject({ status: 'GRANTED' });
    expect(scripts()).toHaveLength(1);
    expect(api.claimCalls()).toHaveLength(1);
    expect(sent()).toHaveLength(1);
  });

  it('loads nothing for a signed-in customer while the account\'s choice cannot be checked', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, failConsentRead: true, claims: [RELEASE] });
    renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(scripts()).toHaveLength(0);
    expect(window.ttq).toBeUndefined();
    expect(api.claimCalls()).toHaveLength(0);
    // This device's own answer is left as it was.
    expect(getTikTokMeasurementConsent()).toBe('granted');
    expect(prompt()).not.toBeInTheDocument();
  });

  it('asks the server about the account first, and only then lets TikTok\'s script onto the page', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, account: 'granted', claims: [RELEASE] });
    const answer = api.fetchMock.getMockImplementation()!;
    const scriptsWhenAsked: number[] = [];
    api.fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/consent-center/consents')) scriptsWhenAsked.push(scripts().length);
      return answer(input, init);
    });
    renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });

    expect(scriptsWhenAsked).toEqual([0]);
    expect(scripts()).toHaveLength(1);
  });

  it('saying yes again after a withdrawal elsewhere stores the new answer before anything reads the old one', async () => {
    vi.useFakeTimers();
    const api = stubFetch({ config: ENABLED, account: 'revoked', claims: [RELEASE] });
    renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(prompt()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

    expect(api.calls.filter((call) => call.url.endsWith('/consent-center/consents')).map((call) => call.method)).toEqual(['POST', 'GET']);
    expect(api.account()).toMatchObject({ status: 'GRANTED', version: 1 });
    expect(getTikTokMeasurementConsent()).toBe('granted');
    expect(scripts()).toHaveLength(1);
    expect(api.claimCalls()).toHaveLength(1);
    expect(sent()).toHaveLength(1);
  });

  it('never asks the server about an account on behalf of a visitor who is not signed in', async () => {
    vi.useFakeTimers();
    seedConsent({ anon: 'granted' });
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<TikTokPixel />);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(scripts()).toHaveLength(1);
    expect(api.consentReads()).toHaveLength(0);
    expect(api.consentCalls()).toHaveLength(0);
    expect(api.claimCalls()).toHaveLength(0);
  });
});

describe('<TikTokPixel /> conversion sync', () => {
  const PLACE = { event: 'place_order', eventId: 'wmpc.place_order.0123456789abcdef0123456789abcdef', value: 2500, currency: 'NGN' };
  const PAYMENT = { event: 'complete_payment', eventId: 'wmpc.complete_payment.fedcba9876543210fedcba9876543210', value: 125.5, currency: 'NGN' };

  async function mountConsentingCustomer(plan: Parameters<typeof stubFetch>[0]) {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch(plan);
    const view = renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    return { api, view };
  }

  it('claims the signed-in customer\'s conversions from the server and sends each one once', async () => {
    const { api } = await mountConsentingCustomer({
      config: ENABLED,
      claims: [{ status: 'ok', consent: 'granted', events: [PLACE, PAYMENT] }],
    });
    expect(api.claimCalls()).toHaveLength(0); // debounced: the server finishes its write first

    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

    expect(api.claimCalls()).toHaveLength(1);
    expect(api.claimCalls()[0].body).toEqual({
      pixelId: PIXEL_ID,
      deviceConsent: { userId: USER_ID, grantedAt: CHOSEN_AT, policyVersion: 1 },
    });
    expect(api.claimCalls()[0].headers.Authorization).toBe('Bearer token-abc');
    expect(sent()).toEqual([
      ['track', 'PlaceAnOrder', { value: 2500, currency: 'NGN' }, { event_id: PLACE.eventId }],
      ['track', 'CompletePayment', { value: 125.5, currency: 'NGN' }, { event_id: PAYMENT.eventId }],
    ]);
  });

  it('does not send a conversion twice when the server repeats it or the route changes', async () => {
    const { api, view } = await mountConsentingCustomer({
      config: ENABLED,
      claims: [
        { status: 'ok', consent: 'granted', events: [PAYMENT] },
        // A replayed response (it should never happen; the browser still refuses).
        { status: 'ok', consent: 'granted', events: [PAYMENT] },
      ],
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(sent()).toHaveLength(1);

    mocks.pathname.value = '/orders/42';
    view.rerender(
      <Provider store={makeStore(signedInAs(USER_ID))}>
        <TikTokPixel />
      </Provider>,
    );
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });

    expect(api.claimCalls()).toHaveLength(2);
    expect(sent()).toHaveLength(1);
    expect(scripts()).toHaveLength(1);
  });

  it('never asks the server on behalf of a visitor who is not signed in', async () => {
    vi.useFakeTimers();
    seedConsent({ anon: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [{ status: 'ok', consent: 'granted', events: [PLACE] }] });
    renderWithStore(<TikTokPixel />, { signedIn: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(api.claimCalls()).toHaveLength(0);
    expect(sent()).toEqual([]);
  });

  it('never asks the server before the customer has answered the prompt', async () => {
    vi.useFakeTimers();
    const api = stubFetch({ config: ENABLED, claims: [{ status: 'ok', consent: 'granted', events: [PLACE] }] });
    renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(prompt()).toBeInTheDocument();
    expect(api.claimCalls()).toHaveLength(0);
    expect(scripts()).toHaveLength(0);
  });

  it('claims nothing when TikTok\'s script is blocked, so the conversion is not used up', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [{ status: 'ok', consent: 'granted', events: [PLACE] }] });
    renderWithStore(<TikTokPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const script = document.getElementById(TIKTOK_PIXEL_SCRIPT_ID) as HTMLScriptElement;
    script.onerror?.(new Event('error'));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(api.claimCalls()).toHaveLength(0);
    expect(sent()).toEqual([]);
  });
});

describe('<TikTokPixel /> mounting', () => {
  it('watches API writes only while enabled, without altering them, and stops on unmount', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<TikTokPixel />, { signedIn: true });
    await waitFor(() => expect(mocks.use).toHaveBeenCalledTimes(1));

    // Success handler only: failed requests keep their normal handling.
    expect(mocks.use).toHaveBeenCalledWith(observeApiResponse);
    const response = { status: 201, data: { ok: true }, config: { method: 'post', url: '/orders' } };
    expect(observeApiResponse(response)).toBe(response);

    view.unmount();
    expect(mocks.eject).toHaveBeenCalledWith(INTERCEPTOR_ID);
  });

  it('survives an API client that cannot be observed', async () => {
    mocks.use.mockImplementation(() => { throw new Error('interceptors unavailable'); });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<TikTokPixel />);

    expect(await screen.findByRole('button', { name: 'Allow' })).toBeInTheDocument();
    expect(() => view.unmount()).not.toThrow();
    expect(mocks.eject).not.toHaveBeenCalled();
  });

  it('injects one script and initialises once under StrictMode double-mounting', async () => {
    seedConsent({ anon: 'granted' });
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<StrictMode><TikTokPixel /></StrictMode>);

    await waitFor(() => expect(scripts()).toHaveLength(1));
    await settle();
    expect(scripts()).toHaveLength(1);
    expect(sent()).toEqual([]);
    expect(api.configCalls()).toHaveLength(1);
  });
});

describe('<TikTokMeasurementPreference />', () => {
  it('renders nothing while the Pixel is not enabled', async () => {
    stubFetch({ config: { enabled: false } });
    const { container } = renderWithStore(<TikTokMeasurementPreference />);
    await settle();

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the current choice and lets the visitor turn measurement off', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<TikTokMeasurementPreference />, { signedIn: true });

    expect(await screen.findByText('Allowed on this device.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));

    expect(getTikTokMeasurementConsent()).toBe('denied');
    expect(screen.getByText('Turned off on this device.')).toBeInTheDocument();
    await waitFor(() => expect(api.consentCalls()).toHaveLength(1));
    // Withdrawn for the account as well, so the server stops for every device.
    expect(api.consentCalls()[0].body).toEqual({ consentType: 'tiktok_measurement', status: 'REVOKED', version: 1, source: 'user' });
  });

  it('says that only what happens after allowing is shared', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<TikTokMeasurementPreference />, { signedIn: true });

    const card = await screen.findByRole('region', { name: 'TikTok measurement preference' });
    expect(card).toHaveTextContent('Only what you do after allowing it is shared; nothing from before is.');
    expect(card.textContent).not.toMatch(/last\s+3 days|three days|72 hours/i);
  });

  it('shows when the choice was made and under which consent notice', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    stubFetch({ config: ENABLED });
    renderWithStore(<TikTokMeasurementPreference />, { signedIn: true });

    const recorded = await screen.findByTestId('tiktok-consent-recorded');
    expect(recorded.textContent).toContain(new Date(CHOSEN_AT).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }));
    expect(recorded.textContent).toMatch(/consent notice version 1\./);
  });

  it('says what each choice covers: this device for a yes, the whole account for a signed-in withdrawal', async () => {
    stubFetch({ config: ENABLED });
    const signedOutView = renderWithStore(<TikTokMeasurementPreference />);
    const anonymousText = (await screen.findByRole('region', { name: 'TikTok measurement preference' })).textContent ?? '';
    expect(anonymousText).toMatch(/applies to this device only/);
    expect(anonymousText).not.toMatch(/other devices/);
    signedOutView.unmount();

    renderWithStore(<TikTokMeasurementPreference />, { signedIn: true });
    const accountText = (await screen.findByRole('region', { name: 'TikTok measurement preference' })).textContent ?? '';
    expect(accountText).toMatch(/withdraws the permission stored with your account so that it stops on your other devices too/);
  });

  it('shows the signed-in account its own choice, never one left by someone else on this browser', async () => {
    seedConsent({ anon: 'granted', 77: 'granted' });
    stubFetch({ config: ENABLED });
    renderWithStore(<TikTokMeasurementPreference />, { signedIn: true });

    expect(await screen.findByText('Not chosen yet on this device.')).toBeInTheDocument();
    expect(screen.queryByTestId('tiktok-consent-recorded')).not.toBeInTheDocument();
  });

  it('shows nothing until it is known whose choice this is', async () => {
    seedConsent({ anon: 'granted' });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<TikTokMeasurementPreference />, { auth: restoring() });
    await settle();
    expect(view.container).toBeEmptyDOMElement();

    view.setAuth(signedInAs(USER_ID));
    expect(await screen.findByText('Not chosen yet on this device.')).toBeInTheDocument();
  });

  it('lets a visitor who declined change their mind', async () => {
    seedConsent({ anon: 'denied' });
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<TikTokMeasurementPreference />);

    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));

    expect(getTikTokMeasurementConsent()).toBe('granted');
    expect(screen.getByText('Allowed on this device.')).toBeInTheDocument();
    // Not signed in: the choice lives on this device only.
    expect(api.consentCalls()).toHaveLength(0);
  });

  it('offers both choices before one has been made, and has no WCAG A/AA violations', async () => {
    stubFetch({ config: ENABLED });
    const { container } = renderWithStore(<TikTokMeasurementPreference />);

    expect(await screen.findByText('Not chosen yet on this device.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Turn off' })).toBeInTheDocument();
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
  });
});

describe('the Privacy Policy states the same rule as the prompt', () => {
  it('says only actions after allowing are shared, and nothing about a look-back', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const policy = fs.readFileSync(path.resolve('src/app/privacy/page.tsx'), 'utf8').replace(/\s+/g, ' ');

    expect(policy).toContain(
      'Only actions you take after you allow it are shared. Nothing you did before is reported, and if you withdraw and later allow it again, nothing from before the new permission is reported.',
    );
    expect(policy).not.toMatch(/three days|3 days|72 hours|days before you allowed/i);
  });
});
