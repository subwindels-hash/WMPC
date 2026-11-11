import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { analyze } from '../a11y/harness';
import {
  getMarketingConsent,
  getMarketingConsentSubject,
  resetMarketingConsentForTests,
  setMarketingConsent,
} from '@/lib/metaPixel/consent';
import { META_PIXEL_SCRIPT_ID, META_PIXEL_SCRIPT_SRC, resetMetaPixelForTests } from '@/lib/metaPixel/pixel';
import { observeApiResponse, resetMetaPixelSyncForTests } from '@/lib/metaPixel/sync';

// ---------------------------------------------------------------------------
// <MetaPixel /> is mounted once for the whole app, and
// <MarketingMeasurementPreference /> sits on the Privacy page.
//
// What they must guarantee:
//   · while an admin has not enabled the Pixel, nothing is rendered, loaded or
//     listened to — the app behaves exactly as it did before the feature;
//   · Meta's script is requested only after the visitor chooses "Allow";
//   · "No thanks" is remembered and loads nothing;
//   · each person is asked for themselves: an account is not covered by a
//     "yes" given before it signed in, by another account on the same
//     browser, or on another device;
//   · a signed-in customer who has said yes on this device has their
//     conversions claimed from the server, each sent once, however often the
//     component mounts;
//   · consent can be withdrawn as easily as it was given, and withdrawing
//     stops Meta's library on the page.
//
// `fbevents.js` is never downloaded here (jsdom does not run external
// scripts); the `fbq` stub's queue records what would have been sent.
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

const MetaPixel = (await import('@/components/marketing/MetaPixel')).default;
const MarketingMeasurementPreference = (await import('@/components/marketing/MarketingMeasurementPreference')).default;

const PIXEL_ID = '123456789012345';
const ENABLED = { enabled: true, pixelId: PIXEL_ID, events: { sign_up: true, lead: true, purchase: true, booking: true }, consentVersion: 2 };
const INTERCEPTOR_ID = 7;
const USER_ID = 42;
const CONSENT_STORAGE_KEY = 'wmpc:marketing-measurement-consent:v2';
const CHOSEN_AT = '2026-11-08T09:30:00.000Z';

type Choice = 'granted' | 'denied';

/**
 * Put choices straight into this browser's storage, as an earlier visit would
 * have left them: `anon` for the signed-out visitor, a number for an account.
 */
