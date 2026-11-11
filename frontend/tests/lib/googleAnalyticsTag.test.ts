import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setAnalyticsConsent } from '@/lib/analytics/consent';
import { DISABLED_GOOGLE_ANALYTICS_CONFIG } from '@/lib/analytics/config';
import {
  GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY,
  GOOGLE_TAG_MANAGER_SCRIPT_URL,
  GOOGLE_TAG_SCRIPT_URL,
  applyGoogleTagConsent,
  clearGoogleAnalyticsCookies,
  ensureGoogleTagLoaded,
  googleTagReady,
  holdGoogleTag,
  initialisedMeasurementId,
  isGoogleAnalyticsDebugEnabled,
  isGoogleTagSending,
  resetGoogleTagForTests,
  resumeGoogleTag,
  sendGoogleTagEvent,
  setGoogleAnalyticsDebugEnabled,
  setGoogleTagPage,
  stopGoogleTag,
  type GoogleTagPage,
} from '@/lib/analytics/gtag';
import {
  ACCOUNT,
  CONFIG,
  CONTAINER_ID,
  GTM_CONFIG,
  MEASUREMENT_ID,
  ORIGIN,
  as,
  consentCalls,
  cookieNames,
  deny,
  disableFlag,
  finishScriptLoad,
  googleScripts,
  grant,
  resetGoogleAnalytics,
  sentEvents,
  tagCalls,
  tagScripts,
} from './googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// Google Analytics — the one module that talks to Google's tag.
// ---------------------------------------------------------------------------

const PAGE: GoogleTagPage = { location: `${ORIGIN}/products`, referrer: 'https://www.google.com/', title: 'Products' };
const OTHER_PAGE: GoogleTagPage = { location: `${ORIGIN}/cart`, referrer: `${ORIGIN}/products`, title: 'Cart' };
/** The page's first default: everything denied. */
const DENIED = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' };
/** What a stop writes: the one setting that is this integration's. */
const ANALYTICS_DENIED = { analytics_storage: 'denied' };

beforeEach(resetGoogleAnalytics);
afterEach(resetGoogleAnalytics);

