import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { MARKETING_CONSENT_NOTICE_VERSION } from '@/lib/metaPixel/noticeVersion';
import {
  META_PIXEL_EVENTS,
  META_PIXEL_EVENT_COPY,
  META_PIXEL_STANDARD_EVENTS,
  isMetaPixelEventKey,
  isValidMetaPixelId,
  normalizeMetaPixelConfig,
  parseMetaPixelConversion,
  type MetaPixelConfig,
  type MetaPixelConversion,
} from '@/lib/metaPixel/events';
import {
  MARKETING_CONSENT_CHANGED_EVENT,
  getMarketingConsent,
  getMarketingConsentRecord,
  getMarketingConsentSubject,
  marketingConsentSubject,
  marketingConsentSubjectForSession,
  resetMarketingConsentForTests,
  setMarketingConsent,
  setMarketingConsentSubject,
  type MarketingConsentSubject,
} from '@/lib/metaPixel/consent';
import {
  META_PIXEL_SCRIPT_ID,
  META_PIXEL_SCRIPT_SRC,
  applyMetaPixelConsent,
  dispatchMetaPixelEvent,
  ensureMetaPixelLoaded,
  initialisedMetaPixelId,
  resetMetaPixelForTests,
} from '@/lib/metaPixel/pixel';
import {
  META_PIXEL_CONSENT_TYPE,
  currentDeviceConsent,
  loadAccountConsentState,
  loadMetaPixelConfig,
  loadMetaPixelForCurrentSubject,
  parseAccountConsent,
  observeApiResponse,
  recordMarketingConsentGrant,
  recordMarketingConsentWithdrawal,
  requestMetaPixelSync,
  resetMetaPixelSyncForTests,
  setMetaPixelSessionActive,
  syncMetaPixelConversions,
} from '@/lib/metaPixel/sync';

// ---------------------------------------------------------------------------
// Meta Pixel — browser side: allowlist, consent gate, loader, dispatcher and
// the server-driven sync. `fbevents.js` is never fetched here: jsdom does not
// load external scripts, so the `fbq` stub's queue records exactly what would
// have been sent.
// ---------------------------------------------------------------------------

const PIXEL_ID = '123456789012345';
const ALL_ON = { sign_up: true, lead: true, purchase: true, booking: true };
const CONFIG: MetaPixelConfig = { enabled: true, pixelId: PIXEL_ID, events: ALL_ON };
/** What the server's public configuration endpoint answers while enabled. */
const SERVER_CONFIG = { ...CONFIG, consentVersion: MARKETING_CONSENT_NOTICE_VERSION };
const CONSENT_STORAGE_KEY = 'wmpc:marketing-measurement-consent:v2';
const USER_ID = 7;
const ACCOUNT = marketingConsentSubject(USER_ID);
const OTHER_ACCOUNT = marketingConsentSubject(8);

const storedConsent = (): { v: number; subjects: Record<string, { status: string; at: string; policyVersion: number }> } =>
  JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{"v":2,"subjects":{}}');
const as = (subject: MarketingConsentSubject | null) => setMarketingConsentSubject(subject);

const queue = (): unknown[][] => ((window.fbq?.queue ?? []) as unknown[][]);
const tracked = () => queue().filter((call) => call[0] === 'track' || call[0] === 'trackSingle' || call[0] === 'trackCustom' || call[0] === 'trackSingleCustom');
const scripts = () => Array.from(document.querySelectorAll(`script[src="${META_PIXEL_SCRIPT_SRC}"]`));

/** The current person says yes. With nobody signed in, that is the anonymous visitor. */
function grant(): void {
  if (getMarketingConsentSubject() === null) as('anon');
  setMarketingConsent('granted');
}

/**
 * The current person grants consent; initialise the Pixel and simulate
 * `fbevents.js` finishing its download.
 */
async function loadPixel(pixelId = PIXEL_ID): Promise<boolean> {
  grant();
  const ready = ensureMetaPixelLoaded(pixelId);
  const script = document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement | null;
  script?.onload?.(new Event('load'));
  return ready;
}

function jsonResponse(data: unknown, ok = true) {
  return { ok, json: async () => ({ success: ok, data }) } as Response;
}

interface AccountConsentRow {
  id: number;
  consent_type: string;
  status: string;
  version: number;
  expires_at: string | null;
}

interface FetchPlan {
  config?: unknown;
  claims?: unknown[];
  failConfig?: boolean;
  failClaim?: boolean;
  /** What the Consent Center holds for the account when the test starts. Default: no record. */
  account?: 'none' | 'granted' | 'revoked' | Partial<AccountConsentRow>;
  /** The account's consent cannot be read (network failure). */
  failConsentRead?: boolean;
  /** Hold every consent write until the test lets it through. */
  holdConsentWrites?: boolean;
}

const accountRow = (overrides: Partial<AccountConsentRow> = {}): AccountConsentRow => ({
  id: 1, consent_type: 'advertising_measurement', status: 'GRANTED', version: MARKETING_CONSENT_NOTICE_VERSION, expires_at: null, ...overrides,
});

/**
 * The server, as far as this module can see it. The Consent Center part is a
 * small working model: it keeps one record for the account, lists it on GET,
 * updates it on POST, and — like the real one — refuses to grant a consent
 * that is already granted.
 */
function stubFetch(plan: FetchPlan) {
  const claims = [...(plan.claims ?? [])];
  const calls: Array<{ url: string; method: string; body: any; headers: Record<string, string> }> = [];
  let account: AccountConsentRow | null =
    plan.account === undefined || plan.account === 'none' ? null
      : plan.account === 'granted' ? accountRow()
        : plan.account === 'revoked' ? accountRow({ status: 'REVOKED' })
          : accountRow(plan.account);
  const heldWrites: Array<() => void> = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method: init?.method ?? 'GET', body, headers: (init?.headers ?? {}) as Record<string, string> });
    if (url.endsWith('/analytics/meta-pixel/config')) {
      if (plan.failConfig) throw new Error('network down');
      return jsonResponse(plan.config ?? { enabled: false });
    }
    if (url.endsWith('/analytics/meta-pixel/conversions/claim')) {
      if (plan.failClaim) throw new Error('network down');
      return jsonResponse(claims.length ? claims.shift() : { status: 'ok', consent: 'granted', events: [] });
    }
    if (url.endsWith('/consent-center/consents')) {
      if ((init?.method ?? 'GET') === 'GET') {
        if (plan.failConsentRead) throw new Error('network down');
        return jsonResponse(account ? [account] : []);
      }
      if (plan.holdConsentWrites) await new Promise<void>((resolve) => { heldWrites.push(resolve); });
      if (body.status === 'GRANTED' && account?.status === 'GRANTED') return jsonResponse(null, false);
      account = accountRow({ consent_type: body.consentType, status: body.status, version: body.version });
      return jsonResponse({ id: 1 });
    }
    return jsonResponse(null, false);
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    calls,
    fetchMock,
    /** The account's record in the Consent Center right now. */
    account: () => account,
    /** Let the consent writes that are being held reach the server. */
    releaseConsentWrites: () => { plan.holdConsentWrites = false; heldWrites.splice(0).forEach((release) => release()); },
  };
}

type RecordedCall = { url: string; method: string };
/** Requests that change the account's consent. */
const consentWrites = <T extends RecordedCall>(calls: T[]): T[] =>
  calls.filter((call) => call.url.endsWith('/consent-center/consents') && call.method === 'POST');
/** Requests that only ask what the account's consent is. */
const consentReads = <T extends RecordedCall>(calls: T[]): T[] =>
  calls.filter((call) => call.url.endsWith('/consent-center/consents') && call.method === 'GET');

/** A server-verified session for one account: token, active session, and whose consent applies. */
const signIn = (userId = USER_ID) => {
  window.localStorage.setItem('wmpc_access_token', 'token-abc');
  setMetaPixelSessionActive(true);
  as(marketingConsentSubject(userId));
};

