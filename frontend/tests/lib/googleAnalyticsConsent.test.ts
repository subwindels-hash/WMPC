import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANALYTICS_CONSENT_CHANGED_EVENT,
  ANALYTICS_CONSENT_STORAGE_KEY,
  analyticsConsentSubject,
  analyticsConsentSubjectForSession,
  getAnalyticsConsent,
  getAnalyticsConsentRecord,
  getAnalyticsConsentSubject,
  resetAnalyticsConsentForTests,
  setAnalyticsConsent,
  setAnalyticsConsentSubject,
} from '@/lib/analytics/consent';
import { ANALYTICS_CONSENT_NOTICE_VERSION } from '@/lib/analytics/noticeVersion';
import {
  MARKETING_CONSENT_CHANGED_EVENT,
  getMarketingConsent,
  resetMarketingConsentForTests,
  setMarketingConsent,
  setMarketingConsentSubject,
} from '@/lib/metaPixel/consent';
import { ACCOUNT, as, resetGoogleAnalytics } from './googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// Google Analytics — the analytics choice on this device: whose it is, what
// it covers, and that it is not the advertising-measurement choice.
// ---------------------------------------------------------------------------

const OTHER = analyticsConsentSubject(8);
const stored = (): { v: number; subjects: Record<string, { status: string; at: string; policyVersion: number }> } =>
  JSON.parse(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY) ?? '{"v":1,"subjects":{}}');

beforeEach(() => {
  resetGoogleAnalytics();
  resetMarketingConsentForTests();
});

afterEach(() => {
  vi.useRealTimers();
  resetGoogleAnalytics();
  resetMarketingConsentForTests();
});

