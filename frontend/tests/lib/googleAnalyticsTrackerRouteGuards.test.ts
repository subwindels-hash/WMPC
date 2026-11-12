import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Google Analytics — what the tracker does if the page table lets it down.
//
// Which pages are excluded is decided by lib/analytics/routes.ts, and that
// file is tested on its own. The tracker does not rely on it being right in
// every respect: it refuses to measure a page the table calls excluded, AND a
// page for which no reportable address exists, AND a page whose address could
// not be classified at all. This suite breaks the table in one way at a time
// and checks that the remaining rule still holds.
// ---------------------------------------------------------------------------

type Fault =
  | 'none'
  /** An address can be built for a page the table calls excluded. */
  | 'address-for-excluded'
  /** No address can be built for a page the table calls measurable. */
  | 'no-address'
  /** Building the address fails. */
  | 'address-throws'
  /** Classifying the address fails. */
  | 'classify-throws';

const table = vi.hoisted(() => ({ fault: 'none' as Fault }));
const FAULTY_PATH = '/orders';
const EXCLUDED_PATH = '/dashboard/admin/users';

vi.mock('@/lib/analytics/routes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analytics/routes')>();
  return {
    ...actual,
    classifyPath: (pathname: string) => {
      if (table.fault === 'classify-throws' && pathname === FAULTY_PATH) throw new Error('the page table broke');
      return actual.classifyPath(pathname);
    },
    pageLocation: (route: Parameters<typeof actual.pageLocation>[0], origin: string, search: string) => {
      if (table.fault === 'address-for-excluded' && route.area === 'excluded') return `${origin}/leaked-address`;
      if (table.fault === 'no-address' && route.pattern === FAULTY_PATH) return null;
      if (table.fault === 'address-throws' && route.pattern === FAULTY_PATH) throw new Error('the page table broke');
      return actual.pageLocation(route, origin, search);
    },
  };
});

const tracker = await import('@/lib/analytics/tracker');
const { rememberProduct } = await import('@/lib/analytics/events');
const harness = await import('./googleAnalyticsHarness');
const { ORIGIN, allow, disableFlag, googleScripts, resetGoogleAnalytics, sentEvents, sentNames, settle, stubApi, tagCalls } = harness;

const LINE = { productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500, quantity: 2 };
const PURCHASE = {
  event: 'purchase' as const,
  eventId: 'wmpc.purchase.0123456789abcdef01234567',
  parameters: { transaction_id: 'wmpc.0123456789abcdef01234567', value: 3000, currency: 'NGN' },
};

/** Whatever the visitor does on the page, nothing reaches Google and nothing is asked of the server. */
async function expectNothingFromThisPage(sentBefore: string[]): Promise<void> {
  const api = stubApi();
  expect(tracker.trackAction('generate_lead')).toBe(false);
  expect(tracker.trackSignUp('password')).toBe(false);
  expect(await tracker.trackCartChange('add_to_cart', LINE, 1)).toBe(false);
  expect(await tracker.trackSelectItem(5)).toBe(false);
  expect(await tracker.trackProductList([{ id: 5, name: 'Red shoes', price: 1500, currency: 'NGN', brand: null, category: null, quantity: null }], { term: 'red shoes' })).toBe(false);
  expect(tracker.canReportPurchases()).toBe(false);
  expect(tracker.dispatchReleasedEvent(PURCHASE)).toBe(false);
  await settle();
  expect(sentNames()).toEqual(sentBefore);
  expect(api.calls).toEqual([]);
}

beforeEach(() => {
  resetGoogleAnalytics();
  table.fault = 'none';
  stubApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetGoogleAnalytics();
});

describe('the fixture itself', () => {
  it('without a fault the pages used here behave as everywhere else', () => {
    allow();
    tracker.enterPage('/products', '');
    tracker.enterPage(FAULTY_PATH, '');
    tracker.enterPage(EXCLUDED_PATH, '');
    expect(sentEvents().map((event) => event.params.page_location)).toEqual([`${ORIGIN}/products`, `${ORIGIN}${FAULTY_PATH}`]);
    expect(disableFlag()).toBe(true);
  });
});