describe('loading', () => {
  it('requests nothing from Google until the person using the browser has said yes', async () => {
    as('anon');
    expect(await ensureGoogleTagLoaded(CONFIG, PAGE)).toBe(false);
    deny();
    expect(await ensureGoogleTagLoaded(CONFIG, PAGE)).toBe(false);
    as(null);
    expect(await ensureGoogleTagLoaded(CONFIG, PAGE)).toBe(false);
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(window.gtag).toBeUndefined();
    expect(initialisedMeasurementId()).toBeNull();
  });

  it.each([
    ['disabled', DISABLED_GOOGLE_ANALYTICS_CONFIG],
    ['switched off while still carrying a valid Measurement ID', { enabled: false, measurementId: MEASUREMENT_ID, gtmContainerId: null }],
    ['an invalid Measurement ID', { enabled: true, measurementId: 'UA-12345-1', gtmContainerId: null }],
    ['a Measurement ID with script in it', { enabled: true, measurementId: 'G-ABC123"><script>', gtmContainerId: null }],
    ['an empty Measurement ID', { enabled: true, measurementId: '', gtmContainerId: null }],
    ['a malformed container', { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: 'GTM-<x>' }],
  ])('requests nothing for a configuration that is %s, even with consent', async (_label, config) => {
    grant();
    expect(await ensureGoogleTagLoaded(config, PAGE)).toBe(false);
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });

  it('with consent, injects exactly one script for the Measurement ID', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    void ensureGoogleTagLoaded(CONFIG, OTHER_PAGE);
    expect(tagScripts()).toHaveLength(1);
    expect(googleScripts()).toHaveLength(1);
    expect(tagScripts()[0].src).toBe(`${GOOGLE_TAG_SCRIPT_URL}?id=${MEASUREMENT_ID}`);
    expect(tagScripts()[0].async).toBe(true);
    expect(GOOGLE_TAG_SCRIPT_URL).toBe('https://www.googletagmanager.com/gtag/js');
    expect(initialisedMeasurementId()).toBe(MEASUREMENT_ID);
  });

  it('never adds a second script when one is already on the page (the module was re-evaluated in development)', async () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(tagScripts()).toHaveLength(1);
    // Fast Refresh re-evaluates the module: its memory is gone, the script element is not.
    resetGoogleTagForTests();
    const again = ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(tagScripts()).toHaveLength(1);
    expect(googleScripts()).toHaveLength(1);
    // Whether that earlier script loaded is not known, so it is not reported as ready.
    expect(await again).toBe(false);
  });

  it('queues the commands in the order Google requires, each as an `arguments` object', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    const calls = tagCalls();
    expect(calls.map((call) => call[0])).toEqual(['consent', 'consent', 'js', 'config']);
    // Google's tag ignores plain arrays: every entry must be the `arguments` object itself.
    for (const entry of window.dataLayer as unknown[]) expect(Object.prototype.toString.call(entry)).toBe('[object Arguments]');
    expect(calls[2][1]).toBeInstanceOf(Date);
  });

  it('starts with every kind of consent denied and grants analytics storage only', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(consentCalls()).toEqual([
      ['default', DENIED],
      ['update', { analytics_storage: 'granted' }],
    ]);
    // Advertising consent is never granted, whatever happens later — and after
    // the first default it is never written at all: those three settings are
    // Google Ads' to grant or deny, on the same queue.
    stopGoogleTag();
    resumeGoogleTag();
    stopGoogleTag();
    for (const [, settings] of consentCalls()) {
      for (const key of ['ad_storage', 'ad_user_data', 'ad_personalization']) expect(settings[key] ?? 'denied').toBe('denied');
    }
    expect(consentCalls().slice(1)).toEqual([
      ['update', { analytics_storage: 'granted' }],
      ['update', { analytics_storage: 'denied' }],
      ['update', { analytics_storage: 'granted' }],
      ['update', { analytics_storage: 'denied' }],
    ]);
  });

  it('configures the property with automatic page views, Google signals and ad personalisation off, and the sanitised page', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    const config = tagCalls().find((call) => call[0] === 'config');
    expect(config).toEqual(['config', MEASUREMENT_ID, {
      groups: 'wmpc_analytics',
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: PAGE.location,
      page_referrer: PAGE.referrer,
      page_title: PAGE.title,
    }]);
  });

  it('never sets a user id or any user property', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    setGoogleTagPage(OTHER_PAGE);
    sendGoogleTagEvent('login', { method: 'password' }, OTHER_PAGE);
    const text = JSON.stringify(tagCalls());
    // As keys: `ad_user_data` (always denied) is a consent setting, not user data.
    expect(text).not.toMatch(/"(user_id|user_properties|user_data|client_id|email|phone_number)"/);
  });

  it('resolves ready only once Google\'s script has actually loaded', async () => {
    grant();
    const loaded = ensureGoogleTagLoaded(CONFIG, PAGE);
    let settled: boolean | null = null;
    void loaded.then((value) => { settled = value; });
    await Promise.resolve();
    expect(settled).toBeNull();
    finishScriptLoad(true);
    expect(await loaded).toBe(true);
    expect(await googleTagReady()).toBe(true);
    expect(await ensureGoogleTagLoaded(CONFIG, PAGE)).toBe(true);
  });

  it('reports not ready when the script was blocked, and when it was never requested', async () => {
    expect(await googleTagReady()).toBe(false);
    grant();
    const loaded = ensureGoogleTagLoaded(CONFIG, PAGE);
    finishScriptLoad(false);
    expect(await loaded).toBe(false);
    expect(await googleTagReady()).toBe(false);
  });

  it('one page, one property: a different Measurement ID is refused until the page is reloaded', async () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    const other = { enabled: true, measurementId: 'G-OTHER99999', gtmContainerId: null };
    expect(await ensureGoogleTagLoaded(other, PAGE)).toBe(false);
    expect(tagScripts()).toHaveLength(1);
    expect(initialisedMeasurementId()).toBe(MEASUREMENT_ID);
    expect(tagCalls().filter((call) => call[0] === 'config')).toHaveLength(1);
    expect(isGoogleTagSending(CONFIG)).toBe(true);
    expect(isGoogleTagSending(other)).toBe(false);
    expect(isGoogleTagSending(GTM_CONFIG)).toBe(false);
    expect(isGoogleTagSending({ ...CONFIG, enabled: false })).toBe(false);
  });
});

