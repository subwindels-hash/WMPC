import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { analyze } from '../a11y/harness';
import {
  getMarketingConsent,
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
//   · a signed-in, consenting visitor's conversions are claimed from the
//     server and each is sent once, however often the component mounts;
//   · consent can be withdrawn as easily as it was given.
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
const ENABLED = { enabled: true, pixelId: PIXEL_ID, events: { sign_up: true, lead: true, purchase: true, booking: true } };
const INTERCEPTOR_ID = 7;

interface Call { url: string; method: string; body: any; headers: Record<string, string> }

function jsonResponse(data: unknown, ok = true) {
  return { ok, json: async () => ({ success: ok, data }) } as Response;
}

function stubFetch(plan: { config?: unknown; claims?: unknown[]; failConfig?: boolean }) {
  const claims = [...(plan.claims ?? [])];
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    if (url.endsWith('/analytics/meta-pixel/config')) {
      if (plan.failConfig) throw new Error('network down');
      return jsonResponse(plan.config ?? { enabled: false });
    }
    if (url.endsWith('/analytics/meta-pixel/conversions/claim')) {
      return jsonResponse(claims.length ? claims.shift() : { status: 'ok', consent: 'granted', events: [] });
    }
    if (url.endsWith('/consent-center/consents')) return jsonResponse({ id: 1 });
    return jsonResponse(null, false);
  });
  vi.stubGlobal('fetch', fetchMock);
  const to = (suffix: string) => calls.filter((call) => call.url.endsWith(suffix));
  return {
    calls,
    fetchMock,
    configCalls: () => to('/analytics/meta-pixel/config'),
    claimCalls: () => to('/analytics/meta-pixel/conversions/claim'),
    consentCalls: () => to('/consent-center/consents'),
  };
}

function renderWithStore(ui: React.ReactElement, { signedIn = false }: { signedIn?: boolean } = {}) {
  const auth = { isAuthenticated: signedIn, user: signedIn ? { id: 42, email: 'buyer@example.test' } : null };
  if (signedIn) window.localStorage.setItem('wmpc_access_token', 'token-abc');
  const store = configureStore({ reducer: { auth: (state: typeof auth = auth) => state } });
  return render(<Provider store={store}>{ui}</Provider>);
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

  it('stays off even for a device that allowed measurement earlier', async () => {
    setMarketingConsent('granted');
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
    ['a malformed Pixel ID', { enabled: true, pixelId: 'abc', events: ENABLED.events }],
    ['no event switched on', { enabled: true, pixelId: PIXEL_ID, events: { sign_up: false, lead: false, purchase: false, booking: false } }],
    ['an unexpected payload', 'enabled'],
  ])('treats %s as "off"', async (_label, config) => {
    setMarketingConsent('granted');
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

  it('names the four things that are shared, and nothing else', async () => {
    stubFetch({ config: ENABLED });
    renderWithStore(<MetaPixel />);
    const text = (await screen.findByRole('region', { name: 'Marketing measurement consent' })).textContent ?? '';

    expect(text).toMatch(/sign up/i);
    expect(text).toMatch(/sourcing request/i);
    expect(text).toMatch(/pay for an\s+order/i);
    expect(text).toMatch(/booking/i);
    expect(text).toMatch(/order value and\s+currency/i);
    expect(text).toMatch(/Nothing is shared unless you choose Allow/);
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
    expect(call.body).toEqual({ consentType: 'marketing', status: 'GRANTED' });
    expect(call.headers.Authorization).toBe('Bearer token-abc');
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
    setMarketingConsent('granted');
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

describe('<MetaPixel /> conversion sync', () => {
  const LEAD = { event: 'lead', eventId: 'wmpc.lead.0123456789abcdef0123456789abcdef' };
  const PURCHASE = { event: 'purchase', eventId: 'wmpc.purchase.fedcba9876543210fedcba9876543210', value: 125.5, currency: 'NGN' };

  async function mountConsentingCustomer(plan: Parameters<typeof stubFetch>[0]) {
    vi.useFakeTimers();
    setMarketingConsent('granted');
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
    expect(api.claimCalls()[0].body).toEqual({ pixelId: PIXEL_ID });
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
      <Provider store={configureStore({ reducer: { auth: () => ({ isAuthenticated: true, user: { id: 42 } }) } })}>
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
    setMarketingConsent('granted');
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
    setMarketingConsent('granted');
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
    setMarketingConsent('granted');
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
    setMarketingConsent('granted');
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
    setMarketingConsent('granted');
    const api = stubFetch({ config: ENABLED });
    renderWithStore(<MarketingMeasurementPreference />, { signedIn: true });

    expect(await screen.findByText('Allowed on this device.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));

    expect(getMarketingConsent()).toBe('denied');
    expect(screen.getByText('Turned off on this device.')).toBeInTheDocument();
    await waitFor(() => expect(api.consentCalls()).toHaveLength(1));
    expect(api.consentCalls()[0].body).toEqual({ consentType: 'marketing', status: 'REVOKED' });
  });

  it('lets a visitor who declined change their mind', async () => {
    setMarketingConsent('denied');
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