beforeEach(() => {
  resetMetaPixelForTests();
  resetMetaPixelSyncForTests();
  resetMarketingConsentForTests();
  document.getElementById(META_PIXEL_SCRIPT_ID)?.remove();
  delete window.fbq;
  delete window._fbq;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('four-event allowlist', () => {
  it('contains exactly Sign Up, Lead, Purchase and Booking', () => {
    expect([...META_PIXEL_EVENTS]).toEqual(['sign_up', 'lead', 'purchase', 'booking']);
    expect(META_PIXEL_STANDARD_EVENTS).toEqual({ sign_up: 'CompleteRegistration', lead: 'Lead', purchase: 'Purchase', booking: 'Schedule' });
    expect(Object.keys(META_PIXEL_EVENT_COPY)).toEqual(['sign_up', 'lead', 'purchase', 'booking']);
  });

  it.each(['page_view', 'login', 'contact', 'product_view', 'service_view', 'add_to_cart', 'begin_checkout', 'subscription', 'app_download', 'PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Subscribe', 'Contact', '', null, 7])(
    'does not recognise %j',
    (name) => {
      expect(isMetaPixelEventKey(name)).toBe(false);
    },
  );

  it.each(['page_view', 'login', 'contact', 'product_view', 'service_view', 'add_to_cart', 'begin_checkout', 'subscription', 'app_download'])(
    'refuses to dispatch the excluded event %s even with consent and a loaded Pixel',
    async (name) => {
      await loadPixel();
      const sent = dispatchMetaPixelEvent({ event: name, eventId: `evt-${name}` } as unknown as MetaPixelConversion, {
        ...CONFIG,
        events: { ...ALL_ON, [name]: true } as MetaPixelConfig extends { events: infer E } ? E : never,
      });
      expect(sent).toBe(false);
      expect(tracked()).toEqual([]);
    },
  );

  it('rejects a server payload for an event outside the allowlist', () => {
    expect(parseMetaPixelConversion({ event: 'add_to_cart', eventId: 'x' })).toBeNull();
    expect(parseMetaPixelConversion({ event: 'PageView', eventId: 'x' })).toBeNull();
    expect(parseMetaPixelConversion({ event: 'lead', eventId: '' })).toBeNull();
    expect(parseMetaPixelConversion({ event: 'purchase', eventId: 'x' })).toBeNull();
    expect(parseMetaPixelConversion({ event: 'lead', eventId: 'x' })).toEqual({ event: 'lead', eventId: 'x' });
  });

  it('is the only place in the web app that sends an event to Meta', () => {
    const root = path.resolve(__dirname, '../../src');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) {
          const source = fs.readFileSync(full, 'utf8');
          if (/fbq\s*\(\s*['"]track/.test(source) || source.includes('fbevents.js')) offenders.push(path.relative(root, full).split(path.sep).join('/'));
        }
      }
    };
    walk(root);
    expect(offenders).toEqual(['lib/metaPixel/pixel.ts']);
  });
});

describe('disabled by default', () => {
  it.each([
    ['nothing', undefined],
    ['null', null],
    ['an explicit off', { enabled: false, pixelId: PIXEL_ID, events: ALL_ON, consentVersion: 1 }],
    ['a missing Pixel ID', { enabled: true, events: ALL_ON, consentVersion: 1 }],
    ['an invalid Pixel ID', { enabled: true, pixelId: 'abc', events: ALL_ON, consentVersion: 1 }],
    ['a script-like Pixel ID', { enabled: true, pixelId: "1');alert(1)//", events: ALL_ON, consentVersion: 1 }],
    ['a truthy non-boolean switch', { enabled: 'true', pixelId: PIXEL_ID, events: ALL_ON, consentVersion: 1 }],
    ['no event switched on', { enabled: true, pixelId: PIXEL_ID, events: {}, consentVersion: 1 }],
    ['no consent notice version', { enabled: true, pixelId: PIXEL_ID, events: ALL_ON }],
    ['a malformed consent notice version', { enabled: true, pixelId: PIXEL_ID, events: ALL_ON, consentVersion: '1' }],
    ['a fractional consent notice version', { enabled: true, pixelId: PIXEL_ID, events: ALL_ON, consentVersion: 1.5 }],
    ['a consent notice version of zero', { enabled: true, pixelId: PIXEL_ID, events: ALL_ON, consentVersion: 0 }],
    // The server requires a newer notice than this build can show: asking
    // under outdated wording would not be a valid consent.
    ['a consent notice newer than this build carries', { enabled: true, pixelId: PIXEL_ID, events: ALL_ON, consentVersion: MARKETING_CONSENT_NOTICE_VERSION + 1 }],
  ])('treats %s as disabled', (_label, raw) => {
    expect(normalizeMetaPixelConfig(raw)).toEqual({ enabled: false });
  });

  it('accepts a well-formed enabled answer for the consent notice this build shows', () => {
    expect(normalizeMetaPixelConfig(SERVER_CONFIG)).toEqual(CONFIG);
  });

  it('keeps only the four known event switches from a server answer', () => {
    expect(normalizeMetaPixelConfig({ enabled: true, pixelId: PIXEL_ID, events: { purchase: true, page_view: true, lead: 'yes' }, consentVersion: 1 }))
      .toEqual({ enabled: true, pixelId: PIXEL_ID, events: { sign_up: false, lead: false, purchase: true, booking: false } });
  });

  it('validates the Pixel ID format', () => {
    expect(isValidMetaPixelId(PIXEL_ID)).toBe(true);
    for (const bad of ['', '12345', 'abc', '1234 5678 9012 345', '123456789012345678901', 123456789012345, null]) {
      expect(isValidMetaPixelId(bad)).toBe(false);
    }
  });

  it('is disabled when the configuration request fails', async () => {
    stubFetch({ failConfig: true });
    expect(await loadMetaPixelConfig()).toEqual({ enabled: false });
  });

  it('loads nothing and sends nothing while disabled, even with consent and a session', async () => {
    const { calls } = stubFetch({ config: { enabled: false } });
    signIn();
    setMarketingConsent('granted');
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(calls.map((call) => call.url)).toEqual(['/api/v1/analytics/meta-pixel/config']);
  });
});

describe('consent', () => {
  it('starts as unknown and remembers an explicit choice', () => {
    as('anon');
    expect(getMarketingConsent()).toBe('unknown');
    const heard = vi.fn();
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, heard);
    setMarketingConsent('granted');
    expect(getMarketingConsent()).toBe('granted');
    setMarketingConsent('denied');
    expect(getMarketingConsent()).toBe('denied');
    expect(heard).toHaveBeenCalledTimes(2);
    window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, heard);
  });

  it('records when each choice was made and which consent notice was shown', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T08:15:30.000Z'));
    as('anon');
    setMarketingConsent('granted');
    expect(storedConsent()).toEqual({
      v: 2,
      subjects: { anon: { status: 'granted', at: '2026-11-10T08:15:30.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION } },
    });
    expect(getMarketingConsentRecord()).toEqual({ status: 'granted', at: '2026-11-10T08:15:30.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION });

    vi.setSystemTime(new Date('2026-11-11T09:00:00.000Z'));
    setMarketingConsent('denied');
    expect(getMarketingConsentRecord()).toEqual({ status: 'denied', at: '2026-11-11T09:00:00.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION });
  });

  it('applies no consent, and records none, until it is known who is using the browser', () => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({
      v: 2,
      subjects: { anon: { status: 'granted', at: '2026-11-01T00:00:00.000Z', policyVersion: 1 } },
    }));
    expect(getMarketingConsentSubject()).toBeNull();
    expect(getMarketingConsent()).toBe('unknown');
    expect(getMarketingConsentRecord()).toBeNull();
    setMarketingConsent('granted');
    expect(storedConsent().subjects).toEqual({ anon: { status: 'granted', at: '2026-11-01T00:00:00.000Z', policyVersion: 1 } });
  });

  it('works out who is using the browser from the session, and nobody while that is unsettled', () => {
    const session = { hasInitialized: true, isLoading: false, isAuthenticated: false, user: null as { id: number } | null };
    expect(marketingConsentSubjectForSession({ ...session, hasInitialized: false })).toBeNull();
    // A stored token is being checked, or a sign-in is in flight.
    expect(marketingConsentSubjectForSession({ ...session, isLoading: true })).toBeNull();
    expect(marketingConsentSubjectForSession(session)).toBe('anon');
    expect(marketingConsentSubjectForSession({ ...session, isAuthenticated: true, user: { id: 7 } })).toBe('u:7');
    // A profile refresh for an established account keeps that account.
    expect(marketingConsentSubjectForSession({ ...session, isLoading: true, isAuthenticated: true, user: { id: 7 } })).toBe('u:7');
    // "Authenticated" without an account is not an account.
    expect(marketingConsentSubjectForSession({ ...session, isAuthenticated: true })).toBe('anon');
    for (const bad of [0, -1, 1.5, Number.NaN, null, undefined]) expect(marketingConsentSubject(bad as number)).toBe('anon');
  });

  it('announces a change of person so that every listener re-reads the choice', () => {
    const heard = vi.fn();
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, heard);
    as('anon');
    as('anon');
    as(ACCOUNT);
    expect(heard).toHaveBeenCalledTimes(2);
    window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, heard);
  });

  describe('a yes is personal', () => {
    it('given before signing in, it does not become the account\'s consent', () => {
      as('anon');
      setMarketingConsent('granted');
      as(ACCOUNT);
      expect(getMarketingConsent()).toBe('unknown');
      expect(getMarketingConsentRecord()).toBeNull();
    });

    it('given by one account, it does not apply to another account on the same browser', () => {
      as(ACCOUNT);
      setMarketingConsent('granted');
      as(OTHER_ACCOUNT);
      expect(getMarketingConsent()).toBe('unknown');
      expect(getMarketingConsentRecord()).toBeNull();
      // …and the first account still has its own.
      as(ACCOUNT);
      expect(getMarketingConsent()).toBe('granted');
    });

    it('given by an account, it does not apply once that account signs out', () => {
      as(ACCOUNT);
      setMarketingConsent('granted');
      as('anon');
      expect(getMarketingConsent()).toBe('unknown');
    });

    it('is remembered separately for each person who gave one', () => {
      as('anon');
      setMarketingConsent('granted');
      as(ACCOUNT);
      setMarketingConsent('granted');
      as(OTHER_ACCOUNT);
      expect(getMarketingConsent()).toBe('unknown');
      expect(Object.keys(storedConsent().subjects).sort()).toEqual(['anon', ACCOUNT].sort());
      as('anon');
      expect(getMarketingConsent()).toBe('granted');
    });
  });

  describe('a no sticks to the device', () => {
    it('given before signing in, the account is not asked again', () => {
      as('anon');
      setMarketingConsent('denied');
      as(ACCOUNT);
      expect(getMarketingConsent()).toBe('denied');
      // Inherited, not the account's own record: nothing to present to the server.
      expect(getMarketingConsentRecord()).toBeNull();
    });

    it('given by an account, it becomes the device default — even over an earlier anonymous yes', () => {
      as('anon');
      setMarketingConsent('granted');
      as(ACCOUNT);
      setMarketingConsent('denied');
      as('anon');
      expect(getMarketingConsent()).toBe('denied');
      as(OTHER_ACCOUNT);
      expect(getMarketingConsent()).toBe('denied');
    });

    it('does not cancel another account\'s own yes', () => {
      as(OTHER_ACCOUNT);
      setMarketingConsent('granted');
      as(ACCOUNT);
      setMarketingConsent('denied');
      as(OTHER_ACCOUNT);
      expect(getMarketingConsent()).toBe('granted');
    });

    it('can be changed by the same person later', () => {
      as('anon');
      setMarketingConsent('denied');
      as(ACCOUNT);
      setMarketingConsent('granted');
      expect(getMarketingConsent()).toBe('granted');
      // The device default is untouched by a personal yes.
      as('anon');
      expect(getMarketingConsent()).toBe('denied');
    });
  });

  it.each([
    ['the old unversioned value', 'wmpc:marketing-measurement-consent:v1', 'granted'],
    ['text that is not JSON', CONSENT_STORAGE_KEY, 'granted'],
    ['a record with no time', CONSENT_STORAGE_KEY, JSON.stringify({ v: 2, subjects: { anon: { status: 'granted', policyVersion: 1 } } })],
    ['a record with no notice version', CONSENT_STORAGE_KEY, JSON.stringify({ v: 2, subjects: { anon: { status: 'granted', at: '2026-11-01T00:00:00.000Z' } } })],
    ['a record with an unparseable time', CONSENT_STORAGE_KEY, JSON.stringify({ v: 2, subjects: { anon: { status: 'granted', at: 'yesterday', policyVersion: 1 } } })],
    ['a status that is not a choice', CONSENT_STORAGE_KEY, JSON.stringify({ v: 2, subjects: { anon: { status: 'GRANTED', at: '2026-11-01T00:00:00.000Z', policyVersion: 1 } } })],
    ['a record under an unknown subject', CONSENT_STORAGE_KEY, JSON.stringify({ v: 2, subjects: { everyone: { status: 'granted', at: '2026-11-01T00:00:00.000Z', policyVersion: 1 } } })],
    ['a list instead of records', CONSENT_STORAGE_KEY, JSON.stringify({ v: 2, subjects: ['granted'] })],
  ])('does not treat %s as consent', async (_label, key, value) => {
    window.localStorage.setItem(key, value);
    as('anon');
    expect(getMarketingConsent()).toBe('unknown');
    expect(await ensureMetaPixelLoaded(PIXEL_ID)).toBe(false);
    expect(scripts()).toHaveLength(0);
  });

  it('honours a withdrawal made in another tab over what this page remembers', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T08:00:00.000Z'));
    as(ACCOUNT);
    setMarketingConsent('granted');
    expect(getMarketingConsent()).toBe('granted');
    // Another tab withdraws later: only storage changes here.
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({
      v: 2,
      subjects: { [ACCOUNT]: { status: 'denied', at: '2026-11-10T08:05:00.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION } },
    }));
    expect(getMarketingConsent()).toBe('denied');
    // On an exact tie, "no" wins.
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({
      v: 2,
      subjects: { [ACCOUNT]: { status: 'granted', at: '2026-11-10T08:10:00.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION } },
    }));
    vi.setSystemTime(new Date('2026-11-10T08:10:00.000Z'));
    setMarketingConsent('denied');
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({
      v: 2,
      subjects: { [ACCOUNT]: { status: 'granted', at: '2026-11-10T08:10:00.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION } },
    }));
    expect(getMarketingConsent()).toBe('denied');
  });

  it('on an exact tie the other way round — this page said yes, another tab said no — "no" still wins', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T09:00:00.000Z'));
    as(ACCOUNT);
    setMarketingConsent('granted');
    expect(getMarketingConsent()).toBe('granted');
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({
      v: 2,
      subjects: { [ACCOUNT]: { status: 'denied', at: '2026-11-10T09:00:00.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION } },
    }));
    expect(getMarketingConsent()).toBe('denied');
    expect(getMarketingConsentRecord()).toMatchObject({ status: 'denied' });
  });

  it('honours a choice for the rest of the page when storage cannot be written (privacy mode)', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    as('anon');
    setMarketingConsent('denied');
    expect(getMarketingConsent()).toBe('denied');
    setMarketingConsent('granted');
    expect(getMarketingConsent()).toBe('granted');
    expect(getMarketingConsentRecord()?.policyVersion).toBe(MARKETING_CONSENT_NOTICE_VERSION);
    setItem.mockRestore();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('remembers a bounded number of people on a shared device, never dropping the device default or the current person', () => {
    vi.useFakeTimers();
    as('anon');
    setMarketingConsent('granted');
    for (let id = 1; id <= 40; id += 1) {
      vi.setSystemTime(new Date(Date.UTC(2026, 10, 10, 8, id)));
      as(marketingConsentSubject(id));
      setMarketingConsent('granted');
    }
    const subjects = Object.keys(storedConsent().subjects);
    expect(subjects).toHaveLength(25);
    expect(subjects).toContain('anon');
    expect(subjects).toContain('u:40');
    expect(subjects).not.toContain('u:1');
  });

  it.each(['unknown', 'denied'] as const)('does not load the Pixel while consent is %s', async (consent) => {
    as('anon');
    if (consent === 'denied') setMarketingConsent('denied');
    expect(await ensureMetaPixelLoaded(PIXEL_ID)).toBe(false);
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(initialisedMetaPixelId()).toBeNull();
  });

  it('stops dispatching the moment consent is withdrawn', async () => {
    await loadPixel();
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'lead-1' }, CONFIG)).toBe(true);
    setMarketingConsent('denied');
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'lead-2' }, CONFIG)).toBe(false);
    expect(tracked()).toHaveLength(1);
  });

  it('does not ask the server for conversions without consent on this device', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    signIn();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.some((call) => call.url.includes('/conversions/claim'))).toBe(false);
    expect(scripts()).toHaveLength(0);
  });

  it('stores the account\'s own yes in the Consent Center when the server has no record of it, then asks once more', async () => {
    const { calls } = stubFetch({
      config: SERVER_CONFIG,
      claims: [
        { status: 'consent_required', consent: 'none', events: [] },
        { status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'lead-9' }] },
      ],
    });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(1);
    expect(consentWrites(calls).map((call) => call.body)).toEqual([
      { consentType: 'advertising_measurement', status: 'GRANTED', version: MARKETING_CONSENT_NOTICE_VERSION, source: 'user' },
    ]);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toHaveLength(2);
  });

  it('replaces an account consent given under an older notice, then asks once more', async () => {
    const { calls, account } = stubFetch({
      config: SERVER_CONFIG,
      account: { version: MARKETING_CONSENT_NOTICE_VERSION - 1 },
      claims: [
        { status: 'consent_required', consent: 'outdated', events: [] },
        { status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'lead-10' }] },
      ],
    });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(1);
    // The Consent Center does not re-grant what is already granted: withdraw, then grant.
    expect(consentWrites(calls).map((call) => call.body.status)).toEqual(['REVOKED', 'GRANTED']);
    expect(account()).toMatchObject({ status: 'GRANTED', version: MARKETING_CONSENT_NOTICE_VERSION });
  });

  it('gives up quietly when the server still reports no consent after the retry', async () => {
    const { calls } = stubFetch({
      config: SERVER_CONFIG,
      claims: [
        { status: 'consent_required', consent: 'none', events: [] },
        { status: 'consent_required', consent: 'none', events: [] },
      ],
    });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toHaveLength(2);
    expect(consentWrites(calls)).toHaveLength(1);
    // Still this account's yes on this device: nothing was withdrawn.
    expect(getMarketingConsent()).toBe('granted');
  });

  it('does nothing further when the server does not accept this device\'s opt-in', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [{ status: 'consent_required', consent: 'device_required', events: [] }] });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toHaveLength(1);
    expect(consentWrites(calls)).toEqual([]);
    expect(tracked()).toEqual([]);
  });

  it('uses a consent type of its own, not the one that permits marketing messages', () => {
    expect(META_PIXEL_CONSENT_TYPE).toBe('advertising_measurement');
    expect(META_PIXEL_CONSENT_TYPE).not.toBe('marketing');
  });

  it('records a grant and a withdrawal with the notice version, and only for a signed-in account', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    await recordMarketingConsentGrant();
    await recordMarketingConsentWithdrawal();
    expect(calls).toEqual([]);

    signIn();
    await recordMarketingConsentGrant();
    await recordMarketingConsentWithdrawal();
    expect(calls.map((call) => [call.method, call.url, call.body, call.headers.Authorization])).toEqual([
      ['POST', '/api/v1/consent-center/consents', { consentType: 'advertising_measurement', status: 'GRANTED', version: MARKETING_CONSENT_NOTICE_VERSION, source: 'user' }, 'Bearer token-abc'],
      ['POST', '/api/v1/consent-center/consents', { consentType: 'advertising_measurement', status: 'REVOKED', version: MARKETING_CONSENT_NOTICE_VERSION, source: 'user' }, 'Bearer token-abc'],
    ]);
  });

  it('turns measurement off on this device when the account-level consent was withdrawn', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [{ status: 'consent_required', consent: 'withdrawn', events: [] }] });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(getMarketingConsent()).toBe('denied');
    expect(consentWrites(calls)).toEqual([]);
    expect(tracked()).toEqual([]);
  });
});

