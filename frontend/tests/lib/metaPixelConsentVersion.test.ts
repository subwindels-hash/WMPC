import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Meta Pixel — what happens when the consent notice changes.
//
// The notice version is a constant, so this suite runs the real modules with
// it raised to 2, as a release that reworded the notice would. Everything a
// customer agreed to under version 1 must stop counting: they are asked again,
// nothing loads, nothing is claimed, and the new answer is stamped with 2.
// ---------------------------------------------------------------------------

vi.mock('@/lib/metaPixel/noticeVersion', () => ({ MARKETING_CONSENT_NOTICE_VERSION: 2 }));

const { MARKETING_CONSENT_NOTICE_VERSION } = await import('@/lib/metaPixel/noticeVersion');
const events = await import('@/lib/metaPixel/events');
const consent = await import('@/lib/metaPixel/consent');
const pixel = await import('@/lib/metaPixel/pixel');
const sync = await import('@/lib/metaPixel/sync');

const PIXEL_ID = '123456789012345';
const KEY = 'wmpc:marketing-measurement-consent:v2';
const EVENTS = { sign_up: true, lead: true, purchase: true, booking: true };
const USER_ID = 7;

function seed(subject: string, status: 'granted' | 'denied', policyVersion: number) {
  const stored = JSON.parse(window.localStorage.getItem(KEY) ?? '{"v":2,"subjects":{}}');
  stored.subjects[subject] = { status, at: '2026-11-01T00:00:00.000Z', policyVersion };
  window.localStorage.setItem(KEY, JSON.stringify(stored));
}

/** `accountVersion`: the notice version of the consent the account already holds, if any. */
function stubFetch(config: unknown, accountVersion: number | null = null) {
  const calls: Array<{ url: string; method: string; body: any }> = [];
  const row = (status: string, version: number) => ({ id: 1, consent_type: 'advertising_measurement', status, version, expires_at: null });
  let account = accountVersion === null ? null : row('GRANTED', accountVersion);
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method, body });
    let data: unknown = null;
    if (url.endsWith('/meta-pixel/config')) data = config;
    else if (url.endsWith('/conversions/claim')) {
      // Like the server: an account consent under an older notice releases nothing.
      data = account && account.status === 'GRANTED' && account.version >= 2
        ? { status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'lead-v2' }] }
        : { status: 'consent_required', consent: account?.status === 'GRANTED' ? 'outdated' : 'none', events: [] };
    } else if (url.endsWith('/consent-center/consents')) {
      if (method === 'GET') data = account ? [account] : [];
      else {
        // The Consent Center does not re-grant a consent that is already granted.
        if (body.status === 'GRANTED' && account?.status === 'GRANTED') return { ok: false, json: async () => ({ success: false }) } as Response;
        account = row(body.status, body.version);
        data = { id: 1 };
      }
    }
    return { ok: true, json: async () => ({ success: true, data }) } as Response;
  }));
  return calls;
}

function signIn() {
  window.localStorage.setItem('wmpc_access_token', 'token-abc');
  sync.setMetaPixelSessionActive(true);
  consent.setMarketingConsentSubject(consent.marketingConsentSubject(USER_ID));
}