describe('subjects', () => {
  it('is the account for a positive whole id and the anonymous visitor otherwise', () => {
    expect(analyticsConsentSubject(7)).toBe('u:7');
    for (const id of [null, undefined, 0, -1, 1.5, Number.NaN]) expect(analyticsConsentSubject(id)).toBe('anon');
  });

  it('is not known until the session is', () => {
    const session = (overrides: Partial<Parameters<typeof analyticsConsentSubjectForSession>[0]>) =>
      analyticsConsentSubjectForSession({ hasInitialized: true, isLoading: false, isAuthenticated: false, user: null, ...overrides });
    expect(session({ hasInitialized: false })).toBeNull();
    expect(session({ hasInitialized: false, isAuthenticated: true, user: { id: 7 } })).toBeNull();
    expect(session({ isLoading: true })).toBeNull();
    expect(session({})).toBe('anon');
    expect(session({ isAuthenticated: true, user: { id: 7 } })).toBe('u:7');
    expect(session({ isAuthenticated: true, user: { id: 7 }, isLoading: true })).toBe('u:7');
    // Signed in according to the flag, but no account yet: not known.
    expect(session({ isAuthenticated: true, user: null, isLoading: true })).toBeNull();
    // An account object left behind without a verified session is nobody's account.
    expect(session({ user: { id: 7 } })).toBe('anon');
    expect(session({ user: { id: 7 }, isLoading: true })).toBeNull();
  });

  it('nothing applies and nothing can be recorded while nobody is known', () => {
    expect(getAnalyticsConsentSubject()).toBeNull();
    setAnalyticsConsent('granted');
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(getAnalyticsConsentRecord()).toBeNull();
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('while nobody is known there is no answer at all — not even the device\'s "no"', () => {
    as('anon');
    setAnalyticsConsent('denied');
    as(null);
    // "Unknown", not "denied": what is in the browser is left alone until it is known whose it is.
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(getAnalyticsConsentRecord()).toBeNull();
  });
});

describe('the choice', () => {
  it('is unknown until somebody chooses: nothing is assumed', () => {
    as('anon');
    expect(getAnalyticsConsent()).toBe('unknown');
    as(ACCOUNT);
    expect(getAnalyticsConsent()).toBe('unknown');
  });

  it('records what was chosen, when, and under which notice', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    as(ACCOUNT);
    setAnalyticsConsent('granted');
    expect(getAnalyticsConsent()).toBe('granted');
    expect(getAnalyticsConsentRecord()).toEqual({ status: 'granted', at: '2026-11-10T10:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION });
    expect(stored()).toEqual({ v: 1, subjects: { 'u:7': { status: 'granted', at: '2026-11-10T10:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION } } });
  });

  it('a yes is personal: it does not carry over to another account, to the visitor, or from the visitor to an account', () => {
    as(ACCOUNT);
    setAnalyticsConsent('granted');
    as(OTHER);
    expect(getAnalyticsConsent()).toBe('unknown');
    as('anon');
    expect(getAnalyticsConsent()).toBe('unknown');
    setAnalyticsConsent('granted');
    as(OTHER);
    expect(getAnalyticsConsent()).toBe('unknown');
    expect(getAnalyticsConsentRecord()).toBeNull();
    as(ACCOUNT);
    expect(getAnalyticsConsent()).toBe('granted');
  });

  it('a no sticks to the device: it becomes the default for whoever has not answered for themselves', () => {
    as(ACCOUNT);
    setAnalyticsConsent('denied');
    as('anon');
    expect(getAnalyticsConsent()).toBe('denied');
    as(OTHER);
    expect(getAnalyticsConsent()).toBe('denied');
    // …but it is not that account's own answer, and its own yes still counts for it alone.
    expect(getAnalyticsConsentRecord()).toBeNull();
    setAnalyticsConsent('granted');
    expect(getAnalyticsConsent()).toBe('granted');
    as(ACCOUNT);
    expect(getAnalyticsConsent()).toBe('denied');
  });

  it('can be changed either way', () => {
    as('anon');
    setAnalyticsConsent('granted');
    setAnalyticsConsent('denied');
    expect(getAnalyticsConsent()).toBe('denied');
    setAnalyticsConsent('granted');
    expect(getAnalyticsConsent()).toBe('granted');
  });

  it('announces every change, and a change of who is using the browser', () => {
    const listener = vi.fn();
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, listener);
    as('anon');
    as('anon');
    setAnalyticsConsent('granted');
    as(ACCOUNT);
    as(null);
    window.removeEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, listener);
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it('survives a page load', () => {
    as(ACCOUNT);
    setAnalyticsConsent('granted');
    resetAnalyticsConsentForTests();
    as(ACCOUNT);
    expect(getAnalyticsConsent()).toBe('granted');
  });

  it('still applies on this page when storage cannot be written or read', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('QuotaExceededError'); });
    as('anon');
    setAnalyticsConsent('denied');
    expect(getAnalyticsConsent()).toBe('denied');
    setItem.mockRestore();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('SecurityError'); });
    expect(getAnalyticsConsent()).toBe('denied');
  });

  it('a withdrawal made in another tab wins over what this page remembers', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    as('anon');
    setAnalyticsConsent('granted');
    const later = { status: 'denied', at: '2026-11-10T10:05:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION };
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, subjects: { anon: later } }));
    expect(getAnalyticsConsent()).toBe('denied');
  });

  it('on a tie, no wins', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    as('anon');
    setAnalyticsConsent('denied');
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, subjects: { anon: { status: 'granted', at: '2026-11-10T10:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION } } }));
    expect(getAnalyticsConsent()).toBe('denied');
  });

  it.each([
    ['not JSON', '{not json'],
    ['a bare value', '"granted"'],
    ['a list', '[]'],
    ['subjects as a list', '{"v":1,"subjects":[]}'],
    ['an unknown status', '{"v":1,"subjects":{"anon":{"status":"yes","at":"2026-11-10T10:00:00.000Z","policyVersion":1}}}'],
    ['no time', '{"v":1,"subjects":{"anon":{"status":"granted","policyVersion":1}}}'],
    ['an unreadable time', '{"v":1,"subjects":{"anon":{"status":"granted","at":"soon","policyVersion":1}}}'],
    ['no notice version', '{"v":1,"subjects":{"anon":{"status":"granted","at":"2026-11-10T10:00:00.000Z"}}}'],
    ['a notice version of zero', '{"v":1,"subjects":{"anon":{"status":"granted","at":"2026-11-10T10:00:00.000Z","policyVersion":0}}}'],
    ['a made-up subject', '{"v":1,"subjects":{"everyone":{"status":"granted","at":"2026-11-10T10:00:00.000Z","policyVersion":1}}}'],
    ['a time that is a number', '{"v":1,"subjects":{"anon":{"status":"granted","at":5,"policyVersion":1}}}'],
    ['a notice version that is text', '{"v":1,"subjects":{"anon":{"status":"granted","at":"2026-11-10T10:00:00.000Z","policyVersion":"1"}}}'],
    ['a fractional notice version', '{"v":1,"subjects":{"anon":{"status":"granted","at":"2026-11-10T10:00:00.000Z","policyVersion":1.5}}}'],
    ['the old flat format', '"granted"'],
  ])('stored data that is %s is never trusted', (_label, raw) => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, raw);
    as('anon');
    expect(getAnalyticsConsent()).toBe('unknown');
  });

  it('one unreadable record does not hide the others', () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, JSON.stringify({
      v: 1,
      subjects: {
        anon: { status: 'granted', at: 'soon', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION },
        [ACCOUNT]: { status: 'granted', at: '2026-11-10T10:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION },
      },
    }));
    as(ACCOUNT);
    expect(getAnalyticsConsent()).toBe('granted');
    as('anon');
    expect(getAnalyticsConsent()).toBe('unknown');
  });

  it('a choice made under a newer notice than this build shows still counts', () => {
    const newer = { status: 'granted', at: '2026-11-10T10:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION + 1 };
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, JSON.stringify({ v: 1, subjects: { anon: newer } }));
    as('anon');
    expect(getAnalyticsConsent()).toBe('granted');
    expect(getAnalyticsConsentRecord()).toEqual(newer);
  });

  it('entries that are not a person are not carried along when the next choice is saved', () => {
    const valid = { status: 'granted', at: '2026-11-10T09:00:00.000Z', policyVersion: ANALYTICS_CONSENT_NOTICE_VERSION };
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, JSON.stringify({
      v: 1,
      subjects: { everyone: valid, 'u:007': valid, 'u:0': valid, 'u:-3': valid, 'u:1.5': valid, admin: valid, 'u:8': valid },
    }));
    as('anon');
    setAnalyticsConsent('denied');
    expect(Object.keys(stored().subjects).sort()).toEqual(['anon', 'u:8']);
  });

  it('remembers a bounded number of people, never dropping the device default or the person choosing', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    as('anon');
    setAnalyticsConsent('denied');
    for (let id = 1; id <= 40; id += 1) {
      vi.setSystemTime(new Date(Date.parse('2026-11-10T10:00:00Z') + id * 1000));
      as(analyticsConsentSubject(id));
      setAnalyticsConsent('granted');
    }
    const subjects = Object.keys(stored().subjects);
    expect(subjects).toHaveLength(25);
    expect(subjects).toContain('anon');
    expect(subjects).toContain('u:40');
    expect(subjects).not.toContain('u:1');
  });
});

