import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ANALYTICS_EVENTS,
  MAX_ITEMS_PER_EVENT,
  MAX_LIST_ITEMS,
  STANDARD_AREA_EVENTS,
  eventAllowedIn,
  isAnalyticsEventName,
  itemParameters,
  parseReleasedEvent,
  readCartLine,
  readProduct,
  rememberProduct,
  rememberedCurrency,
  rememberedProduct,
  resetAnalyticsEventsForTests,
  type AnalyticsProduct,
} from '@/lib/analytics/events';
import { resetGoogleAnalytics } from './googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// Google Analytics — the events and what goes into them.
// ---------------------------------------------------------------------------

beforeEach(resetGoogleAnalytics);
afterEach(resetGoogleAnalytics);

const product = (overrides: Partial<AnalyticsProduct> = {}): AnalyticsProduct => ({
  id: 5, name: 'Red shoes', price: 1500, currency: 'NGN', brand: 'Acme Store', category: 'Shoes', quantity: null, ...overrides,
});

const API_PRODUCT = {
  id: 5,
  name: '  Red   shoes ',
  price: '1500.50',
  currency: 'NGN',
  category: { id: 3, name: 'Shoes' },
  vendor: { id: 9, email: 'vendor@example.com', phone: '08031234567', vendor_profile: { business_name: 'Acme Store', bank_account: '0123456789' } },
  description: 'Call me on 08031234567',
  is_demo: false,
};

describe('event names', () => {
  it('pins every event that can reach Google Analytics', () => {
    expect([...ANALYTICS_EVENTS]).toEqual([
      'page_view', 'search', 'view_item_list', 'select_item', 'view_item', 'add_to_wishlist', 'add_to_cart',
      'remove_from_cart', 'view_cart', 'begin_checkout', 'add_payment_info', 'purchase', 'refund', 'login', 'sign_up',
      'generate_lead', 'review_submitted', 'service_booking_requested',
    ]);
    expect(isAnalyticsEventName('purchase')).toBe(true);
    expect(isAnalyticsEventName('checkout_abandoned')).toBe(false);
    expect(isAnalyticsEventName(null)).toBe(false);
  });

  it('pins what a standard page may report: page views, shopping and sign-in — nothing about what was looked at', () => {
    expect([...STANDARD_AREA_EVENTS].sort()).toEqual([
      'add_payment_info', 'add_to_cart', 'begin_checkout', 'login', 'page_view', 'purchase', 'refund', 'remove_from_cart', 'sign_up', 'view_cart',
    ]);
  });

  it('nothing is allowed from an excluded page, everything from a catalogue page', () => {
    for (const event of ANALYTICS_EVENTS) {
      expect(eventAllowedIn('excluded', event)).toBe(false);
      expect(eventAllowedIn('catalogue', event)).toBe(true);
      expect(eventAllowedIn('standard', event)).toBe(STANDARD_AREA_EVENTS.has(event));
    }
    for (const event of ['search', 'view_item', 'view_item_list', 'select_item', 'add_to_wishlist', 'generate_lead', 'review_submitted', 'service_booking_requested'] as const) {
      expect(eventAllowedIn('standard', event)).toBe(false);
    }
  });
});