describe('sending', () => {
  it('hands over an event with the page it belongs to and the property it is for', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(sendGoogleTagEvent('add_to_cart', { value: 10, currency: 'NGN', items: [{ item_id: '5' }] }, OTHER_PAGE)).toBe(true);
    expect(sentEvents()).toEqual([{
      name: 'add_to_cart',
      params: {
        value: 10,
        currency: 'NGN',
        items: [{ item_id: '5' }],
        page_location: OTHER_PAGE.location,
        page_referrer: OTHER_PAGE.referrer,
        page_title: OTHER_PAGE.title,
        send_to: MEASUREMENT_ID,
      },
    }]);
  });

  it('the page given always wins over anything in the event parameters', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    sendGoogleTagEvent('page_view', { page_location: 'https://evil.example/?email=a@b.c', page_title: 'Order 1 — Ada', send_to: 'G-SOMEONEELSE' }, PAGE);
    expect(sentEvents()[0].params).toMatchObject({ page_location: PAGE.location, page_title: PAGE.title, page_referrer: PAGE.referrer, send_to: MEASUREMENT_ID });
  });

  it('refuses when the tag is not on the page', () => {
    grant();
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
    expect(window.dataLayer).toBeUndefined();
  });

  it('refuses the moment consent is no longer granted, even before anyone told the tag to stop', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    setAnalyticsConsent('denied');
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
    as(ACCOUNT); // another person, who has not answered
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
    as(null);
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
    expect(sentEvents()).toEqual([]);
  });

  it('sets the page for later events without sending anything — as this property\'s configuration, never with a global `set`', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    setGoogleTagPage(OTHER_PAGE);
    // The whole configuration again, so nothing is switched back on by leaving it out.
    expect(tagCalls().at(-1)).toEqual(['config', MEASUREMENT_ID, {
      groups: 'wmpc_analytics',
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: OTHER_PAGE.location,
      page_referrer: OTHER_PAGE.referrer,
      page_title: OTHER_PAGE.title,
    }]);
    expect(sentEvents()).toEqual([]);
    // `gtag('set', …)` is global to the queue: it would rewrite the address for Google Ads too.
    setGoogleTagPage(PAGE);
    void sendGoogleTagEvent('page_view', {}, PAGE);
    expect(tagCalls().some((call) => call[0] === 'set')).toBe(false);
  });

  it('does not repeat the configuration for the page it already has', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    const configs = () => tagCalls().filter((call) => call[0] === 'config').length;
    expect(configs()).toBe(1);
    setGoogleTagPage({ ...PAGE });
    expect(configs()).toBe(1);
    setGoogleTagPage(OTHER_PAGE);
    setGoogleTagPage({ ...OTHER_PAGE });
    expect(configs()).toBe(2);
    // Each part of the page counts.
    setGoogleTagPage({ ...OTHER_PAGE, title: 'Your cart' });
    setGoogleTagPage({ ...OTHER_PAGE, title: 'Your cart', referrer: '' });
    setGoogleTagPage({ ...PAGE, title: 'Your cart', referrer: '' });
    expect(configs()).toBe(5);
    // After a reset the first page is configured again.
    resetGoogleAnalytics();
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    setGoogleTagPage(PAGE);
    expect(configs()).toBe(1);
  });

  it('never throws, whatever state the page is in', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    window.gtag = () => { throw new Error('tag exploded'); };
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
    expect(() => setGoogleTagPage(PAGE)).not.toThrow();
    expect(() => stopGoogleTag()).not.toThrow();
    expect(() => resumeGoogleTag()).not.toThrow();
    expect(() => holdGoogleTag()).not.toThrow();
    expect(() => applyGoogleTagConsent()).not.toThrow();
  });
});