function seedConsent(choices: Partial<Record<'anon' | number, Choice>>) {
  const subjects: Record<string, { status: Choice; at: string; policyVersion: number }> = {};
  for (const [who, status] of Object.entries(choices)) {
    subjects[who === 'anon' ? 'anon' : `u:${who}`] = { status: status as Choice, at: CHOSEN_AT, policyVersion: 2 };
  }
  window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ v: 2, subjects }));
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
  const row = (status: string, version = 2): AccountConsentRow => ({ id: 1, consent_type: 'advertising_measurement', status, version, expires_at: null });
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
    if (url.endsWith('/analytics/meta-pixel/config')) {
      if (plan.failConfig) throw new Error('network down');
      return jsonResponse(plan.config ?? { enabled: false });
    }
    if (url.endsWith('/analytics/meta-pixel/conversions/claim')) {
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
    configCalls: () => to('/analytics/meta-pixel/config'),
    claimCalls: () => to('/analytics/meta-pixel/conversions/claim'),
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

const scripts = () => Array.from(document.querySelectorAll(`script[src="${META_PIXEL_SCRIPT_SRC}"]`));
const queue = (): unknown[][] => ((window.fbq?.queue ?? []) as unknown[][]);
const sent = () => queue().filter((call) => String(call[0]).startsWith('track'));
const prompt = () => screen.queryByRole('region', { name: 'Marketing measurement consent' });
/** Simulate `fbevents.js` finishing its download. */
const finishScriptDownload = () => {
  const script = document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement | null;
  script?.onload?.(new Event('load'));
};

beforeEach(() => {
  resetMetaPixelForTests();
  resetMetaPixelSyncForTests();
  resetMarketingConsentForTests();
  document.getElementById(META_PIXEL_SCRIPT_ID)?.remove();
  delete window.fbq;
  delete window._fbq;
  mocks.pathname.value = '/';
  mocks.use.mockReset().mockReturnValue(INTERCEPTOR_ID);
  mocks.eject.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('<MetaPixel /> while the Pixel is not enabled', () => {
  it('renders nothing, loads nothing and listens to nothing', async () => {
    const api = stubFetch({ config: { enabled: false } });
    const { container } = renderWithStore(<MetaPixel />, { signedIn: true });
    await settle();

    expect(api.configCalls()).toHaveLength(1);
    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(mocks.use).not.toHaveBeenCalled();
    expect(api.claimCalls()).toHaveLength(0);
    expect(api.consentCalls()).toHaveLength(0);
  });

  it('stays off even for a customer who allowed measurement on this device earlier', async () => {
    seedConsent({ anon: 'granted', [USER_ID]: 'granted' });
    const api = stubFetch({ config: { enabled: false, pixelId: PIXEL_ID } });
    const { container } = renderWithStore(<MetaPixel />, { signedIn: true });
    await settle();

    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(api.claimCalls()).toHaveLength(0);
  });

  it('treats a configuration that cannot be fetched as "off" and shows no error', async () => {
    stubFetch({ failConfig: true });
    const { container } = renderWithStore(<MetaPixel />);
    await settle();

    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(mocks.use).not.toHaveBeenCalled();
  });

  it.each([
    ['a malformed Pixel ID', { ...ENABLED, pixelId: 'abc' }],
    ['no event switched on', { ...ENABLED, events: { sign_up: false, lead: false, purchase: false, booking: false } }],
    ['an unexpected payload', 'enabled'],
    ['an answer without a consent notice version', { enabled: true, pixelId: PIXEL_ID, events: ENABLED.events }],
    ['a consent notice newer than this build carries', { ...ENABLED, consentVersion: 3 }],
  ])('treats %s as "off"', async (_label, config) => {
    seedConsent({ anon: 'granted' });
    stubFetch({ config });
    const { container } = renderWithStore(<MetaPixel />);
    await settle();

    expect(container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
  });
});

describe('<MetaPixel /> consent prompt', () => {
  it('asks first: nothing from Meta is requested before the visitor answers', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<MetaPixel />);

    expect(await screen.findByRole('heading', { name: 'Allow marketing measurement?' })).toBeInTheDocument();
    expect(prompt()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(getMarketingConsent()).toBe('unknown');
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
  });

  it('discloses Meta and Google measurement, enhanced identifiers and prospective-only sharing', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<MetaPixel />);
    const text = (await screen.findByRole('region', { name: 'Marketing measurement consent' })).textContent ?? '';

    expect(text).toMatch(/Meta Pixel and Google advertising tags/i);
    expect(text).toMatch(/marketplace activity, verified purchases/i);
    expect(text).toMatch(/remarketing/i);
    expect(text).toMatch(/normalized and securely hashed/i);
    expect(text).toMatch(/order value and\s+actual currency/i);
    expect(text).toMatch(/Nothing is shared unless you choose Allow/);
    // What a yes covers, stated before it is given: only what happens from now
    // on, Meta's script loading in this browser, and this device only.
    expect(text).toMatch(/Only what you do after you choose Allow is\s+shared; nothing you did before is\./);
    expect(text).not.toMatch(/last\s+3 days|three days|72 hours/i);
    expect(text).toMatch(/partner scripts load in\s+this browser/i);
    expect(text).toMatch(/Your answer applies to this device only/);
  });

  it('"Allow" records the choice, loads the script once and closes the prompt', async () => {
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<MetaPixel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));

    await waitFor(() => expect(scripts()).toHaveLength(1));
    expect(getMarketingConsent()).toBe('granted');
    expect(prompt()).not.toBeInTheDocument();
    expect(queue()).toEqual([
      ['set', 'autoConfig', false, PIXEL_ID],
      ['init', PIXEL_ID],
    ]);
    // No PageView, and nothing else, is sent just because the script loaded.
    expect(sent()).toEqual([]);
    // A visitor who is not signed in has no account to record the choice on.
    expect(api.consentCalls()).toHaveLength(0);
    expect(api.claimCalls()).toHaveLength(0);
  });

  it('"Allow" from a signed-in customer is also recorded in the Consent Center', async () => {
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<MetaPixel />, { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));

    await waitFor(() => expect(api.consentCalls()).toHaveLength(1));
    const [call] = api.consentCalls();
    expect(call.method).toBe('POST');
    // Its own consent type (not the one that permits marketing messages), with
    // the version of the notice that was on screen.
    expect(call.body).toEqual({ consentType: 'advertising_measurement', status: 'GRANTED', version: 2, source: 'user' });
    expect(call.headers.Authorization).toBe('Bearer token-abc');
    // …and on this device, against this account, with the time of the click.
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}');
    expect(Object.keys(stored.subjects)).toEqual([`u:${USER_ID}`]);
    expect(stored.subjects[`u:${USER_ID}`]).toMatchObject({ status: 'granted', policyVersion: 2 });
    expect(Number.isFinite(Date.parse(stored.subjects[`u:${USER_ID}`].at))).toBe(true);
  });

  it('"No thanks" is remembered and loads nothing', async () => {
    const api = stubFetch({ config: ENABLED });
    const first = renderWithStore(<MetaPixel />, { signedIn: true });
    fireEvent.click(await screen.findByRole('button', { name: 'No thanks' }));
    await settle();

    expect(getMarketingConsent()).toBe('denied');
    expect(prompt()).not.toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(api.consentCalls()).toHaveLength(0);
    expect(api.claimCalls()).toHaveLength(0);

    // A later page load does not ask again and still loads nothing.
    first.unmount();
    resetMetaPixelSyncForTests();
    const second = renderWithStore(<MetaPixel />, { signedIn: true });
    await settle();
    expect(second.container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
  });

  it('does not ask again once a choice exists, and loads the script for a returning visitor who allowed it', async () => {
    seedConsent({ anon: 'granted' });
    stubFetch({ config: ENABLED });
    const { container } = renderWithStore(<MetaPixel />);

    await waitFor(() => expect(scripts()).toHaveLength(1));
    expect(container).toBeEmptyDOMElement();
  });

  it('closes when the choice is made elsewhere (the Privacy page or another tab)', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<MetaPixel />);
    await screen.findByRole('button', { name: 'Allow' });

    act(() => { setMarketingConsent('denied'); });

    expect(prompt()).not.toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
  });

  it('has no WCAG A/AA violations and uses real buttons', async () => {
    stubFetch({ config: ENABLED });
    const { container } = renderWithStore(<MetaPixel />);
    await screen.findByRole('button', { name: 'Allow' });

    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
    for (const button of screen.getAllByRole('button')) expect(button).toHaveAttribute('type', 'button');
  });
});

