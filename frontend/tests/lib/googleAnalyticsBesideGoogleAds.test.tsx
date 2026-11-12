import { useSyncExternalStore } from 'react';
import { act, render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GoogleAds from '@/components/marketing/GoogleAds';
import cartReducer, { addToCart, removeItem } from '@/store/cartSlice';
import { GOOGLE_ADS_EVENTS, type GoogleAdsConfig, type GoogleAdsEventConfig } from '@/lib/googleAds/events';
import { googleAdsMiddleware } from '@/lib/googleAds/middleware';
import { resetGoogleAdsSyncForTests } from '@/lib/googleAds/sync';
import {
  applyGoogleAdsConsent,
  ensureGoogleTagLoaded as ensureGoogleAdsTagLoaded,
  resetGoogleAdsForTests,
  setGoogleAdsRuntimeConfig,
  trackGoogleAdsEvent,
} from '@/lib/googleAds/tag';
import { resetMarketingConsentForTests, setMarketingConsent, setMarketingConsentSubject } from '@/lib/metaPixel/consent';
import { cartObserverMiddleware, setCartObserver } from '@/lib/analytics/cartObserver';
import { setAnalyticsConsent } from '@/lib/analytics/consent';
import {
  CONSENT_GUARD_LIMIT,
  CONSENT_GUARD_WINDOW_MS,
  GOOGLE_ANALYTICS_TAG_GROUP,
  ensureGoogleTagLoaded,
  hasConsentGuardStoodDown,
  holdGoogleTag,
  resumeGoogleTag,
  sendGoogleTagEvent,
  setGoogleTagPage,
  stopGoogleTag,
} from '@/lib/analytics/gtag';
import { observeCartChange, observeCartRestored } from '@/lib/analytics/observers';
import { enterPage, setAnalyticsCartReader, setAnalyticsState, trackLogin } from '@/lib/analytics/tracker';
import {
  CONFIG, GTM_CONFIG, MEASUREMENT_ID, ORIGIN, allow, as, clearCookies, cookieNames, consentCalls, disableFlag, grant,
  resetGoogleAnalytics, settle, stubApi, tagCalls,
} from './googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// Google Analytics beside Google Ads: two integrations, one Google tag.
//
// Both write to the same queue (`window.dataLayer`), under different
// permissions: Google Ads under "advertising measurement", Google Analytics
// under "analytics". Google Ads' code (lib/googleAds, from main) is used here
// exactly as it is — its real component and its real tag module — and is not
// changed by this integration. What is checked is that, on the shared queue:
//
//   • analytics storage follows the analytics choice, although Google Ads
//     writes that setting too, from the advertising choice;
//   • Google Analytics writes nothing that is Google Ads' to decide;
//   • neither integration's events are delivered to the other's destination;
//   • stopping or withdrawing one leaves the other as it was.
//
// WHAT THIS CANNOT SHOW. Google's tag is Google's code and is not loaded
// here. `GoogleTagModel` below stands in for it and follows Google's
// documentation of gtag.js as this integration relies on it:
//   - consent: an `update` outranks a `default`; a type nobody set counts as
//     granted. (A second reading, "the latest command wins", is also run.)
//   - routing: `config` with `groups` puts a destination in those groups
//     only; without, in `default`. An event with `send_to` goes to the
//     destinations or groups it names; without, to `default`.
//   - `set` is global; `window['ga-disable-<id>']` stops one property.
// That the real tag behaves this way has to be confirmed in a browser with
// both integrations switched on (docs/integrations/google-analytics-verification.md).
// ---------------------------------------------------------------------------

const ADS_ID = 'AW-123456789';
const CONSENT_TYPES = ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage'] as const;
type ConsentType = (typeof CONSENT_TYPES)[number];
type ConsentState = Record<ConsentType, string>;

interface Hit {
  to: string;
  name: string;
  params: Record<string, unknown>;
  consent: ConsentState;
}

class GoogleTagModel {
  readonly hits: Hit[] = [];
  readonly processed: unknown[][] = [];
  loaded = false;
  private readonly defaults: Partial<ConsentState> = {};
  private readonly updates: Partial<ConsentState> = {};
  private readonly latest: Partial<ConsentState> = {};
  private readonly targets = new Map<string, { groups: string[]; config: Record<string, unknown> }>();
  private globals: Record<string, unknown> = {};

  constructor(private readonly options: { consent?: 'update-outranks-default' | 'latest-wins'; ignoreRepeatedConfig?: boolean } = {}) {}

  /** Google's script arrives: work through what is queued, then follow every push — after it has been appended. */
  load(): void {
    const queue = (window.dataLayer = Array.isArray(window.dataLayer) ? window.dataLayer : []) as unknown[];
    for (const entry of [...queue]) this.process(entry);
    const inner = queue.push;
    const model = this;
    queue.push = function push(...entries: unknown[]): number {
      const length = inner.apply(queue, entries);
      for (const entry of entries) model.process(entry);
      return length;
    };
    this.loaded = true;
  }

  consent(): ConsentState {
    const state = {} as ConsentState;
    for (const type of CONSENT_TYPES) {
      state[type] = this.options.consent === 'latest-wins'
        ? this.latest[type] ?? 'granted'
        : this.updates[type] ?? this.defaults[type] ?? 'granted';
    }
    return state;
  }

  hitsTo(destination: string): Hit[] {
    return this.hits.filter((hit) => hit.to === destination);
  }

  groupsOf(destination: string): string[] | undefined {
    return this.targets.get(destination)?.groups;
  }

  configOf(destination: string): Record<string, unknown> | undefined {
    return this.targets.get(destination)?.config;
  }

  private process(entry: unknown): void {
    // Google's tag reads `arguments` objects only; anything else on the queue is not a command.
    if (Object.prototype.toString.call(entry) !== '[object Arguments]') return;
    const command = Array.from(entry as ArrayLike<unknown>);
    this.processed.push(command);
    const [verb, first, second] = command;
    if (verb === 'consent' && (first === 'default' || first === 'update')) {
      for (const type of CONSENT_TYPES) {
        const value = (second as Record<string, unknown>)[type];
        if (typeof value !== 'string') continue;
        (first === 'default' ? this.defaults : this.updates)[type] = value;
        this.latest[type] = value;
      }
    } else if (verb === 'config' && typeof first === 'string') {
      if (this.targets.has(first) && this.options.ignoreRepeatedConfig) return;
      const { groups, ...config } = (second ?? {}) as Record<string, unknown>;
      this.targets.set(first, { groups: groups === undefined ? ['default'] : ([] as unknown[]).concat(groups).map(String), config });
    } else if (verb === 'set') {
      if (typeof first === 'string') this.globals = { ...this.globals, [first]: second };
      else this.globals = { ...this.globals, ...(first as Record<string, unknown>) };
    } else if (verb === 'event' && typeof first === 'string') {
      const { send_to: sendTo, ...params } = (second ?? {}) as Record<string, unknown>;
      const destinations = new Set<string>();
      if (sendTo === undefined) {
        for (const [id, target] of this.targets) if (target.groups.includes('default')) destinations.add(id);
      } else {
        for (const named of ([] as unknown[]).concat(sendTo).map(String)) {
          const id = named.split('/')[0];
          if (this.targets.has(id)) destinations.add(id);
          for (const [other, target] of this.targets) if (target.groups.includes(named)) destinations.add(other);
        }
      }
      for (const id of destinations) {
        if ((window as unknown as Record<string, unknown>)[`ga-disable-${id}`] === true) continue;
        this.hits.push({ to: id, name: first, params: { ...this.globals, ...this.targets.get(id)?.config, ...params }, consent: this.consent() });
      }
    }
  }
}

const adsServer = vi.hoisted(() => ({ config: { enabled: false } as unknown }));
const route = vi.hoisted(() => ({ pathname: '/', listeners: new Set<() => void>() }));

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(async (url: string) => {
      if (url === '/analytics/google-ads/config') return { data: { data: adsServer.config } };
      throw new Error(`unexpected GET ${url}`);
    }),
    post: vi.fn(async () => ({ data: { data: { events: [] } } })),
  },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => useSyncExternalStore(
    (listener: () => void) => { route.listeners.add(listener); return () => { route.listeners.delete(listener); }; },
    () => route.pathname,
  ),
}));