describe('a page the table calls excluded — even if an address could be built for it', () => {
  beforeEach(() => { table.fault = 'address-for-excluded'; });

  it('is not measured as the first page of a visit: Google\'s script is not loaded', async () => {
    allow();
    tracker.enterPage(EXCLUDED_PATH, '');
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });

  it('is not measured after another page: the tag is switched off and nothing is sent', async () => {
    rememberProduct({ id: 5, name: 'Red shoes', price: 1500, currency: 'NGN', brand: null, category: null, quantity: null });
    allow();
    tracker.enterPage('/products', '');
    tracker.enterPage(EXCLUDED_PATH, '');
    expect(disableFlag()).toBe(true);
    await expectNothingFromThisPage(['page_view']);
    expect(JSON.stringify(tagCalls())).not.toMatch(/leaked-address|dashboard/);
  });
});

describe.each(['no-address', 'address-throws'] as const)('a page for which no address can be built (%s) — whatever the table calls it', (fault) => {
  beforeEach(() => { table.fault = fault; });

  it('is not measured as the first page of a visit: Google\'s script is not loaded', async () => {
    allow();
    tracker.enterPage(FAULTY_PATH, '');
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
    expect(tracker.canReportPurchases()).toBe(false);
  });

  it('is not measured after another page: the tag is switched off and nothing is sent', async () => {
    allow();
    tracker.enterPage('/products', '');
    tracker.enterPage(FAULTY_PATH, '');
    expect(disableFlag()).toBe(true);
    await expectNothingFromThisPage(['page_view']);
  });

  it('the next page is measured again, and does not say where the visitor came from', () => {
    allow();
    tracker.enterPage('/products', '');
    tracker.enterPage(FAULTY_PATH, '');
    tracker.enterPage('/cart', '');
    expect(disableFlag()).toBe(false);
    expect(sentEvents().map((event) => [event.params.page_location, event.params.page_referrer])).toEqual([
      [`${ORIGIN}/products`, ''],
      [`${ORIGIN}/cart`, `${ORIGIN}/`],
    ]);
  });
});

describe('an address that cannot be classified is no page at all', () => {
  it.each([
    ['the table fails on it', () => { table.fault = 'classify-throws'; tracker.enterPage(FAULTY_PATH, ''); }],
    ['it is not text', () => tracker.enterPage(null as unknown as string, '')],
    ['it is missing', () => tracker.enterPage(undefined as unknown as string, '')],
    ['it is an object', () => tracker.enterPage({ pathname: '/products' } as unknown as string, '')],
  ])('%s: the page before it is over, the tag is switched off, nothing is sent', async (_label, enter) => {
    allow();
    tracker.enterPage('/products', '');
    expect(sentNames()).toEqual(['page_view']);
    enter();
    expect(tracker.currentAnalyticsRoute()).toBeNull();
    expect(disableFlag()).toBe(true);
    await expectNothingFromThisPage(['page_view']);
  });

  it('as the first page of a visit: Google\'s script is not loaded', async () => {
    table.fault = 'classify-throws';
    allow();
    tracker.enterPage(FAULTY_PATH, '');
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });

  it('something that happened on the page before it is not sent from there either', async () => {
    table.fault = 'classify-throws';
    const api = stubApi();
    allow();
    tracker.enterPage('/products', '');
    const pending = tracker.trackCartChange('add_to_cart', LINE, 1);
    tracker.enterPage(FAULTY_PATH, '');
    expect(await pending).toBe(false);
    expect(api.screenCalls).toHaveLength(1);
    expect(sentNames()).toEqual(['page_view']);
  });

  it('the next page that can be classified is measured again, and does not say where the visitor came from', () => {
    table.fault = 'classify-throws';
    allow();
    tracker.enterPage('/products', '');
    tracker.enterPage(FAULTY_PATH, '');
    tracker.enterPage('/cart', '');
    expect(disableFlag()).toBe(false);
    expect(sentEvents().map((event) => [event.params.page_location, event.params.page_referrer])).toEqual([
      [`${ORIGIN}/products`, ''],
      [`${ORIGIN}/cart`, `${ORIGIN}/`],
    ]);
  });

  it('saying yes while on such a page starts nothing', async () => {
    table.fault = 'classify-throws';
    harness.as('anon');
    tracker.setAnalyticsState({ config: harness.CONFIG, permitted: false });
    tracker.enterPage(FAULTY_PATH, '');
    allow();
    await settle();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });
});