describe('one person\'s consent is never used for another', () => {
  const RELEASED = { status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'lead-shared' }] };
  const claimsIn = (calls: Array<{ url: string }>) => calls.filter((call) => call.url.includes('/conversions/claim'));
  const consentsIn = consentWrites;

  it('a yes given before signing in does not let the account claim, and is not written to the account', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [RELEASED] });
    await loadPixel(); // the anonymous visitor allows; Meta's script is on the page
    signIn();          // …then an account signs in on the same browser

    expect(getMarketingConsent()).toBe('unknown');
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(claimsIn(calls)).toEqual([]);
    expect(consentsIn(calls)).toEqual([]);
    expect(tracked()).toEqual([]);
  });

  it('a second account on a shared browser is not covered by the first account\'s yes', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [RELEASED, RELEASED] });
    signIn(7);
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(1);
    expect(claimsIn(calls)).toHaveLength(1);

    signIn(8); // account 8 takes over the browser and has not been asked
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(claimsIn(calls)).toHaveLength(1);
    expect(consentsIn(calls)).toEqual([]);
    expect(tracked()).toHaveLength(1);
    // Even a direct call cannot send for the account that has not answered.
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'lead-direct' }, CONFIG)).toBe(false);
  });

  it('an account that inherited a "no" from the device does not claim', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [RELEASED] });
    as('anon');
    setMarketingConsent('denied');
    signIn();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(claimsIn(calls)).toEqual([]);
    expect(scripts()).toHaveLength(0);
  });

  it('the opt-in a browser can present is only ever the signed-in account\'s own yes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T08:15:30.000Z'));
    // Nobody known yet.
    expect(currentDeviceConsent()).toBeNull();
    // The anonymous visitor said yes: that is not an account's opt-in.
    as('anon');
    setMarketingConsent('granted');
    expect(currentDeviceConsent()).toBeNull();
    // An account that has not answered presents nothing — not the visitor's yes.
    as(ACCOUNT);
    expect(currentDeviceConsent()).toBeNull();
    // An account that said no presents nothing.
    setMarketingConsent('denied');
    expect(getMarketingConsentRecord()).toMatchObject({ status: 'denied' });
    expect(currentDeviceConsent()).toBeNull();
    // An account that said yes presents exactly that.
    setMarketingConsent('granted');
    expect(currentDeviceConsent()).toEqual({ userId: USER_ID, grantedAt: '2026-11-10T08:15:30.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION });
    // Another account on the same browser presents nothing.
    as(OTHER_ACCOUNT);
    expect(currentDeviceConsent()).toBeNull();
  });

  it('an anonymous yes never claims, even with a session token left in the browser', async () => {
    // A stale token (signed out in another tab, expired session) must not turn
    // the visitor's yes into a claim on somebody's account.
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [RELEASED] });
    await loadPixel(); // anonymous yes, script on the page
    window.localStorage.setItem('wmpc_access_token', 'stale-token');
    setMetaPixelSessionActive(true);
    expect(getMarketingConsentSubject()).toBe('anon');
    expect(getMarketingConsent()).toBe('granted');
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(claimsIn(calls)).toEqual([]);
    expect(consentsIn(calls)).toEqual([]);
    expect(tracked()).toEqual([]);
  });

  it('presents this device\'s own opt-in — the account, when it said yes, and under which notice — with every claim', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-10T08:15:30.000Z'));
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [RELEASED] });
    signIn();
    await loadPixel();
    vi.setSystemTime(new Date('2026-11-12T10:00:00.000Z'));
    expect(await syncMetaPixelConversions()).toBe(1);
    expect(claimsIn(calls)[0]).toMatchObject({
      method: 'POST',
      body: {
        pixelId: PIXEL_ID,
        deviceConsent: { userId: USER_ID, grantedAt: '2026-11-10T08:15:30.000Z', policyVersion: MARKETING_CONSENT_NOTICE_VERSION },
      },
    });
  });

  it('drops what the server released if someone else took over the browser while the request was in flight', async () => {
    let release: (value: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/meta-pixel/config')) return jsonResponse(SERVER_CONFIG);
      if (String(input).endsWith('/consent-center/consents')) return jsonResponse([accountRow()]);
      return pending;
    }));
    signIn(7);
    await loadPixel();
    const sync = syncMetaPixelConversions();
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('/conversions/claim'))).toBe(true));
    signIn(8);
    setMarketingConsent('granted'); // even though the newcomer has said yes too
    release(jsonResponse(RELEASED));
    expect(await sync).toBe(0);
    expect(tracked()).toEqual([]);
  });

  it('does not load or claim for the newcomer on the strength of the previous account\'s server record', async () => {
    let release: (value: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    const requested: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      requested.push(String(input));
      if (String(input).endsWith('/meta-pixel/config')) return jsonResponse(SERVER_CONFIG);
      if (String(input).endsWith('/consent-center/consents')) return pending; // account 7's consent is being read…
      return jsonResponse(RELEASED);
    }));
    signIn(7);
    grant();
    const loading = loadMetaPixelForCurrentSubject(CONFIG);
    const sync = syncMetaPixelConversions();
    await vi.waitFor(() => expect(requested.some((url) => url.endsWith('/consent-center/consents'))).toBe(true));
    signIn(8); // …when account 8 takes over the browser
    grant();   // account 8 has said yes here too — but what the server holds for account 8 has not been asked
    release(jsonResponse([accountRow()]));
    expect(await loading).toBe(false);
    expect(await sync).toBe(0);
    expect(scripts()).toHaveLength(0);
    expect(requested.some((url) => url.includes('/conversions/claim'))).toBe(false);
  });

  it('does not claim with the previous account\'s opt-in if the account changes while Meta\'s script is downloading', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, account: 'granted', claims: [RELEASED] });
    signIn(7);
    grant();
    const sync = syncMetaPixelConversions();
    await vi.waitFor(() => expect(scripts()).toHaveLength(1)); // the download has started…
    signIn(8); // …when account 8 takes over
    grant();
    (document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onload?.(new Event('load'));
    expect(await sync).toBe(0);
    expect(claimsIn(calls)).toEqual([]);
    expect(tracked()).toEqual([]);
  });
});

