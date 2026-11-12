import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANALYTICS_CONSENT_NOTICE_VERSION } from '@/lib/analytics/noticeVersion';
import { ANALYTICS_CONSENT_STORAGE_KEY, getAnalyticsConsent, getAnalyticsConsentRecord, setAnalyticsConsent } from '@/lib/analytics/consent';
import {
  GOOGLE_ANALYTICS_CONSENT_TYPE,
  currentAnalyticsDeviceConsent,
  loadAnalyticsAccountConsentState,
  loadGoogleAnalyticsConfig,
  parseAnalyticsAccountConsent,
  recordAnalyticsConsentGrant,
  recordAnalyticsConsentWithdrawal,
  requestGoogleAnalyticsSync,
  resolveAnalyticsPermission,
  setGoogleAnalyticsSessionActive,
  syncGoogleAnalyticsEvents,
} from '@/lib/analytics/sync';
import { enterPage, setAnalyticsState } from '@/lib/analytics/tracker';
import {
  ACCOUNT,
  CONFIG,
  MEASUREMENT_ID,
  USER_ID,
  as,
  finishScriptLoad,
  googleScripts,
  grant,
  resetGoogleAnalytics,
  sentNamed,
  sentNames,
  settle,
  stubApi,
  type ApiStub,
} from './googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// Google Analytics — configuration, account consent and the purchase / refund
// sync. The server decides what a purchase is and releases each one once; the
// browser asks only when it can actually send.
// ---------------------------------------------------------------------------

const SERVER_CONFIG = { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: null, consentVersion: ANALYTICS_CONSENT_NOTICE_VERSION };
const PURCHASE = {
  event: 'purchase', eventId: 'wmpc.purchase.0123456789abcdef01234567', transactionId: 'wmpc.0123456789abcdef01234567',
  value: 3000, currency: 'NGN', tax: 0, shipping: 200, items: [{ itemId: '5', itemName: 'Red shoes', quantity: 2, price: 1500 }],
};
const REFUND = { event: 'refund', eventId: 'wmpc.refund.aaaaaaaaaaaaaaaaaaaaaaaa', transactionId: 'wmpc.0123456789abcdef01234567', value: 3000, currency: 'NGN' };

let api: ApiStub;
/** What the stubbed server holds. */
let server: {
  config: unknown;
  configFails: boolean;
  consentRow: { id: number; consent_type: string; status: string; version: number; expires_at: string | null } | null;
  consentFails: boolean;
  claims: Array<{ status: string; consent?: string; events?: unknown[] }>;
};

const row = (status: string, version = ANALYTICS_CONSENT_NOTICE_VERSION, id = 1) => ({ id, consent_type: GOOGLE_ANALYTICS_CONSENT_TYPE, status, version, expires_at: null });
const callsTo = (suffix: string, method?: string) => api.calls.filter((call) => call.url.endsWith(suffix) && (method === undefined || call.method === method));
const claimCalls = () => callsTo('/analytics/google-analytics/events/claim');