describe('stopping', () => {
  it('stop sets Google\'s off switch for the property and denies consent; nothing can be sent', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(disableFlag()).toBe(false);
    stopGoogleTag();
    expect(disableFlag()).toBe(true);
    expect(consentCalls().at(-1)).toEqual(['update', ANALYTICS_DENIED]);
    expect(isGoogleTagSending(CONFIG)).toBe(false);
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
    expect(sentEvents()).toEqual([]);
  });

  it('stopping twice does not queue a second consent command', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    stopGoogleTag();
    stopGoogleTag();
    expect(consentCalls()).toHaveLength(3);
  });

  it('stop does nothing when the tag was never loaded: no queue, no flag, no script', () => {
    grant();
    stopGoogleTag();
    holdGoogleTag();
    resumeGoogleTag();
    expect(window.dataLayer).toBeUndefined();
    expect(disableFlag()).toBeUndefined();
    expect(googleScripts()).toEqual([]);
  });

  describe('for the property the site is configured for, whether or not its tag was started here', () => {
    // Google's tag can be on the page for someone else (Google Ads loads it under the advertising
    // permission). The off switch is read by Google's tag whoever loaded it.
    const flags = () => Object.keys(window).filter((key) => key.startsWith('ga-disable-')).sort();

    it.each([
      ['stop', () => stopGoogleTag(CONFIG)],
      ['hold', () => holdGoogleTag(CONFIG)],
    ])('%s sets the off switch — and touches nothing else: no queue, no gtag, no script, no consent command', (_name, act) => {
      act();
      expect(disableFlag()).toBe(true);
      expect(flags()).toEqual([`ga-disable-${MEASUREMENT_ID}`]);
      expect(window.dataLayer).toBeUndefined();
      expect(window.gtag).toBeUndefined();
      expect(googleScripts()).toEqual([]);
      expect(initialisedMeasurementId()).toBeNull();
    });

    it.each([
      ['stop', (config?: Parameters<typeof stopGoogleTag>[0]) => stopGoogleTag(config)],
      ['hold', (config?: Parameters<typeof holdGoogleTag>[0]) => holdGoogleTag(config)],
    ])('%s sets nothing without a configuration, for a site that has Google Analytics off, or for a malformed Measurement ID', (_name, act) => {
      act();
      act(DISABLED_GOOGLE_ANALYTICS_CONFIG);
      act({ ...CONFIG, enabled: false });
      act({ ...CONFIG, measurementId: 'UA-12345-1' });
      act({ ...CONFIG, measurementId: '' });
      expect(flags()).toEqual([]);
    });

    it('starting the tag lifts it', () => {
      stopGoogleTag(CONFIG);
      grant();
      void ensureGoogleTagLoaded(CONFIG, PAGE);
      expect(disableFlag()).toBe(false);
      expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(true);
    });

    it('with a tag on the page it does what it always did, once', () => {
      grant();
      void ensureGoogleTagLoaded(CONFIG, PAGE);
      const before = consentCalls().length;
      stopGoogleTag(CONFIG);
      stopGoogleTag(CONFIG);
      expect(disableFlag()).toBe(true);
      expect(consentCalls().slice(before)).toEqual([['update', ANALYTICS_DENIED]]);
      expect(isGoogleTagSending(CONFIG)).toBe(false);
    });

    it('one page, one property: after the site is pointed at another one, both are off, and resuming lifts only the one this page started', () => {
      grant();
      void ensureGoogleTagLoaded(CONFIG, PAGE);
      const other = { ...CONFIG, measurementId: 'G-OTHER12345' };
      stopGoogleTag(other);
      expect(flags()).toEqual(['ga-disable-G-OTHER12345', `ga-disable-${MEASUREMENT_ID}`]);
      expect(disableFlag()).toBe(true);
      expect(disableFlag('G-OTHER12345')).toBe(true);
      resumeGoogleTag();
      expect(disableFlag()).toBe(false);
      expect(disableFlag('G-OTHER12345')).toBe(true);
    });
  });

  it('resume lifts the off switch and grants analytics storage again — only while the person still says yes', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    stopGoogleTag();
    resumeGoogleTag();
    expect(disableFlag()).toBe(false);
    expect(consentCalls().at(-1)).toEqual(['update', { analytics_storage: 'granted' }]);
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(true);

    stopGoogleTag();
    setAnalyticsConsent('denied');
    resumeGoogleTag();
    expect(disableFlag()).toBe(true);
    expect(consentCalls().at(-1)).toEqual(['update', ANALYTICS_DENIED]);
    expect(isGoogleTagSending(CONFIG)).toBe(false);
  });

  it('a resume that fails leaves the tag as it was: off, and not reported as sending', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    stopGoogleTag();
    const working = window.gtag;
    window.gtag = () => { throw new Error('tag exploded'); };
    expect(() => resumeGoogleTag()).not.toThrow();
    expect(disableFlag()).toBe(true);
    expect(isGoogleTagSending(CONFIG)).toBe(false);
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
    // Once the queue works again it resumes properly, with the grant.
    window.gtag = working;
    resumeGoogleTag();
    expect(disableFlag()).toBe(false);
    expect(isGoogleTagSending(CONFIG)).toBe(true);
    expect(consentCalls().at(-1)).toEqual(['update', { analytics_storage: 'granted' }]);
  });

  it('loading again for the same property resumes a stopped tag rather than loading twice', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    stopGoogleTag();
    void ensureGoogleTagLoaded(CONFIG, OTHER_PAGE);
    expect(tagScripts()).toHaveLength(1);
    expect(disableFlag()).toBe(false);
    expect(isGoogleTagSending(CONFIG)).toBe(true);
    expect(tagCalls().filter((call) => call[0] === 'config')).toHaveLength(1);
  });

  it('hold sets the off switch without touching consent, and resume lifts it', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    const before = consentCalls().length;
    holdGoogleTag();
    expect(disableFlag()).toBe(true);
    expect(isGoogleTagSending(CONFIG)).toBe(false);
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
    expect(consentCalls()).toHaveLength(before);
    resumeGoogleTag();
    expect(disableFlag()).toBe(false);
    expect(consentCalls()).toHaveLength(before);
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(true);
  });

  it('a hold does not weaken a stop: holding a stopped tag leaves consent denied until it is resumed', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    stopGoogleTag();
    holdGoogleTag();
    expect(consentCalls().at(-1)).toEqual(['update', ANALYTICS_DENIED]);
    resumeGoogleTag();
    expect(consentCalls().at(-1)).toEqual(['update', { analytics_storage: 'granted' }]);
  });
});