describe('<MetaPixel /> asks each person for themselves', () => {
  const LEAD = { event: 'lead', eventId: 'wmpc.lead.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' };
  const RELEASE = { status: 'ok', consent: 'granted', events: [LEAD] };
  const consentSwitches = () => queue().filter((call) => call[0] === 'consent');

  it('waits until the session is known: no prompt, no script, no request while a stored token is being checked', async () => {
    vi.useFakeTimers();
    seedConsent({ anon: 'granted', [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [RELEASE] });
    const view = renderWithStore(<MetaPixel />, { auth: restoring() });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(getMarketingConsentSubject()).toBeNull();
    expect(view.container).toBeEmptyDOMElement();
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(api.claimCalls()).toHaveLength(0);
  });

  it('asks an account that signs in on a browser where the anonymous visitor had said yes', async () => {
    vi.useFakeTimers();
    seedConsent({ anon: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [RELEASE] });
    renderWithStore(<MetaPixel />, { signedIn: true });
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
    const { container } = renderWithStore(<MetaPixel />, { signedIn: true });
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
    renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(prompt()).toBeInTheDocument();
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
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
    expect(api.claimCalls()[0].body.deviceConsent).toMatchObject({ userId: USER_ID, policyVersion: 2 });
    expect(sent()).toEqual([['trackSingle', PIXEL_ID, 'Lead', {}, { eventID: LEAD.eventId }]]);
  });

  it('asks the next account on a shared browser, stops Meta\'s library, and claims nothing for it', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [RELEASE, { status: 'ok', consent: 'granted', events: [{ ...LEAD, eventId: 'wmpc.lead.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' }] }] });
    const view = renderWithStore(<MetaPixel />, { signedIn: true });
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

    expect(getMarketingConsentSubject()).toBe('u:43');
    expect(prompt()).toBeInTheDocument();
    expect(consentSwitches()).toEqual([['consent', 'revoke']]);
    expect(api.claimCalls()).toHaveLength(1);
    expect(api.consentCalls()).toHaveLength(0);
    expect(sent()).toHaveLength(1);

    // The first customer's own choice is intact when they return.
    view.setAuth(signedOut());
    view.setAuth(signedInAs(USER_ID));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(prompt()).not.toBeInTheDocument();
    expect(consentSwitches()).toEqual([['consent', 'revoke'], ['consent', 'grant']]);
  });

  it('stops Meta\'s library when the customer signs out', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();

    view.setAuth(signedOut());
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });

    expect(consentSwitches()).toEqual([['consent', 'revoke']]);
    // The signed-out visitor has not answered for themselves: they are asked.
    expect(prompt()).toBeInTheDocument();
  });

  it('removes Meta\'s cookies when the customer signs out, so they are not left for the next person', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    document.cookie = '_fbp=fb.1.1700000000000.777; path=/'; // what Meta's library sets once it runs
    document.cookie = 'wmpc_theme=dark; path=/';

    view.setAuth(signedOut());
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });

    expect(document.cookie).not.toContain('_fbp=');
    expect(document.cookie).toContain('wmpc_theme=dark');
    document.cookie = 'wmpc_theme=; Max-Age=0; path=/';
  });

  it('keeps a consenting customer\'s cookies across a page load, while the session is being restored', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    document.cookie = '_fbp=fb.1.1700000000000.778; path=/';
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<MetaPixel />, { auth: restoring() });
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
    expect(document.cookie).toContain('_fbp=fb.1.1700000000000.778');

    view.setAuth(signedInAs(USER_ID));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(document.cookie).toContain('_fbp=fb.1.1700000000000.778');
    document.cookie = '_fbp=; Max-Age=0; path=/';
  });

  it('withdrawal on the Privacy page stops the library on the page and ends claiming', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [RELEASE, RELEASE] });
    renderWithStore(<><MetaPixel /><MarketingMeasurementPreference /></>, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(sent()).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    observeApiResponse({ config: { method: 'post', url: '/orders' } });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(consentSwitches()).toEqual([['consent', 'revoke']]);
    expect(api.consentCalls().map((call) => call.body.status)).toEqual(['REVOKED']);
    expect(api.claimCalls()).toHaveLength(1);
    expect(sent()).toHaveLength(1);
    expect(prompt()).not.toBeInTheDocument();
  });

  it('a withdrawal made on another device keeps Meta\'s script from loading here, and turns this device off', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' }); // this browser said yes on an earlier visit…
    const api = stubFetch({ config: ENABLED, account: 'revoked', claims: [RELEASE] }); // …and the account has since been turned off elsewhere
    renderWithStore(<><MetaPixel /><MarketingMeasurementPreference /></>, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(api.consentReads()).toHaveLength(1);
    expect(api.claimCalls()).toHaveLength(0);
    expect(api.consentCalls()).toHaveLength(0);
    expect(getMarketingConsent()).toBe('denied');
    // The person is not asked again (they said no); the Privacy page lets them change their mind.
    expect(prompt()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn off' })).not.toBeInTheDocument();
  });

  it('a device turned off by a withdrawal elsewhere can be turned on again from the Privacy page', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, account: 'revoked', claims: [RELEASE] });
    renderWithStore(<><MetaPixel /><MarketingMeasurementPreference /></>, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(getMarketingConsent()).toBe('denied');
    expect(scripts()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

    expect(getMarketingConsent()).toBe('granted');
    expect(api.account()).toMatchObject({ status: 'GRANTED' });
    expect(scripts()).toHaveLength(1);
    expect(api.claimCalls()).toHaveLength(1);
    expect(sent()).toHaveLength(1);
  });

  it('loads nothing for a signed-in customer while the account\'s choice cannot be checked', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, failConsentRead: true, claims: [RELEASE] });
    renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(api.claimCalls()).toHaveLength(0);
    // This device's own answer is left as it was.
    expect(getMarketingConsent()).toBe('granted');
    expect(prompt()).not.toBeInTheDocument();
  });

  it('asks the server about the account first, and only then lets Meta\'s script onto the page', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, account: 'granted', claims: [RELEASE] });
    const answer = api.fetchMock.getMockImplementation()!;
    const scriptsWhenAsked: number[] = [];
    api.fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/consent-center/consents')) scriptsWhenAsked.push(scripts().length);
      return answer(input, init);
    });
    renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });

    expect(scriptsWhenAsked).toEqual([0]);
    expect(scripts()).toHaveLength(1);
  });

  it('saying yes again after a withdrawal elsewhere stores the new answer before anything reads the old one', async () => {
    vi.useFakeTimers();
    const api = stubFetch({ config: ENABLED, account: 'revoked', claims: [RELEASE] });
    renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(prompt()).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

    expect(api.calls.filter((call) => call.url.endsWith('/consent-center/consents')).map((call) => call.method)).toEqual(['POST', 'GET']);
    expect(api.account()).toMatchObject({ status: 'GRANTED', version: 2 });
    expect(getMarketingConsent()).toBe('granted');
    expect(scripts()).toHaveLength(1);
    expect(api.claimCalls()).toHaveLength(1);
    expect(sent()).toHaveLength(1);
  });

  it('never asks the server about an account on behalf of a visitor who is not signed in', async () => {
    vi.useFakeTimers();
    seedConsent({ anon: 'granted' });
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<MetaPixel />);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(scripts()).toHaveLength(1);
    expect(api.consentReads()).toHaveLength(0);
    expect(api.consentCalls()).toHaveLength(0);
    expect(api.claimCalls()).toHaveLength(0);
  });
});