beforeEach(() => {
  pixel.resetMetaPixelForTests();
  sync.resetMetaPixelSyncForTests();
  consent.resetMarketingConsentForTests();
  document.getElementById(pixel.META_PIXEL_SCRIPT_ID)?.remove();
  delete window.fbq;
  delete window._fbq;
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('after the consent notice changes (version 1 → 2)', () => {
  it('is running against the raised notice version', () => {
    expect(MARKETING_CONSENT_NOTICE_VERSION).toBe(2);
  });

  it('no longer counts a yes given under the old notice: the person is asked again and nothing loads', async () => {
    seed('anon', 'granted', 1);
    consent.setMarketingConsentSubject('anon');
    expect(consent.getMarketingConsent()).toBe('unknown');
    expect(consent.getMarketingConsentRecord()).toBeNull();
    expect(await pixel.ensureMetaPixelLoaded(PIXEL_ID)).toBe(false);
    expect(document.getElementById(pixel.META_PIXEL_SCRIPT_ID)).toBeNull();
  });

  it('asks again after an old "no" as well — the question itself has changed', () => {
    seed('anon', 'denied', 1);
    consent.setMarketingConsentSubject('anon');
    expect(consent.getMarketingConsent()).toBe('unknown');
    // …and an old device-wide "no" is not inherited by an account either.
    consent.setMarketingConsentSubject('u:7');
    expect(consent.getMarketingConsent()).toBe('unknown');
  });

  it('does not claim for an account whose yes on this device predates the notice', async () => {
    seed(`u:${USER_ID}`, 'granted', 1);
    const calls = stubFetch({ enabled: true, pixelId: PIXEL_ID, events: EVENTS, consentVersion: 2 });
    signIn();
    expect(await sync.syncMetaPixelConversions()).toBe(0);
    expect(calls.some((call) => call.url.includes('/conversions/claim'))).toBe(false);
    expect(calls.some((call) => call.url.endsWith('/consent-center/consents'))).toBe(false);
  });

  it('stamps a new answer, the account record and the claim with the new version', async () => {
    seed(`u:${USER_ID}`, 'granted', 1);
    const calls = stubFetch({ enabled: true, pixelId: PIXEL_ID, events: EVENTS, consentVersion: 2 });
    signIn();
    consent.setMarketingConsent('granted');
    expect(consent.getMarketingConsentRecord()?.policyVersion).toBe(2);

    await sync.recordMarketingConsentGrant();
    expect(calls.find((call) => call.url.endsWith('/consent-center/consents'))?.body)
      .toEqual({ consentType: 'advertising_measurement', status: 'GRANTED', version: 2, source: 'user' });

    const ready = pixel.ensureMetaPixelLoaded(PIXEL_ID);
    (document.getElementById(pixel.META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onload?.(new Event('load'));
    await ready;
    expect(await sync.syncMetaPixelConversions()).toBe(1);
    expect(calls.find((call) => call.url.includes('/conversions/claim'))?.body.deviceConsent)
      .toMatchObject({ userId: USER_ID, policyVersion: 2 });
  });

  it('replaces an account consent recorded under the old notice once this device has agreed to the new one', async () => {
    seed(`u:${USER_ID}`, 'granted', 2); // agreed to the new notice on this device…
    const calls = stubFetch({ enabled: true, pixelId: PIXEL_ID, events: EVENTS, consentVersion: 2 }, 1); // …the account record is still version 1
    signIn();
    expect(await sync.loadAccountConsentState()).toBe('outdated');

    const syncing = sync.syncMetaPixelConversions();
    await vi.waitFor(() => expect(document.getElementById(pixel.META_PIXEL_SCRIPT_ID)).not.toBeNull());
    (document.getElementById(pixel.META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onload?.(new Event('load'));
    expect(await syncing).toBe(1);

    const writes = calls.filter((call) => call.url.endsWith('/consent-center/consents') && call.method === 'POST').map((call) => [call.body.status, call.body.version]);
    expect(writes).toEqual([['REVOKED', 2], ['GRANTED', 2]]);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toHaveLength(2);
  });

  it('still honours a choice made under the current notice', () => {
    seed('anon', 'denied', 2);
    seed(`u:${USER_ID}`, 'granted', 2);
    consent.setMarketingConsentSubject('anon');
    expect(consent.getMarketingConsent()).toBe('denied');
    consent.setMarketingConsentSubject(`u:${USER_ID}`);
    expect(consent.getMarketingConsent()).toBe('granted');
  });

  it.each([
    ['the server still on the previous notice', 1, true],
    ['the server on the same notice', 2, true],
    ['the server ahead of this build', 3, false],
  ])('with %s (required version %i), the Pixel is enabled: %s', (_label, consentVersion, enabled) => {
    const config = events.normalizeMetaPixelConfig({ enabled: true, pixelId: PIXEL_ID, events: EVENTS, consentVersion });
    expect(config.enabled).toBe(enabled);
  });
});