describe('the account-wide choice is checked before Meta\'s script loads', () => {
  const RELEASED = { status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'lead-account' }] };
  const claimsIn = (calls: Array<{ url: string }>) => calls.filter((call) => call.url.includes('/conversions/claim'));
  /** Start loading and play the part of the network delivering Meta's script. */
  const loadForSubject = async (): Promise<boolean> => {
    const ready = loadMetaPixelForCurrentSubject(CONFIG);
    await vi.waitFor(() => expect(scripts()).toHaveLength(1));
    (document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onload?.(new Event('load'));
    return ready;
  };

  it.each([
    ['withdrawn on another device', 'revoked' as const],
    ['marked expired', { status: 'EXPIRED' }],
    ['past its expiry date', { expires_at: '2020-01-01T00:00:00.000Z' }],
  ])('an account consent %s keeps the script from loading here and turns this device off', async (_label, account) => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, account, claims: [RELEASED] });
    signIn();
    grant(); // this device said yes on an earlier visit

    expect(await loadMetaPixelForCurrentSubject(CONFIG)).toBe(false);
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(getMarketingConsent()).toBe('denied');

    expect(await syncMetaPixelConversions()).toBe(0);
    expect(claimsIn(calls)).toEqual([]);
    // The account's choice is read, never rewritten.
    expect(consentReads(calls)).toHaveLength(1);
    expect(consentWrites(calls)).toEqual([]);
  });

  it('loads nothing while the account\'s choice cannot be checked, leaves this device\'s answer alone, and asks again next time', async () => {
    const plan: FetchPlan = { config: SERVER_CONFIG, failConsentRead: true, claims: [RELEASED] };
    const { calls } = stubFetch(plan);
    signIn();
    grant();

    expect(await loadMetaPixelForCurrentSubject(CONFIG)).toBe(false);
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(scripts()).toHaveLength(0);
    expect(claimsIn(calls)).toEqual([]);
    expect(getMarketingConsent()).toBe('granted');

    plan.failConsentRead = false; // the network is back
    expect(await loadForSubject()).toBe(true);
    expect(consentReads(calls)).toHaveLength(3);
  });

  it('loads without a token only for a visitor who is not signed in', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    // Signed-in subject but the session token is gone: the account cannot be checked.
    setMetaPixelSessionActive(true);
    as(ACCOUNT);
    grant();
    expect(await loadMetaPixelForCurrentSubject(CONFIG)).toBe(false);
    expect(scripts()).toHaveLength(0);

    // A visitor has no account to check: the choice on this device is all there is.
    as('anon');
    grant();
    expect(await loadForSubject()).toBe(true);
    expect(calls).toEqual([]);
  });

  it('refuses without consent on this device, whatever the account record says', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, account: 'granted' });
    signIn();
    expect(await loadMetaPixelForCurrentSubject(CONFIG)).toBe(false); // not asked on this device yet
    setMarketingConsent('denied');
    expect(await loadMetaPixelForCurrentSubject(CONFIG)).toBe(false);
    as(null);
    expect(await loadMetaPixelForCurrentSubject(CONFIG)).toBe(false);
    expect(await loadMetaPixelForCurrentSubject({ enabled: false })).toBe(false);
    expect(scripts()).toHaveLength(0);
    // The server is not even asked.
    expect(calls).toEqual([]);
  });

  it.each([
    ['holds a current consent', 'granted' as const],
    ['has no record yet (the request that stores it failed)', 'none' as const],
    ['holds a consent given under an older notice', { version: MARKETING_CONSENT_NOTICE_VERSION - 1 }],
  ])('loads when the account %s — the claim then repairs the record if needed', async (_label, account) => {
    stubFetch({ config: SERVER_CONFIG, account });
    signIn();
    grant();
    expect(await loadForSubject()).toBe(true);
    expect(getMarketingConsent()).toBe('granted');
  });

  it('asks once per page for an account, and again for the next account', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, account: 'granted', claims: [RELEASED] });
    signIn(7);
    grant();
    expect(await loadForSubject()).toBe(true);
    expect(await syncMetaPixelConversions()).toBe(1);
    expect(await loadMetaPixelForCurrentSubject(CONFIG)).toBe(true);
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(consentReads(calls)).toHaveLength(1);

    signIn(8);
    grant();
    await loadMetaPixelForCurrentSubject(CONFIG);
    expect(consentReads(calls)).toHaveLength(2);
  });

  it('an "Allow" is not undone by the withdrawal it replaces: the check waits for the new answer to reach the server', async () => {
    const { calls, account, releaseConsentWrites } = stubFetch({ config: SERVER_CONFIG, account: 'revoked', holdConsentWrites: true, claims: [RELEASED] });
    signIn();
    grant();                               // the person clicks Allow…
    void recordMarketingConsentGrant();    // …and the request storing it is still on its way
    const ready = loadMetaPixelForCurrentSubject(CONFIG);
    const sync = syncMetaPixelConversions();
    await vi.waitFor(() => expect(consentWrites(calls)).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Nothing has asked the server about the account yet, so nothing has seen the old withdrawal.
    expect(consentReads(calls)).toEqual([]);
    expect(claimsIn(calls)).toEqual([]);
    expect(scripts()).toHaveLength(0);
    expect(getMarketingConsent()).toBe('granted');

    releaseConsentWrites();
    await vi.waitFor(() => expect(scripts()).toHaveLength(1));
    (document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onload?.(new Event('load'));
    expect(await ready).toBe(true);
    expect(await sync).toBe(1);
    expect(getMarketingConsent()).toBe('granted');
    expect(account()).toMatchObject({ status: 'GRANTED' });
    const order = calls.filter((call) => call.url.endsWith('/consent-center/consents') || call.url.includes('/conversions/claim')).map((call) => `${call.method} ${call.url.split('/').pop()}`);
    expect(order).toEqual(['POST consents', 'GET consents', 'POST claim']);
  });

  it('a device turned off by a withdrawal elsewhere can be turned on again: the old answer is not reused', async () => {
    const { calls, account } = stubFetch({ config: SERVER_CONFIG, account: 'revoked' });
    signIn();
    grant();
    expect(await loadMetaPixelForCurrentSubject(CONFIG)).toBe(false);
    expect(getMarketingConsent()).toBe('denied');

    // The person changes their mind on the Privacy page.
    setMarketingConsent('granted');
    void recordMarketingConsentGrant();
    expect(await loadForSubject()).toBe(true);
    expect(getMarketingConsent()).toBe('granted');
    expect(account()).toMatchObject({ status: 'GRANTED' });
    expect(consentReads(calls)).toHaveLength(2);
  });

  it('sends consent changes in the order they were made', async () => {
    const { calls, account, releaseConsentWrites } = stubFetch({ config: SERVER_CONFIG, holdConsentWrites: true });
    signIn();
    const granted = recordMarketingConsentGrant();
    const withdrawn = recordMarketingConsentWithdrawal(); // "Allow", then "Turn off" straight away
    await vi.waitFor(() => expect(consentWrites(calls)).toHaveLength(1));
    expect(consentWrites(calls).map((call) => call.body.status)).toEqual(['GRANTED']);
    releaseConsentWrites();
    await Promise.all([granted, withdrawn]);
    expect(consentWrites(calls).map((call) => call.body.status)).toEqual(['GRANTED', 'REVOKED']);
    expect(account()).toMatchObject({ status: 'REVOKED' });
  });

  it('a consent change is never reported as a failure to the page', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    signIn();
    await expect(recordMarketingConsentGrant()).resolves.toBeUndefined();
    await expect(recordMarketingConsentWithdrawal()).resolves.toBeUndefined();
    await expect(loadAccountConsentState()).resolves.toBe('unknown');
  });

  describe('reading the Consent Center\'s answer', () => {
    const NOW = Date.parse('2026-11-10T12:00:00.000Z');
    it.each<[string, unknown, string]>([
      ['no answer', null, 'unknown'],
      ['an error object', { message: 'nope' }, 'unknown'],
      ['an empty list', [], 'none'],
      ['only other consents — a marketing-messages opt-in is not this consent', [accountRow({ consent_type: 'marketing' }), accountRow({ consent_type: 'analytics' })], 'none'],
      ['a current consent', [accountRow()], 'granted'],
      ['a consent under a later notice', [accountRow({ version: MARKETING_CONSENT_NOTICE_VERSION + 1 })], 'granted'],
      ['a consent under an older notice', [accountRow({ version: MARKETING_CONSENT_NOTICE_VERSION - 1 })], 'outdated'],
      ['a consent with no version', [{ ...accountRow(), version: null }], 'outdated'],
      ['a revoked consent', [accountRow({ status: 'REVOKED' })], 'withdrawn'],
      ['an expired consent', [accountRow({ status: 'EXPIRED' })], 'withdrawn'],
      ['a status it does not know', [accountRow({ status: 'PAUSED' })], 'withdrawn'],
      ['a consent whose expiry has passed', [accountRow({ expires_at: '2026-11-10T11:59:59.000Z' })], 'withdrawn'],
      ['a consent that expires later', [accountRow({ expires_at: '2026-11-10T12:00:01.000Z' })], 'granted'],
      ['a consent whose expiry cannot be read', [{ ...accountRow(), expires_at: 'soon' }], 'withdrawn'],
      ['two records: the newer one counts', [accountRow({ id: 4, status: 'GRANTED' }), accountRow({ id: 9, status: 'REVOKED' })], 'withdrawn'],
      ['two records, newer first', [accountRow({ id: 9, status: 'GRANTED' }), accountRow({ id: 4, status: 'REVOKED' })], 'granted'],
      ['junk entries around a valid one', [null, 'x', 7, accountRow()], 'granted'],
    ])('%s', (_label, raw, expected) => {
      expect(parseAccountConsent(raw, NOW)).toBe(expected);
    });
  });
});