describe('it is not the advertising-measurement choice', () => {
  it('uses its own storage key and its own event', () => {
    expect(ANALYTICS_CONSENT_STORAGE_KEY).toBe('wmpc:analytics-measurement-consent:v1');
    expect(ANALYTICS_CONSENT_CHANGED_EVENT).toBe('wmpc:analytics-measurement-consent-changed');
    expect(ANALYTICS_CONSENT_CHANGED_EVENT).not.toBe(MARKETING_CONSENT_CHANGED_EVENT);
  });

  it('allowing analytics does not allow advertising measurement, and the reverse', () => {
    as('anon');
    setMarketingConsentSubject('anon');
    setAnalyticsConsent('granted');
    expect(getMarketingConsent()).toBe('unknown');
    setMarketingConsent('denied');
    expect(getAnalyticsConsent()).toBe('granted');
    setAnalyticsConsent('denied');
    setMarketingConsent('granted');
    expect(getAnalyticsConsent()).toBe('denied');
    expect(getMarketingConsent()).toBe('granted');
  });

  it('a change to one does not announce a change to the other', () => {
    const analytics = vi.fn();
    const marketing = vi.fn();
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, analytics);
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, marketing);
    as('anon');
    setAnalyticsConsent('granted');
    expect(marketing).not.toHaveBeenCalled();
    analytics.mockClear();
    setMarketingConsentSubject('anon');
    setMarketingConsent('granted');
    expect(analytics).not.toHaveBeenCalled();
    window.removeEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, analytics);
    window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, marketing);
  });
});
