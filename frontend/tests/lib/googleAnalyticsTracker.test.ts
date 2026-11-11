import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAnalyticsConsent } from '@/lib/analytics/consent';
import { DISABLED_GOOGLE_ANALYTICS_CONFIG } from '@/lib/analytics/config';
import { rememberProduct, type AnalyticsProduct, type ReleasedEvent } from '@/lib/analytics/events';
import { ensureGoogleTagLoaded } from '@/lib/analytics/gtag';
import {
  canReportPurchases,
  currentAnalyticsRoute,
  dispatchReleasedEvent,
  enterPage,
  notifyCartRestored,
  setAnalyticsCartReader,
  setAnalyticsState,
  trackAction,
  trackCartChange,
  trackLogin,
  trackPaymentInfo,
  trackProductList,
  trackProductView,
  trackSelectItem,
  trackSignUp,
  trackWishlistAdd,
} from '@/lib/analytics/tracker';
import {
  ACCOUNT,
  CONFIG,
  MEASUREMENT_ID,
  ORIGIN,
  allow,
  as,
  consentCalls,
  cookieNames,
  deny,
  disableFlag,
  googleScripts,
  grant,
  resetGoogleAnalytics,
  sentEvents,
  sentNamed,
  sentNames,
  settle,
  stubApi,
  tagCalls,
  tagScripts,
  type ApiStub,
} from './googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// Google Analytics — the gate every event passes through.
//
// Each test states a rule and checks what was handed to Google's tag. The
// important ones are the negatives: what must never be sent.
// ---------------------------------------------------------------------------

let api: ApiStub;

function setReferrer(value: string): void {
  Object.defineProperty(document, 'referrer', { value, configurable: true });
}

const product = (overrides: Partial<AnalyticsProduct> = {}): AnalyticsProduct => ({
  id: 5, name: 'Red shoes', price: 1500, currency: 'NGN', brand: 'Acme Store', category: 'Shoes', quantity: null, ...overrides,
});
const line = (overrides: Record<string, unknown> = {}) => ({
  productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500, quantity: 2, ...overrides,
});
const PURCHASE: ReleasedEvent = {
  event: 'purchase',
  eventId: 'wmpc.purchase.0123456789abcdef01234567',
  parameters: { transaction_id: 'wmpc.0123456789abcdef01234567', value: 3000, currency: 'NGN', items: [{ item_id: '5', item_name: 'Red shoes', price: 1500, quantity: 2 }] },
};
const REFUND: ReleasedEvent = {
  event: 'refund',
  eventId: 'wmpc.refund.aaaaaaaaaaaaaaaaaaaaaaaa',
  parameters: { transaction_id: 'wmpc.0123456789abcdef01234567', value: 3000, currency: 'NGN' },
};

/** Everything handed to Google's tag, as text — for "this must appear nowhere" checks. */
const everythingSent = () => JSON.stringify(tagCalls());

/** Hold back the server's answer about product `id` until the returned function is called. */
function holdScreeningFor(id: number): () => void {
  const inner = globalThis.fetch;
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await inner(input, init);
    const url = new URL(String(input), ORIGIN);
    if (url.pathname.endsWith('/products/screen') && (url.searchParams.get('ids') ?? '').split(',').includes(String(id))) await gate;
    return response;
  }));
  return release;
}

beforeEach(() => {
  resetGoogleAnalytics();
  setReferrer('');
  api = stubApi();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setReferrer('');
  resetGoogleAnalytics();
});

describe('nothing happens unless everything allows it', () => {
  it('Google Analytics switched off: no script, no queue, no request — whatever the visitor said', async () => {
    grant();
    setAnalyticsState({ config: DISABLED_GOOGLE_ANALYTICS_CONFIG, permitted: true });
    enterPage('/products', '');
    void trackProductList([product()], { term: 'shoes' });
    void trackCartChange('add_to_cart', line(), 1);
    trackLogin('password');
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(api.calls).toEqual([]);
    expect(canReportPurchases()).toBe(false);
  });

  it.each([
    ['has not answered', () => as('anon')],
    ['said no', () => deny()],
    ['is not known yet', () => as(null)],
  ])('switched on, but the person using the browser %s: no script, no queue, no request', async (_label, arrange) => {
    arrange();
    setAnalyticsState({ config: CONFIG, permitted: true });
    enterPage('/products/5', '');
    void trackProductView(product());
    enterPage('/products', '');
    void trackProductList([product()], { term: 'shoes' });
    void trackCartChange('add_to_cart', line(), 1);
    void trackSelectItem(5);
    trackSignUp('password');
    trackAction('generate_lead');
    dispatchReleasedEvent(PURCHASE);
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(api.calls).toEqual([]);
    expect(canReportPurchases()).toBe(false);
  });

  it('a yes on this device is not enough for an account until the account-wide choice is confirmed', async () => {
    as(ACCOUNT);
    grant();
    setAnalyticsState({ config: CONFIG, permitted: false });
    enterPage('/products', '');
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    setAnalyticsState({ config: CONFIG, permitted: true });
    expect(sentNames()).toEqual(['page_view']);
  });

  it('`permitted` cannot switch on a disabled configuration', () => {
    grant();
    setAnalyticsState({ config: { ...CONFIG, enabled: false }, permitted: true });
    enterPage('/', '');
    expect(window.dataLayer).toBeUndefined();
  });

  it('with everything in place: one script, one page view', () => {
    allow();
    enterPage('/', '');
    expect(tagScripts()).toHaveLength(1);
    expect(sentNames()).toEqual(['page_view']);
    expect(canReportPurchases()).toBe(true);
  });
});