describe('withdrawal', () => {
  const consentCalls = () => queue().filter((call) => call[0] === 'consent');

  it('tells Meta\'s library to stop when consent is withdrawn, and to resume only on a new yes', async () => {
    await loadPixel();
    applyMetaPixelConsent();
    expect(consentCalls()).toEqual([]); // granted since init: nothing to say

    setMarketingConsent('denied');
    applyMetaPixelConsent();
    applyMetaPixelConsent();
    expect(consentCalls()).toEqual([['consent', 'revoke']]);
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'after-withdrawal' }, CONFIG)).toBe(false);

    setMarketingConsent('granted');
    applyMetaPixelConsent();
    expect(consentCalls()).toEqual([['consent', 'revoke'], ['consent', 'grant']]);
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'after-new-yes' }, CONFIG)).toBe(true);
  });

  it('stops the library when a different person takes over the browser', async () => {
    signIn(7);
    await loadPixel();
    signIn(8);
    applyMetaPixelConsent();
    expect(consentCalls()).toEqual([['consent', 'revoke']]);
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'someone-else' }, CONFIG)).toBe(false);

    signIn(7);
    expect(await ensureMetaPixelLoaded(PIXEL_ID)).toBe(true); // lifts the stop itself
    expect(consentCalls()).toEqual([['consent', 'revoke'], ['consent', 'grant']]);
  });

  it('refuses to send while the library is stopped, even if consent reads as granted again', async () => {
    await loadPixel();
    setMarketingConsent('denied');
    applyMetaPixelConsent();
    setMarketingConsent('granted'); // applyMetaPixelConsent not called yet
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'still-stopped' }, CONFIG)).toBe(false);
    expect(tracked()).toEqual([]);
  });

  it('removes Meta\'s cookies after an explicit no, and leaves every other cookie alone', async () => {
    document.cookie = '_fbp=fb.1.1700000000000.123456789; path=/';
    document.cookie = '_fbc=fb.1.1700000000000.AbCdEf; path=/';
    document.cookie = 'wmpc_theme=dark; path=/';
    await loadPixel();
    applyMetaPixelConsent();
    expect(document.cookie).toContain('_fbp=');

    setMarketingConsent('denied');
    applyMetaPixelConsent();
    expect(document.cookie).not.toContain('_fbp=');
    expect(document.cookie).not.toContain('_fbc=');
    expect(document.cookie).toContain('wmpc_theme=dark');
    document.cookie = 'wmpc_theme=; Max-Age=0; path=/';
  });

  it('removes Meta\'s cookies when the browser passes to someone who has not answered (sign-out, or another account)', async () => {
    document.cookie = '_fbp=fb.1.1700000000000.42; path=/';
    document.cookie = '_fbc=fb.1.1700000000000.AbCdEf; path=/';
    signIn(7);
    await loadPixel();
    applyMetaPixelConsent();
    expect(document.cookie).toContain('_fbp='); // account 7 said yes: its cookies stay

    as('anon'); // account 7 signs out; nobody has answered as a visitor
    applyMetaPixelConsent();
    expect(getMarketingConsent()).toBe('unknown');
    expect(document.cookie).not.toContain('_fbp=');
    expect(document.cookie).not.toContain('_fbc=');

    document.cookie = '_fbp=fb.1.1700000000000.43; path=/';
    signIn(8); // another account, which has not answered either
    applyMetaPixelConsent();
    expect(getMarketingConsent()).toBe('unknown');
    expect(document.cookie).not.toContain('_fbp=');
  });

  it('leaves the cookies alone while the session is still being restored (nobody is known yet)', async () => {
    document.cookie = '_fbp=fb.1.1700000000000.44; path=/';
    signIn(7);
    await loadPixel();
    setMarketingConsentSubject(null); // a page load before the session is back
    applyMetaPixelConsent();
    expect(getMarketingConsent()).toBe('unknown');
    expect(document.cookie).toContain('_fbp=fb.1.1700000000000.44');

    signIn(7); // the session is back: the same consenting account, the same browser id
    applyMetaPixelConsent();
    expect(document.cookie).toContain('_fbp=fb.1.1700000000000.44');
    document.cookie = '_fbp=; Max-Age=0; path=/';
  });

  it('never throws when the library or cookies misbehave', async () => {
    await loadPixel();
    window.fbq = vi.fn(() => { throw new Error('fbq exploded'); }) as unknown as typeof window.fbq;
    setMarketingConsent('denied');
    expect(() => applyMetaPixelConsent()).not.toThrow();
    // Marked as stopped before the call, so nothing can be sent afterwards.
    setMarketingConsent('granted');
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'after-explosion' }, CONFIG)).toBe(false);
  });

  it('does nothing before the Pixel has ever been loaded', () => {
    as('anon');
    setMarketingConsent('denied');
    expect(() => applyMetaPixelConsent()).not.toThrow();
    expect(window.fbq).toBeUndefined();
  });
});