describe('reading a product', () => {
  it('takes public catalogue fields only', () => {
    expect(readProduct(API_PRODUCT)).toEqual({ id: 5, name: 'Red shoes', price: 1500.5, currency: 'NGN', brand: 'Acme Store', category: 'Shoes', quantity: null });
    expect(JSON.stringify(readProduct(API_PRODUCT))).not.toMatch(/example\.com|0803|0123456789|Call me/);
  });

  it('never reads a demo product', () => {
    expect(readProduct({ ...API_PRODUCT, is_demo: true })).toBeNull();
    expect(readProduct({ ...API_PRODUCT, isDemo: true })).toBeNull();
  });

  it.each([
    ['null', null], ['a list', [API_PRODUCT]], ['text', 'product'], ['no id', { name: 'x' }], ['a text id', { id: '5', name: 'x' }],
    ['a zero id', { id: 0, name: 'x' }], ['a fractional id', { id: 1.5, name: 'x' }], ['no name', { id: 5 }], ['a blank name', { id: 5, name: '   ' }],
  ])('rejects %s', (_label, raw) => {
    expect(readProduct(raw)).toBeNull();
  });

  it('takes the brand from the shop\'s business name only — never a vendor\'s own name, email or phone', () => {
    const vendor = { id: 9, email: 'vendor@example.com', phone: '08031234567', first_name: 'Ada', last_name: 'Obi', name: 'Ada Obi', username: 'ada' };
    expect(readProduct({ ...API_PRODUCT, vendor })?.brand).toBeNull();
    expect(readProduct({ ...API_PRODUCT, vendor: { ...vendor, vendor_profile: {} } })?.brand).toBeNull();
    expect(readProduct({ ...API_PRODUCT, vendor: { ...vendor, vendor_profile: { business_name: '   ' } } })?.brand).toBeNull();
    expect(JSON.stringify(readProduct({ ...API_PRODUCT, vendor }))).not.toMatch(/vendor@example\.com|0803|Ada|Obi/);
  });

  it('rounds a price to two decimals', () => {
    expect(readProduct({ ...API_PRODUCT, price: 19.999 })?.price).toBe(20);
    expect(readProduct({ ...API_PRODUCT, price: '0.126' })?.price).toBe(0.13);
    expect(readProduct({ ...API_PRODUCT, price: 1500 })?.price).toBe(1500);
  });

  it('leaves price and currency unknown rather than guessing', () => {
    expect(readProduct({ id: 5, name: 'x' })).toMatchObject({ price: null, currency: null, brand: null, category: null });
    expect(readProduct({ id: 5, name: 'x', price: 'free', currency: 'naira' })).toMatchObject({ price: null, currency: null });
    expect(readProduct({ id: 5, name: 'x', price: -1, currency: 'ngn' })).toMatchObject({ price: null, currency: null });
    expect(readProduct({ id: 5, name: 'x', price: '', currency: '' })).toMatchObject({ price: null, currency: null });
  });

  it('cuts very long text', () => {
    expect(readProduct({ id: 5, name: 'n'.repeat(400) })?.name).toHaveLength(150);
  });
});

describe('remembering products', () => {
  it('remembers a product for this page and its currency for this tab', () => {
    rememberProduct(product());
    expect(rememberedProduct(5)).toEqual(product());
    expect(rememberedCurrency(5)).toBe('NGN');
    expect(rememberedProduct(6)).toBeNull();
    expect(rememberedCurrency(6)).toBeNull();
    // The currency survives a page load within the tab (sessionStorage); the rest does not.
    resetAnalyticsEventsForTests();
    expect(rememberedProduct(5)).toBeNull();
    expect(rememberedCurrency(5)).toBe('NGN');
  });

  it('stores nothing but product ids and currency codes', () => {
    rememberProduct(product());
    const stored = Object.fromEntries(Object.keys(window.sessionStorage).map((key) => [key, window.sessionStorage.getItem(key)]));
    expect(stored).toEqual({ 'wmpc:google-analytics:product-currency:v1': '[[5,"NGN"]]' });
    expect(Object.keys(window.localStorage)).toEqual([]);
  });

  it('ignores malformed stored data', () => {
    window.sessionStorage.setItem('wmpc:google-analytics:product-currency:v1', '[[5,"naira"],["6","USD"],[7,"USD"],"x",null]');
    expect(rememberedCurrency(5)).toBeNull();
    expect(rememberedCurrency(6)).toBeNull();
    expect(rememberedCurrency(7)).toBe('USD');
    resetAnalyticsEventsForTests();
    window.sessionStorage.setItem('wmpc:google-analytics:product-currency:v1', '{not json');
    expect(rememberedCurrency(7)).toBeNull();
  });

  it('keeps a bounded number of products', () => {
    for (let id = 1; id <= 520; id += 1) rememberProduct(product({ id }));
    expect(rememberedProduct(1)).toBeNull();
    expect(rememberedCurrency(1)).toBeNull();
    expect(rememberedProduct(520)).not.toBeNull();
    expect(JSON.parse(window.sessionStorage.getItem('wmpc:google-analytics:product-currency:v1') ?? '[]')).toHaveLength(500);
  });
});

