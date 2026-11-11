import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Google Analytics — the purchase sync's own conditions.
//
// Asking the server uses a purchase up: it is released once and never again.
// Before asking, the sync checks several things itself, and it also asks the
// tracker whether the open page could send (`canReportPurchases`). In the
// main suite the tracker refuses in most of these situations too, which would
// hide a missing check here. So in this suite the tracker always says "yes,
// this page can send" and Google's script always counts as loaded: whatever
// stops the request now is the sync's own check.
// ---------------------------------------------------------------------------

const page = vi.hoisted(() => ({
  canSend: true,
  scriptLoaded: Promise.resolve(true) as Promise<boolean>,
  handedOn: [] as unknown[],
}));

vi.mock('@/lib/analytics/tracker', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analytics/tracker')>();
  return {
    ...actual,
    canReportPurchases: () => page.canSend,
    dispatchReleasedEvent: (released: unknown) => { page.handedOn.push(released); return true; },
  };
});

vi.mock('@/lib/analytics/gtag', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analytics/gtag')>();
  return { ...actual, googleTagReady: () => page.scriptLoaded };
});

const { analyticsConsentSubject, getAnalyticsConsent } = await import('@/lib/analytics/consent');
const { ANALYTICS_CONSENT_NOTICE_VERSION } = await import('@/lib/analytics/noticeVersion');
const sync = await import('@/lib/analytics/sync');
const harness = await import('./googleAnalyticsHarness');
const { ACCOUNT, MEASUREMENT_ID, USER_ID, as, deny, grant, resetGoogleAnalytics, settle, stubApi } = harness;

const PURCHASE = {
  event: 'purchase', eventId: 'wmpc.purchase.0123456789abcdef01234567', transactionId: 'wmpc.0123456789abcdef01234567',
  value: 3000, currency: 'NGN', tax: 0, shipping: 200, items: [{ itemId: '5', itemName: 'Red shoes', quantity: 2, price: 1500 }],
};

let api: ReturnType<typeof stubApi>;
let serverConfig: unknown;
const claimCalls = () => api.calls.filter((call) => call.url.endsWith('/analytics/google-analytics/events/claim'));

/** Everything the sync itself asks for: a session, the admin switch, this account's own yes, a token. */
function everythingInPlace(): void {
  window.localStorage.setItem('wmpc_access_token', 'jwt-token');
  as(ACCOUNT);
  grant();
  sync.setGoogleAnalyticsSessionActive(true);
}

async function expectNotAsked(): Promise<void> {
  expect(await sync.syncGoogleAnalyticsEvents()).toBe(0);
  expect(claimCalls()).toEqual([]);
  expect(page.handedOn).toEqual([]);
}