beforeEach(() => {
  resetGoogleAnalytics();
  server = { config: SERVER_CONFIG, configFails: false, consentRow: null, consentFails: false, claims: [] };
  api = stubApi();
  api.handlers.push((url, method, body) => {
    if (url.endsWith('/analytics/google-analytics/config')) return server.configFails ? { ok: false } : { data: server.config };
    if (url.endsWith('/consent-center/consents')) {
      if (server.consentFails) return { ok: false };
      if (method === 'GET') return { data: server.consentRow ? [server.consentRow, { id: 99, consent_type: 'advertising_measurement', status: 'GRANTED', version: 9, expires_at: null }] : [] };
      const write = body as { status: string; version: number };
      // Like the Consent Center: a consent that is already granted is not granted again.
      if (write.status === 'GRANTED' && server.consentRow?.status === 'GRANTED') return { ok: false };
      server.consentRow = row(write.status, write.version, (server.consentRow?.id ?? 0) + 1);
      return { data: { id: server.consentRow.id } };
    }
    if (url.endsWith('/analytics/google-analytics/events/claim')) {
      const next = server.claims.shift() ?? { status: 'ok', consent: 'granted', events: [] };
      return { data: { consent: 'granted', events: [], ...next } };
    }
    return undefined;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetGoogleAnalytics();
});

/** A signed-in account that said yes on this device, on a measurable page, with Google's script loaded. */
function readyToSync(): void {
  window.localStorage.setItem('wmpc_access_token', 'jwt-token');
  as(ACCOUNT);
  grant();
  setGoogleAnalyticsSessionActive(true);
  setAnalyticsState({ config: CONFIG, permitted: true });
  enterPage('/orders', '');
  finishScriptLoad(true);
}

describe('public configuration', () => {
  it('is fetched once per page, with its own request and no credentials', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    const first = await loadGoogleAnalyticsConfig();
    const second = await loadGoogleAnalyticsConfig();
    expect(first).toEqual({ config: CONFIG, answered: true });
    expect(second).toBe(first);
    const calls = callsTo('/analytics/google-analytics/config');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('/api/v1/analytics/google-analytics/config');
    expect(calls[0].init?.credentials).toBe('omit');
    expect(JSON.stringify(calls[0].init?.headers)).not.toContain('jwt-token');
  });

  it('an explicit "off" from the server is an answer', async () => {
    server.config = { enabled: false };
    expect(await loadGoogleAnalyticsConfig()).toEqual({ config: { enabled: false, measurementId: '', gtmContainerId: null }, answered: true });
  });

  it.each([
    ['the request fails', () => { server.configFails = true; }],
    ['the answer is empty', () => { server.config = null; }],
    ['the answer is not a configuration', () => { server.config = { status: 'maintenance' }; }],
    ['the answer is text', () => { server.config = 'enabled'; }],
  ])('when %s it reads as disabled — but not as an answer', async (_label, arrange) => {
    arrange();
    const result = await loadGoogleAnalyticsConfig();
    expect(result.config.enabled).toBe(false);
    expect(result.answered).toBe(false);
  });

  it('a refused request is not an answer, whatever its body says', async () => {
    api.handlers.unshift((url) => (url.endsWith('/analytics/google-analytics/config') ? { ok: false, data: SERVER_CONFIG } : undefined));
    expect(await loadGoogleAnalyticsConfig()).toEqual({ config: { enabled: false, measurementId: '', gtmContainerId: null }, answered: false });
  });

  it('a request that gets no answer is given up after ten seconds', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-10T10:00:00Z') });
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
    })));
    let answer: unknown = 'still waiting';
    void loadGoogleAnalyticsConfig().then((value) => { answer = value; });
    await vi.advanceTimersByTimeAsync(9_999);
    expect(answer).toBe('still waiting');
    await vi.advanceTimersByTimeAsync(2);
    expect(answer).toEqual({ config: { enabled: false, measurementId: '', gtmContainerId: null }, answered: false });
  });

  it('when the network is down it reads as disabled and never rejects', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(loadGoogleAnalyticsConfig()).resolves.toEqual({ config: { enabled: false, measurementId: '', gtmContainerId: null }, answered: false });
  });

  it.each([
    ['an invalid Measurement ID', { ...SERVER_CONFIG, measurementId: 'UA-1-1' }],
    ['a malformed container', { ...SERVER_CONFIG, gtmContainerId: 'GTM-<x>' }],
    ['a consent notice newer than this build shows', { ...SERVER_CONFIG, consentVersion: ANALYTICS_CONSENT_NOTICE_VERSION + 1 }],
    ['no consent notice version', { enabled: true, measurementId: MEASUREMENT_ID }],
    ['enabled as text', { ...SERVER_CONFIG, enabled: 'true' }],
  ])('an "on" answer with %s is treated as off', async (_label, config) => {
    server.config = config;
    expect((await loadGoogleAnalyticsConfig()).config.enabled).toBe(false);
  });

  it('accepts a container id', async () => {
    server.config = { ...SERVER_CONFIG, gtmContainerId: 'GTM-TEST123' };
    expect((await loadGoogleAnalyticsConfig()).config).toEqual({ enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: 'GTM-TEST123' });
  });

  it('can be asked again', async () => {
    await loadGoogleAnalyticsConfig();
    server.config = { enabled: false };
    expect((await loadGoogleAnalyticsConfig()).config.enabled).toBe(true);
    expect((await loadGoogleAnalyticsConfig(true)).config.enabled).toBe(false);
  });

  it('loading the configuration loads nothing from Google', async () => {
    grant();
    await loadGoogleAnalyticsConfig();
    expect(googleScripts()).toEqual([]);
  });
});

