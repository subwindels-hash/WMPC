import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Google Analytics — what the tracker does if the pharmacy check itself
// breaks.
//
// The check (lib/analytics/screen.ts) promises never to reject and to answer
// "restricted" when in doubt. This suite replaces it with one that breaks that
// promise — it rejects, or throws on the spot — and checks that the tracker
// still names no product: a product may be named only after the server has
// said it is not a pharmacy product.
// ---------------------------------------------------------------------------

const screening = vi.hoisted(() => ({ mode: 'reject' as 'reject' | 'throw' }));

vi.mock('@/lib/analytics/screen', () => ({
  restrictedProducts: vi.fn(() => {
    if (screening.mode === 'throw') throw new Error('screening threw');
    return Promise.reject(new Error('screening rejected'));
  }),
  restrictedProductsIfKnown: vi.fn(() => {
    if (screening.mode === 'throw') throw new Error('screening threw');
    return null;
  }),
  resetProductScreeningForTests: vi.fn(),
}));

const tracker = await import('@/lib/analytics/tracker');
const harness = await import('./googleAnalyticsHarness');
const { ORIGIN, allow, disableFlag, resetGoogleAnalytics, sentEvents, sentNames, settle } = harness;

const PRODUCT = { id: 5, name: 'Red shoes', price: 1500, currency: 'NGN', brand: 'Acme Store', category: 'Shoes', quantity: null };
const LINE = { productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500, quantity: 2 };

beforeEach(() => {
  resetGoogleAnalytics();
  screening.mode = 'reject';
});

afterEach(() => {
  resetGoogleAnalytics();
});

describe.each(['reject', 'throw'] as const)('when the pharmacy check would %s', (mode) => {
  beforeEach(() => { screening.mode = mode; });

  it('a product page is not reported, and Google\'s script is not loaded for it', async () => {
    allow();
    tracker.enterPage('/products/5', '');
    await tracker.trackProductView(PRODUCT);
    await settle();
    expect(window.dataLayer).toBeUndefined();
    expect(harness.googleScripts()).toEqual([]);
  });

  it('coming from another page, the tag ends up switched off on the product page', async () => {
    allow();
    tracker.enterPage('/cart', '');
    expect(sentNames()).toEqual(['page_view']);
    tracker.enterPage('/products/5', '');
    await settle();
    expect(sentNames()).toEqual(['page_view']);
    expect(disableFlag()).toBe(true);
    expect(tracker.canReportPurchases()).toBe(false);
  });

  it('no event that names a product is sent', async () => {
    tracker.setAnalyticsCartReader(() => [LINE]);
    allow();
    tracker.enterPage('/products', '');
    expect(await tracker.trackProductList([PRODUCT], { term: 'red shoes' })).toBe(false);
    expect(await tracker.trackSelectItem(5)).toBe(false);
    expect(await tracker.trackCartChange('add_to_cart', LINE, 1)).toBe(false);
    expect(await tracker.trackCartChange('remove_from_cart', LINE, 1)).toBe(false);
    tracker.enterPage('/cart', '');
    tracker.enterPage('/checkout', '');
    expect(await tracker.trackPaymentInfo('WALLET')).toBe(false);
    await settle();
    expect(sentEvents().map((event) => [event.name, event.params.page_location])).toEqual([
      ['page_view', `${ORIGIN}/products`],
      ['page_view', `${ORIGIN}/cart`],
      ['page_view', `${ORIGIN}/checkout`],
    ]);
    expect(JSON.stringify(harness.tagCalls())).not.toMatch(/Red shoes|red shoes|"items"|item_id/);
  });

  it('pages and events that name nothing are unaffected — also the cart page, whose own event cannot be sent', async () => {
    tracker.setAnalyticsCartReader(() => [LINE]);
    allow();
    tracker.enterPage('/cart', '');
    await settle();
    expect(disableFlag()).toBe(false);
    expect(tracker.canReportPurchases()).toBe(true);
    tracker.enterPage('/login', '');
    expect(tracker.trackLogin('password')).toBe(true);
    expect(sentNames()).toEqual(['page_view', 'page_view', 'login']);
  });
});
