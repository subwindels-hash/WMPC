import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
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
  resetMarketingConsentForTests,
  setMarketingConsent,
} from '@/lib/metaPixel/consent';
import {
  META_PIXEL_SCRIPT_ID,
  META_PIXEL_SCRIPT_SRC,
  dispatchMetaPixelEvent,
  ensureMetaPixelLoaded,
  initialisedMetaPixelId,
  resetMetaPixelForTests,
} from '@/lib/metaPixel/pixel';
import {
  loadMetaPixelConfig,
  observeApiResponse,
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

const queue = (): unknown[][] => ((window.fbq?.queue ?? []) as unknown[][]);
const tracked = () => queue().filter((call) => call[0] === 'track' || call[0] === 'trackSingle' || call[0] === 'trackCustom' || call[0] === 'trackSingleCustom');
const scripts = () => Array.from(document.querySelectorAll(`script[src="${META_PIXEL_SCRIPT_SRC}"]`));

/** Grant consent, initialise the Pixel and simulate `fbevents.js` finishing its download. */
async function loadPixel(pixelId = PIXEL_ID): Promise<boolean> {
  setMarketingConsent('granted');
  const ready = ensureMetaPixelLoaded(pixelId);
  const script = document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement | null;
  script?.onload?.(new Event('load'));
  return ready;
}

function jsonResponse(data: unknown, ok = true) {
  return { ok, json: async () => ({ success: ok, data }) } as Response;
}

interface FetchPlan {
  config?: unknown;
  claims?: unknown[];
  failConfig?: boolean;
  failClaim?: boolean;
}

function stubFetch(plan: FetchPlan) {
  const claims = [...(plan.claims ?? [])];
  const calls: Array<{ url: string; method: string; body: any; headers: Record<string, string> }> = [];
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
    if (url.endsWith('/consent-center/consents')) return jsonResponse({ id: 1 });
    return jsonResponse(null, false);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

const signIn = () => {
  window.localStorage.setItem('wmpc_access_token', 'token-abc');
  setMetaPixelSessionActive(true);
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
          if (/fbq\s*\(\s*['"]track/.test(source) || source.includes('fbevents.js')) offenders.push(path.relative(root, full));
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
    ['an explicit off', { enabled: false, pixelId: PIXEL_ID, events: ALL_ON }],
    ['a missing Pixel ID', { enabled: true, events: ALL_ON }],
    ['an invalid Pixel ID', { enabled: true, pixelId: 'abc', events: ALL_ON }],
    ['a script-like Pixel ID', { enabled: true, pixelId: "1');alert(1)//", events: ALL_ON }],
    ['a truthy non-boolean switch', { enabled: 'true', pixelId: PIXEL_ID, events: ALL_ON }],
    ['no event switched on', { enabled: true, pixelId: PIXEL_ID, events: {} }],
  ])('treats %s as disabled', (_label, raw) => {
    expect(normalizeMetaPixelConfig(raw)).toEqual({ enabled: false });
  });

  it('keeps only the four known event switches from a server answer', () => {
    expect(normalizeMetaPixelConfig({ enabled: true, pixelId: PIXEL_ID, events: { purchase: true, page_view: true, lead: 'yes' } }))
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
    setMarketingConsent('granted');
    signIn();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(scripts()).toHaveLength(0);
    expect(window.fbq).toBeUndefined();
    expect(calls.map((call) => call.url)).toEqual(['/api/v1/analytics/meta-pixel/config']);
  });
});

describe('consent', () => {
  it('starts as unknown and remembers an explicit choice', () => {
    expect(getMarketingConsent()).toBe('unknown');
    const heard = vi.fn();
    window.addEventListener(MARKETING_CONSENT_CHANGED_EVENT, heard);
    setMarketingConsent('granted');
    expect(getMarketingConsent()).toBe('granted');
    expect(window.localStorage.getItem('wmpc:marketing-measurement-consent:v1')).toBe('granted');
    setMarketingConsent('denied');
    expect(getMarketingConsent()).toBe('denied');
    expect(heard).toHaveBeenCalledTimes(2);
    window.removeEventListener(MARKETING_CONSENT_CHANGED_EVENT, heard);
  });

  it.each(['unknown', 'denied'] as const)('does not load the Pixel while consent is %s', async (consent) => {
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
    const { calls } = stubFetch({ config: CONFIG });
    signIn();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.some((call) => call.url.includes('/conversions/claim'))).toBe(false);
    expect(scripts()).toHaveLength(0);
  });

  it('records an explicit device grant against the account when the server has no consent record, then retries once', async () => {
    const { calls } = stubFetch({
      config: CONFIG,
      claims: [
        { status: 'consent_required', consent: 'none', events: [] },
        { status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'lead-9' }] },
      ],
    });
    await loadPixel();
    signIn();
    expect(await syncMetaPixelConversions()).toBe(1);
    const consentCall = calls.find((call) => call.url.endsWith('/consent-center/consents'));
    expect(consentCall?.body).toEqual({ consentType: 'marketing', status: 'GRANTED' });
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toHaveLength(2);
  });

  it('turns measurement off on this device when the account-level consent was withdrawn', async () => {
    const { calls } = stubFetch({ config: CONFIG, claims: [{ status: 'consent_required', consent: 'withdrawn', events: [] }] });
    await loadPixel();
    signIn();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(getMarketingConsent()).toBe('denied');
    expect(calls.some((call) => call.url.endsWith('/consent-center/consents'))).toBe(false);
    expect(tracked()).toEqual([]);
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
    setMarketingConsent('granted');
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
    setMarketingConsent('granted');
    const ready = ensureMetaPixelLoaded(PIXEL_ID);
    (document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onerror?.(new Event('error'));
    expect(await ready).toBe(false);
  });

  it('does not add a second script when one is already on the page', async () => {
    const existing = document.createElement('script');
    existing.id = META_PIXEL_SCRIPT_ID;
    existing.src = META_PIXEL_SCRIPT_SRC;
    document.head.appendChild(existing);
    setMarketingConsent('granted');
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
    setMarketingConsent('granted');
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
  it('dispatches exactly what the server released, identifying itself only by Pixel ID', async () => {
    const { calls } = stubFetch({
      config: CONFIG,
      claims: [{
        status: 'ok',
        consent: 'granted',
        events: [
          { event: 'sign_up', eventId: 's1' },
          { event: 'purchase', eventId: 'p1', value: 2500, currency: 'NGN' },
        ],
      }],
    });
    await loadPixel();
    signIn();
    expect(await syncMetaPixelConversions()).toBe(2);
    const claim = calls.find((call) => call.url.includes('/conversions/claim'))!;
    expect(claim.method).toBe('POST');
    expect(claim.body).toEqual({ pixelId: PIXEL_ID });
    expect(claim.headers.Authorization).toBe('Bearer token-abc');
    expect(tracked()).toEqual([
      ['trackSingle', PIXEL_ID, 'CompleteRegistration', {}, { eventID: 's1' }],
      ['trackSingle', PIXEL_ID, 'Purchase', { value: 2500, currency: 'NGN' }, { eventID: 'p1' }],
    ]);
  });

  it('does not claim with a token left in storage when the app has no signed-in account', async () => {
    const { calls } = stubFetch({ config: CONFIG, claims: [{ status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'l-stale' }] }] });
    await loadPixel();
    // A stale token is still in storage, but the app never confirmed a session.
    window.localStorage.setItem('wmpc_access_token', 'stale-token');
    setMetaPixelSessionActive(false);

    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toEqual([]);
    expect(tracked()).toEqual([]);
  });

  it('does not claim for a signed-in account whose token is missing', async () => {
    const { calls } = stubFetch({ config: CONFIG, claims: [{ status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'l-no-token' }] }] });
    await loadPixel();
    setMetaPixelSessionActive(true);

    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toEqual([]);
  });

  it('sends no Purchase when the server released none — the browser cannot claim one', async () => {
    stubFetch({ config: CONFIG, claims: [{ status: 'ok', consent: 'granted', events: [] }] });
    await loadPixel();
    signIn();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(tracked()).toEqual([]);
  });

  it('ignores anything in the answer that is not an allowlisted, well-formed event', async () => {
    stubFetch({
      config: CONFIG,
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
    await loadPixel();
    signIn();
    expect(await syncMetaPixelConversions()).toBe(1);
    expect(tracked()).toEqual([['trackSingle', PIXEL_ID, 'Schedule', {}, { eventID: 'ok-1' }]]);
  });

  it('does not dispatch twice if the server were ever to repeat an event', async () => {
    const repeated = { status: 'ok', consent: 'granted', events: [{ event: 'purchase', eventId: 'same', value: 5, currency: 'NGN' }] };
    stubFetch({ config: CONFIG, claims: [repeated, repeated] });
    await loadPixel();
    signIn();
    expect(await syncMetaPixelConversions()).toBe(1);
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(tracked()).toHaveLength(1);
  });

  it('shares one request between concurrent callers', async () => {
    const { calls } = stubFetch({ config: CONFIG, claims: [{ status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'once' }] }] });
    await loadPixel();
    signIn();
    const results = await Promise.all([syncMetaPixelConversions(), syncMetaPixelConversions(), syncMetaPixelConversions()]);
    expect(results).toEqual([1, 1, 1]);
    expect(calls.filter((call) => call.url.includes('/conversions/claim'))).toHaveLength(1);
    expect(tracked()).toHaveLength(1);
  });

  it('does nothing for a visitor who is not signed in', async () => {
    const { calls } = stubFetch({ config: CONFIG });
    await loadPixel();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.some((call) => call.url.includes('/conversions/claim'))).toBe(false);
  });

  it('does not claim when the script was blocked, so no conversion is consumed', async () => {
    const { calls } = stubFetch({ config: CONFIG });
    setMarketingConsent('granted');
    const ready = ensureMetaPixelLoaded(PIXEL_ID);
    (document.getElementById(META_PIXEL_SCRIPT_ID) as HTMLScriptElement).onerror?.(new Event('error'));
    await ready;
    signIn();
    expect(await syncMetaPixelConversions()).toBe(0);
    expect(calls.some((call) => call.url.includes('/conversions/claim'))).toBe(false);
  });

  it('re-reads the configuration after the server reports it disabled or re-pointed', async () => {
    const { calls } = stubFetch({ config: CONFIG, claims: [{ status: 'pixel_mismatch', consent: 'unknown', events: [] }] });
    await loadPixel();
    signIn();
    expect(await syncMetaPixelConversions()).toBe(0);
    await loadMetaPixelConfig();
    expect(calls.filter((call) => call.url.endsWith('/meta-pixel/config'))).toHaveLength(2);
  });
});