describe('the account\'s consent', () => {
  it('is its own Consent Center purpose, not marketing and not advertising measurement', () => {
    expect(GOOGLE_ANALYTICS_CONSENT_TYPE).toBe('google_analytics_measurement');
  });

  it('reads the latest record for this purpose only', () => {
    const other = { id: 50, consent_type: 'advertising_measurement', status: 'GRANTED', version: 9, expires_at: null };
    const marketing = { id: 51, consent_type: 'marketing', status: 'GRANTED', version: 9, expires_at: null };
    expect(parseAnalyticsAccountConsent([other, marketing])).toBe('none');
    expect(parseAnalyticsAccountConsent([])).toBe('none');
    expect(parseAnalyticsAccountConsent([row('GRANTED'), other])).toBe('granted');
    expect(parseAnalyticsAccountConsent([row('REVOKED'), other, marketing])).toBe('withdrawn');
    expect(parseAnalyticsAccountConsent([row('GRANTED', 1, 1), row('REVOKED', 1, 2)])).toBe('withdrawn');
    expect(parseAnalyticsAccountConsent([row('REVOKED', 1, 1), row('GRANTED', 1, 2)])).toBe('granted');
    // …wherever it stands in the list.
    expect(parseAnalyticsAccountConsent([row('REVOKED', 1, 2), row('GRANTED', 1, 1)])).toBe('withdrawn');
    expect(parseAnalyticsAccountConsent([row('GRANTED', 1, 2), row('REVOKED', 1, 1)])).toBe('granted');
    expect(parseAnalyticsAccountConsent([row('EXPIRED')])).toBe('withdrawn');
  });

  it('a consent given under an older notice is outdated', () => {
    expect(parseAnalyticsAccountConsent([row('GRANTED', ANALYTICS_CONSENT_NOTICE_VERSION - 1)])).toBe('outdated');
    expect(parseAnalyticsAccountConsent([{ ...row('GRANTED'), version: '1' }])).toBe('outdated');
    expect(parseAnalyticsAccountConsent([{ ...row('GRANTED'), version: null }])).toBe('outdated');
  });

  it('an expired consent, or one whose expiry cannot be read, is withdrawn', () => {
    const now = Date.parse('2026-11-10T10:00:00Z');
    expect(parseAnalyticsAccountConsent([{ ...row('GRANTED'), expires_at: '2026-11-10T09:59:59Z' }], now)).toBe('withdrawn');
    expect(parseAnalyticsAccountConsent([{ ...row('GRANTED'), expires_at: '2026-11-10T10:00:01Z' }], now)).toBe('granted');
    expect(parseAnalyticsAccountConsent([{ ...row('GRANTED'), expires_at: 'soon' }], now)).toBe('withdrawn');
    expect(parseAnalyticsAccountConsent([{ ...row('GRANTED'), expires_at: 5 }], now)).toBe('withdrawn');
  });

  it('anything that is not a list is unknown', () => {
    for (const raw of [null, undefined, {}, 'granted', 5]) expect(parseAnalyticsAccountConsent(raw)).toBe('unknown');
    expect(parseAnalyticsAccountConsent([null, 'x', 5])).toBe('none');
  });

  it('is asked of the server once per account and page, with the session token', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    window.localStorage.setItem('wmpc_tenant_id', ' tenant-1 ');
    server.consentRow = row('GRANTED');
    as(ACCOUNT);
    expect(await loadAnalyticsAccountConsentState()).toBe('granted');
    expect(await loadAnalyticsAccountConsentState()).toBe('granted');
    const calls = callsTo('/consent-center/consents', 'GET');
    expect(calls).toHaveLength(1);
    expect(calls[0].init?.headers).toMatchObject({ Authorization: 'Bearer jwt-token', 'X-Tenant-ID': 'tenant-1' });
    expect(calls[0].init?.credentials).toBe('omit');
  });

  it('is unknown — and nothing is asked — for a visitor, before the session is known, and without a token', async () => {
    server.consentRow = row('GRANTED');
    // A session token left behind in the browser does not make a visitor an account.
    window.localStorage.setItem('wmpc_access_token', 'stale-token');
    as('anon');
    expect(await loadAnalyticsAccountConsentState()).toBe('unknown');
    as(null);
    expect(await loadAnalyticsAccountConsentState()).toBe('unknown');
    window.localStorage.removeItem('wmpc_access_token');
    as(ACCOUNT);
    expect(await loadAnalyticsAccountConsentState()).toBe('unknown');
    expect(api.calls).toEqual([]);
  });

  it('a refused request is not an answer, whatever its body says', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    api.handlers.unshift((url, method) => (url.endsWith('/consent-center/consents') && method === 'GET' ? { ok: false, data: [row('GRANTED')] } : undefined));
    as(ACCOUNT);
    expect(await loadAnalyticsAccountConsentState()).toBe('unknown');
  });

  it('a failed check is not remembered: the next one asks again', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    as(ACCOUNT);
    server.consentFails = true;
    expect(await loadAnalyticsAccountConsentState()).toBe('unknown');
    await settle();
    server.consentFails = false;
    server.consentRow = row('GRANTED');
    expect(await loadAnalyticsAccountConsentState()).toBe('granted');
  });

  it('is asked again for another account, and after a consent change', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    as(ACCOUNT);
    expect(await loadAnalyticsAccountConsentState()).toBe('none');
    await recordAnalyticsConsentGrant();
    expect(await loadAnalyticsAccountConsentState()).toBe('granted');
    as('u:8');
    await loadAnalyticsAccountConsentState();
    expect(callsTo('/consent-center/consents', 'GET')).toHaveLength(3);
  });

  it('records an "Allow" with the notice version, as the user\'s own choice', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    as(ACCOUNT);
    await recordAnalyticsConsentGrant();
    const writes = callsTo('/consent-center/consents', 'POST');
    expect(writes.map((call) => call.body)).toEqual([{ consentType: 'google_analytics_measurement', status: 'GRANTED', version: ANALYTICS_CONSENT_NOTICE_VERSION, source: 'user' }]);
    expect(writes[0].init?.headers).toMatchObject({ Authorization: 'Bearer jwt-token' });
  });

  it('replaces a consent given under an older notice: withdraw, then grant', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('GRANTED', 0);
    as(ACCOUNT);
    await recordAnalyticsConsentGrant({ replaceOutdated: true });
    expect(callsTo('/consent-center/consents', 'POST').map((call) => (call.body as { status: string }).status)).toEqual(['REVOKED', 'GRANTED']);
    expect(server.consentRow).toMatchObject({ status: 'GRANTED', version: ANALYTICS_CONSENT_NOTICE_VERSION });
  });

  it('records a withdrawal', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('GRANTED');
    as(ACCOUNT);
    await recordAnalyticsConsentWithdrawal();
    expect(callsTo('/consent-center/consents', 'POST').map((call) => call.body)).toEqual([{ consentType: 'google_analytics_measurement', status: 'REVOKED', version: ANALYTICS_CONSENT_NOTICE_VERSION, source: 'user' }]);
  });

  it('writes nothing without a session token, and never rejects', async () => {
    as(ACCOUNT);
    await expect(recordAnalyticsConsentGrant()).resolves.toBeUndefined();
    await expect(recordAnalyticsConsentWithdrawal()).resolves.toBeUndefined();
    expect(api.calls).toEqual([]);
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(recordAnalyticsConsentGrant()).resolves.toBeUndefined();
  });

  it('sends consent writes in the order they were made, and a read waits for them', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('GRANTED');
    as(ACCOUNT);
    void recordAnalyticsConsentWithdrawal();
    void recordAnalyticsConsentGrant();
    const state = loadAnalyticsAccountConsentState();
    expect(await state).toBe('granted');
    expect(api.calls.map((call) => `${call.method} ${(call.body as { status?: string } | undefined)?.status ?? ''}`.trim())).toEqual(['POST REVOKED', 'POST GRANTED', 'GET']);
  });

  it('an "Allow" that takes two requests is not overtaken by the withdrawal made right after it', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('GRANTED', 0);
    as(ACCOUNT);
    void recordAnalyticsConsentGrant({ replaceOutdated: true });
    await recordAnalyticsConsentWithdrawal();
    expect(callsTo('/consent-center/consents', 'POST').map((call) => (call.body as { status: string }).status)).toEqual(['REVOKED', 'GRANTED', 'REVOKED']);
    // The person's last word stands.
    expect(server.consentRow).toMatchObject({ status: 'REVOKED' });
  });
});

