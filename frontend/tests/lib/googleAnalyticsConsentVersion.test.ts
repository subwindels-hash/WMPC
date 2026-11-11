import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Google Analytics — what happens when the consent notice changes.
//
// The notice version is a constant, so this suite runs the real modules with
// it raised to 2, as a release that reworded the notice would. Everything a
// visitor agreed to under version 1 must stop counting: they are asked again,
// nothing loads, nothing is claimed, and the new answer is stamped with 2.
// ---------------------------------------------------------------------------

vi.mock('@/lib/analytics/noticeVersion', () => ({ ANALYTICS_CONSENT_NOTICE_VERSION: 2 }));

const { ANALYTICS_CONSENT_NOTICE_VERSION } = await import('@/lib/analytics/noticeVersion');
const consent = await import('@/lib/analytics/consent');
const config = await import('@/lib/analytics/config');
const sync = await import('@/lib/analytics/sync');
const tracker = await import('@/lib/analytics/tracker');
const harness = await import('./googleAnalyticsHarness');

const KEY = consent.ANALYTICS_CONSENT_STORAGE_KEY;
const { MEASUREMENT_ID, USER_ID, ACCOUNT, CONFIG } = harness;

function seed(subject: string, status: 'granted' | 'denied', policyVersion: number) {
  const stored = JSON.parse(window.localStorage.getItem(KEY) ?? '{"v":1,"subjects":{}}');
  stored.subjects[subject] = { status, at: '2026-11-01T00:00:00.000Z', policyVersion };
  window.localStorage.setItem(KEY, JSON.stringify(stored));
}

beforeEach(() => {
  harness.resetGoogleAnalytics();
});

afterEach(() => {
  vi.unstubAllGlobals();
  harness.resetGoogleAnalytics();
});

describe('a new consent notice', () => {
  it('runs with the raised version', () => {
    expect(ANALYTICS_CONSENT_NOTICE_VERSION).toBe(2);
  });

  it('a yes given under the old notice no longer counts: the question is asked again', () => {
    seed('anon', 'granted', 1);
    seed('u:7', 'granted', 1);
    consent.setAnalyticsConsentSubject('anon');
    expect(consent.getAnalyticsConsent()).toBe('unknown');
    consent.setAnalyticsConsentSubject(ACCOUNT);
    expect(consent.getAnalyticsConsent()).toBe('unknown');
    expect(consent.getAnalyticsConsentRecord()).toBeNull();
  });

  it('a no given under the old notice no longer counts either — not as an answer and not as the device default', () => {
    seed('anon', 'denied', 1);
    consent.setAnalyticsConsentSubject('anon');
    expect(consent.getAnalyticsConsent()).toBe('unknown');
    consent.setAnalyticsConsentSubject(ACCOUNT);
    expect(consent.getAnalyticsConsent()).toBe('unknown');
  });

  it('nothing loads and nothing is sent under an old yes', async () => {
    harness.stubApi();
    seed('anon', 'granted', 1);
    consent.setAnalyticsConsentSubject('anon');
    tracker.setAnalyticsState({ config: CONFIG, permitted: true });
    tracker.enterPage('/', '');
    await harness.settle();
    expect(harness.googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(await sync.resolveAnalyticsPermission(CONFIG)).toBe(false);
  });

  it('a new answer is stamped with the new version and counts', () => {
    seed('anon', 'granted', 1);
    consent.setAnalyticsConsentSubject('anon');
    consent.setAnalyticsConsent('granted');
    expect(consent.getAnalyticsConsentRecord()?.policyVersion).toBe(2);
    expect(consent.getAnalyticsConsent()).toBe('granted');
    tracker.setAnalyticsState({ config: CONFIG, permitted: true });
    tracker.enterPage('/', '');
    expect(harness.sentNames()).toEqual(['page_view']);
  });

  it('the server is shown the new version, and an old yes is never shown to it', () => {
    seed('u:7', 'granted', 1);
    consent.setAnalyticsConsentSubject(ACCOUNT);
    expect(sync.currentAnalyticsDeviceConsent()).toBeNull();
    consent.setAnalyticsConsent('granted');
    expect(sync.currentAnalyticsDeviceConsent()).toMatchObject({ userId: USER_ID, policyVersion: 2 });
  });

  it('an account consent stored under the old notice reads as outdated', () => {
    const row = (version: number) => ({ id: 1, consent_type: 'google_analytics_measurement', status: 'GRANTED', version, expires_at: null });
    expect(sync.parseAnalyticsAccountConsent([row(1)])).toBe('outdated');
    expect(sync.parseAnalyticsAccountConsent([row(2)])).toBe('granted');
    expect(sync.parseAnalyticsAccountConsent([row(3)])).toBe('granted');
  });

  it('the consent it writes to the account carries the new version', async () => {
    const api = harness.stubApi();
    api.handlers.push((url) => (url.endsWith('/consent-center/consents') ? { data: { id: 1 } } : undefined));
    window.localStorage.setItem('wmpc_access_token', 'jwt');
    consent.setAnalyticsConsentSubject(ACCOUNT);
    await sync.recordAnalyticsConsentGrant();
    expect(api.calls.map((call) => call.body)).toEqual([{ consentType: 'google_analytics_measurement', status: 'GRANTED', version: 2, source: 'user' }]);
  });

  it('accepts a server that requires the notice this build shows, or an older one', () => {
    const answer = (consentVersion: number) => config.normalizeGoogleAnalyticsConfig({ enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: null, consentVersion });
    expect(answer(1).enabled).toBe(true);
    expect(answer(2).enabled).toBe(true);
    // A server that requires a newer notice than this build can show: stay off.
    expect(answer(3).enabled).toBe(false);
    // Not a version at all — also when it lies below the one this build shows.
    expect(answer(1.5).enabled).toBe(false);
    expect(answer(0).enabled).toBe(false);
  });
});