describe('Google\'s off switch does not wait for a tag of our own', () => {
  // Google's tag can be on the page for someone else: Google Ads loads it under the advertising
  // permission. While Google Analytics is switched on for the site and this browser, or this page,
  // may not be measured, the switch is set for the property — Google's tag reads it whoever loaded it.
  const flags = () => Object.keys(window).filter((key) => key.startsWith('ga-disable-'));
  const untouched = () => {
    expect(window.dataLayer).toBeUndefined();
    expect(window.gtag).toBeUndefined();
    expect(googleScripts()).toEqual([]);
  };

  it.each([
    ['has not answered', () => as('anon')],
    ['said no', () => deny()],
    ['is not known yet', () => as(null)],
  ])('switched on, and the person using the browser %s: the switch is on, and nothing else is touched', async (_label, arrange) => {
    arrange();
    setAnalyticsState({ config: CONFIG, permitted: true });
    expect(disableFlag()).toBeUndefined();   // no page yet: nothing to decide
    enterPage('/products', '');
    expect(disableFlag()).toBe(true);
    await settle();
    untouched();
    expect(api.calls).toEqual([]);
  });

  it('a yes on this device without the account-wide choice: on, until that is confirmed', () => {
    as(ACCOUNT);
    grant();
    setAnalyticsState({ config: CONFIG, permitted: false });
    enterPage('/products', '');
    expect(disableFlag()).toBe(true);
    untouched();
    setAnalyticsState({ config: CONFIG, permitted: true });
    expect(disableFlag()).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('a site that has Google Analytics switched off sets no switch at all', () => {
    deny();
    setAnalyticsState({ config: DISABLED_GOOGLE_ANALYTICS_CONFIG, permitted: false });
    enterPage('/products', '');
    enterPage('/pharmacy/medicines/55', '');
    setAnalyticsState({ config: { ...CONFIG, enabled: false }, permitted: true });
    enterPage('/cart', '');
    expect(flags()).toEqual([]);
    untouched();
  });

  it('an excluded area, on a direct visit: on, although the tag was never started here — and lifted by the next page that may be measured', () => {
    allow();
    enterPage('/pharmacy/medicines/55', '');
    expect(disableFlag()).toBe(true);
    untouched();
    enterPage('/cart', '');
    expect(disableFlag()).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('a product page, on a direct visit: on while the product is being checked, lifted when it is not a pharmacy product', async () => {
    allow();
    enterPage('/products/5', '');
    expect(disableFlag()).toBe(true);
    untouched();
    await settle();
    expect(disableFlag()).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('…and left on when it is one', async () => {
    api = stubApi({ restricted: [5] });
    allow();
    enterPage('/products/5', '');
    await settle();
    expect(disableFlag()).toBe(true);
    untouched();
  });

  it('an address that cannot be classified: on', () => {
    allow();
    enterPage(undefined as unknown as string, '');
    expect(disableFlag()).toBe(true);
    untouched();
  });

  it('follows the choice: yes lifts it, no sets it again', () => {
    as('anon');
    setAnalyticsState({ config: CONFIG, permitted: true });
    enterPage('/products', '');
    expect(disableFlag()).toBe(true);
    allow();
    expect(disableFlag()).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
    deny();
    setAnalyticsState({ config: CONFIG, permitted: false });
    expect(disableFlag()).toBe(true);
  });
});

describe('page views', () => {
  it('reports the pattern of a standard page, the table title and only campaign parameters', () => {
    setReferrer('https://www.google.com/search?q=wmpc+invoice');
    document.title = 'Invoice 812345 — Ada Obi';
    allow();
    enterPage('/dashboard/invoices/812345', '?token=abc&utm_source=mail&email=ada%40example.com');
    expect(sentEvents()).toEqual([{
      name: 'page_view',
      params: {
        page_location: `${ORIGIN}/dashboard/invoices/[id]?utm_source=mail`,
        page_referrer: 'https://www.google.com/',
        page_title: expect.any(String),
        send_to: MEASUREMENT_ID,
      },
    }]);
    expect(everythingSent()).not.toMatch(/812345|Ada|token|example\.com|wmpc\+invoice/);
    document.title = '';
  });

  it('the tag is configured with the sanitised page before anything is sent', () => {
    allow();
    enterPage('/dashboard/invoices/812345', '?token=abc');
    const config = tagCalls().find((call) => call[0] === 'config');
    expect(config?.[2]).toMatchObject({ send_page_view: false, page_location: `${ORIGIN}/dashboard/invoices/[id]` });
    // One configuration for the first page (it already carries the page), then the page view. No global `set`.
    expect(tagCalls().map((call) => call[0])).toEqual(['consent', 'consent', 'js', 'config', 'event']);
    enterPage('/cart', '');
    expect(tagCalls().map((call) => call[0])).toEqual(['consent', 'consent', 'js', 'config', 'event', 'config', 'event']);
    expect(tagCalls().at(-2)?.[2]).toMatchObject({ groups: 'wmpc_analytics', send_page_view: false, page_location: `${ORIGIN}/cart` });
  });

  it('one page view per page: re-entering the same page or changing only the query sends nothing more', () => {
    allow();
    enterPage('/search', '?q=shoes');
    enterPage('/search', '?q=hats');
    enterPage('/search/', '?q=hats&page=2');
    enterPage('/search', '');
    expect(sentNames()).toEqual(['page_view']);
    enterPage('/products', '');
    expect(sentNames()).toEqual(['page_view', 'page_view']);
  });

  it('the referrer of a later page is the reported address of the page before it, never the browser\'s', () => {
    setReferrer('https://www.google.com/');
    allow();
    enterPage('/dashboard/invoices/812345', '?utm_source=mail');
    enterPage('/products/top-selling', '');
    enterPage('/cart', '');
    expect(sentNamed('page_view').map((event) => [event.params.page_location, event.params.page_referrer])).toEqual([
      [`${ORIGIN}/dashboard/invoices/[id]?utm_source=mail`, 'https://www.google.com/'],
      [`${ORIGIN}/products/top-selling`, `${ORIGIN}/dashboard/invoices/[id]?utm_source=mail`],
      [`${ORIGIN}/cart`, `${ORIGIN}/products/top-selling`],
    ]);
  });

  it('a 404 is reported as one fixed placeholder', () => {
    allow();
    enterPage('/ada@example.com/08031234567', '');
    expect(sentEvents()[0].params.page_location).toBe(`${ORIGIN}/(not-found)`);
    expect(everythingSent()).not.toMatch(/ada|0803/);
  });

  it('saying yes later reports the page that is open at that moment, with the visit\'s own referrer', () => {
    setReferrer('https://news.example/article?id=5');
    as('anon');
    setAnalyticsState({ config: CONFIG, permitted: false });
    enterPage('/', '');
    enterPage('/deals', '');
    expect(window.dataLayer).toBeUndefined();
    grant();
    setAnalyticsState({ config: CONFIG, permitted: true });
    expect(sentEvents()).toEqual([{
      name: 'page_view',
      params: { page_location: `${ORIGIN}/deals`, page_referrer: 'https://news.example/', page_title: expect.any(String), send_to: MEASUREMENT_ID },
    }]);
  });

  it('the campaign parameters reported are the ones in the address when the page is reported', () => {
    as('anon');
    setAnalyticsState({ config: CONFIG, permitted: false });
    enterPage('/products', '?utm_source=first');
    enterPage('/products', '?utm_source=second&q=shoes');
    allow();
    expect(sentEvents().map((event) => event.params.page_location)).toEqual([`${ORIGIN}/products?utm_source=second`]);
  });

  it('being told the same state again does not repeat the page view', () => {
    allow();
    enterPage('/', '');
    setAnalyticsState({ config: CONFIG, permitted: true });
    setAnalyticsState({ config: CONFIG, permitted: true });
    expect(sentNames()).toEqual(['page_view']);
  });

  it('exposes how the current page is classified', () => {
    expect(currentAnalyticsRoute()).toBeNull();
    enterPage('/pharmacy/medicines/5', '');
    expect(currentAnalyticsRoute()).toMatchObject({ area: 'excluded', excludedBecause: 'health' });
  });
});

describe('excluded areas', () => {
  it.each(['/dashboard/admin/users', '/admin/login', '/pharmacy/medicines/55', '/health/consultations/9', '/identity-verification', '/invoice/tok_abc', '/auth/oauth/callback', '/secrets', '/track/TRK1'])(
    'a direct visit to %s loads nothing and sends nothing',
    async (pathname) => {
      allow();
      enterPage(pathname, '?utm_source=mail');
      void trackCartChange('add_to_cart', line(), 1);
      void trackProductList([product()], { term: 'shoes' });
      void trackSelectItem(5);
      trackAction('generate_lead');
      trackSignUp('password');
      await settle();
      expect(googleScripts()).toEqual([]);
      expect(window.dataLayer).toBeUndefined();
      expect(api.calls).toEqual([]);
      expect(canReportPurchases()).toBe(false);
    },
  );

  it('switches the tag off first, and only then replaces the page it holds', () => {
    allow();
    enterPage('/products', '');
    const before = tagCalls().length;
    enterPage('/pharmacy/medicines/55', '');
    // The denial is on the queue — and the off switch set — before anything else is handed over.
    expect(tagCalls().slice(before).map((call) => call[0])).toEqual(['consent', 'config']);
    expect((tagCalls().at(-1)?.[2] as Record<string, unknown>).page_location).toBe(`${ORIGIN}/`);
  });

  it('entering an excluded area stops a tag that is already on the page', async () => {
    allow();
    enterPage('/products', '');
    expect(disableFlag()).toBe(false);
    enterPage('/pharmacy/medicines/55', '');
    expect(disableFlag()).toBe(true);
    // Its own setting only: the advertising settings on the same queue are Google Ads' and are left as they are.
    expect(consentCalls().at(-1)).toEqual(['update', { analytics_storage: 'denied' }]);
    // The page the tag is left holding is the bare origin, not the pharmacy page and not the page before it.
    const lastConfig = tagCalls().filter((call) => call[0] === 'config').at(-1);
    expect(lastConfig?.[2]).toMatchObject({ page_location: `${ORIGIN}/`, page_referrer: '', page_title: '' });
    expect(tagCalls().some((call) => call[0] === 'set')).toBe(false);

    void trackCartChange('add_to_cart', line(), 1);
    void trackProductList([product()], { term: 'malaria tablets' });
    trackLogin('password');
    trackAction('service_booking_requested');
    await settle();
    expect(sentNames()).toEqual(['page_view']);
    expect(everythingSent()).not.toMatch(/pharmacy|medicines|malaria/);
    expect(api.calls).toEqual([]);
    expect(canReportPurchases()).toBe(false);
  });

  it('leaving it resumes the tag, and the next page view does not say where the visitor came from', () => {
    allow();
    enterPage('/products', '');
    enterPage('/dashboard/admin/users/812', '');
    enterPage('/cart', '');
    expect(disableFlag()).toBe(false);
    expect(consentCalls().at(-1)).toEqual(['update', { analytics_storage: 'granted' }]);
    expect(sentNamed('page_view').map((event) => [event.params.page_location, event.params.page_referrer])).toEqual([
      [`${ORIGIN}/products`, ''],
      [`${ORIGIN}/cart`, `${ORIGIN}/`],
    ]);
    expect(everythingSent()).not.toMatch(/dashboard\/admin|812/);
  });

  it('the first measurable page after a direct visit to an excluded page loads the tag then', () => {
    allow();
    enterPage('/admin/login', '');
    expect(googleScripts()).toEqual([]);
    enterPage('/', '');
    expect(tagScripts()).toHaveLength(1);
    expect(sentNames()).toEqual(['page_view']);
  });
});

describe('when consent ends', () => {
  it('a no on the open page stops the tag at once and removes the cookies', () => {
    allow();
    enterPage('/products', '');
    document.cookie = '_ga=GA1.1.1.1; path=/';
    document.cookie = '_ga_TEST123456=GS1.1; path=/';
    setAnalyticsConsent('denied');
    setAnalyticsState({ config: CONFIG, permitted: false });
    expect(disableFlag()).toBe(true);
    expect(cookieNames()).toEqual([]);
    void trackCartChange('add_to_cart', line(), 1);
    trackLogin('password');
    expect(sentNames()).toEqual(['page_view']);
    expect(canReportPurchases()).toBe(false);
  });

  it('is enforced on every send, even if nobody told the tracker yet', async () => {
    allow();
    enterPage('/cart', '');
    setAnalyticsConsent('denied');
    trackLogin('password');
    void trackCartChange('add_to_cart', line(), 1);
    expect(dispatchReleasedEvent(PURCHASE)).toBe(false);
    await settle();
    expect(sentNames()).toEqual(['page_view']);
    expect(api.calls).toEqual([]);
  });

  it('another person taking over the browser is not measured under the earlier person\'s yes', async () => {
    allow();
    enterPage('/cart', '');
    as(ACCOUNT);
    trackLogin('password');
    void trackCartChange('add_to_cart', line(), 1);
    enterPage('/products', '');
    await settle();
    expect(sentNames()).toEqual(['page_view']);
  });

  it('saying yes again on the same page resumes without a second page view', () => {
    allow();
    enterPage('/products', '');
    setAnalyticsConsent('denied');
    setAnalyticsState({ config: CONFIG, permitted: false });
    setAnalyticsConsent('granted');
    setAnalyticsState({ config: CONFIG, permitted: true });
    expect(disableFlag()).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
    // …and events flow again.
    expect(trackSignUp('password')).toBe(true);
    expect(sentNames()).toEqual(['page_view', 'sign_up']);
  });

  it('after an admin points the site at another property, a page that loaded the earlier one sends nothing more', () => {
    allow();
    enterPage('/products', '');
    setAnalyticsState({ config: { ...CONFIG, measurementId: 'G-OTHER99999' }, permitted: true });
    enterPage('/cart', '');
    trackSignUp('password');
    expect(sentNames()).toEqual(['page_view']);
    expect(tagScripts()).toHaveLength(1);
    expect(canReportPurchases()).toBe(false);
  });

  it('an admin switching it off stops the tag', () => {
    allow();
    enterPage('/products', '');
    setAnalyticsState({ config: DISABLED_GOOGLE_ANALYTICS_CONFIG, permitted: false });
    expect(disableFlag()).toBe(true);
    enterPage('/cart', '');
    expect(sentNames()).toEqual(['page_view']);
  });
});

describe('product pages are checked against the pharmacy records first', () => {
  it('nothing is sent until the server has answered; then the page view carries the real address', async () => {
    allow();
    enterPage('/products/5', '');
    expect(window.dataLayer).toBeUndefined();
    expect(googleScripts()).toEqual([]);
    await settle();
    expect(api.screenCalls.map((call) => call.ids)).toEqual([[5]]);
    expect(sentEvents()).toEqual([{
      name: 'page_view',
      params: { page_location: `${ORIGIN}/products/5`, page_referrer: '', page_title: 'Product', send_to: MEASUREMENT_ID },
    }]);
  });

  it('a pharmacy product\'s page is treated like the pharmacy section: nothing loads, nothing is sent', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/products/777', '');
    void trackProductView(product({ id: 777, name: 'Artemether tablets' }));
    await settle();
    void trackCartChange('add_to_cart', line({ productId: 777, name: 'Artemether tablets' }), 1);
    trackAction('review_submitted');
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(canReportPurchases()).toBe(false);
  });

  it('coming from another page: the tag is held while the check runs and stopped when it is a pharmacy product', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/products', '');
    enterPage('/products/777', '');
    expect(disableFlag()).toBe(true);
    void trackProductView(product({ id: 777, name: 'Artemether tablets' }));
    await settle();
    expect(disableFlag()).toBe(true);
    expect(sentNames()).toEqual(['page_view']);
    expect(everythingSent()).not.toMatch(/777|Artemether/);
    // …and the page after it is not told where the visitor came from.
    enterPage('/cart', '');
    expect(sentNamed('page_view').at(-1)?.params).toMatchObject({ page_location: `${ORIGIN}/cart`, page_referrer: `${ORIGIN}/` });
    expect(everythingSent()).not.toMatch(/777|Artemether/);
  });

  it.each(['http-error', 'network-error', 'malformed'] as const)('fails closed: when the check fails (%s) the product page is not reported', async (mode) => {
    api.screening = mode;
    allow();
    enterPage('/products/5', '');
    void trackProductView(product());
    await settle();
    expect(window.dataLayer).toBeUndefined();
    expect(googleScripts()).toEqual([]);
  });

  it('a product already known to be fine is reported at once', async () => {
    allow();
    enterPage('/products', '');
    await trackProductList([product()]);
    enterPage('/products/5', '');
    expect(sentNamed('page_view').at(-1)?.params.page_location).toBe(`${ORIGIN}/products/5`);
    expect(api.screenCalls).toHaveLength(1);
  });

  it('a product already known to be a pharmacy product is blocked at once', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/products', '');
    await trackProductList([product({ id: 777 }), product()]);
    enterPage('/products/777', '');
    expect(disableFlag()).toBe(true);
    expect(sentNamed('page_view')).toHaveLength(1);
  });

  it('leaving before the answer arrives reports nothing for that page', async () => {
    allow();
    enterPage('/products/5', '');
    void trackProductView(product());
    enterPage('/cart', '');
    await settle();
    expect(sentNamed('page_view').map((event) => event.params.page_location)).toEqual([`${ORIGIN}/cart`]);
    expect(sentNamed('view_item')).toEqual([]);
  });

  it('a malformed product address is reported as the pattern and is not checked', async () => {
    allow();
    enterPage('/products/abc', '');
    await settle();
    expect(sentEvents()[0].params.page_location).toBe(`${ORIGIN}/products/[id]`);
    expect(api.screenCalls).toEqual([]);
  });

  it('consent ending while the check runs: nothing is sent when the answer arrives', async () => {
    allow();
    enterPage('/products/5', '');
    setAnalyticsConsent('denied');
    setAnalyticsState({ config: CONFIG, permitted: false });
    await settle();
    expect(window.dataLayer).toBeUndefined();
  });

  it('a no while the check runs, then a yes: the page is reported once — when the yes is given', async () => {
    allow();
    enterPage('/products/5', '');
    deny(); // nobody has told the tracker yet
    await settle(); // the answer arrives
    expect(window.dataLayer).toBeUndefined();
    grant();
    setAnalyticsState({ config: CONFIG, permitted: true });
    await settle();
    expect(sentEvents().map((event) => [event.name, event.params.page_location])).toEqual([['page_view', `${ORIGIN}/products/5`]]);
  });

  it('on a pharmacy product\'s page nothing more is asked of the server', async () => {
    api.restricted.add(5);
    rememberProduct(product({ id: 6, name: 'Blue hat' }));
    allow();
    enterPage('/products/5', '');
    await settle();
    const asked = api.screenCalls.length;
    expect(await trackCartChange('add_to_cart', line({ productId: 6, name: 'Blue hat' }), 1)).toBe(false);
    expect(await trackWishlistAdd(6)).toBe(false);
    expect(await trackSelectItem(6)).toBe(false);
    expect(api.screenCalls).toHaveLength(asked);
    expect(window.dataLayer).toBeUndefined();
  });

  it('an event on a product page still being checked waits for the page, and follows its page view', async () => {
    const release = holdScreeningFor(5);
    allow();
    enterPage('/products/5', '');
    const pending = trackCartChange('add_to_cart', line({ productId: 7, name: 'Green scarf' }), 1);
    await settle(); // product 7 has been answered for; the page itself has not
    expect(api.screenCalls.map((call) => call.ids)).toEqual([[5], [7]]);
    expect(window.dataLayer).toBeUndefined();
    release();
    expect(await pending).toBe(true);
    expect(sentNames()).toEqual(['page_view', 'add_to_cart']);
    expect(sentNamed('add_to_cart')[0].params.page_location).toBe(`${ORIGIN}/products/5`);
  });

  it('…and is dropped when the page turns out to be a pharmacy product\'s', async () => {
    api.restricted.add(5);
    const release = holdScreeningFor(5);
    allow();
    enterPage('/products/5', '');
    const pending = trackCartChange('add_to_cart', line({ productId: 7, name: 'Green scarf' }), 1);
    await settle();
    release();
    expect(await pending).toBe(false);
    expect(window.dataLayer).toBeUndefined();
  });

  it('an event that happened just before a product page opened waits for that page to be checked', async () => {
    const release = holdScreeningFor(5);
    allow();
    enterPage('/products', '');
    const pending = trackCartChange('add_to_cart', line({ productId: 7, name: 'Green scarf' }), 1);
    enterPage('/products/5', '');
    await settle();
    expect(sentNames()).toEqual(['page_view']);
    release();
    expect(await pending).toBe(true);
    expect(sentEvents().map((event) => [event.name, event.params.page_location])).toEqual([
      ['page_view', `${ORIGIN}/products`],
      ['page_view', `${ORIGIN}/products/5`],
      ['add_to_cart', `${ORIGIN}/products`],
    ]);
  });

  it('…and is dropped when that page is a pharmacy product\'s: nothing is sent while it is open', async () => {
    api.restricted.add(5);
    const release = holdScreeningFor(5);
    allow();
    enterPage('/products', '');
    const pending = trackCartChange('add_to_cart', line({ productId: 7, name: 'Green scarf' }), 1);
    enterPage('/products/5', '');
    await settle();
    release();
    expect(await pending).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
    expect(disableFlag()).toBe(true);
  });
});

describe('view_item', () => {
  it('follows the page view, once per visit to the page, with public catalogue data only', async () => {
    allow();
    enterPage('/products/5', '');
    const first = trackProductView(product());
    const second = trackProductView(product());
    expect(await first).toBe(true);
    expect(await second).toBe(false);
    expect(await trackProductView(product())).toBe(false);
    expect(sentNames()).toEqual(['page_view', 'view_item']);
    expect(sentNamed('view_item')[0].params).toEqual({
      items: [{ item_id: '5', item_name: 'Red shoes', price: 1500, item_brand: 'Acme Store', item_category: 'Shoes' }],
      value: 1500,
      currency: 'NGN',
      page_location: `${ORIGIN}/products/5`,
      page_referrer: '',
      page_title: 'Product',
      send_to: MEASUREMENT_ID,
    });
  });

  it('is reported again on a later visit to the same product', async () => {
    allow();
    enterPage('/products/5', '');
    await trackProductView(product());
    enterPage('/products', '');
    enterPage('/products/5', '');
    await trackProductView(product());
    expect(sentNamed('view_item')).toHaveLength(2);
  });

  it('ignores a product that is not the one this page is about, and any product on another kind of page', async () => {
    allow();
    enterPage('/products/5', '');
    expect(await trackProductView(product({ id: 6 }))).toBe(false);
    enterPage('/dashboard/vendor', '');
    expect(await trackProductView(product())).toBe(false);
    await settle();
    expect(sentNamed('view_item')).toEqual([]);
  });

  it('a product that loaded before the visitor said yes is reported with the page when they do', async () => {
    as('anon');
    setAnalyticsState({ config: CONFIG, permitted: false });
    enterPage('/products/5', '');
    expect(await trackProductView(product())).toBe(false);
    expect(api.calls).toEqual([]);
    grant();
    setAnalyticsState({ config: CONFIG, permitted: true });
    await settle();
    expect(sentNames()).toEqual(['page_view', 'view_item']);
  });

  it('without a known currency it carries no value, currency or price', async () => {
    allow();
    enterPage('/products/5', '');
    await trackProductView(product({ currency: null }));
    expect(sentNamed('view_item')[0].params).toMatchObject({ items: [{ item_id: '5', item_name: 'Red shoes', item_brand: 'Acme Store', item_category: 'Shoes' }] });
    expect(sentNamed('view_item')[0].params).not.toHaveProperty('value');
    expect(sentNamed('view_item')[0].params).not.toHaveProperty('currency');
  });
});

describe('lists and searches', () => {
  it('reports the products of a list under the page\'s list name, without positions', async () => {
    allow();
    enterPage('/products', '');
    expect(await trackProductList([product(), product({ id: 6, name: 'Blue hat', price: 250 })])).toBe(true);
    expect(sentNamed('view_item_list')[0].params).toMatchObject({
      item_list_id: 'catalogue',
      item_list_name: 'Catalogue',
      items: [
        { item_id: '5', item_name: 'Red shoes', price: 1500, item_brand: 'Acme Store', item_category: 'Shoes' },
        { item_id: '6', item_name: 'Blue hat', price: 250, item_brand: 'Acme Store', item_category: 'Shoes' },
      ],
      value: 1750,
      currency: 'NGN',
      page_location: `${ORIGIN}/products`,
    });
    expect(JSON.stringify(sentNamed('view_item_list'))).not.toContain('index');
  });

  it('leaves pharmacy products out of a list', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/products', '');
    await trackProductList([product(), product({ id: 777, name: 'Artemether tablets' }), product({ id: 6 })]);
    expect((sentNamed('view_item_list')[0].params.items as Array<{ item_id: string }>).map((item) => item.item_id)).toEqual(['5', '6']);
    expect(everythingSent()).not.toMatch(/777|Artemether/);
  });

  it('a list of pharmacy products only is not reported', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/products', '');
    expect(await trackProductList([product({ id: 777 })])).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('reports at most one page of products', async () => {
    allow();
    enterPage('/products', '');
    await trackProductList(Array.from({ length: 60 }, (_, index) => product({ id: index + 1 })));
    expect(sentNamed('view_item_list')[0].params.items).toHaveLength(24);
    // …but all of them are checked: the search rule looks at the whole response.
    expect(api.screenCalls[0].ids).toHaveLength(60);
  });

  it('reports a search term with its results', async () => {
    allow();
    enterPage('/search', '?q=Red+Shoes');
    await trackProductList([product()], { term: '  Red   Shoes ' });
    expect(sentNames()).toEqual(['page_view', 'search', 'view_item_list']);
    expect(sentNamed('search')[0].params).toEqual({
      search_term: 'red shoes', page_location: `${ORIGIN}/search`, page_referrer: '', page_title: 'Search', send_to: MEASUREMENT_ID,
    });
    expect(sentNamed('view_item_list')[0].params).toMatchObject({ item_list_id: 'search_results', item_list_name: 'Search results' });
  });

  it('a search whose results include a pharmacy product is not reported at all', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/search', '?q=malaria+tablets');
    await trackProductList([product(), product({ id: 777, name: 'Artemether tablets' })], { term: 'malaria tablets' });
    expect(sentNamed('search')).toEqual([]);
    expect(everythingSent()).not.toMatch(/malaria|777|Artemether/);
    // The other products of the list are still a list.
    expect((sentNamed('view_item_list')[0].params.items as unknown[]).length).toBe(1);
  });

  it('the pharmacy product counts even when it is beyond the products reported', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/search', '');
    const products = Array.from({ length: 40 }, (_, index) => product({ id: index + 1 }));
    products[39] = product({ id: 777 });
    await trackProductList(products, { term: 'fever' });
    expect(sentNamed('search')).toEqual([]);
    expect(sentNamed('view_item_list')).toHaveLength(1);
  });

  it.each(['http-error', 'network-error'] as const)('when the check fails (%s) neither the search nor the list is reported', async (mode) => {
    api.screening = mode;
    allow();
    enterPage('/search', '');
    expect(await trackProductList([product()], { term: 'shoes' })).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('a search without results is reported as a search', async () => {
    allow();
    enterPage('/search', '');
    expect(await trackProductList([], { term: 'unobtainium' })).toBe(true);
    expect(sentNames()).toEqual(['page_view', 'search']);
  });

  it.each(['ada@example.com', '0803 123 4567', 'WMPC-20261110-0042', 'x', ''])('never reports the search text %j', async (term) => {
    allow();
    enterPage('/search', '');
    await trackProductList([product()], { term });
    expect(sentNamed('search')).toEqual([]);
    expect(sentNamed('view_item_list')).toHaveLength(1);
  });

  it('the same term and the same list are reported once per visit to the page', async () => {
    allow();
    enterPage('/search', '');
    await trackProductList([product()], { term: 'shoes' });
    await trackProductList([product()], { term: 'Shoes ' });
    await trackProductList([product()], null);
    expect(sentNames()).toEqual(['page_view', 'search', 'view_item_list']);
    await trackProductList([product({ id: 6 })], { term: 'hats' });
    expect(sentNames()).toEqual(['page_view', 'search', 'view_item_list', 'search', 'view_item_list']);
  });

  it('bounds how many lists one page reports', async () => {
    allow();
    enterPage('/products', '');
    for (let id = 1; id <= 15; id += 1) await trackProductList([product({ id })]);
    expect(sentNamed('view_item_list')).toHaveLength(10);
  });

  it('nothing is reported from a page that has no list — in particular not from a standard page', async () => {
    allow();
    for (const pathname of ['/', '/deals', '/dashboard/vendor', '/cart', '/communities/5']) {
      enterPage(pathname, '');
      expect(await trackProductList([product()], { term: 'shoes' })).toBe(false);
    }
    expect(sentNames().filter((name) => name !== 'page_view')).toEqual([]);
    expect(api.calls).toEqual([]);
  });

  it('a result that arrives after the visitor has left is dropped', async () => {
    allow();
    enterPage('/search', '');
    const pending = trackProductList([product()], { term: 'shoes' });
    enterPage('/cart', '');
    expect(await pending).toBe(false);
    expect(sentNames()).toEqual(['page_view', 'page_view']);
  });
});

describe('select_item and add_to_wishlist', () => {
  it('reports a followed product link with what is known about the product', async () => {
    allow();
    enterPage('/products', '');
    await trackProductList([product()]);
    rememberProduct(product());
    expect(await trackSelectItem(5)).toBe(true);
    expect(sentNamed('select_item')[0].params).toMatchObject({
      item_list_name: 'Catalogue',
      items: [{ item_id: '5', item_name: 'Red shoes', price: 1500, item_brand: 'Acme Store', item_category: 'Shoes' }],
      page_location: `${ORIGIN}/products`,
    });
  });

  it('checks a product it knows nothing about, and reports the id only', async () => {
    allow();
    enterPage('/', '');
    expect(await trackSelectItem(42)).toBe(true);
    expect(api.screenCalls.map((call) => call.ids)).toEqual([[42]]);
    expect(sentNamed('select_item')[0].params).toMatchObject({ item_list_name: 'Home', items: [{ item_id: '42' }] });
    expect(sentNamed('select_item')[0].params).not.toHaveProperty('value');
  });

  it('is described as the page the link was on, even when the product page has opened by the time the check returns', async () => {
    allow();
    enterPage('/', '');
    const pending = trackSelectItem(42);
    enterPage('/products/42', '');
    expect(await pending).toBe(true);
    await settle();
    expect(sentNames()).toEqual(['page_view', 'page_view', 'select_item']);
    expect(sentNamed('select_item')[0].params.page_location).toBe(`${ORIGIN}/`);
    expect(api.screenCalls).toHaveLength(1);
  });

  it('never reports a link to a pharmacy product', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/', '');
    const pending = trackSelectItem(777);
    enterPage('/products/777', '');
    expect(await pending).toBe(false);
    await settle();
    expect(sentNames()).toEqual(['page_view']);
    expect(everythingSent()).not.toContain('777');
  });

  it('is not reported from a standard page, and the server is not even asked', async () => {
    allow();
    enterPage('/dashboard/vendor', '');
    expect(await trackSelectItem(5)).toBe(false);
    enterPage('/communities/5', '');
    expect(await trackSelectItem(5)).toBe(false);
    expect(api.calls).toEqual([]);
  });

  it('ignores a link to the product the page is already about', async () => {
    allow();
    enterPage('/products/5', '');
    await settle();
    expect(await trackSelectItem(5)).toBe(false);
  });

  it('reports a wishlist add for a product seen on a catalogue page, and nothing otherwise', async () => {
    allow();
    enterPage('/products/5', '');
    await settle();
    expect(await trackWishlistAdd(5)).toBe(false); // nothing is known about the product yet
    rememberProduct(product());
    expect(await trackWishlistAdd(5)).toBe(true);
    expect(sentNamed('add_to_wishlist')[0].params).toMatchObject({ items: [{ item_id: '5', item_name: 'Red shoes' }], value: 1500, currency: 'NGN' });
    enterPage('/wishlist', '');
    expect(await trackWishlistAdd(5)).toBe(false);
    expect(sentNamed('add_to_wishlist')).toHaveLength(1);
  });

  it('never reports a pharmacy product added to a wishlist', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/products', '');
    rememberProduct(product({ id: 777, name: 'Artemether tablets' }));
    expect(await trackWishlistAdd(777)).toBe(false);
    expect(everythingSent()).not.toMatch(/777|Artemether/);
  });
});

describe('cart events', () => {
  it('reports an add with the units added — and no value, because a cart line has no currency', async () => {
    allow();
    enterPage('/dashboard/vendor', '');
    expect(await trackCartChange('add_to_cart', line({ quantity: 7 }), 2)).toBe(true);
    expect(sentNamed('add_to_cart')[0].params).toEqual({
      items: [{ item_id: '5', item_name: 'Red shoes', quantity: 2, item_brand: 'Acme Store' }],
      page_location: `${ORIGIN}/dashboard/vendor`,
      page_referrer: '',
      page_title: expect.any(String),
      send_to: MEASUREMENT_ID,
    });
    expect(everythingSent()).not.toMatch(/NGN|"value"|"price"/);
  });

  it('reports value and currency once the product has been seen with a currency', async () => {
    allow();
    enterPage('/products', '');
    rememberProduct(product({ currency: 'USD' }));
    await trackCartChange('add_to_cart', line(), 2);
    expect(sentNamed('add_to_cart')[0].params).toMatchObject({
      items: [{ item_id: '5', item_name: 'Red shoes', price: 1500, quantity: 2, item_brand: 'Acme Store', item_category: 'Shoes' }],
      value: 3000,
      currency: 'USD',
    });
  });

  it('reports a removal the same way', async () => {
    allow();
    enterPage('/cart', '');
    expect(await trackCartChange('remove_from_cart', line(), 2)).toBe(true);
    expect(sentNamed('remove_from_cart')[0].params).toMatchObject({ items: [{ item_id: '5', quantity: 2 }] });
  });

  it('never reports a demo product', async () => {
    allow();
    enterPage('/cart', '');
    expect(await trackCartChange('add_to_cart', line({ isDemo: true }), 1)).toBe(false);
    expect(api.calls).toEqual([]);
  });

  it('never reports a pharmacy product', async () => {
    api.restricted.add(777);
    allow();
    enterPage('/cart', '');
    expect(await trackCartChange('add_to_cart', line({ productId: 777, name: 'Artemether tablets' }), 1)).toBe(false);
    expect(await trackCartChange('remove_from_cart', line({ productId: 777, name: 'Artemether tablets' }), 1)).toBe(false);
    expect(everythingSent()).not.toMatch(/777|Artemether/);
  });

  it('fails closed when the check fails', async () => {
    api.screening = 'network-error';
    allow();
    enterPage('/cart', '');
    expect(await trackCartChange('add_to_cart', line(), 1)).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('an event about products already checked is handed over at once — a click is followed by a page change straight away', async () => {
    allow();
    enterPage('/products', '');
    await trackProductList([product()]);
    const asked = api.screenCalls.length;
    void trackSelectItem(5);
    void trackCartChange('add_to_cart', line(), 1);
    // Nothing is awaited here.
    expect(sentNames().slice(-2)).toEqual(['select_item', 'add_to_cart']);
    expect(api.screenCalls).toHaveLength(asked);
  });

  it('ignores anything that is not a positive whole number of units', async () => {
    allow();
    enterPage('/cart', '');
    for (const units of [0, -1, 1.5, Number.NaN]) expect(await trackCartChange('add_to_cart', line(), units)).toBe(false);
  });

  it('an add made just before moving into an excluded area is dropped, not sent from there', async () => {
    allow();
    enterPage('/products', '');
    const pending = trackCartChange('add_to_cart', line(), 1);
    enterPage('/pharmacy', '');
    expect(await pending).toBe(false);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('an add made just before moving to another measurable page is still reported, as the page it happened on', async () => {
    allow();
    enterPage('/products', '');
    const pending = trackCartChange('add_to_cart', line(), 1);
    enterPage('/cart', '');
    expect(await pending).toBe(true);
    expect(sentNamed('add_to_cart')[0].params.page_location).toBe(`${ORIGIN}/products`);
  });
});

describe('view_cart, begin_checkout and add_payment_info', () => {
  const CART = [line(), line({ productId: 6, name: 'Blue hat', price: 250, quantity: 1 })];

  it('reports the cart when the cart page opens, once per visit', async () => {
    setAnalyticsCartReader(() => CART);
    allow();
    enterPage('/cart', '');
    await settle();
    notifyCartRestored();
    await settle();
    expect(sentNames()).toEqual(['page_view', 'view_cart']);
    expect(sentNamed('view_cart')[0].params).toMatchObject({
      items: [{ item_id: '5', item_name: 'Red shoes', quantity: 2 }, { item_id: '6', item_name: 'Blue hat', quantity: 1 }],
      page_location: `${ORIGIN}/cart`,
    });
  });

  it('reports begin_checkout when the checkout page opens', async () => {
    setAnalyticsCartReader(() => CART);
    rememberProduct(product());
    rememberProduct(product({ id: 6, name: 'Blue hat', price: 250 }));
    allow();
    enterPage('/checkout', '');
    await settle();
    expect(sentNames()).toEqual(['page_view', 'begin_checkout']);
    expect(sentNamed('begin_checkout')[0].params).toMatchObject({ value: 3250, currency: 'NGN' });
  });

  it('leaves pharmacy lines out and counts the value from what remains', async () => {
    api.restricted.add(777);
    rememberProduct(product());
    rememberProduct(product({ id: 777, name: 'Artemether tablets', price: 900 }));
    setAnalyticsCartReader(() => [line(), line({ productId: 777, name: 'Artemether tablets', price: 900, quantity: 3 })]);
    allow();
    enterPage('/cart', '');
    await settle();
    expect(sentNamed('view_cart')[0].params).toMatchObject({ items: [{ item_id: '5', quantity: 2, price: 1500 }], value: 3000, currency: 'NGN' });
    expect(everythingSent()).not.toMatch(/777|Artemether|2700|5700/);
  });

  it('a cart of pharmacy products only is not reported', async () => {
    api.restricted.add(777);
    setAnalyticsCartReader(() => [line({ productId: 777 })]);
    allow();
    enterPage('/checkout', '');
    await settle();
    expect(sentNames()).toEqual(['page_view']);
  });

  it('waits for the cart to be restored, and does not report an empty cart', async () => {
    let cart: unknown[] = [];
    setAnalyticsCartReader(() => cart);
    allow();
    enterPage('/cart', '');
    await settle();
    expect(sentNames()).toEqual(['page_view']);
    cart = CART;
    notifyCartRestored();
    await settle();
    expect(sentNames()).toEqual(['page_view', 'view_cart']);
  });

  it('a broken cart reader breaks nothing', async () => {
    setAnalyticsCartReader(() => { throw new Error('store is gone'); });
    allow();
    enterPage('/cart', '');
    enterPage('/orders', '');
    notifyCartRestored();
    await settle();
    expect(sentNames()).toEqual(['page_view', 'page_view']);
  });

  it('a page that is neither the cart nor the checkout reports neither, whatever is in the cart', async () => {
    setAnalyticsCartReader(() => CART);
    allow();
    for (const pathname of ['/', '/products', '/orders', '/wishlist']) {
      enterPage(pathname, '');
      notifyCartRestored();
      await settle();
    }
    expect(sentNames()).toEqual(['page_view', 'page_view', 'page_view', 'page_view']);
    expect(api.screenCalls).toEqual([]);
  });

  it('a cart view still being checked when the visitor goes on to the checkout is reported as the cart page', async () => {
    setAnalyticsCartReader(() => CART);
    allow();
    enterPage('/cart', '');
    enterPage('/checkout', '');
    await settle();
    expect(sentEvents().map((event) => [event.name, event.params.page_location]).sort()).toEqual([
      ['begin_checkout', `${ORIGIN}/checkout`],
      ['page_view', `${ORIGIN}/cart`],
      ['page_view', `${ORIGIN}/checkout`],
      ['view_cart', `${ORIGIN}/cart`],
    ]);
  });

  it('reports add_payment_info once per visit to the checkout page, with the payment type', async () => {
    setAnalyticsCartReader(() => CART);
    allow();
    enterPage('/checkout', '');
    await settle();
    expect(await trackPaymentInfo('WALLET')).toBe(true);
    expect(await trackPaymentInfo('CARD')).toBe(false);
    expect(sentNamed('add_payment_info')).toHaveLength(1);
    expect(sentNamed('add_payment_info')[0].params).toMatchObject({ payment_type: 'wallet', items: [{ item_id: '5', quantity: 2 }, { item_id: '6', quantity: 1 }] });
  });

  it('only from the checkout page, and never with a payment type that is not a plain word', async () => {
    setAnalyticsCartReader(() => CART);
    allow();
    enterPage('/cart', '');
    expect(await trackPaymentInfo('WALLET')).toBe(false);
    enterPage('/checkout', '');
    await settle();
    expect(await trackPaymentInfo('card 4111 1111 1111 1111')).toBe(true);
    expect(sentNamed('add_payment_info')[0].params).not.toHaveProperty('payment_type');
    expect(everythingSent()).not.toContain('4111');
  });
});

describe('sign-in and sign-up', () => {
  it('reports how somebody signed in — never who', () => {
    allow();
    enterPage('/login', '');
    expect(trackLogin('password')).toBe(true);
    expect(sentNamed('login')[0].params).toEqual({ method: 'password', page_location: `${ORIGIN}/login`, page_referrer: '', page_title: expect.any(String), send_to: MEASUREMENT_ID });
  });

  it.each(['/admin/login', '/control-admin/login', '/super-admin/login', '/pos', '/pharmacy', '/identity-verification', '/secrets'])(
    'a sign-in on %s is never reported, not even later',
    (pathname) => {
      allow();
      enterPage('/', '');
      enterPage(pathname, '');
      expect(trackLogin('password')).toBe(false);
      expect(trackLogin('oauth')).toBe(false);
      enterPage('/', '');
      expect(sentNamed('login')).toEqual([]);
    },
  );

  it('a sign-in with a provider completes on an excluded return page and is reported from the next page', () => {
    allow();
    enterPage('/auth/oauth/callback', '?code=4/0AbCdEf&state=xyz');
    expect(trackLogin('oauth')).toBe(false);
    expect(window.dataLayer).toBeUndefined();
    enterPage('/', '');
    expect(sentNames()).toEqual(['page_view', 'login']);
    expect(sentNamed('login')[0].params).toMatchObject({ method: 'oauth', page_location: `${ORIGIN}/` });
    expect(everythingSent()).not.toMatch(/0AbCdEf|xyz|callback/);
    // Once.
    enterPage('/cart', '');
    expect(sentNamed('login')).toHaveLength(1);
  });

  it('a kept sign-in is dropped after two minutes', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    allow();
    enterPage('/auth/oauth/callback', '');
    trackLogin('oauth');
    vi.setSystemTime(new Date('2026-11-10T10:02:01Z'));
    enterPage('/', '');
    expect(sentNames()).toEqual(['page_view']);
  });

  it('a kept sign-in is dropped when it leads into a staff area first… and reported if a measurable page follows in time', () => {
    allow();
    enterPage('/auth/oauth/callback', '');
    trackLogin('oauth');
    enterPage('/dashboard/admin', '');
    expect(window.dataLayer).toBeUndefined();
    enterPage('/', '');
    expect(sentNames()).toEqual(['page_view', 'login']);
  });

  it('a sign-in made before the account allowed analytics is not reported when it does', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    as('anon');
    setAnalyticsState({ config: CONFIG, permitted: false });
    enterPage('/login', '');
    expect(trackLogin('password')).toBe(false);
    // The account is now known; it says yes ten seconds after signing in.
    as(ACCOUNT);
    vi.setSystemTime(new Date('2026-11-10T10:00:10Z'));
    grant();
    enterPage('/', '');
    setAnalyticsState({ config: CONFIG, permitted: true });
    expect(sentNames()).toEqual(['page_view']);
  });

  it('a sign-in into an account that had already allowed analytics is reported once that is known', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-01T09:00:00Z') });
    as(ACCOUNT);
    grant(); // the account said yes on this device days ago
    as('anon');
    vi.setSystemTime(new Date('2026-11-10T10:00:00Z'));
    setAnalyticsState({ config: CONFIG, permitted: false });
    enterPage('/login', '');
    expect(trackLogin('password')).toBe(false);
    as(ACCOUNT);
    enterPage('/', '');
    vi.setSystemTime(new Date('2026-11-10T10:00:03Z'));
    setAnalyticsState({ config: CONFIG, permitted: true });
    expect(sentNames()).toEqual(['page_view', 'login']);
    expect(sentNamed('login')[0].params).toMatchObject({ method: 'password' });
  });

  it('reports a sign-up, and not the automatic sign-in that follows it', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    allow();
    enterPage('/register', '');
    expect(trackSignUp('password')).toBe(true);
    expect(trackLogin('password')).toBe(false);
    expect(sentNames()).toEqual(['page_view', 'sign_up']);
    expect(sentNamed('sign_up')[0].params).toMatchObject({ method: 'password' });
    // Only that one: a real sign-in afterwards counts.
    expect(trackLogin('password')).toBe(true);
    enterPage('/', '');
    expect(sentNamed('login')).toHaveLength(1);
  });

  it('a sign-in more than a minute after a sign-up is a sign-in', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T10:00:00Z') });
    allow();
    enterPage('/register', '');
    trackSignUp('password');
    vi.setSystemTime(new Date('2026-11-10T10:01:01Z'));
    expect(trackLogin('password')).toBe(true);
  });

  it('a sign-up on a staff page is not reported', () => {
    allow();
    enterPage('/admin/login', '');
    expect(trackSignUp('password')).toBe(false);
    expect(window.dataLayer).toBeUndefined();
  });
});