describe('no secrets in the browser', () => {
  const root = path.resolve(__dirname, '../../src');
  const sources = (): Array<{ file: string; source: string }> => {
    const out: Array<{ file: string; source: string }> = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|jsx|json)$/.test(entry.name)) out.push({ file: path.relative(root, full).split(path.sep).join('/'), source: fs.readFileSync(full, 'utf8') });
      }
    };
    walk(root);
    return out;
  };

  it('has no Conversions API call and no Meta access token anywhere in the web app', () => {
    const offenders = sources()
      .filter(({ source }) => /graph\.facebook\.com|META_(PIXEL_)?ACCESS_TOKEN|FACEBOOK_ACCESS_TOKEN|PIXEL_ACCESS_TOKEN|CONVERSIONS_API/i.test(source))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it('talks to Meta from one module only, and only to load the public script', () => {
    // Meta's script host, its event endpoint and its Graph API. (A plain
    // "share on Facebook" link the visitor clicks is not a request we make.)
    const touching = sources()
      .filter(({ source }) => /connect\.facebook\.net|facebook\.com\/tr\b|graph\.facebook\.com/.test(source))
      .map(({ file }) => file)
      .sort();
    expect(touching).toEqual(['lib/metaPixel/pixel.ts']);
    const pixel = fs.readFileSync(path.join(root, 'lib/metaPixel/pixel.ts'), 'utf8');
    const urls = pixel.match(/https?:\/\/[^'"`\s)]+/g) ?? [];
    expect(urls).toEqual(['https://connect.facebook.net/en_US/fbevents.js']);
  });

  it('the Pixel modules read no environment variable other than the API base URL', () => {
    for (const file of ['consent.ts', 'events.ts', 'noticeVersion.ts', 'pixel.ts', 'sync.ts']) {
      const source = fs.readFileSync(path.join(root, 'lib/metaPixel', file), 'utf8');
      const env = [...source.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((match) => match[1]);
      expect(env.filter((name) => name !== 'NEXT_PUBLIC_API_URL'), file).toEqual([]);
    }
  });

  it('sends the server nothing but the Pixel ID and this device\'s opt-in when claiming', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    signIn();
    await loadPixel();
    await syncMetaPixelConversions();
    const claim = calls.find((call) => call.url.includes('/conversions/claim'))!;
    expect(Object.keys(claim.body).sort()).toEqual(['deviceConsent', 'pixelId']);
    expect(Object.keys(claim.body.deviceConsent).sort()).toEqual(['grantedAt', 'policyVersion', 'userId']);
  });
});

describe('loading Meta\'s script', () => {
  it('injects the official script once, initialises once, and never sends PageView', async () => {
    expect(await loadPixel()).toBe(true);
    await ensureMetaPixelLoaded(PIXEL_ID);
    await ensureMetaPixelLoaded(PIXEL_ID);
    expect(scripts()).toHaveLength(1);
    expect((scripts()[0] as HTMLScriptElement).async).toBe(true);
    expect(META_PIXEL_SCRIPT_SRC).toBe('https://connect.facebook.net/en_US/fbevents.js');
    expect(queue().filter((call) => call[0] === 'init')).toEqual([['init', PIXEL_ID]]);
    expect(queue().some((call) => call.includes('PageView'))).toBe(false);
    expect(tracked()).toEqual([]);
  });

  it('switches off Meta\'s automatic events and automatic page views before init', async () => {
    await loadPixel();
    expect(queue()[0]).toEqual(['set', 'autoConfig', false, PIXEL_ID]);
    expect(queue()[1]).toEqual(['init', PIXEL_ID]);
    expect(window.fbq?.disablePushState).toBe(true);
  });

  it.each(['', 'abc', '12345', "1');alert(1)//", '123 456 789 012 345'])('refuses to load for the invalid Pixel ID %j', async (pixelId) => {
    grant();
    expect(await ensureMetaPixelLoaded(pixelId)).toBe(false);
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
  });

  it('does not initialise a second Pixel on the same page', async () => {
    await loadPixel();
    expect(await ensureMetaPixelLoaded('999999999999999')).toBe(false);
    expect(queue().filter((call) => call[0] === 'init')).toHaveLength(1);
    expect(scripts()).toHaveLength(1);
    expect(initialisedMetaPixelId()).toBe(PIXEL_ID);
  });

  it('reports "not ready" when the script is blocked, without throwing', async () => {
    grant();
    const ready = ensureMetaPixelLoaded(PIXEL_ID);
    (document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onerror?.(new Event('error'));
    expect(await ready).toBe(false);
  });

  it('does not add a second script when one is already on the page', async () => {
    const existing = document.createElement('script');
    existing.id = META_PIXEL_SCRIPT_ID;
    existing.src = META_PIXEL_SCRIPT_SRC;
    document.head.appendChild(existing);
    grant();
    await ensureMetaPixelLoaded(PIXEL_ID);
    expect(scripts()).toHaveLength(1);
  });
});

describe('dispatcher', () => {
  it('sends each event with its Meta name, an event id, and no parameters beyond value and currency', async () => {
    await loadPixel();
    expect(dispatchMetaPixelEvent({ event: 'sign_up', eventId: 'e1' }, CONFIG)).toBe(true);
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'e2' }, CONFIG)).toBe(true);
    expect(dispatchMetaPixelEvent({ event: 'booking', eventId: 'e3' }, CONFIG)).toBe(true);
    expect(dispatchMetaPixelEvent({ event: 'purchase', eventId: 'e4', value: 15000.5, currency: 'NGN' }, CONFIG)).toBe(true);
    expect(tracked()).toEqual([
      ['trackSingle', PIXEL_ID, 'CompleteRegistration', {}, { eventID: 'e1' }],
      ['trackSingle', PIXEL_ID, 'Lead', {}, { eventID: 'e2' }],
      ['trackSingle', PIXEL_ID, 'Schedule', {}, { eventID: 'e3' }],
      ['trackSingle', PIXEL_ID, 'Purchase', { value: 15000.5, currency: 'NGN' }, { eventID: 'e4' }],
    ]);
  });

  it('never forwards extra fields, even if a caller attaches personal or payment data', async () => {
    await loadPixel();
    const tainted = {
      event: 'purchase', eventId: 'e5', value: 10, currency: 'USD',
      email: 'a@b.c', phone: '+2348000000000', password: 'hunter2', pin: '1234', cardNumber: '4111111111111111', orderId: 77, name: 'Ada',
    } as unknown as MetaPixelConversion;
    expect(dispatchMetaPixelEvent(tainted, CONFIG)).toBe(true);
    expect(tracked()).toEqual([['trackSingle', PIXEL_ID, 'Purchase', { value: 10, currency: 'USD' }, { eventID: 'e5' }]]);
    expect(JSON.stringify(queue())).not.toMatch(/a@b\.c|2348000000000|hunter2|1234"|4111111111111111|Ada/);
  });

  it('passes no user data to init (no advanced matching)', async () => {
    await loadPixel();
    expect(queue().find((call) => call[0] === 'init')).toHaveLength(2);
  });

  it.each([
    [{ event: 'purchase', eventId: 'p1' }],
    [{ event: 'purchase', eventId: 'p2', value: Number.NaN, currency: 'NGN' }],
    [{ event: 'purchase', eventId: 'p3', value: -1, currency: 'NGN' }],
    [{ event: 'purchase', eventId: 'p4', value: 10, currency: 'naira' }],
    [{ event: 'purchase', eventId: 'p5', value: '10', currency: 'NGN' }],
  ])('refuses a purchase without a valid value and currency: %j', async (conversion) => {
    await loadPixel();
    expect(dispatchMetaPixelEvent(conversion as unknown as MetaPixelConversion, CONFIG)).toBe(false);
    expect(tracked()).toEqual([]);
  });

  it('respects the per-event switches and the master switch', async () => {
    await loadPixel();
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'l1' }, { ...CONFIG, events: { ...ALL_ON, lead: false } })).toBe(false);
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'l1' }, { enabled: false })).toBe(false);
    expect(tracked()).toEqual([]);
  });

  it('refuses to dispatch before the Pixel is initialised, or for a different Pixel', async () => {
    grant();
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'l2' }, CONFIG)).toBe(false);
    await loadPixel();
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'l2' }, { ...CONFIG, pixelId: '999999999999999' })).toBe(false);
    expect(tracked()).toEqual([]);
  });

  it('sends the same event id only once on this page', async () => {
    await loadPixel();
    expect(dispatchMetaPixelEvent({ event: 'purchase', eventId: 'dup', value: 1, currency: 'NGN' }, CONFIG)).toBe(true);
    expect(dispatchMetaPixelEvent({ event: 'purchase', eventId: 'dup', value: 1, currency: 'NGN' }, CONFIG)).toBe(false);
    expect(dispatchMetaPixelEvent({ event: 'purchase', eventId: 'dup', value: 1, currency: 'NGN' }, CONFIG)).toBe(false);
    expect(tracked()).toHaveLength(1);
  });

  it('still refuses a duplicate after a reload (new page state, same browser)', async () => {
    await loadPixel();
    expect(dispatchMetaPixelEvent({ event: 'booking', eventId: 'persisted' }, CONFIG)).toBe(true);
    // A reload: module state is gone, localStorage is not.
    resetMetaPixelForTests();
    document.getElementById(META_PIXEL_SCRIPT_ID)?.remove();
    delete window.fbq;
    delete window._fbq;
    await loadPixel();
    expect(dispatchMetaPixelEvent({ event: 'booking', eventId: 'persisted' }, CONFIG)).toBe(false);
    expect(tracked()).toEqual([]);
  });

  it('never throws, and does not resend, when fbq itself throws', async () => {
    await loadPixel();
    const explode = vi.fn(() => { throw new Error('fbq exploded'); });
    window.fbq = explode as unknown as typeof window.fbq;
    expect(() => dispatchMetaPixelEvent({ event: 'lead', eventId: 'boom' }, CONFIG)).not.toThrow();
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'boom' }, CONFIG)).toBe(false);
    expect(explode).toHaveBeenCalledTimes(1);
  });

  it('never throws on malformed input', async () => {
    await loadPixel();
    for (const bad of [null, undefined, {}, { event: 'lead' }, { event: 'lead', eventId: 5 }, { event: 'lead', eventId: 'x'.repeat(200) }, 'lead']) {
      expect(() => dispatchMetaPixelEvent(bad as unknown as MetaPixelConversion, CONFIG)).not.toThrow();
      expect(dispatchMetaPixelEvent(bad as unknown as MetaPixelConversion, CONFIG)).toBe(false);
    }
    expect(tracked()).toEqual([]);
  });

  it('keeps working when storage is unavailable', async () => {
    await loadPixel();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    // Consent cannot be read from storage any more; the in-memory choice applies.
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'no-storage' }, CONFIG)).toBe(true);
    expect(dispatchMetaPixelEvent({ event: 'lead', eventId: 'no-storage' }, CONFIG)).toBe(false);
    setItem.mockRestore();
    getItem.mockRestore();
  });
});