describe('cookies', () => {
  function setCookies(): void {
    for (const name of ['_ga', '_ga_TEST123456', '_gid', '_gat', '_gat_gtag_G_TEST123456', '_gac_G-TEST123456', 'wmpc_session', '_gallery', 'theme']) {
      document.cookie = `${name}=1; path=/`;
    }
  }

  it('removes Google Analytics\' cookies and nothing else', () => {
    setCookies();
    clearGoogleAnalyticsCookies();
    expect(cookieNames()).toEqual(['_gallery', 'theme', 'wmpc_session']);
  });

  it('leaves Google Ads\' cookies alone: they are kept under the advertising permission, and are Google Ads\' to remove', () => {
    // `_gac_gb_…` looks like Google Analytics' `_gac_<property>` and is not: Google's tag sets it for
    // Google Ads, like the `_gcl_…` cookies.
    const ads = ['_gac_gb_123456', '_gcl_au', '_gcl_aw', '_gcl_dc', '_gcl_gb'];
    for (const name of [...ads, '_ga', '_gac_G-TEST123456']) document.cookie = `${name}=1; path=/`;
    clearGoogleAnalyticsCookies();
    expect(cookieNames()).toEqual([...ads].sort());
  });

  it('applying a "no" stops the tag and removes the cookies', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    setCookies();
    setAnalyticsConsent('denied');
    applyGoogleTagConsent();
    expect(disableFlag()).toBe(true);
    expect(cookieNames()).toEqual(['_gallery', 'theme', 'wmpc_session']);
  });

  it('removes them as soon as the browser is used by someone who has not answered', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    setCookies();
    as(ACCOUNT);
    applyGoogleTagConsent();
    expect(disableFlag()).toBe(true);
    expect(cookieNames()).not.toContain('_ga');
  });

  it('keeps them while nobody is known yet (the session is still being restored), but sends nothing', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    setCookies();
    as(null);
    applyGoogleTagConsent();
    expect(cookieNames()).toContain('_ga');
    expect(disableFlag()).toBe(true);
    expect(sendGoogleTagEvent('page_view', {}, PAGE)).toBe(false);
  });

  it('keeps them while consent is granted', () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    setCookies();
    applyGoogleTagConsent();
    expect(cookieNames()).toContain('_ga');
    expect(disableFlag()).toBe(false);
  });
});

describe('DebugView', () => {
  it('is off unless this browser switched it on, and is a per-browser setting', () => {
    expect(isGoogleAnalyticsDebugEnabled()).toBe(false);
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(JSON.stringify(tagCalls())).not.toContain('debug_mode');
  });

  it('adds debug_mode to the configuration when switched on', () => {
    expect(setGoogleAnalyticsDebugEnabled(true)).toBe(true);
    expect(window.localStorage.getItem(GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY)).toBe('1');
    expect(isGoogleAnalyticsDebugEnabled()).toBe(true);
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(tagCalls().find((call) => call[0] === 'config')?.[2]).toMatchObject({ debug_mode: true, send_page_view: false });
    setGoogleAnalyticsDebugEnabled(false);
    expect(window.localStorage.getItem(GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY)).toBeNull();
  });

  it('is switched on by its own stored value only', () => {
    for (const value of ['0', 'true', 'yes', '', ' 1']) {
      window.localStorage.setItem(GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY, value);
      expect(isGoogleAnalyticsDebugEnabled()).toBe(false);
    }
    window.localStorage.setItem(GOOGLE_ANALYTICS_DEBUG_STORAGE_KEY, '1');
    expect(isGoogleAnalyticsDebugEnabled()).toBe(true);
  });

  it('does not load anything by itself', () => {
    setGoogleAnalyticsDebugEnabled(true);
    as('anon');
    expect(googleScripts()).toEqual([]);
  });
});