describe('reading a cart line', () => {
  const LINE = { productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500, quantity: 2, image: '/x.png', options: { color: 'Red' } };

  it('has no currency of its own: the currency is unknown unless the product was seen with one', () => {
    expect(readCartLine(LINE)).toEqual({ id: 5, name: 'Red shoes', price: 1500, currency: null, brand: 'Acme Store', category: null, quantity: 2 });
    rememberProduct(product({ currency: 'USD', category: 'Shoes' }));
    expect(readCartLine(LINE)).toMatchObject({ currency: 'USD', category: 'Shoes' });
  });

  it('never reads a demo line', () => {
    expect(readCartLine({ ...LINE, isDemo: true })).toBeNull();
  });

  it('does not report the placeholder vendor name as a brand', () => {
    expect(readCartLine({ ...LINE, vendorName: 'WMPC Vendor' })?.brand).toBeNull();
    rememberProduct(product());
    expect(readCartLine({ ...LINE, vendorName: 'WMPC Vendor' })?.brand).toBe('Acme Store');
  });

  it('reads a quantity only when it is a whole number of units', () => {
    for (const quantity of [1.5, 0, -1, '2', null, undefined, Number.NaN, 1_000_001]) {
      expect(readCartLine({ ...LINE, quantity })?.quantity).toBeNull();
    }
    expect(readCartLine({ ...LINE, quantity: 1_000_000 })?.quantity).toBe(1_000_000);
  });

  it('rejects anything that is not a cart line', () => {
    for (const raw of [null, 5, 'line', [], { productId: '5', name: 'x' }, { productId: 5 }]) expect(readCartLine(raw)).toBeNull();
  });
});

describe('items, value and currency', () => {
  it('reports value, currency and prices when every item has a known price in the same known currency', () => {
    expect(itemParameters([product({ quantity: 2 }), product({ id: 6, name: 'Blue hat', price: 250.5, brand: null, category: null, quantity: 1 })], { withQuantity: true })).toEqual({
      items: [
        { item_id: '5', item_name: 'Red shoes', price: 1500, quantity: 2, item_brand: 'Acme Store', item_category: 'Shoes' },
        { item_id: '6', item_name: 'Blue hat', price: 250.5, quantity: 1 },
      ],
      value: 3250.5,
      currency: 'NGN',
    });
  });

  it('never assumes a currency: one unknown currency removes value, currency and every price', () => {
    const result = itemParameters([product(), product({ id: 6, currency: null })], { withQuantity: true });
    expect(result).not.toHaveProperty('value');
    expect(result).not.toHaveProperty('currency');
    expect(result.items.map((item) => item.price)).toEqual([undefined, undefined]);
    expect(result.items.map((item) => item.item_id)).toEqual(['5', '6']);
    expect(JSON.stringify(result)).not.toContain('NGN');
  });

  it('never adds amounts across currencies', () => {
    const result = itemParameters([product(), product({ id: 6, currency: 'USD' })]);
    expect(result).toEqual({ items: [expect.not.objectContaining({ price: expect.anything() }), expect.not.objectContaining({ price: expect.anything() })] });
  });

  it('an unknown price removes value, currency and prices as well', () => {
    expect(itemParameters([product(), product({ id: 6, price: null })])).not.toHaveProperty('value');
  });

  it('leaves quantity out unless asked, and counts one unit when it is not known', () => {
    expect(itemParameters([product({ quantity: 3 })])).toEqual({ items: [{ item_id: '5', item_name: 'Red shoes', price: 1500, item_brand: 'Acme Store', item_category: 'Shoes' }], value: 1500, currency: 'NGN' });
    expect(itemParameters([product({ quantity: null })], { withQuantity: true }).items[0].quantity).toBe(1);
  });

  it('rounds the value to two decimals', () => {
    expect(itemParameters([product({ price: 0.1, quantity: 3 })], { withQuantity: true }).value).toBe(0.3);
  });

  it('reports no position in the list, an item without a name when only the id is known, and nothing for no products', () => {
    expect(itemParameters([product({ name: '', price: null, currency: null, brand: null, category: null })])).toEqual({ items: [{ item_id: '5' }] });
    expect(JSON.stringify(itemParameters([product(), product({ id: 6 })]))).not.toContain('index');
    expect(itemParameters([])).toEqual({ items: [] });
  });

  it('bounds the number of items', () => {
    const many = Array.from({ length: MAX_ITEMS_PER_EVENT + 50 }, (_, index) => product({ id: index + 1 }));
    expect(itemParameters(many).items).toHaveLength(MAX_ITEMS_PER_EVENT);
    expect(MAX_LIST_ITEMS).toBe(24);
  });
});