describe('server-driven sync', () => {
  it('dispatches exactly what the server released, sending only the Pixel ID and this device\'s opt-in', async () => {
    const { calls } = stubFetch({
      config: SERVER_CONFIG,
      claims: [{
        status: 'ok',
        consent: 'granted',
        events: [
          { event: 'sign_up', eventId: 's1' },
          { event: 'purchase', eventId: 'p1', value: 2500, currency: 'NGN' },
        ],
      }],
    });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(2);
    const claim = calls.find((call) => call.url.includes('/conversions/claim'))!;
    expect(claim.method).toBe('POST');
    expect(claim.body).toEqual({
      pixelId: PIXEL_ID,
      deviceConsent: { userId: USER_ID, grantedAt: expect.any(String), policyVersion: MARKETING_CONSENT_NOTICE_VERSION },
    });
    expect(claim.headers.Authorization).toBe('Bearer token-abc');
    expect(tracked()).toEqual([
      ['trackSingle', PIXEL_ID, 'CompleteRegistration', {}, { eventID: 's1' }],
      ['trackSingle', PIXEL_ID, 'Purchase', { value: 2500, currency: 'NGN' }, { eventID: 'p1' }],
    ]);
  });

  it('does not claim with a token left in storage when the app has no signed-in account', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [{ status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'l-stale' }] }] });
    await loadPixel();
    // A stale token is still in storage, but the app never confirmed a session.
    window.localStorage.setItem('wmpc_access_token', 'stale-token');
    setMetaPixelSessionActive(false);

    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toEqual([]);
    expect(tracked()).toEqual([]);
  });

  it('does not claim for a signed-in account whose token is missing', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [{ status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'l-no-token' }] }] });
    await loadPixel();
    setMetaPixelSessionActive(true);

    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toEqual([]);
  });

  it('sends no Purchase when the server released none — the browser cannot claim one', async () => {
    stubFetch({ config: SERVER_CONFIG, claims: [{ status: 'ok', consent: 'granted', events: [] }] });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(tracked()).toEqual([]);
  });

  it('ignores anything in the answer that is not an allowlisted, well-formed event', async () => {
    stubFetch({
      config: SERVER_CONFIG,
      claims: [{
        status: 'ok',
        consent: 'granted',
        events: [
          { event: 'add_to_cart', eventId: 'x1' },
          { event: 'PageView', eventId: 'x2' },
          { event: 'purchase', eventId: 'x3' },
          null,
          'purchase',
          { event: 'booking', eventId: 'ok-1' },
        ],
      }],
    });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(1);
    expect(tracked()).toEqual([['trackSingle', PIXEL_ID, 'Schedule', {}, { eventID: 'ok-1' }]]);
  });

  it('does not dispatch twice if the server were ever to repeat an event', async () => {
    const repeated = { status: 'ok', consent: 'granted', events: [{ event: 'purchase', eventId: 'same', value: 5, currency: 'NGN' }] };
    stubFetch({ config: SERVER_CONFIG, claims: [repeated, repeated] });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(1);
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(tracked()).toHaveLength(1);
  });

  it('shares one request between concurrent callers', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [{ status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'once' }] }] });
    signIn();
    await loadPixel();
    const results = await Promise.all([syncMetaPixelConversions(), syncMetaPixelConversions(), syncMetaPixelConversions()]);
    expect(results).toEqual([1, 1, 1]);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toHaveLength(1);
    expect(tracked()).toHaveLength(1);
  });

  it('does nothing for a visitor who is not signed in', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.some((call) => call.url.includes('/conversions/claim'))).toBe(false);
  });

  it('does not claim when the script was blocked, so no conversion is consumed', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    signIn();
    grant();
    const ready = ensureMetaPixelLoaded(PIXEL_ID);
    (document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onerror?.(new Event('error'));
    await ready;
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.some((call) => call.url.includes('/conversions/claim'))).toBe(false);
  });

  it('re-reads the configuration after the server reports it disabled or re-pointed', async () => {
    const { calls } = stubFetch({ config: SERVER_CONFIG, claims: [{ status: 'pixel_mismatch', consent: 'unknown', events: [] }] });
    signIn();
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(0);
    await loadMetaPixelConfig();
    expect(calls.filter((call) => call.url.endsWith('/meta-pixel/config'))).toHaveLength(2);
  });
});