beforeEach(() => {
  resetGoogleAnalytics();
  page.canSend = true;
  page.scriptLoaded = Promise.resolve(true);
  page.handedOn = [];
  serverConfig = { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: null, consentVersion: ANALYTICS_CONSENT_NOTICE_VERSION };
  api = stubApi();
  api.handlers.push((url) => {
    if (url.endsWith('/analytics/google-analytics/config')) return serverConfig === null ? { ok: false } : { data: serverConfig };
    if (url.endsWith('/analytics/google-analytics/events/claim')) return { data: { status: 'ok', consent: 'granted', events: [PURCHASE] } };
    return undefined;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetGoogleAnalytics();
});

describe('the fixture itself', () => {
  it('with everything in place the server is asked, as this account, and what it releases is handed on', async () => {
    everythingInPlace();
    expect(await sync.syncGoogleAnalyticsEvents()).toBe(1);
    expect(claimCalls()).toHaveLength(1);
    expect(claimCalls()[0].body).toMatchObject({ measurementId: MEASUREMENT_ID, deviceConsent: { userId: USER_ID } });
    expect(page.handedOn).toHaveLength(1);
  });
});

describe('the server is not asked — even though the page says it could send', () => {
  it('without a signed-in session', async () => {
    everythingInPlace();
    sync.setGoogleAnalyticsSessionActive(false);
    await expectNotAsked();
  });

  it('while Google Analytics is switched off', async () => {
    serverConfig = { enabled: false, measurementId: MEASUREMENT_ID, gtmContainerId: null };
    everythingInPlace();
    await expectNotAsked();
  });

  it('when the configuration cannot be loaded', async () => {
    serverConfig = null;
    everythingInPlace();
    await expectNotAsked();
  });

  it('before it is known who is using the browser', async () => {
    everythingInPlace();
    as(null);
    await expectNotAsked();
  });

  it('for a visitor who said yes without signing in, even with a session token left in the browser', async () => {
    window.localStorage.setItem('wmpc_access_token', 'stale-token');
    as('anon');
    grant();
    sync.setGoogleAnalyticsSessionActive(true);
    await expectNotAsked();
  });

  it('for an account that has not answered on this device, even if the browser said yes before anyone signed in', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    as('anon');
    grant();
    as(ACCOUNT);
    sync.setGoogleAnalyticsSessionActive(true);
    await expectNotAsked();
  });

  it('for an account whose choice on this device is no', async () => {
    everythingInPlace();
    deny();
    await expectNotAsked();
  });

  it('under another account\'s yes', async () => {
    everythingInPlace();
    as(analyticsConsentSubject(8));
    await expectNotAsked();
  });

  it('without a session token', async () => {
    everythingInPlace();
    window.localStorage.removeItem('wmpc_access_token');
    await expectNotAsked();
  });

  it('when Google\'s script did not load', async () => {
    page.scriptLoaded = Promise.resolve(false);
    everythingInPlace();
    await expectNotAsked();
  });

  it('when the page stops being measurable while Google\'s script is still loading', async () => {
    let finish: (loaded: boolean) => void = () => undefined;
    page.scriptLoaded = new Promise<boolean>((resolve) => { finish = resolve; });
    everythingInPlace();
    const pending = sync.syncGoogleAnalyticsEvents();
    await settle();
    page.canSend = false;
    finish(true);
    expect(await pending).toBe(0);
    expect(claimCalls()).toEqual([]);
  });

  it('when somebody else takes over the browser while Google\'s script is still loading — even somebody who also said yes', async () => {
    let finish: (loaded: boolean) => void = () => undefined;
    page.scriptLoaded = new Promise<boolean>((resolve) => { finish = resolve; });
    everythingInPlace();
    const pending = sync.syncGoogleAnalyticsEvents();
    await settle();
    as(analyticsConsentSubject(8));
    grant();
    window.localStorage.setItem('wmpc_access_token', 'jwt-token-of-8');
    finish(true);
    expect(await pending).toBe(0);
    expect(claimCalls()).toEqual([]);
  });
});

describe('somebody else takes over the browser while the server is being asked', () => {
  const OTHER = analyticsConsentSubject(8);

  it('what the server released for the first person is not handed on', async () => {
    everythingInPlace();
    api.handlers.unshift((url) => {
      if (url.endsWith('/events/claim')) { as(OTHER); grant(); }
      return undefined;
    });
    expect(await sync.syncGoogleAnalyticsEvents()).toBe(0);
    expect(claimCalls()).toHaveLength(1);
    expect(page.handedOn).toEqual([]);
  });

  it('a withdrawal reported for the first person is not written down as the second person\'s', async () => {
    everythingInPlace();
    api.handlers.unshift((url) => {
      if (!url.endsWith('/events/claim')) return undefined;
      as(OTHER);
      grant();
      return { data: { status: 'consent_required', consent: 'withdrawn', events: [] } };
    });
    expect(await sync.syncGoogleAnalyticsEvents()).toBe(0);
    expect(getAnalyticsConsent()).toBe('granted');
  });
});