function adsConfig(overrides: Partial<Extract<GoogleAdsConfig, { enabled: true }>> = {}): Extract<GoogleAdsConfig, { enabled: true }> {
  const events = Object.fromEntries(GOOGLE_ADS_EVENTS.map((key) => [key, { enabled: true, label: key === 'page_view' ? '' : `${key}_label` }])) as GoogleAdsEventConfig;
  return {
    enabled: true, conversionId: ADS_ID, googleTagId: ADS_ID, tagManagerId: '',
    remarketing: true, enhancedConversions: false, testMode: false, crossDomains: [],
    consent: { adStorage: true, analyticsStorage: true, adUserData: true, adPersonalization: true }, events, ...overrides,
  };
}

/** The visitor's answer to the advertising question (nobody is signed in in this file). */
function answerAdvertising(choice: 'granted' | 'denied'): void {
  setMarketingConsentSubject('anon');
  setMarketingConsent(choice);
}

const store = () => configureStore({
  reducer: { auth: (state = { hasInitialized: true, isLoading: false, isAuthenticated: false, user: null }) => state },
});

/** Mount Google Ads' real component, as app/Providers.tsx does, and let its configuration arrive. */
async function mountGoogleAds(): Promise<void> {
  render(<Provider store={store()}><GoogleAds /></Provider>);
  await act(async () => { await settle(); });
}

/** Google Ads' component sees the new page (its effect runs), then — as in the app, where it is mounted later — Google Analytics does. */
async function goTo(pathname: string, order: 'ads-first' | 'analytics-first' = 'ads-first'): Promise<void> {
  const adsSeesIt = () => act(() => { route.pathname = pathname; for (const listener of [...route.listeners]) listener(); });
  if (order === 'ads-first') { adsSeesIt(); enterPage(pathname, ''); } else { enterPage(pathname, ''); adsSeesIt(); }
  await act(async () => { await settle(); });
}

/** The commands on the queue that only Google Analytics writes. */
function fromAnalytics(): unknown[][] {
  return tagCalls().filter((call) => (
    (call[0] === 'config' && call[1] === MEASUREMENT_ID)
    || (call[0] === 'event' && (call[2] as Record<string, unknown> | undefined)?.send_to === MEASUREMENT_ID)
  ));
}

const analyticsUpdates = () => consentCalls().filter(([kind, settings]) => kind === 'update' && Object.keys(settings).join() === 'analytics_storage');
const allFourUpdates = () => consentCalls().filter(([kind, settings]) => kind === 'update' && Object.keys(settings).length === 4);

let library: GoogleTagModel;

beforeEach(() => {
  resetGoogleAnalytics();
  resetGoogleAdsForTests();
  resetGoogleAdsSyncForTests();
  resetMarketingConsentForTests();
  adsServer.config = { enabled: false };
  route.pathname = '/';
  route.listeners.clear();
  stubApi();
  library = new GoogleTagModel();
});