describe('may this person be measured?', () => {
  it('a visitor: their choice on this device is all there is, and the server is not asked', async () => {
    as('anon');
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(false);
    grant();
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(true);
    setAnalyticsConsent('denied');
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(false);
    expect(api.calls).toEqual([]);
  });

  it('never when Google Analytics is off, or nobody is known yet', async () => {
    grant();
    expect(await resolveAnalyticsPermission({ ...CONFIG, enabled: false })).toBe(false);
    as(null);
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(false);
  });

  it('an account: its choice on this device and the account-wide choice', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('GRANTED');
    as(ACCOUNT);
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(false); // has not said yes on this device
    expect(api.calls).toEqual([]);
    grant();
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(true);
  });

  it('a withdrawal made on another device turns this device off', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('REVOKED');
    as(ACCOUNT);
    grant();
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(false);
    expect(getAnalyticsConsent()).toBe('denied');
  });

  it('when the account-wide choice cannot be checked, the answer is no — and the device choice is left alone', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentFails = true;
    as(ACCOUNT);
    grant();
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(false);
    expect(getAnalyticsConsent()).toBe('granted');
  });

  it('an account that said yes here but has no record on the server yet may be measured: its yes is stored with the next sync', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    as(ACCOUNT);
    grant();
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(true);
    server.consentRow = row('GRANTED', 0);
    await recordAnalyticsConsentWithdrawal(); // forces a fresh check
    server.consentRow = row('GRANTED', 0);
    expect(await resolveAnalyticsPermission(CONFIG)).toBe(true);
  });

  it('someone else taking over the browser while the server is asked gets a no', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('GRANTED');
    as(ACCOUNT);
    grant();
    const pending = resolveAnalyticsPermission(CONFIG);
    as('u:8');
    expect(await pending).toBe(false);
  });

  it('…even if they had said yes on this device themselves: the answer was about the first person', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('GRANTED');
    as('u:8');
    grant();
    as(ACCOUNT);
    grant();
    const pending = resolveAnalyticsPermission(CONFIG);
    as('u:8');
    expect(await pending).toBe(false);
  });

  it('…and the first person\'s withdrawal is not written down as theirs', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('REVOKED');
    as('u:8');
    grant();
    as(ACCOUNT);
    grant();
    const pending = resolveAnalyticsPermission(CONFIG);
    as('u:8');
    expect(await pending).toBe(false);
    expect(getAnalyticsConsent()).toBe('granted');
  });

  it('a no given while the server is being asked is a no', async () => {
    window.localStorage.setItem('wmpc_access_token', 'jwt-token');
    server.consentRow = row('GRANTED');
    as(ACCOUNT);
    grant();
    const pending = resolveAnalyticsPermission(CONFIG);
    setAnalyticsConsent('denied');
    expect(await pending).toBe(false);
  });

  it('anything going wrong while deciding is a no', async () => {
    grant();
    await expect(resolveAnalyticsPermission(null as unknown as typeof CONFIG)).resolves.toBe(false);
    await expect(resolveAnalyticsPermission(undefined as unknown as typeof CONFIG)).resolves.toBe(false);
  });
});