describe('tracking failures never reach the page', () => {
  it('resolves to zero when the claim request fails', async () => {
    stubFetch({ config: CONFIG, failClaim: true });
    await loadPixel();
    signIn();
    await expect(syncMetaPixelConversions()).resolves.toBe(0);
    expect(tracked()).toEqual([]);
  });

  it('resolves to zero when fetch itself is missing', async () => {
    vi.stubGlobal('fetch', undefined);
    setMarketingConsent('granted');
    signIn();
    await expect(loadMetaPixelConfig()).resolves.toEqual({ enabled: false });
    await expect(syncMetaPixelConversions()).resolves.toBe(0);
  });

  it('resolves to zero on a non-2xx or malformed answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/meta-pixel/config')) return jsonResponse(CONFIG);
      return { ok: false, json: async () => { throw new Error('not json'); } } as unknown as Response;
    }));
    await loadPixel();
    signIn();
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
    const { calls } = stubFetch({ config: CONFIG });
    await loadPixel();
    signIn();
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
    const { calls } = stubFetch({ config: CONFIG });
    await loadPixel();
    signIn();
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
    const { calls } = stubFetch({ config: CONFIG });
    requestMetaPixelSync();
    observeApiResponse({ config: { method: 'post', url: '/cart' } });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toEqual([]);
  });
});