describe('enquiries, reviews and booking requests', () => {
  it('are reported from catalogue pages, as the bare fact', () => {
    allow();
    enterPage('/b2b', '');
    expect(trackAction('generate_lead')).toBe(true);
    enterPage('/products/top-selling', '');
    expect(trackAction('review_submitted')).toBe(true);
    enterPage('/services/listings/77', '');
    expect(trackAction('service_booking_requested')).toBe(true);
    const params = sentNamed('service_booking_requested')[0].params;
    expect(params).toEqual({ page_location: `${ORIGIN}/services/listings/[id]`, page_referrer: `${ORIGIN}/products/top-selling`, page_title: 'Service listing', send_to: MEASUREMENT_ID });
    expect(everythingSent()).not.toContain('/77');
  });

  it('are not reported from standard pages', () => {
    allow();
    for (const pathname of ['/dashboard/vendor', '/communities/5', '/forum/9', '/services/providers/31', '/checkout']) {
      enterPage(pathname, '');
      expect(trackAction('generate_lead')).toBe(false);
      expect(trackAction('review_submitted')).toBe(false);
      expect(trackAction('service_booking_requested')).toBe(false);
    }
    expect(sentNames().filter((name) => name !== 'page_view')).toEqual([]);
  });
});

describe('purchases and refunds released by the server', () => {
  it('hands a released purchase to the tag, once', () => {
    allow();
    enterPage('/orders', '');
    expect(dispatchReleasedEvent(PURCHASE)).toBe(true);
    expect(dispatchReleasedEvent(PURCHASE)).toBe(false);
    expect(dispatchReleasedEvent({ ...PURCHASE })).toBe(false);
    expect(sentNamed('purchase')).toHaveLength(1);
    expect(sentNamed('purchase')[0].params).toEqual({ ...PURCHASE.parameters, page_location: `${ORIGIN}/orders`, page_referrer: '', page_title: expect.any(String), send_to: MEASUREMENT_ID });
    expect(dispatchReleasedEvent(REFUND)).toBe(true);
    expect(sentNamed('refund')[0].params).toMatchObject({ transaction_id: 'wmpc.0123456789abcdef01234567', value: 3000, currency: 'NGN' });
  });

  it('can be reported from standard and catalogue pages, never from an excluded one', () => {
    allow();
    enterPage('/orders', '');
    expect(canReportPurchases()).toBe(true);
    enterPage('/', '');
    expect(canReportPurchases()).toBe(true);
    enterPage('/dashboard/admin', '');
    expect(canReportPurchases()).toBe(false);
    enterPage('/pharmacy/orders', '');
    expect(canReportPurchases()).toBe(false);
  });

  it('cannot be reported while a product page is still being checked', async () => {
    allow();
    enterPage('/products/5', '');
    expect(canReportPurchases()).toBe(false);
    await settle();
    expect(canReportPurchases()).toBe(true);
  });

  it('one released just as the visitor moved into an excluded area waits for the next measurable page', () => {
    allow();
    enterPage('/orders', '');
    enterPage('/dashboard/admin', '');
    expect(dispatchReleasedEvent(PURCHASE)).toBe(false);
    expect(dispatchReleasedEvent(PURCHASE)).toBe(false);
    expect(sentNamed('purchase')).toEqual([]);
    enterPage('/', '');
    expect(sentNames()).toEqual(['page_view', 'page_view', 'purchase']);
    expect(sentNamed('purchase')[0].params.page_location).toBe(`${ORIGIN}/`);
    enterPage('/cart', '');
    expect(sentNamed('purchase')).toHaveLength(1);
  });

  it('keeps a bounded number of waiting purchases', () => {
    allow();
    enterPage('/orders', '');
    enterPage('/dashboard/admin', '');
    for (let index = 0; index < 45; index += 1) expect(dispatchReleasedEvent({ ...PURCHASE, eventId: `wmpc.purchase.${index}` })).toBe(false);
    enterPage('/orders', '');
    expect(sentNamed('purchase')).toHaveLength(40);
  });

  it('a purchase is handed over at most once, even when Google\'s tag fails while taking it', () => {
    allow();
    enterPage('/orders', '');
    const working = window.gtag;
    window.gtag = () => { throw new Error('tag exploded'); };
    expect(dispatchReleasedEvent(PURCHASE)).toBe(false);
    window.gtag = working;
    // It may or may not have reached Google before failing: it is not sent a second time.
    expect(dispatchReleasedEvent(PURCHASE)).toBe(false);
    expect(sentNamed('purchase')).toEqual([]);
  });

  it('nothing waits for a browser that is no longer permitted', () => {
    allow();
    enterPage('/orders', '');
    enterPage('/dashboard/admin', '');
    dispatchReleasedEvent(PURCHASE);
    // The account signs out; somebody else says yes on this browser.
    setAnalyticsConsent('denied');
    setAnalyticsState({ config: CONFIG, permitted: false });
    setAnalyticsConsent('granted');
    setAnalyticsState({ config: CONFIG, permitted: true });
    enterPage('/', '');
    expect(sentNamed('purchase')).toEqual([]);
  });

  it('is dropped, not kept, when consent has just ended', () => {
    allow();
    enterPage('/orders', '');
    setAnalyticsConsent('denied');
    expect(dispatchReleasedEvent(PURCHASE)).toBe(false);
    setAnalyticsConsent('granted');
    setAnalyticsState({ config: CONFIG, permitted: true });
    enterPage('/', '');
    expect(sentNamed('purchase')).toEqual([]);
  });
});