describe('the opt-in shown to the server', () => {
  it('is the account\'s own yes on this device, with its time and notice version', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    as(ACCOUNT);
    grant();
    expect(currentAnalyticsDeviceConsent()).toEqual({ userId: USER_ID, grantedAt: '2026-11-10T10:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION });
  });

  it('carries the notice version the choice was made under, not the one this build shows', () => {
    as(ACCOUNT);
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, JSON.stringify({
      v: 1,
      subjects: { [ACCOUNT]: { status: 'granted', at: '2026-11-01T08:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION + 2 } },
    }));
    expect(currentAnalyticsDeviceConsent()).toEqual({ userId: USER_ID, grantedAt: '2026-11-01T08:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION + 2 });
  });

  it('a yes given before signing in, or by another account, is never presented as this account\'s', () => {
    as('anon');
    grant();
    expect(currentAnalyticsDeviceConsent()).toBeNull();
    as('u:8');
    grant();
    as(ACCOUNT);
    expect(currentAnalyticsDeviceConsent()).toBeNull();
    setAnalyticsConsent('denied');
    expect(currentAnalyticsDeviceConsent()).toBeNull();
    as(null);
    expect(currentAnalyticsDeviceConsent()).toBeNull();
  });
});

describe('purchase and refund sync', () => {
  it('asks the server and hands on what it releases', async () => {
    server.claims = [{ status: 'ok', events: [PURCHASE, REFUND] }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(2);
    expect(sentNames()).toEqual(['page_view', 'purchase', 'refund']);
    expect(sentNamed('purchase')[0].params).toMatchObject({
      transaction_id: PURCHASE.transactionId, value: 3000, currency: 'NGN', shipping: 200, tax: 0,
      items: [{ item_id: '5', item_name: 'Red shoes', price: 1500, quantity: 2 }],
    });
    const claim = claimCalls()[0];
    expect(claim.method).toBe('POST');
    expect(claim.body).toEqual({ measurementId: MEASUREMENT_ID, deviceConsent: { userId: USER_ID, grantedAt: getAnalyticsConsentRecord()?.at, policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION } });
    expect(claim.init?.headers).toMatchObject({ Authorization: 'Bearer jwt-token' });
    expect(claim.init?.credentials).toBe('omit');
  });

  it('a malformed event in the answer is dropped; the others are sent', async () => {
    server.claims = [{ status: 'ok', events: [{ ...PURCHASE, currency: 'naira' }, null, 'purchase', { event: 'page_view' }, REFUND] }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(1);
    expect(sentNames()).toEqual(['page_view', 'refund']);
  });

  it('the same release arriving twice is sent once', async () => {
    server.claims = [{ status: 'ok', events: [PURCHASE] }, { status: 'ok', events: [PURCHASE] }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(1);
    expect(await syncGoogleAnalyticsEvents()).toBe(0);
    expect(sentNamed('purchase')).toHaveLength(1);
  });

  it('concurrent calls share one request', async () => {
    server.claims = [{ status: 'ok', events: [PURCHASE] }];
    readyToSync();
    const [first, second] = await Promise.all([syncGoogleAnalyticsEvents(), syncGoogleAnalyticsEvents()]);
    expect([first, second]).toEqual([1, 1]);
    expect(claimCalls()).toHaveLength(1);
  });

  describe('never asks unless it can send right now — a release is used up by asking', () => {
    const expectNoClaim = async () => {
      expect(await syncGoogleAnalyticsEvents()).toBe(0);
      expect(claimCalls()).toEqual([]);
    };

    it('no signed-in session', async () => {
      readyToSync();
      setGoogleAnalyticsSessionActive(false);
      await expectNoClaim();
    });

    it('Google Analytics off', async () => {
      server.config = { enabled: false };
      readyToSync();
      await expectNoClaim();
    });

    it('configuration could not be loaded', async () => {
      server.configFails = true;
      readyToSync();
      await expectNoClaim();
    });

    it('no consent on this device', async () => {
      readyToSync();
      setAnalyticsConsent('denied');
      await expectNoClaim();
    });

    it('a yes that is not this account\'s own', async () => {
      window.localStorage.setItem('wmpc_access_token', 'jwt-token');
      as('anon');
      grant();
      setGoogleAnalyticsSessionActive(true);
      setAnalyticsState({ config: CONFIG, permitted: true });
      enterPage('/orders', '');
      finishScriptLoad(true);
      await expectNoClaim();
    });

    it('no session token', async () => {
      readyToSync();
      window.localStorage.removeItem('wmpc_access_token');
      await expectNoClaim();
    });

    it('an excluded page', async () => {
      readyToSync();
      enterPage('/dashboard/admin/orders', '');
      await expectNoClaim();
      enterPage('/pharmacy/orders', '');
      await expectNoClaim();
    });

    it('the account-wide choice not confirmed', async () => {
      readyToSync();
      setAnalyticsState({ config: CONFIG, permitted: false });
      await expectNoClaim();
    });

    it('Google\'s script blocked', async () => {
      window.localStorage.setItem('wmpc_access_token', 'jwt-token');
      as(ACCOUNT);
      grant();
      setGoogleAnalyticsSessionActive(true);
      setAnalyticsState({ config: CONFIG, permitted: true });
      enterPage('/orders', '');
      finishScriptLoad(false);
      await expectNoClaim();
    });

    it('Google\'s script not loaded yet when the visitor leaves for an excluded page', async () => {
      window.localStorage.setItem('wmpc_access_token', 'jwt-token');
      as(ACCOUNT);
      grant();
      setGoogleAnalyticsSessionActive(true);
      setAnalyticsState({ config: CONFIG, permitted: true });
      enterPage('/orders', '');
      const pending = syncGoogleAnalyticsEvents();
      await settle();
      enterPage('/dashboard/admin', '');
      finishScriptLoad(true);
      expect(await pending).toBe(0);
      expect(claimCalls()).toEqual([]);
    });

    it('the site pointed at another property since this page loaded its tag', async () => {
      readyToSync();
      setAnalyticsState({ config: { ...CONFIG, measurementId: 'G-OTHER99999' }, permitted: true });
      await expectNoClaim();
    });
  });

  it('stores the account\'s yes when the server has no record of it, then asks once more', async () => {
    server.claims = [{ status: 'consent_required', consent: 'none' }, { status: 'ok', events: [PURCHASE] }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(1);
    expect(claimCalls()).toHaveLength(2);
    expect(callsTo('/consent-center/consents', 'POST').map((call) => (call.body as { status: string }).status)).toEqual(['GRANTED']);
    expect(server.consentRow).toMatchObject({ status: 'GRANTED' });
  });

  it('replaces a consent stored under an older notice, then asks once more', async () => {
    server.consentRow = row('GRANTED', 0);
    server.claims = [{ status: 'consent_required', consent: 'outdated' }, { status: 'ok', events: [PURCHASE] }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(1);
    expect(callsTo('/consent-center/consents', 'POST').map((call) => (call.body as { status: string }).status)).toEqual(['REVOKED', 'GRANTED']);
  });

  it('asks once more only: a second refusal ends it', async () => {
    server.claims = [{ status: 'consent_required', consent: 'none' }, { status: 'consent_required', consent: 'none' }, { status: 'ok', events: [PURCHASE] }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(0);
    expect(claimCalls()).toHaveLength(2);
    expect(sentNamed('purchase')).toEqual([]);
  });

  it('a withdrawal on the account wins: this device is turned off and nothing is stored', async () => {
    server.claims = [{ status: 'consent_required', consent: 'withdrawn' }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(0);
    expect(getAnalyticsConsent()).toBe('denied');
    expect(claimCalls()).toHaveLength(1);
    expect(callsTo('/consent-center/consents', 'POST')).toEqual([]);
  });

  it.each(['device_required', 'unknown'])('a refusal for "%s" stores nothing and changes nothing', async (consent) => {
    server.claims = [{ status: 'consent_required', consent }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(0);
    expect(getAnalyticsConsent()).toBe('granted');
    expect(claimCalls()).toHaveLength(1);
    expect(callsTo('/consent-center/consents', 'POST')).toEqual([]);
  });

  it.each(['disabled', 'measurement_id_mismatch'])('when the server answers "%s" nothing is sent and the configuration is fetched afresh next time', async (status) => {
    server.claims = [{ status, events: [PURCHASE] }];
    readyToSync();
    expect(await syncGoogleAnalyticsEvents()).toBe(0);
    expect(sentNamed('purchase')).toEqual([]);
    await loadGoogleAnalyticsConfig();
    expect(callsTo('/analytics/google-analytics/config')).toHaveLength(2);
  });

  it('nothing is sent when somebody else took over the browser while the server was asked', async () => {
    server.claims = [{ status: 'ok', events: [PURCHASE] }];
    readyToSync();
    // The other person appears while the claim request is in flight.
    api.handlers.unshift((url) => { if (url.endsWith('/events/claim')) as('u:8'); return undefined; });
    expect(await syncGoogleAnalyticsEvents()).toBe(0);
    expect(claimCalls()).toHaveLength(1);
    expect(sentNamed('purchase')).toEqual([]);
    // …and it does not turn up later either.
    as(ACCOUNT);
    setAnalyticsState({ config: CONFIG, permitted: true });
    enterPage('/cart', '');
    expect(sentNamed('purchase')).toEqual([]);
  });

  it('nothing is asked when somebody else took over the browser before the request went out', async () => {
    server.claims = [{ status: 'ok', events: [PURCHASE] }];
    readyToSync();
    const pending = syncGoogleAnalyticsEvents();
    as('u:8');
    expect(await pending).toBe(0);
    expect(claimCalls()).toEqual([]);
  });

  it('a failed or unreadable answer sends nothing and never rejects', async () => {
    readyToSync();
    api.handlers.unshift((url) => (url.endsWith('/events/claim') ? { ok: false } : undefined));
    await expect(syncGoogleAnalyticsEvents()).resolves.toBe(0);
    api.handlers.unshift((url) => (url.endsWith('/events/claim') ? { data: 'ok' } : undefined));
    await expect(syncGoogleAnalyticsEvents()).resolves.toBe(0);
    expect(sentNames()).toEqual(['page_view']);
  });

  it.each([
    ['a refused request whose body looks like a release', { ok: false, data: { status: 'ok', consent: 'granted', events: [PURCHASE] } }],
    ['an answer that does not say what it is', { data: { events: [PURCHASE] } }],
    ['an answer whose status is not text', { data: { status: 1, events: [PURCHASE] } }],
  ])('%s sends nothing', async (_label, answer) => {
    readyToSync();
    api.handlers.unshift((url) => (url.endsWith('/events/claim') ? answer : undefined));
    await expect(syncGoogleAnalyticsEvents()).resolves.toBe(0);
    expect(claimCalls()).toHaveLength(1);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('never rejects when the request itself fails', async () => {
    readyToSync();
    api.handlers.unshift((url) => { if (url.endsWith('/events/claim')) throw new TypeError('Failed to fetch'); return undefined; });
    await expect(syncGoogleAnalyticsEvents()).resolves.toBe(0);
    expect(claimCalls()).toHaveLength(1);
    // …and the next one is not held up by it.
    api.handlers.shift();
    server.claims = [{ status: 'ok', events: [PURCHASE] }];
    await expect(syncGoogleAnalyticsEvents()).resolves.toBe(1);
  });

  it('a purchase released just as the visitor entered an excluded area is sent from the next measurable page', async () => {
    server.claims = [{ status: 'ok', events: [PURCHASE] }];
    readyToSync();
    // The visitor moves on while the claim request is in flight: the server
    // has released the purchase and will not release it again.
    api.handlers.unshift((url) => { if (url.endsWith('/events/claim')) enterPage('/dashboard/admin', ''); return undefined; });
    expect(await syncGoogleAnalyticsEvents()).toBe(0);
    expect(claimCalls()).toHaveLength(1);
    expect(sentNamed('purchase')).toEqual([]);
    enterPage('/orders', '');
    expect(sentNamed('purchase')).toHaveLength(1);
  });
});

describe('scheduling', () => {
  it('waits a moment after a trigger, coalesces bursts, and keeps a minimum interval', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-10T10:00:00Z') });
    readyToSync();
    for (let index = 0; index < 5; index += 1) requestGoogleAnalyticsSync();
    await vi.advanceTimersByTimeAsync(1_499);
    expect(claimCalls()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2);
    expect(claimCalls()).toHaveLength(1);

    requestGoogleAnalyticsSync();
    await vi.advanceTimersByTimeAsync(14_000);
    expect(claimCalls()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_100);
    expect(claimCalls()).toHaveLength(2);
  });

  it('a request made while signed out does not hold up the first sync after signing in', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-10T10:00:00Z') });
    readyToSync();
    setGoogleAnalyticsSessionActive(false);
    requestGoogleAnalyticsSync();
    await vi.advanceTimersByTimeAsync(5_000);
    setGoogleAnalyticsSessionActive(true);
    requestGoogleAnalyticsSync();
    await vi.advanceTimersByTimeAsync(1_600);
    expect(claimCalls()).toHaveLength(1);
  });

  it('does nothing without a signed-in session, and never throws', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-10T10:00:00Z') });
    readyToSync();
    setGoogleAnalyticsSessionActive(false);
    expect(() => requestGoogleAnalyticsSync()).not.toThrow();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(claimCalls()).toEqual([]);
  });
});