describe('purchases and refunds released by the server', () => {
  const PURCHASE = {
    event: 'purchase', eventId: 'wmpc.purchase.0123456789abcdef01234567', transactionId: 'wmpc.0123456789abcdef01234567',
    value: 3250.5, currency: 'NGN', tax: 50, shipping: 200,
    items: [
      { itemId: '5', itemName: 'Red shoes', quantity: 2, price: 1500, itemBrand: 'Acme Store', itemCategory: 'Shoes' },
      { itemId: '6', itemName: 'Blue hat', quantity: 1, price: 250.5 },
    ],
  };
  const REFUND = { event: 'refund', eventId: 'wmpc.refund.aaaaaaaaaaaaaaaaaaaaaaaa', transactionId: 'wmpc.0123456789abcdef01234567', value: 3250.5, currency: 'NGN' };

  it('turns a purchase into Google Analytics parameters', () => {
    expect(parseReleasedEvent(PURCHASE)).toEqual({
      event: 'purchase',
      eventId: PURCHASE.eventId,
      parameters: {
        transaction_id: PURCHASE.transactionId, value: 3250.5, currency: 'NGN', tax: 50, shipping: 200,
        items: [
          { item_id: '5', item_name: 'Red shoes', price: 1500, quantity: 2, item_brand: 'Acme Store', item_category: 'Shoes' },
          { item_id: '6', item_name: 'Blue hat', price: 250.5, quantity: 1 },
        ],
      },
    });
  });

  it('a refund carries the transaction, the amount and the currency — no items, tax or shipping', () => {
    expect(parseReleasedEvent({ ...REFUND, tax: 5, shipping: 5, items: PURCHASE.items })).toEqual({
      event: 'refund', eventId: REFUND.eventId, parameters: { transaction_id: REFUND.transactionId, value: 3250.5, currency: 'NGN' },
    });
  });

  it('passes on nothing the server did not put in those fields', () => {
    const parsed = parseReleasedEvent({ ...PURCHASE, email: 'ada@example.com', orderNumber: 'WMPC-1', items: [{ ...PURCHASE.items[0], buyerName: 'Ada' }] });
    expect(JSON.stringify(parsed)).not.toMatch(/ada|WMPC-1|buyerName|orderNumber/i);
  });

  it.each([
    ['another event name', { ...PURCHASE, event: 'page_view' }],
    ['no event id', { ...PURCHASE, eventId: undefined }],
    ['an event id with markup', { ...PURCHASE, eventId: '<script>' }],
    ['no transaction id', { ...PURCHASE, transactionId: '' }],
    ['a transaction id that is an email', { ...PURCHASE, transactionId: 'ada@example.com' }],
    ['a text value', { ...PURCHASE, value: '3250.5' }],
    ['a negative value', { ...PURCHASE, value: -1 }],
    ['no value', { ...PURCHASE, value: undefined }],
    ['no currency', { ...PURCHASE, currency: undefined }],
    ['a lower-case currency', { ...PURCHASE, currency: 'ngn' }],
    ['a currency name', { ...PURCHASE, currency: 'naira' }],
    ['null', null], ['a list', [PURCHASE]], ['text', 'purchase'],
  ])('drops an event with %s', (_label, raw) => {
    expect(parseReleasedEvent(raw)).toBeNull();
  });

  it('leaves out a malformed line and keeps the stored total', () => {
    const parsed = parseReleasedEvent({
      ...PURCHASE,
      items: [PURCHASE.items[0], { itemId: 'abc', itemName: 'x', quantity: 1, price: 1 }, { itemId: '7', itemName: 'x', quantity: 0, price: 1 }, { itemId: '8', itemName: 'x', quantity: 1, price: '1' }, { itemId: '9', quantity: 1, price: 1 }, null, 'line'],
    });
    expect((parsed?.parameters.items as unknown[]).length).toBe(1);
    expect(parsed?.parameters.value).toBe(3250.5);
  });

  it('bounds the number of lines', () => {
    const items = Array.from({ length: MAX_ITEMS_PER_EVENT + 50 }, (_, index) => ({ itemId: String(index + 1), itemName: 'x', quantity: 1, price: 1 }));
    const parsed = parseReleasedEvent({ ...PURCHASE, items });
    expect((parsed?.parameters.items as unknown[]).length).toBe(MAX_ITEMS_PER_EVENT);
    expect(MAX_ITEMS_PER_EVENT).toBe(200);
  });

  it('a purchase without readable tax, shipping or items is still a purchase', () => {
    expect(parseReleasedEvent({ ...PURCHASE, tax: 'x', shipping: null, items: 'none' })?.parameters).toEqual({
      transaction_id: PURCHASE.transactionId, value: 3250.5, currency: 'NGN', items: [],
    });
  });
});