describe('<MetaPixel /> conversion sync', () => {
  const LEAD = { event: 'lead', eventId: 'wmpc.lead.0123456789abcdef0123456789abcdef' };
  const PURCHASE = { event: 'purchase', eventId: 'wmpc.purchase.fedcba9876543210fedcba9876543210', value: 125.5, currency: 'NGN' };

  async function mountConsentingCustomer(plan: Parameters<typeof stubFetch>[0]) {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch(plan);
    const view = renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    return { api, view };
  }

  it('claims the signed-in customer\'s conversions from the server and sends each one once', async () => {
    const { api } = await mountConsentingCustomer({
      config: ENABLED,
      claims: [{ status: 'ok', consent: 'granted', events: [LEAD, PURCHASE] }],
    });
    expect(api.claimCalls()).toHaveLength(0); // debounced: the server finishes its write first

    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });

    expect(api.claimCalls()).toHaveLength(1);
    expect(api.claimCalls()[0].body).toEqual({
      pixelId: PIXEL_ID,
      deviceConsent: { userId: USER_ID, grantedAt: CHOSEN_AT, policyVersion: 2 },
    });
    expect(api.claimCalls()[0].headers.Authorization).toBe('Bearer token-abc');
    expect(sent()).toEqual([
      ['trackSingle', PIXEL_ID, 'Lead', {}, { eventID: LEAD.eventId }],
      ['trackSingle', PIXEL_ID, 'Purchase', { value: 125.5, currency: 'NGN' }, { eventID: PURCHASE.eventId }],
    ]);
  });

  it('does not send a conversion twice when the server repeats it or the route changes', async () => {
    const { api, view } = await mountConsentingCustomer({
      config: ENABLED,
      claims: [
        { status: 'ok', consent: 'granted', events: [PURCHASE] },
        // A replayed response (it should never happen; the browser still refuses).
        { status: 'ok', consent: 'granted', events: [PURCHASE] },
      ],
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(sent()).toHaveLength(1);

    mocks.pathname.value = '/orders/42';
    view.rerender(
      <Provider store={makeStore(signedInAs(USER_ID))}>
        <MetaPixel />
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
    const api = stubFetch({ config: ENABLED, claims: [{ status: 'ok', consent: 'granted', events: [LEAD] }] });
    renderWithStore(<MetaPixel />, { signedIn: false });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    finishScriptDownload();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(api.claimCalls()).toHaveLength(0);
    expect(sent()).toEqual([]);
  });

  it('never asks the server before the customer has answered the prompt', async () => {
    vi.useFakeTimers();
    const api = stubFetch({ config: ENABLED, claims: [{ status: 'ok', consent: 'granted', events: [LEAD] }] });
    renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(prompt()).toBeInTheDocument();
    expect(api.claimCalls()).toHaveLength(0);
    expect(scripts()).toHaveLength(0);
  });

  it('claims nothing when Meta\'s script is blocked, so the conversion is not used up', async () => {
    vi.useFakeTimers();
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED, claims: [{ status: 'ok', consent: 'granted', events: [LEAD] }] });
    renderWithStore(<MetaPixel />, { signedIn: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const script = document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement;
    script.onerror?.(new Event('error'));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });

    expect(api.claimCalls()).toHaveLength(0);
    expect(sent()).toEqual([]);
  });
});