afterEach(() => {
  setCartObserver(null);
  setAnalyticsCartReader(null);
  resetGoogleAdsSyncForTests();
  resetGoogleAdsForTests();
  resetMarketingConsentForTests();
  resetGoogleAnalytics();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('why this is needed: what Google Ads writes to the shared queue', () => {
  it('writes all four consent settings on every page — analytics storage among them — also while Google Ads is switched off', async () => {
    await mountGoogleAds();
    const afterMount = allFourUpdates().length;
    expect(afterMount).toBeGreaterThanOrEqual(1);
    await goTo('/products');
    await goTo('/cart');
    expect(allFourUpdates().length).toBe(afterMount + 2);
    for (const [, settings] of allFourUpdates()) {
      expect(settings).toEqual({ ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    }
    // Nobody allowed analytics here, so Google Analytics has added nothing at all.
    expect(tagCalls().every((call) => call[0] === 'consent' || call[0] === 'set')).toBe(true);
    expect(analyticsUpdates()).toEqual([]);
  });

  it('sends its events without naming a destination, so Google\'s tag delivers them to every destination in its default group', async () => {
    answerAdvertising('granted');
    setGoogleAdsRuntimeConfig(adsConfig());
    window.gtag = function gtag() { (window.dataLayer as unknown[]).push(arguments); }; // eslint-disable-line prefer-rest-params
    trackGoogleAdsEvent('view_item', { items: [{ item_id: '5', item_name: 'Red shoes', quantity: 1 }] });
    const events = tagCalls().filter((call) => call[0] === 'event');
    expect(events.map((call) => [call[1], (call[2] as Record<string, unknown>).send_to])).toEqual([
      ['view_item', undefined],
      ['conversion', `${ADS_ID}/view_item_label`],
    ]);
  });
});

describe.each([
  ['Google\'s script loads after Google Analytics has started (the usual order)', 'late'],
  ['Google\'s script is already on the page', 'early'],
] as const)('analytics storage follows the analytics choice — %s', (_label, scriptArrives) => {
  async function start(): Promise<void> {
    if (scriptArrives === 'early') library.load();
    await mountGoogleAds();
    allow();
    await goTo('/products');
    if (scriptArrives === 'late') library.load();
  }

  it.each(['ads-first', 'analytics-first'] as const)('Google Ads switched off: measured with analytics storage granted on every page (%s on each navigation)', async (order) => {
    await start();
    expect(library.consent().analytics_storage).toBe('granted');
    // Google Ads had written its settings before (updates only): the page's one default is still queued, ahead of the grant.
    const kinds = consentCalls().map(([kind, settings]) => `${kind}:${Object.keys(settings).length}`);
    expect(kinds.filter((kind) => kind.startsWith('default'))).toEqual(['default:4']);
    expect(kinds.indexOf('default:4')).toBeGreaterThan(kinds.indexOf('update:4'));
    expect(kinds[kinds.indexOf('default:4') + 1]).toBe('update:1');
    for (const pathname of ['/cart', '/search', '/products/5', '/', '/checkout']) {
      await goTo(pathname, order);
      // At rest on the page: whatever Google's tag sends by itself from here is sent with analytics storage granted.
      expect(library.consent().analytics_storage, pathname).toBe('granted');
    }
    const hits = library.hitsTo(MEASUREMENT_ID);
    expect(hits.map((hit) => hit.name)).toEqual(['page_view', 'page_view', 'page_view', 'page_view', 'page_view', 'page_view']);
    for (const hit of hits) expect(hit.consent.analytics_storage, String(hit.params.page_location)).toBe('granted');
    // Advertising was never allowed: those three stay denied throughout.
    for (const hit of hits) expect([hit.consent.ad_storage, hit.consent.ad_user_data, hit.consent.ad_personalization]).toEqual(['denied', 'denied', 'denied']);
  });

  it('Google Ads switched on, advertising refused: the same', async () => {
    adsServer.config = adsConfig();
    answerAdvertising('denied');
    await start();
    await goTo('/cart');
    trackLogin('password');
    await goTo('/search', 'analytics-first');
    expect(library.consent()).toEqual({ ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    expect(library.hitsTo(MEASUREMENT_ID).map((hit) => [hit.name, hit.consent.analytics_storage])).toEqual([
      ['page_view', 'granted'], ['page_view', 'granted'], ['login', 'granted'], ['page_view', 'granted'],
    ]);
    // Google Ads loaded nothing and sent nothing.
    expect(library.hitsTo(ADS_ID)).toEqual([]);
    expect(document.getElementById('wmpc-google-tag')).toBeNull();
  });

  it('Google Ads switched on and allowed, with its own "analytics storage" box unticked: still granted, and the advertising settings are Google Ads\' own', async () => {
    adsServer.config = adsConfig({ consent: { adStorage: true, analyticsStorage: false, adUserData: true, adPersonalization: false } });
    answerAdvertising('granted');
    await start();
    await goTo('/cart');
    await goTo('/search', 'analytics-first');
    // Google Ads keeps writing "denied" for analytics storage…
    expect(allFourUpdates().at(-1)?.[1]).toMatchObject({ ad_storage: 'granted', analytics_storage: 'denied', ad_user_data: 'granted', ad_personalization: 'denied' });
    // …and what holds on the page is each integration's own decision.
    expect(library.consent()).toEqual({ ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'denied', analytics_storage: 'granted' });
    for (const hit of library.hitsTo(MEASUREMENT_ID)) expect(hit.consent.analytics_storage).toBe('granted');
  });

  it('a person who allowed advertising and not analytics: Google Analytics adds nothing to the queue, whatever Google Ads grants', async () => {
    adsServer.config = adsConfig();
    answerAdvertising('granted');
    if (scriptArrives === 'early') library.load();
    await mountGoogleAds();
    as('anon');
    setAnalyticsState({ config: CONFIG, permitted: false });
    await goTo('/products');
    document.getElementById('wmpc-google-tag')?.dispatchEvent(new Event('load'));
    await act(async () => { await settle(); });
    if (scriptArrives === 'late') library.load();
    await goTo('/cart');
    // Google Ads is running, and grants analytics storage from the advertising choice (its box is ticked by default)…
    expect(library.hitsTo(ADS_ID).map((hit) => hit.name)).toContain('page_view');
    expect(allFourUpdates().at(-1)?.[1]).toMatchObject({ analytics_storage: 'granted' });
    // …and Google Analytics has no say and says nothing: no setting, no configuration, no event, no script.
    // The one thing it does is local to the page: Google's off switch for its property is set.
    expect(disableFlag()).toBe(true);
    expect(analyticsUpdates()).toEqual([]);
    expect(fromAnalytics()).toEqual([]);
    expect(consentCalls().filter(([kind]) => kind === 'default')).toHaveLength(1);
    expect(library.groupsOf(MEASUREMENT_ID)).toBeUndefined();
    expect(library.hitsTo(MEASUREMENT_ID)).toEqual([]);
    expect(document.getElementById('wmpc-google-tag-script')).toBeNull();
  });
});

describe('analytics storage stays granted between pages', () => {
  it('when Google Ads\' settings arrive after the first page view, the page is not left with analytics storage denied', async () => {
    allow();
    enterPage('/products', '');
    library.load();
    expect(library.consent().analytics_storage).toBe('granted');
    // Google Ads' component mounts and its configuration arrives late: it writes its settings now.
    await mountGoogleAds();
    expect(allFourUpdates().length).toBeGreaterThanOrEqual(1);
    expect(library.consent().analytics_storage).toBe('granted');
    // The last word on the queue about analytics storage is Google Analytics'.
    expect(consentCalls().filter(([, settings]) => 'analytics_storage' in settings).at(-1)).toEqual(['update', { analytics_storage: 'granted' }]);
  });

  it('when the visitor answers the advertising question — either way — while being measured', async () => {
    adsServer.config = adsConfig({ consent: { adStorage: true, analyticsStorage: false, adUserData: true, adPersonalization: true } });
    await mountGoogleAds();
    allow();
    await goTo('/products');
    library.load();
    await act(async () => { answerAdvertising('denied'); await settle(); });
    expect(library.consent()).toMatchObject({ ad_storage: 'denied', analytics_storage: 'granted' });
    await act(async () => { answerAdvertising('granted'); await settle(); });
    expect(library.consent()).toMatchObject({ ad_storage: 'granted', analytics_storage: 'granted' });
  });

  it.each(['update-outranks-default', 'latest-wins'] as const)('when Google Ads loads later and queues its own default (reading of Google\'s rules: %s)', async (reading) => {
    library = new GoogleTagModel({ consent: reading });
    allow();
    enterPage('/products', '');
    library.load();
    answerAdvertising('granted');
    void ensureGoogleAdsTagLoaded(adsConfig({ consent: { adStorage: true, analyticsStorage: false, adUserData: true, adPersonalization: true } }));
    await settle();
    // Two defaults are now queued — Google Analytics' and Google Ads' — and under either reading the page ends up right.
    expect(consentCalls().filter(([kind]) => kind === 'default')).toHaveLength(2);
    expect(library.consent()).toEqual({ ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
  });
});

describe('Google Analytics writes nothing that is Google Ads\' to decide', () => {
  it('queues no default of its own when Google Ads queued one first, and never names an advertising setting', async () => {
    answerAdvertising('granted');
    void ensureGoogleAdsTagLoaded(adsConfig());
    document.getElementById('wmpc-google-tag')?.dispatchEvent(new Event('load'));
    await settle();
    library.load();
    const before = tagCalls().length;

    allow();
    enterPage('/products', '');
    enterPage('/pharmacy/medicines/55', '');   // excluded area: stopped
    enterPage('/cart', '');                    // resumed
    setAnalyticsConsent('denied');             // withdrawn
    setAnalyticsState({ config: CONFIG, permitted: false });
    await settle();

    const added = tagCalls().slice(before);
    expect(added.filter((call) => call[0] === 'consent' && call[1] === 'default')).toEqual([]);
    const consentAdded = added.filter((call) => call[0] === 'consent').map((call) => call[2]);
    expect(consentAdded).toEqual([
      { analytics_storage: 'granted' }, { analytics_storage: 'denied' }, { analytics_storage: 'granted' }, { analytics_storage: 'denied' },
    ]);
    for (const call of added) {
      if (call[0] === 'consent') expect(Object.keys(call[2] as object)).toEqual(['analytics_storage']);
      expect(call[0]).not.toBe('set');
    }
    // What Google Ads granted is still granted.
    expect(library.consent()).toEqual({ ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'denied' });
  });

  it('when it is first on the page, its one default denies everything, and Google Ads\' later grant stands', async () => {
    allow();
    enterPage('/products', '');
    library.load();
    expect(consentCalls()[0]).toEqual(['default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' }]);
    expect(library.consent()).toEqual({ ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    answerAdvertising('granted');
    setGoogleAdsRuntimeConfig(adsConfig());
    await settle();
    enterPage('/pharmacy/medicines/55', '');
    enterPage('/cart', '');
    await settle();
    expect(library.consent()).toEqual({ ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
  });

  it('never uses a global `set`: Google Ads is not handed the sanitised address in place of the real one', async () => {
    adsServer.config = adsConfig();
    answerAdvertising('granted');
    allow();
    enterPage('/dashboard/invoices/812345', '?token=abc');
    library.load();
    await mountGoogleAds();
    await goTo('/forum/778899');
    await goTo('/products/5');
    // The only `set` on the queue is Google Ads' own switch.
    const sets = tagCalls().filter((call) => call[0] === 'set');
    expect(sets.length).toBeGreaterThanOrEqual(2);
    for (const call of sets) expect(call[1]).toBe('allow_ad_personalization_signals');
    // What Google Ads reports about the page is its own business: nothing of Google Analytics' is mixed into it.
    const toAds = library.hitsTo(ADS_ID);
    expect(toAds.filter((hit) => hit.name === 'page_view').map((hit) => hit.params.page_path)).toEqual(['/', '/forum/778899', '/products/5']);
    for (const hit of toAds) {
      expect(hit.params).not.toHaveProperty('page_location');
      expect(hit.params).not.toHaveProperty('page_title');
      expect(hit.params).not.toHaveProperty('page_referrer');
      expect(hit.params).not.toHaveProperty('allow_google_signals');
    }
    // Google Analytics' own hits carry the sanitised address, each its own.
    expect(library.hitsTo(MEASUREMENT_ID).map((hit) => hit.params.page_location)).toEqual([
      `${ORIGIN}/dashboard/invoices/[id]`, `${ORIGIN}/forum/[topicId]`, `${ORIGIN}/products/5`,
    ]);
  });
});

describe('each integration\'s events reach its own destination', () => {
  async function bothRunning(): Promise<void> {
    adsServer.config = adsConfig();
    answerAdvertising('granted');
    allow();
    enterPage('/products', '');
    library.load();
    await mountGoogleAds();
    await goTo('/products/5');
  }

  it('Google Analytics is configured in a group of its own, Google Ads in the default group', async () => {
    await bothRunning();
    expect(library.groupsOf(MEASUREMENT_ID)).toEqual([GOOGLE_ANALYTICS_TAG_GROUP]);
    expect(GOOGLE_ANALYTICS_TAG_GROUP).not.toBe('default');
    expect(library.groupsOf(ADS_ID)).toEqual(['default']);
    // Every configuration Google Analytics hands over says so — a later one must not move it into the default group.
    const configs = tagCalls().filter((call) => call[0] === 'config' && call[1] === MEASUREMENT_ID);
    expect(configs.length).toBeGreaterThanOrEqual(2);
    for (const call of configs) expect((call[2] as Record<string, unknown>).groups).toBe(GOOGLE_ANALYTICS_TAG_GROUP);
  });

  it('what Google Ads sends is delivered to Google Ads only; what Google Analytics sends, to Google Analytics only', async () => {
    await bothRunning();
    trackGoogleAdsEvent('view_item', { value: 1500, currency: 'NGN', items: [{ item_id: '5', item_name: 'Malaria tablets', quantity: 1, vendor_id: '9' }] });
    trackGoogleAdsEvent('search', { search_term: 'someone@example.com' });
    trackGoogleAdsEvent('add_to_cart', { items: [{ item_id: '5', item_name: 'Malaria tablets', quantity: 2 }] });
    trackLogin('password');
    await goTo('/cart');

    const toAnalytics = library.hitsTo(MEASUREMENT_ID);
    const toAds = library.hitsTo(ADS_ID);
    // Google Analytics received exactly what this integration sent — nothing of Google Ads'.
    expect(toAnalytics.map((hit) => hit.name)).toEqual(['page_view', 'page_view', 'login', 'page_view']);
    expect(JSON.stringify(toAnalytics)).not.toMatch(/Malaria|someone@example\.com|vendor_id|page_path/);
    // Google Ads received its own events (and their conversions) — nothing of Google Analytics'.
    expect(toAds.map((hit) => hit.name)).toEqual(['page_view', 'page_view', 'view_item', 'conversion', 'search', 'conversion', 'add_to_cart', 'conversion', 'page_view']);
    expect(toAds.some((hit) => hit.name === 'login')).toBe(false);
    expect(JSON.stringify(toAds)).not.toContain(MEASUREMENT_ID);
    // Every event of this integration names its destination.
    for (const call of tagCalls().filter((entry) => entry[0] === 'event')) {
      const sendTo = (call[2] as Record<string, unknown>).send_to;
      if (call[1] === 'login' || (call[2] as Record<string, unknown>).page_location !== undefined) expect(sendTo).toBe(MEASUREMENT_ID);
    }
  });

  it('inside an excluded area Google Analytics is stopped — and does not stop Google Ads', async () => {
    await bothRunning();
    const before = { analytics: library.hitsTo(MEASUREMENT_ID).length, ads: library.hitsTo(ADS_ID).length };
    await goTo('/pharmacy/medicines/55');
    trackGoogleAdsEvent('view_item', { items: [{ item_id: '55', item_name: 'Malaria tablets', quantity: 1 }] });
    trackLogin('password');
    await settle();
    expect(disableFlag()).toBe(true);
    expect(library.hitsTo(MEASUREMENT_ID).length).toBe(before.analytics);
    // Google Ads has its own rules for this page (it has no excluded areas); this integration neither sends for it nor silences it.
    expect(library.hitsTo(ADS_ID).slice(before.ads).map((hit) => hit.name)).toEqual(['page_view', 'view_item', 'conversion']);
    expect(library.consent()).toEqual({ ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'denied' });
    // Even an event that named Google Analytics outright would go nowhere here.
    window.gtag?.('event', 'view_item', { send_to: MEASUREMENT_ID });
    window.gtag?.('event', 'view_item', { send_to: GOOGLE_ANALYTICS_TAG_GROUP });
    expect(library.hitsTo(MEASUREMENT_ID).length).toBe(before.analytics);
  });

  it('if Google\'s tag ignores a repeated configuration, each event still carries its own page, and the configuration keeps a sanitised one', async () => {
    library = new GoogleTagModel({ ignoreRepeatedConfig: true });
    allow();
    enterPage('/dashboard/invoices/812345', '?token=abc');
    library.load();
    enterPage('/forum/778899', '');
    enterPage('/communities/31', '');
    expect(library.hitsTo(MEASUREMENT_ID).map((hit) => hit.params.page_location)).toEqual([
      `${ORIGIN}/dashboard/invoices/[id]`, `${ORIGIN}/forum/[topicId]`, `${ORIGIN}/communities/[id]`,
    ]);
    expect(library.configOf(MEASUREMENT_ID)).toMatchObject({ page_location: `${ORIGIN}/dashboard/invoices/[id]`, send_page_view: false });
    expect(library.groupsOf(MEASUREMENT_ID)).toEqual([GOOGLE_ANALYTICS_TAG_GROUP]);
    expect(JSON.stringify(library.hitsTo(MEASUREMENT_ID))).not.toMatch(/812345|778899|communities\/31|token/);
  });
});

describe('on the way into an excluded area', () => {
  it('Google Analytics grants nothing, although Google Ads has just taken analytics storage away', async () => {
    adsServer.config = adsConfig();
    answerAdvertising('denied');
    await mountGoogleAds();
    allow();
    await goTo('/products');
    library.load();
    const before = tagCalls().length;
    // Google Ads writes its settings (all four denied), then Google Analytics finds the page excluded.
    await goTo('/pharmacy/medicines/55');
    const mine = tagCalls().slice(before).filter((call) => (
      (call[0] === 'consent' && Object.keys(call[2] as object).join() === 'analytics_storage') || (call[0] === 'config' && call[1] === MEASUREMENT_ID)
    ));
    // One denial, then the bare origin as the page — and no grant in between, not even for a moment.
    expect(mine.map((call) => (call[0] === 'consent' ? (call[2] as Record<string, string>).analytics_storage : call[0]))).toEqual(['denied', 'config']);
    expect((mine[1][2] as Record<string, unknown>).page_location).toBe(`${ORIGIN}/`);
    expect(library.consent().analytics_storage).toBe('denied');
    expect(disableFlag()).toBe(true);
    expect(library.hitsTo(MEASUREMENT_ID).map((hit) => hit.params.page_location)).toEqual([`${ORIGIN}/products`]);
  });
});

describe('if Google\'s tag, on the page for Google Ads, would measure for the Google Analytics property as well', () => {
  // Not a set-up this integration supports (the runbook says how to avoid it) — but it can happen
  // without anyone touching this code: Google Ads' "Google tag ID" accepts a `G-` id, Google's own
  // settings can combine two tags into one, and a Tag Manager container can hold anything. Whatever
  // put the property on the page, Google's off switch for it must hold where Google Analytics may
  // not measure. Here Google Ads is given the property's own id as its Google tag ID.
  const LINE = { items: [{ item_id: '55', item_name: 'Malaria tablets', quantity: 1, vendor_id: '9' }] };
  /** What Google Analytics itself put on the queue (here Google Ads configures the same id, without a group). */
  const ours = () => tagCalls().filter((call) => (
    (call[0] === 'config' && (call[2] as Record<string, unknown> | undefined)?.groups === GOOGLE_ANALYTICS_TAG_GROUP)
    || (call[0] === 'event' && (call[2] as Record<string, unknown> | undefined)?.send_to === MEASUREMENT_ID)
  ));
  async function googleAdsLoaded(): Promise<void> {
    adsServer.config = adsConfig({ googleTagId: MEASUREMENT_ID });
    answerAdvertising('granted');
    await mountGoogleAds();
    document.getElementById('wmpc-google-tag')?.dispatchEvent(new Event('load'));
    await act(async () => { await settle(); });
    library.load();
  }

  it('the fixture: on a site that does not use Google Analytics, Google Ads\' events do reach that property', async () => {
    await googleAdsLoaded();
    await goTo('/pharmacy/medicines/55');
    trackGoogleAdsEvent('view_item', LINE);
    expect(library.groupsOf(MEASUREMENT_ID)).toEqual(['default']);
    expect(library.hitsTo(MEASUREMENT_ID).map((hit) => hit.name)).toEqual(['page_view', 'page_view', 'view_item']);
    expect(disableFlag()).toBeUndefined();
  });

  it.each([
    ['has not answered the analytics question', () => as('anon')],
    ['refused analytics', () => { as('anon'); setAnalyticsConsent('denied'); }],
  ])('a person who %s: nothing reaches the property, and Google Ads is not held back', async (_label, arrange) => {
    arrange();
    setAnalyticsState({ config: CONFIG, permitted: false });
    enterPage('/', '');
    await googleAdsLoaded();
    await goTo('/products');
    await goTo('/pharmacy/medicines/55');
    trackGoogleAdsEvent('view_item', LINE);
    expect(library.hitsTo(MEASUREMENT_ID)).toEqual([]);
    expect(library.hitsTo(ADS_ID).map((hit) => hit.name)).toEqual(['page_view', 'page_view', 'page_view', 'view_item', 'conversion']);
    // Google Analytics itself has added nothing to the queue.
    expect(ours()).toEqual([]);
    expect(analyticsUpdates()).toEqual([]);
  });

  it('a person who allowed analytics, on a direct visit to an excluded page — where Google Analytics never starts: nothing reaches the property', async () => {
    allow();
    route.pathname = '/pharmacy/medicines/55';
    enterPage('/pharmacy/medicines/55', '');
    await googleAdsLoaded();
    trackGoogleAdsEvent('view_item', LINE);
    expect(library.hitsTo(MEASUREMENT_ID)).toEqual([]);
    expect(library.hitsTo(ADS_ID).map((hit) => hit.name)).toEqual(['page_view', 'view_item', 'conversion']);
    expect(ours()).toEqual([]);
    expect(analyticsUpdates()).toEqual([]);
  });

  it('a person who allowed analytics, moving from a measured page into an excluded area: nothing more reaches the property', async () => {
    allow();
    enterPage('/', '');
    await googleAdsLoaded();
    await goTo('/products');
    const before = library.hitsTo(MEASUREMENT_ID).length;
    expect(before).toBeGreaterThan(0);
    await goTo('/pharmacy/medicines/55');
    trackGoogleAdsEvent('view_item', LINE);
    await goTo('/health/consultations/9');
    expect(library.hitsTo(MEASUREMENT_ID).length).toBe(before);
    expect(JSON.stringify(library.hitsTo(MEASUREMENT_ID))).not.toMatch(/Malaria|pharmacy|health/);
  });

  it('a product page being checked against the pharmacy records, on a direct visit: nothing reaches the property until the answer is in — and nothing at all for a pharmacy product', async () => {
    stubApi({ restricted: [55] });
    allow();
    route.pathname = '/products/55';
    enterPage('/products/55', '');
    await googleAdsLoaded();
    trackGoogleAdsEvent('view_item', LINE);
    await act(async () => { await settle(); });
    expect(library.hitsTo(MEASUREMENT_ID)).toEqual([]);
    expect(disableFlag()).toBe(true);
  });
});

describe('one cart, two observers', () => {
  /** The store's own chain, in the order of store/index.ts. */
  function shop() {
    const created = configureStore({
      reducer: { cart: cartReducer },
      middleware: (getDefault) => getDefault().concat(googleAdsMiddleware, cartObserverMiddleware),
    });
    // What components/analytics/GoogleAnalytics.tsx registers once Google Analytics is on.
    setCartObserver({ onChange: observeCartChange, onRestored: observeCartRestored });
    setAnalyticsCartReader(() => created.getState().cart.items);
    return created;
  }
  const item = { productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500, currency: 'NGN', category: 'Shoes' };
  const cartHits = (destination: string) => library.hitsTo(destination).filter((hit) => /cart|conversion/.test(hit.name));

  async function running(options: { advertising: boolean; analytics: boolean }): Promise<void> {
    adsServer.config = adsConfig();
    answerAdvertising(options.advertising ? 'granted' : 'denied');
    if (options.analytics) allow();
    else { as('anon'); setAnalyticsState({ config: CONFIG, permitted: false }); }
    await mountGoogleAds();
    await goTo('/products');
    document.getElementById('wmpc-google-tag')?.dispatchEvent(new Event('load'));
    await act(async () => { await settle(); });
    library.load();
  }

  it('one "add to cart" is reported once to each, each in its own words, and the cart is what it would be without either', async () => {
    await running({ advertising: true, analytics: true });
    const store = shop();
    store.dispatch(addToCart({ ...item, quantity: 2 }));
    await settle();
    expect(store.getState().cart.items).toEqual([expect.objectContaining({ productId: 5, quantity: 2, price: 1500 })]);

    const toAds = cartHits(ADS_ID);
    const toAnalytics = cartHits(MEASUREMENT_ID);
    expect(toAds.map((hit) => hit.name)).toEqual(['add_to_cart', 'conversion']);
    expect(toAnalytics.map((hit) => hit.name)).toEqual(['add_to_cart']);
    // Google Ads' own description of the line (it names the vendor); not Google Analytics' to change.
    expect(toAds[0].params.items).toEqual([expect.objectContaining({ item_id: '5', item_name: 'Red shoes', quantity: 2, vendor_id: '9' })]);
    // Google Analytics' description: its own fields, its own page, nothing of the other's.
    const line = (toAnalytics[0].params.items as Array<Record<string, unknown>>)[0];
    expect(line).toMatchObject({ item_id: '5', quantity: 2 });
    expect(line).not.toHaveProperty('vendor_id');
    expect(line).not.toHaveProperty('purchase_type');
    expect(toAnalytics[0].params.page_location).toBe(`${ORIGIN}/products`);
    expect(toAnalytics[0].consent.analytics_storage).toBe('granted');

    // Taking it out again is something only Google Analytics reports.
    store.dispatch(removeItem(5));
    await settle();
    expect(cartHits(ADS_ID).map((hit) => hit.name)).toEqual(['add_to_cart', 'conversion']);
    expect(cartHits(MEASUREMENT_ID).map((hit) => hit.name)).toEqual(['add_to_cart', 'remove_from_cart']);
  });

  it('a pharmacy product is not reported by Google Analytics, and Google Ads\' report of it does not reach Google Analytics', async () => {
    stubApi({ restricted: [5] });
    await running({ advertising: true, analytics: true });
    const store = shop();
    store.dispatch(addToCart({ ...item, name: 'Malaria tablets', quantity: 1 }));
    await settle();
    expect(store.getState().cart.items).toHaveLength(1);
    // Google Ads screens nothing (its own rules, see docs): it reports the line to Google Ads.
    expect(cartHits(ADS_ID).map((hit) => hit.name)).toEqual(['add_to_cart', 'conversion']);
    // Nothing about it is delivered to the Google Analytics property — not from here, and not Google Ads' event either.
    expect(cartHits(MEASUREMENT_ID)).toEqual([]);
    expect(JSON.stringify(library.hitsTo(MEASUREMENT_ID))).not.toMatch(/Malaria|"5"/);
  });

  it.each([
    ['analytics allowed, advertising refused', { advertising: false, analytics: true }, [], ['add_to_cart']],
    ['advertising allowed, analytics refused', { advertising: true, analytics: false }, ['add_to_cart', 'conversion'], []],
    ['both refused', { advertising: false, analytics: false }, [], []],
  ] as const)('%s: reported only where it was allowed', async (_label, choices, toAds, toAnalytics) => {
    await running(choices);
    const store = shop();
    store.dispatch(addToCart({ ...item, quantity: 1 }));
    await settle();
    expect(store.getState().cart.items).toHaveLength(1);
    expect(cartHits(ADS_ID).map((hit) => hit.name)).toEqual(toAds);
    expect(cartHits(MEASUREMENT_ID).map((hit) => hit.name)).toEqual(toAnalytics);
  });
});

describe('withdrawing one permission leaves the other alone', () => {
  async function bothRunning(): Promise<void> {
    adsServer.config = adsConfig();
    answerAdvertising('granted');
    allow();
    enterPage('/products', '');
    library.load();
    await mountGoogleAds();
    document.cookie = '_ga=GA1.1.1.1; path=/';
    document.cookie = '_ga_TEST123456=GS1.1.1; path=/';
    document.cookie = '_gcl_au=1.1.1; path=/';
    document.cookie = 'session=keep; path=/';
  }

  afterEach(clearCookies);

  it('analytics withdrawn: Google Analytics stops and its cookies go; advertising stays allowed and Google Ads carries on', async () => {
    await bothRunning();
    setAnalyticsConsent('denied');
    setAnalyticsState({ config: CONFIG, permitted: false });
    await goTo('/cart');
    expect(cookieNames()).toEqual(['_gcl_au', 'session']);
    expect(disableFlag()).toBe(true);
    expect(library.consent()).toEqual({ ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted', analytics_storage: 'granted' });
    // ^ analytics storage is Google Ads' to say now (its box is ticked); Google Analytics has stopped and has no say.
    const analyticsBefore = library.hitsTo(MEASUREMENT_ID).length;
    await goTo('/search');
    expect(library.hitsTo(MEASUREMENT_ID).length).toBe(analyticsBefore);
    expect(library.hitsTo(ADS_ID).filter((hit) => hit.name === 'page_view').length).toBeGreaterThanOrEqual(2);
    // Google Analytics' last word was a denial of its own setting, and it has not spoken since.
    expect(analyticsUpdates().at(-1)).toEqual(['update', { analytics_storage: 'denied' }]);
  });

  it('advertising withdrawn: Google Ads denies all four and removes its cookies; analytics stays granted and measured', async () => {
    await bothRunning();
    await act(async () => { answerAdvertising('denied'); await settle(); });
    expect(cookieNames()).toEqual(['_ga', '_ga_TEST123456', 'session']);
    expect(allFourUpdates().at(-1)?.[1]).toEqual({ ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    expect(library.consent()).toEqual({ ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    await goTo('/cart');
    const last = library.hitsTo(MEASUREMENT_ID).at(-1);
    expect(last).toMatchObject({ name: 'page_view', consent: { analytics_storage: 'granted', ad_storage: 'denied' } });
    expect(disableFlag()).toBe(false);
  });
});

describe('the guard on the queue', () => {
  const push = (...command: unknown[]) => { (function queue() { (window.dataLayer as unknown[]).push(arguments); })(...(command as [])); }; // eslint-disable-line prefer-rest-params
  const denyAll = () => applyGoogleAdsConsent({ enabled: false });
  const PAGE = { location: `${ORIGIN}/products`, referrer: '', title: 'Products' };
  function measuring(): void {
    grant();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
  }

  it('answers after the command has been handed over, not inside it — or Google\'s tag would read the answer first', async () => {
    measuring();
    library.load();   // Google's script wraps the queue after the guard is on it
    denyAll();
    // Nothing yet: the denial is being handed over.
    expect(library.processed.at(-2)?.[2]).toEqual({ ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    expect(library.consent().analytics_storage).toBe('denied');
    await settle();
    // Read in this order: the denial, then the answer.
    const consent = library.processed.filter((command) => command[0] === 'consent').map((command) => (command[2] as Record<string, unknown>).analytics_storage);
    expect(consent).toEqual(['denied', 'granted', 'denied', 'granted']);
    expect(library.consent().analytics_storage).toBe('granted');
  });

  it('does not wait when something of its own follows at once: the grant is stated first', async () => {
    measuring();
    library.load();
    const before = tagCalls().length;
    // What happens when the visitor moves to a new page: Google Ads writes its settings, and in the same moment…
    denyAll();
    // …the page's event is handed over.
    expect(sendGoogleTagEvent('login', { method: 'password' }, PAGE)).toBe(true);
    const tail = tagCalls().slice(before);
    expect(tail.map((call) => call[0])).toEqual(['consent', 'set', 'consent', 'event']);
    expect(tail[2]).toEqual(['consent', 'update', { analytics_storage: 'granted' }]);
    // Google's tag read the event with analytics storage granted.
    expect(library.hitsTo(MEASUREMENT_ID).at(-1)).toMatchObject({ name: 'login', consent: { analytics_storage: 'granted' } });
    await settle();
    // And nothing follows: the answer had been given already.
    expect(tagCalls().length).toBe(before + 4);
  });

  it('…also before a new page is configured, and when a page that was on hold is released', async () => {
    measuring();
    library.load();
    let before = tagCalls().length;
    denyAll();
    setGoogleTagPage({ location: `${ORIGIN}/cart`, referrer: `${ORIGIN}/products`, title: 'Shopping cart' });
    expect(tagCalls().slice(before).map((call) => (call[0] === 'consent' ? (call[2] as Record<string, unknown>).analytics_storage : call[0]))).toEqual(['denied', 'set', 'granted', 'config']);
    await settle();
    expect(tagCalls().length).toBe(before + 4);

    holdGoogleTag();
    before = tagCalls().length;
    denyAll();
    resumeGoogleTag();
    expect(tagCalls().slice(before).map((call) => (call[0] === 'consent' ? (call[2] as Record<string, unknown>).analytics_storage : call[0]))).toEqual(['denied', 'set', 'granted']);
    expect(library.consent().analytics_storage).toBe('granted');
    await settle();
    expect(tagCalls().length).toBe(before + 3);

    // Nothing was taken away: nothing is restated.
    before = tagCalls().length;
    setGoogleTagPage({ location: `${ORIGIN}/search`, referrer: `${ORIGIN}/cart`, title: 'Search' });
    sendGoogleTagEvent('login', { method: 'password' }, PAGE);
    holdGoogleTag();
    resumeGoogleTag();
    expect(tagCalls().slice(before).map((call) => call[0])).toEqual(['config', 'event']);
  });

  it('…and in Tag Manager mode', async () => {
    grant();
    void ensureGoogleTagLoaded(GTM_CONFIG, PAGE);
    const before = tagCalls().length;
    denyAll();
    expect(sendGoogleTagEvent('login', { method: 'password' }, PAGE)).toBe(true);
    const tail = tagCalls().slice(before);
    expect(tail).toHaveLength(4);
    expect(tail[2]).toEqual(['consent', 'update', { analytics_storage: 'granted' }]);
    expect(tail[3]).toEqual([expect.objectContaining({ event: 'login' })]);
    denyAll();
    setGoogleTagPage({ location: `${ORIGIN}/cart`, referrer: `${ORIGIN}/products`, title: 'Shopping cart' });
    expect(tagCalls().slice(before + 4).map((call) => (call[0] === 'consent' ? (call[2] as Record<string, unknown>).analytics_storage : call[0]))).toEqual([
      'denied', 'set', 'granted', expect.objectContaining({ page_location: `${ORIGIN}/cart` }),
    ]);
    await settle();
    expect(tagCalls().length).toBe(before + 8);
  });

  it('answers with an `arguments` object, which is all Google\'s tag reads', async () => {
    measuring();
    denyAll();
    await settle();
    const last = (window.dataLayer as unknown[]).at(-1);
    expect(Object.prototype.toString.call(last)).toBe('[object Arguments]');
    expect(Array.from(last as ArrayLike<unknown>)).toEqual(['consent', 'update', { analytics_storage: 'granted' }]);
  });

  it('gives one answer to several commands in the same moment', async () => {
    measuring();
    const before = analyticsUpdates().length;
    denyAll(); denyAll(); denyAll();
    push('consent', 'default', { analytics_storage: 'denied' });
    await settle();
    expect(analyticsUpdates().length).toBe(before + 1);
    denyAll();
    await settle();
    expect(analyticsUpdates().length).toBe(before + 2);
  });

  it.each(['update-outranks-default', 'latest-wins'] as const)('answers a default as it answers an update (reading of Google\'s rules: %s)', async (reading) => {
    library = new GoogleTagModel({ consent: reading });
    measuring();
    library.load();
    const before = analyticsUpdates().length;
    push('consent', 'default', { analytics_storage: 'denied', wait_for_update: 500 });
    await settle();
    expect(analyticsUpdates().length).toBe(before + 1);
    expect(library.consent().analytics_storage).toBe('granted');
  });

  it('restores nothing once the person has said no, even before anyone told the tag to stop', async () => {
    measuring();
    denyAll();
    setAnalyticsConsent('denied');
    const before = tagCalls().length;
    setGoogleTagPage({ location: `${ORIGIN}/cart`, referrer: '', title: 'Shopping cart' });
    expect(sendGoogleTagEvent('login', { method: 'password' }, PAGE)).toBe(false);
    await settle();
    expect(tagCalls().slice(before).map((call) => call[0])).toEqual(['config']);
  });

  it('has nothing to say when starting failed half-way', async () => {
    grant();
    // The queue refuses the very first command: Google Analytics has not started.
    const queue: unknown[] = [];
    let broken = true;
    const original = queue.push;
    queue.push = function refusing(...entries: unknown[]) { if (broken) throw new Error('queue broken'); return original.apply(queue, entries); };
    window.dataLayer = queue;
    await expect(ensureGoogleTagLoaded(CONFIG, PAGE)).resolves.toBe(false);
    broken = false;
    denyAll();
    await settle();
    expect(consentCalls().map(([, settings]) => settings.analytics_storage)).toEqual(['denied']);
    expect(document.getElementById('wmpc-google-tag-script')).toBeNull();
    // The next attempt starts it properly.
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(consentCalls().slice(1)).toEqual([
      ['default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' }],
      ['update', { analytics_storage: 'granted' }],
    ]);
  });

  it('says nothing to a command that grants analytics storage or does not mention it', async () => {
    measuring();
    const before = tagCalls().length;
    push('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
    push('consent', 'update', { analytics_storage: 'granted' });
    push('consent', 'default', { ad_storage: 'denied' });
    push('set', 'allow_ad_personalization_signals', false);
    push('event', 'conversion', { send_to: `${ADS_ID}/label` });
    (window.dataLayer as unknown[]).push({ event: 'something', analytics_storage: 'denied' }, ['consent', 'update'], null, 'consent', 7);
    await settle();
    expect(tagCalls().length).toBe(before + 10);
  });

  it('says nothing when Google Analytics is not measuring: not started, stopped, on hold only briefly, or no longer allowed', async () => {
    // Not started: there is no guard to speak of.
    window.dataLayer = [];
    denyAll();
    await settle();
    expect(analyticsUpdates()).toEqual([]);

    measuring();
    const count = () => analyticsUpdates().filter(([, settings]) => settings.analytics_storage === 'granted').length;
    const started = count();
    stopGoogleTag();
    denyAll();
    await settle();
    expect(count()).toBe(started);

    // Resumed: it answers again.
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(count()).toBe(started + 1);
    denyAll();
    await settle();
    expect(count()).toBe(started + 2);

    // The person says no: the denial that follows is not answered, and neither is anyone else's.
    setAnalyticsConsent('denied');
    denyAll();
    await settle();
    expect(count()).toBe(started + 2);

    // A denial is on its way when the person says no: the answer is dropped.
    setAnalyticsConsent('granted');
    denyAll();
    setAnalyticsConsent('denied');
    await settle();
    expect(count()).toBe(started + 2);
  });

  it('changes nothing about the queue for anyone else', async () => {
    const queue: unknown[] = ['already here'];
    window.dataLayer = queue;
    measuring();
    expect(window.dataLayer).toBe(queue);
    const length = queue.length;
    // Returns the new length, takes any number of entries, in order.
    expect(queue.push('a', 'b', 'c')).toBe(length + 3);
    expect(queue.slice(-3)).toEqual(['a', 'b', 'c']);
    expect(queue.push()).toBe(length + 3);
    // Not visible to code that walks the queue.
    expect(Object.keys(queue)).toEqual(queue.map((_, index) => String(index)));
    expect(JSON.parse(JSON.stringify(queue.slice(-3)))).toEqual(['a', 'b', 'c']);
    // On the queue once, however often Google Analytics is asked to start.
    const guarded = queue.push;
    for (let round = 0; round < 3; round += 1) void ensureGoogleTagLoaded(CONFIG, PAGE);
    stopGoogleTag();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(queue.push).toBe(guarded);
    // Whoever wraps the queue later stays in place, and is called.
    const seen: unknown[] = [];
    const inner = queue.push;
    queue.push = function wrapped(...entries: unknown[]) { seen.push(...entries); return inner.apply(queue, entries); };
    const wrapped = queue.push;
    stopGoogleTag();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    expect(queue.push).toBe(wrapped);
    denyAll();
    await settle();
    expect(seen.map((entry) => Array.from(entry as ArrayLike<unknown>)[2])).toEqual(expect.arrayContaining([{ analytics_storage: 'granted' }]));
  });

  it('follows the queue if the page replaces it', async () => {
    measuring();
    window.dataLayer = [];
    denyAll();
    await settle();
    expect(analyticsUpdates()).toEqual([]);   // the new queue is not watched yet…
    stopGoogleTag();
    void ensureGoogleTagLoaded(CONFIG, PAGE);
    denyAll();
    await settle();
    // …and is from the next start on: the last word about consent on the new queue is the answer to that denial.
    expect(consentCalls().slice(-2)).toEqual([
      ['update', { ad_storage: 'denied', analytics_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }],
      ['update', { analytics_storage: 'granted' }],
    ]);
  });

  it('a writer that throws still throws to its caller, and the guard goes on working', async () => {
    measuring();
    const queue = window.dataLayer as unknown[];
    const inner = queue.push;
    let fail = true;
    queue.push = function failing(...entries: unknown[]) { if (fail) throw new Error('queue broken'); return inner.apply(queue, entries); };
    expect(() => denyAll()).toThrow('queue broken');
    fail = false;
    expect(() => denyAll()).not.toThrow();
    await settle();
    expect(consentCalls().at(-1)).toEqual(['update', { analytics_storage: 'granted' }]);
  });

  describe('cannot be drawn into a loop', () => {
    /** Something on the page that answers every grant of analytics storage with a denial. */
    function contrarian(): { denials: () => number } {
      const queue = window.dataLayer as unknown[];
      const inner = queue.push;
      let denials = 0;
      queue.push = function contrary(...entries: unknown[]) {
        const length = inner.apply(queue, entries);
        for (const entry of entries) {
          const command = Array.from(entry as ArrayLike<unknown>);
          if (command[0] === 'consent' && (command[2] as Record<string, unknown>)?.analytics_storage === 'granted') { denials += 1; push('consent', 'update', { analytics_storage: 'denied' }); }
        }
        return length;
      };
      return { denials: () => denials };
    }

    it(`stands down after ${CONSENT_GUARD_LIMIT} answers in quick succession, and from then on states the setting before each event`, async () => {
      measuring();
      const other = contrarian();
      const before = analyticsUpdates().filter(([, settings]) => settings.analytics_storage === 'granted').length;
      push('consent', 'update', { analytics_storage: 'denied' });
      for (let round = 0; round < 10; round += 1) await settle();
      const granted = () => analyticsUpdates().filter(([, settings]) => settings.analytics_storage === 'granted').length;
      expect(granted() - before).toBe(CONSENT_GUARD_LIMIT);
      expect(other.denials()).toBe(CONSENT_GUARD_LIMIT);
      expect(hasConsentGuardStoodDown()).toBe(true);
      // The queue has stopped growing.
      const length = tagCalls().length;
      for (let round = 0; round < 5; round += 1) await settle();
      expect(tagCalls().length).toBe(length);

      // Still measuring: each event now carries its own statement in front of it.
      expect(sendGoogleTagEvent('login', { method: 'password' }, PAGE)).toBe(true);
      const tail = tagCalls().slice(length).map((call) => [call[0], call[0] === 'consent' ? (call[2] as Record<string, unknown>).analytics_storage : call[1]]);
      expect(tail).toEqual([['consent', 'granted'], ['consent', 'denied'], ['event', 'login']]);
      await settle();
      expect(tagCalls().length).toBe(length + 3);
      // …each one: the denial that answered the last statement is not forgotten.
      expect(sendGoogleTagEvent('sign_up', { method: 'password' }, PAGE)).toBe(true);
      expect(tagCalls().slice(length + 3).map((call) => [call[0], call[0] === 'consent' ? (call[2] as Record<string, unknown>).analytics_storage : call[1]])).toEqual([
        ['consent', 'granted'], ['consent', 'denied'], ['event', 'sign_up'],
      ]);
      await settle();
      expect(tagCalls().length).toBe(length + 6);

      // For the rest of this page load, however much time passes: it does not start answering on its own again.
      const later = Date.now() + CONSENT_GUARD_WINDOW_MS * 3;
      vi.spyOn(Date, 'now').mockImplementation(() => later);
      push('consent', 'update', { analytics_storage: 'denied' });
      for (let round = 0; round < 5; round += 1) await settle();
      expect(tagCalls().length).toBe(length + 7);
      expect(hasConsentGuardStoodDown()).toBe(true);
    });

    it('the numbers: 20 answers within 10 seconds', () => {
      expect(CONSENT_GUARD_LIMIT).toBe(20);
      expect(CONSENT_GUARD_WINDOW_MS).toBe(10_000);
    });

    it('does not stand down for the same number of answers spread over time', async () => {
      measuring();
      let now = Date.parse('2026-11-10T10:00:00.000Z');
      vi.spyOn(Date, 'now').mockImplementation(() => now);
      for (let round = 0; round < CONSENT_GUARD_LIMIT * 2; round += 1) {
        now += 1_000;
        denyAll();
        await settle();
      }
      expect(hasConsentGuardStoodDown()).toBe(false);
      expect(consentCalls().at(-1)).toEqual(['update', { analytics_storage: 'granted' }]);
      // Before standing down nothing extra is put in front of an event.
      const length = tagCalls().length;
      sendGoogleTagEvent('login', { method: 'password' }, PAGE);
      expect(tagCalls().slice(length).map((call) => call[0])).toEqual(['event']);
    });

    it('starts afresh on the next page load', async () => {
      measuring();
      contrarian();
      push('consent', 'update', { analytics_storage: 'denied' });
      for (let round = 0; round < 10; round += 1) await settle();
      expect(hasConsentGuardStoodDown()).toBe(true);
      resetGoogleAnalytics();
      measuring();
      expect(hasConsentGuardStoodDown()).toBe(false);
      denyAll();
      await settle();
      expect(consentCalls().at(-1)).toEqual(['update', { analytics_storage: 'granted' }]);
    });
  });
});