describe('tracking failures never reach the page', () => {
  it('resolves to zero when the claim request fails', async () => {
    stubFetch({ config: SERVER_CONFIG, failClaim: true });
    signIn();
    await loadPixel();
    await expect(syncMetaPixelConversions()).resolves.toBe(0);
    expect(tracked()).toEqual([]);
  });

  it('resolves to zero when fetch itself is missing', async () => {
    vi.stubGlobal('fetch', undefined);
    signIn();
    grant();
    await expect(loadMetaPixelConfig()).resolves.toEqual({ enabled: false });
    await expect(syncMetaPixelConversions()).resolves.toBe(0);
  });

  it('resolves to zero on a non-2xx or malformed answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/meta-pixel/config')) return jsonResponse(SERVER_CONFIG);
      return { ok: false, json: async () => { throw new Error('not json'); } } as unknown as Response;
    }));
    signIn();
    await loadPixel();
    await expect(syncMetaPixelConversions()).resolves.toBe(0);
  });

  it('does not use the shared API client, so it can never trigger a token refresh or a /login redirect', () => {
    const source = fs.readFileSync(path.resolve(__dirname, '../../src/lib/metaPixel/sync.ts'), 'utf8');
    expect(source).not.toMatch(/from ['"]@\/lib\/api['"]/);
    expect(source).not.toMatch(/window\.location/);
    expect(source).toContain("credentials: 'omit'");
  });

  it('is not imported by any sign-up, enquiry, checkout or booking code', () => {
    const root = path.resolve(__dirname, '../../src');
    const flows = [
      'components/auth/RegisterForm.tsx',
      'store/authSlice.ts',
      'app/auth/oauth/callback/page.tsx',
      'components/b2b-home/B2BSections.tsx',
      'components/marketplace-home/RfqRequest.tsx',
      'app/checkout/page.tsx',
      'app/orders/page.tsx',
      'app/bookings/page.tsx',
      'app/services/listings/[id]/page.tsx',
      'app/pharmacy/services/page.tsx',
      'components/health/HealthServiceBrowser.tsx',
      'lib/api.ts',
    ];
    for (const file of flows) {
      const full = path.join(root, file);
      expect(fs.existsSync(full), `${file} should exist`).toBe(true);
      expect(fs.readFileSync(full, 'utf8'), file).not.toMatch(/metaPixel|MetaPixel|fbq/);
    }
  });

  it('observes API responses without altering them, even when scheduling fails', () => {
    setMetaPixelSessionActive(true);
    const response = { status: 201, data: { ok: true }, config: { method: 'post', url: '/marketplace/rfq' } };
    const timeout = vi.spyOn(globalThis, 'setTimeout').mockImplementation(() => { throw new Error('timers unavailable'); });
    expect(observeApiResponse(response)).toBe(response);
    timeout.mockRestore();
    for (const odd of [null, undefined, 'text', 5, {}, { config: null }, { config: { method: 7 } }]) {
      expect(observeApiResponse(odd)).toBe(odd);
    }
  });

  it('schedules a sync after a successful write, but not after a read or its own request', async () => {
    vi.useFakeTimers();
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    signIn();
    await loadPixel();
    observeApiResponse({ config: { method: 'get', url: '/products' } });
    observeApiResponse({ config: { method: 'post', url: '/analytics/meta-pixel/conversions/claim' } });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls.some((call) => call.url.includes('/conversions/claim'))).toBe(false);

    observeApiResponse({ config: { method: 'post', url: '/marketplace/rfq' } });
    observeApiResponse({ config: { method: 'post', url: '/marketplace/rfq' } });
    observeApiResponse({ config: { method: 'put', url: '/cart' } });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toHaveLength(1);
  });

  it('rate-limits how often the server is asked', async () => {
    vi.useFakeTimers();
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    signIn();
    await loadPixel();
    const claims = () => calls.filter((call) => call.url.includes('/conversions/claim')).length;
    requestMetaPixelSync();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(claims()).toBe(1);
    for (let i = 0; i < 20; i += 1) requestMetaPixelSync();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(claims()).toBe(1);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(claims()).toBe(2);
  });

  it('schedules nothing when no account is signed in', async () => {
    vi.useFakeTimers();
    const { calls } = stubFetch({ config: SERVER_CONFIG });
    requestMetaPixelSync();
    observeApiResponse({ config: { method: 'post', url: '/cart' } });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toEqual([]);
  });
});