describe('<MetaPixel /> mounting', () => {
  it('watches API writes only while enabled, without altering them, and stops on unmount', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<MetaPixel />, { signedIn: true });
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
    const view = renderWithStore(<MetaPixel />);

    expect(await screen.findByRole('button', { name: 'Allow' })).toBeInTheDocument();
    expect(() => view.unmount()).not.toThrow();
    expect(mocks.eject).not.toHaveBeenCalled();
  });

  it('injects one script and initialises once under StrictMode double-mounting', async () => {
    seedConsent({ anon: 'granted' });
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<StrictMode><MetaPixel /></StrictMode>);

    await waitFor(() => expect(scripts()).toHaveLength(1));
    await settle();
    expect(scripts()).toHaveLength(1);
    expect(queue().filter((call) => call[0] === 'init')).toEqual([['init', PIXEL_ID]]);
    expect(api.configCalls()).toHaveLength(1);
  });
});

describe('<MarketingMeasurementPreference />', () => {
  it('renders nothing while the Pixel is not enabled', async () => {
    stubFetch({ config: { enabled: false } });
    const { container } = renderWithStore(<MarketingMeasurementPreference />);
    await settle();

    expect(container).toBeEmptyDOMElement();
  });

  it('shows the current choice and lets the visitor turn measurement off', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<MarketingMeasurementPreference />, { signedIn: true });

    expect(await screen.findByText('Allowed on this device.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));

    expect(getMarketingConsent()).toBe('denied');
    expect(screen.getByText('Turned off on this device.')).toBeInTheDocument();
    await waitFor(() => expect(api.consentCalls()).toHaveLength(1));
    // Withdrawn for the account as well, so the server stops for every device.
    expect(api.consentCalls()[0].body).toEqual({ consentType: 'advertising_measurement', status: 'REVOKED', version: 2, source: 'user' });
  });

  it('says that only what happens after allowing is shared', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<MarketingMeasurementPreference />, { signedIn: true });

    const card = await screen.findByRole('region', { name: 'Marketing measurement preference' });
    expect(card).toHaveTextContent('Only what you do after allowing it is shared; nothing from before is.');
    expect(card.textContent).not.toMatch(/last\s+3 days|three days|72 hours/i);
  });

  it('shows when the choice was made and under which consent notice', async () => {
    seedConsent({ [USER_ID]: 'granted' });
    stubFetch({ config: ENABLED });
    renderWithStore(<MarketingMeasurementPreference />, { signedIn: true });

    const recorded = await screen.findByTestId('marketing-consent-recorded');
    expect(recorded.textContent).toContain(new Date(CHOSEN_AT).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }));
    expect(recorded.textContent).toMatch(/consent notice version 2\./);
  });

  it('says what each choice covers: this device for a yes, the whole account for a signed-in withdrawal', async () => {
    stubFetch({ config: ENABLED });
    const signedOutView = renderWithStore(<MarketingMeasurementPreference />);
    const anonymousText = (await screen.findByRole('region', { name: 'Marketing measurement preference' })).textContent ?? '';
    expect(anonymousText).toMatch(/applies to this device only/);
    expect(anonymousText).not.toMatch(/other devices/);
    signedOutView.unmount();

    renderWithStore(<MarketingMeasurementPreference />, { signedIn: true });
    const accountText = (await screen.findByRole('region', { name: 'Marketing measurement preference' })).textContent ?? '';
    expect(accountText).toMatch(/withdraws the permission stored with your account so that it stops on your other devices too/);
  });

  it('shows the signed-in account its own choice, never one left by someone else on this browser', async () => {
    seedConsent({ anon: 'granted', 77: 'granted' });
    stubFetch({ config: ENABLED });
    renderWithStore(<MarketingMeasurementPreference />, { signedIn: true });

    expect(await screen.findByText('Not chosen yet on this device.')).toBeInTheDocument();
    expect(screen.queryByTestId('marketing-consent-recorded')).not.toBeInTheDocument();
  });

  it('shows nothing until it is known whose choice this is', async () => {
    seedConsent({ anon: 'granted' });
    stubFetch({ config: ENABLED });
    const view = renderWithStore(<MarketingMeasurementPreference />, { auth: restoring() });
    await settle();
    expect(view.container).toBeEmptyDOMElement();

    view.setAuth(signedInAs(USER_ID));
    expect(await screen.findByText('Not chosen yet on this device.')).toBeInTheDocument();
  });

  it('lets a visitor who declined change their mind', async () => {
    seedConsent({ anon: 'denied' });
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<MarketingMeasurementPreference />);

    fireEvent.click(await screen.findByRole('button', { name: 'Allow' }));

    expect(getMarketingConsent()).toBe('granted');
    expect(screen.getByText('Allowed on this device.')).toBeInTheDocument();
    // Not signed in: the choice lives on this device only.
    expect(api.consentCalls()).toHaveLength(0);
  });

  it('offers both choices before one has been made, and has no WCAG A/AA violations', async () => {
    stubFetch({ config: ENABLED });
    const { container } = renderWithStore(<MarketingMeasurementPreference />);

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