describe('robustness', () => {
  it('nothing here throws, whatever it is given and whatever state the page is in', async () => {
    const calls = [
      () => enterPage(undefined as unknown as string, undefined as unknown as string),
      () => setAnalyticsState(null as unknown as { config: typeof CONFIG; permitted: boolean }),
      () => trackProductView(null as unknown as AnalyticsProduct),
      () => trackProductList(null as unknown as AnalyticsProduct[], { term: {} }),
      () => trackSelectItem(Number.NaN),
      () => trackWishlistAdd(-1),
      () => trackCartChange('add_to_cart', undefined, 1),
      () => trackPaymentInfo({}),
      () => trackLogin('password'),
      () => trackSignUp('password'),
      () => trackAction('generate_lead'),
      () => dispatchReleasedEvent(null as unknown as ReleasedEvent),
      () => notifyCartRestored(),
      () => canReportPurchases(),
    ];
    for (const call of calls) expect(call).not.toThrow();
    allow();
    enterPage('/products', '');
    window.gtag = () => { throw new Error('tag exploded'); };
    for (const call of calls) expect(call).not.toThrow();
    await settle();
  });

  it('a tag loaded by something else on the page is not used', () => {
    grant();
    void ensureGoogleTagLoaded({ ...CONFIG, measurementId: 'G-SOMEONEELSE' }, { location: `${ORIGIN}/`, referrer: '', title: '' });
    const before = tagCalls().length;
    setAnalyticsState({ config: CONFIG, permitted: true });
    enterPage('/products', '');
    trackSignUp('password');
    expect(tagCalls().slice(before).filter((call) => call[0] === 'event')).toEqual([]);
  });
});