describe('Tag Manager mode', () => {
  const objects = () => tagCalls().filter((call) => call.length === 1 && typeof call[0] === 'object').map((call) => call[0] as Record<string, unknown>);

  it('loads the container instead of gtag.js, with consent set first and no config command', () => {
    grant();
    void ensureGoogleTagLoaded(GTM_CONFIG, PAGE);
    expect(tagScripts()).toHaveLength(1);
    expect(tagScripts()[0].src).toBe(`${GOOGLE_TAG_MANAGER_SCRIPT_URL}?id=${CONTAINER_ID}`);
    expect(consentCalls()).toEqual([['default', DENIED], ['update', { analytics_storage: 'granted' }]]);
    expect(tagCalls().some((call) => call[0] === 'config' || call[0] === 'js')).toBe(false);
    const pushed = objects();
    expect(pushed[0]).toEqual({ page_location: PAGE.location, page_referrer: PAGE.referrer, page_title: PAGE.title, wmpc_measurement_id: MEASUREMENT_ID });
    expect(pushed[1]).toMatchObject({ event: 'gtm.js' });
    expect(typeof pushed[1]['gtm.start']).toBe('number');
    // Consent is in the queue before the container starts.
    const order = tagCalls().map((call) => (call[0] === 'consent' ? 'consent' : (call[0] as Record<string, unknown>)?.event === 'gtm.js' ? 'start' : 'other'));
    expect(order.indexOf('consent')).toBeLessThan(order.indexOf('start'));
  });

  it('pushes events as data-layer objects, e-commerce data under `ecommerce`, the previous one cleared first', () => {
    grant();
    void ensureGoogleTagLoaded(GTM_CONFIG, PAGE);
    const before = objects().length;
    expect(sendGoogleTagEvent('purchase', { transaction_id: 'wmpc.abc', value: 30, currency: 'NGN', tax: 1, shipping: 2, items: [{ item_id: '5' }] }, OTHER_PAGE)).toBe(true);
    expect(sendGoogleTagEvent('login', { method: 'oauth' }, OTHER_PAGE)).toBe(true);
    expect(objects().slice(before)).toEqual([
      { ecommerce: null },
      {
        event: 'purchase',
        page_location: OTHER_PAGE.location,
        page_referrer: OTHER_PAGE.referrer,
        page_title: OTHER_PAGE.title,
        ecommerce: { transaction_id: 'wmpc.abc', value: 30, currency: 'NGN', tax: 1, shipping: 2, items: [{ item_id: '5' }] },
      },
      { event: 'login', page_location: OTHER_PAGE.location, page_referrer: OTHER_PAGE.referrer, page_title: OTHER_PAGE.title, method: 'oauth' },
    ]);
    expect(sentEvents()).toEqual([]);
  });

  it('sets the page for later events as a data-layer object, not as a gtag command', () => {
    grant();
    void ensureGoogleTagLoaded(GTM_CONFIG, PAGE);
    const before = tagCalls().length;
    setGoogleTagPage(OTHER_PAGE);
    expect(tagCalls().slice(before).map((call) => [...call])).toEqual([[{ page_location: OTHER_PAGE.location, page_referrer: OTHER_PAGE.referrer, page_title: OTHER_PAGE.title }]]);
    expect(tagCalls().some((call) => call[0] === 'set')).toBe(false);
  });

  it('stop still sets the off switch and denies consent', () => {
    grant();
    void ensureGoogleTagLoaded(GTM_CONFIG, PAGE);
    stopGoogleTag();
    expect(disableFlag()).toBe(true);
    expect(consentCalls().at(-1)).toEqual(['update', ANALYTICS_DENIED]);
    expect(sendGoogleTagEvent('login', { method: 'oauth' }, PAGE)).toBe(false);
  });

  it('does not apply the DebugView switch', () => {
    setGoogleAnalyticsDebugEnabled(true);
    grant();
    void ensureGoogleTagLoaded(GTM_CONFIG, PAGE);
    expect(JSON.stringify(tagCalls())).not.toContain('debug_mode');
  });

  it('a container is not swapped in on a page that already loaded gtag.js', async () => {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(await ensureGoogleTagLoaded(GTM_CONFIG, PAGE)).toBe(false);
    expect(tagScripts()).toHaveLength(1);
    expect(tagScripts()[0].src).toContain('/gtag/js');
  });
});
