import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';

vi.mock('@/lib/analytics/tracker', () => ({
  notifyCartRestored: vi.fn(),
  trackAction: vi.fn(() => true),
  trackCartChange: vi.fn(async () => true),
  trackLogin: vi.fn(() => true),
  trackPaymentInfo: vi.fn(async () => true),
  trackProductList: vi.fn(async () => true),
  trackProductView: vi.fn(async () => true),
  trackSelectItem: vi.fn(async () => true),
  trackSignUp: vi.fn(() => true),
  trackWishlistAdd: vi.fn(async () => true),
}));
vi.mock('@/lib/analytics/sync', () => ({ requestGoogleAnalyticsSync: vi.fn() }));

const tracker = await import('@/lib/analytics/tracker');
const sync = await import('@/lib/analytics/sync');
const { resetAnalyticsEventsForTests, rememberedProduct } = await import('@/lib/analytics/events');
const {
  MIN_LIST_REQUEST_SIZE,
  apiPathOf,
  observeAnalyticsApiResponse,
  observeAnalyticsClick,
  observeCartChange,
  observeCartRestored,
} = await import('@/lib/analytics/observers');
const {
  CART_RESTORED_ACTION,
  OBSERVED_CART_ACTIONS,
  cartLineChanges,
  cartObserverMiddleware,
  setCartObserver,
} = await import('@/lib/analytics/cartObserver');
const cartSliceModule = await import('@/store/cartSlice');

// ---------------------------------------------------------------------------
// Google Analytics — the observers. They notice; they decide nothing. So the
// tracker is replaced by spies here, and what is checked is exactly which
// observations reach it — and that everything else does not.
// ---------------------------------------------------------------------------

const PRODUCT = { id: 5, name: 'Red shoes', price: '1500', currency: 'NGN', category: { name: 'Shoes' }, vendor: { vendor_profile: { business_name: 'Acme Store' } } };
const READ = { id: 5, name: 'Red shoes', price: 1500, currency: 'NGN', brand: 'Acme Store', category: 'Shoes', quantity: null };

function response(method: string, url: string, options: { params?: unknown; body?: unknown; data?: unknown; baseURL?: string } = {}) {
  return {
    status: 200,
    data: { success: true, data: options.data ?? null },
    config: { method, url, params: options.params, data: options.body === undefined ? undefined : JSON.stringify(options.body), baseURL: options.baseURL ?? '/api/v1' },
  };
}

const spies = () => [
  tracker.trackAction, tracker.trackCartChange, tracker.trackLogin, tracker.trackPaymentInfo, tracker.trackProductList,
  tracker.trackProductView, tracker.trackSelectItem, tracker.trackSignUp, tracker.trackWishlistAdd, tracker.notifyCartRestored,
] as Array<ReturnType<typeof vi.fn>>;
const nothingTracked = () => { for (const spy of spies()) expect(spy).not.toHaveBeenCalled(); };

beforeEach(() => {
  resetAnalyticsEventsForTests();
  setCartObserver(null);
});

afterEach(() => {
  setCartObserver(null);
  document.body.innerHTML = '';
});

describe('API paths', () => {
  it.each([
    ['/products/5', '/products/5'],
    ['products/5', '/products/5'],
    ['/products/5/', '/products/5'],
    ['/products/5?include=vendor#x', '/products/5'],
    ['/api/v1/products/5', '/products/5'],
    ['https://api.example.com/api/v1/products/5?x=1', '/products/5'],
    ['http://localhost:4000/api/v2/search', '/search'],
    ['//search//unified', '/search/unified'],
    ['/', '/'],
  ])('%s is %s', (url, expected) => {
    expect(apiPathOf(url)).toBe(expected);
  });

  it('is null for anything that is not a URL', () => {
    for (const url of [undefined, null, '', 5, {}]) expect(apiPathOf(url)).toBeNull();
  });
});

describe('the API observer', () => {
  it('returns the response it was given, untouched', () => {
    const original = response('get', '/products/5', { data: PRODUCT });
    const copy = JSON.stringify(original);
    expect(observeAnalyticsApiResponse(original)).toBe(original);
    expect(JSON.stringify(original)).toBe(copy);
  });

  it('never throws, whatever it is given', () => {
    for (const value of [undefined, null, 5, 'x', {}, { config: null }, { config: { method: 5, url: {} } }, { config: { method: 'get', url: '/products/5' } }, { config: { method: 'post', url: '/orders', data: '{not json' } }]) {
      expect(() => observeAnalyticsApiResponse(value)).not.toThrow();
    }
    vi.mocked(tracker.trackLogin).mockImplementationOnce(() => { throw new Error('tracker exploded'); });
    const login = response('post', '/auth/login', { data: { accessToken: 'jwt' } });
    expect(observeAnalyticsApiResponse(login)).toBe(login);
  });

  it('a loaded product is a product view, read down to public catalogue fields, and is remembered', () => {
    observeAnalyticsApiResponse(response('get', '/products/5', { data: { ...PRODUCT, vendor: { email: 'vendor@example.com', vendor_profile: { business_name: 'Acme Store' } } } }));
    expect(tracker.trackProductView).toHaveBeenCalledTimes(1);
    expect(tracker.trackProductView).toHaveBeenCalledWith(READ);
    expect(rememberedProduct(5)).toEqual(READ);
  });

  it('a demo product, a malformed product and a product sub-resource are not product views', () => {
    observeAnalyticsApiResponse(response('get', '/products/5', { data: { ...PRODUCT, is_demo: true } }));
    observeAnalyticsApiResponse(response('get', '/products/5', { data: { id: 5 } }));
    observeAnalyticsApiResponse(response('get', '/products/5/reviews', { data: [PRODUCT] }));
    observeAnalyticsApiResponse(response('get', '/products/5/related', { data: PRODUCT }));
    observeAnalyticsApiResponse(response('get', '/products/5/variations/2', { data: PRODUCT }));
    observeAnalyticsApiResponse(response('get', '/products/categories', { data: [{ id: 5, name: 'Shoes' }] }));
    observeAnalyticsApiResponse(response('get', '/products/abc', { data: PRODUCT }));
    observeAnalyticsApiResponse(response('get', '/pharmacy/medicines/5', { data: PRODUCT }));
    observeAnalyticsApiResponse(response('get', '/healthcare/catalogue/medicines/5', { data: PRODUCT }));
    nothingTracked();
  });

  it.each(['/search', '/products'])('the first page of %s is a list, with the search term when there is one', (url) => {
    observeAnalyticsApiResponse(response('get', url, { params: { q: 'red shoes', page: 1, limit: 24, country: 'NG', state: 'Plateau', city: 'Jos', lat: 9.9, lng: 8.9 }, data: [PRODUCT, { ...PRODUCT, id: 6, is_demo: true }, { id: 'x' }] }));
    expect(tracker.trackProductList).toHaveBeenCalledTimes(1);
    expect(tracker.trackProductList).toHaveBeenCalledWith([READ], { term: 'red shoes' });
    // Where the visitor is never leaves the request.
    expect(JSON.stringify(vi.mocked(tracker.trackProductList).mock.calls)).not.toMatch(/Jos|Plateau|9\.9|8\.9|"NG"/);
  });

  it('a list without a search term is a list only', () => {
    observeAnalyticsApiResponse(response('get', '/search', { params: { categoryId: 3, limit: 24 }, data: [PRODUCT] }));
    expect(tracker.trackProductList).toHaveBeenCalledWith([READ], null);
    vi.mocked(tracker.trackProductList).mockClear();
    observeAnalyticsApiResponse(response('get', '/products', { data: [PRODUCT] }));
    expect(tracker.trackProductList).toHaveBeenCalledWith([READ], null);
  });

  it('unified search reports its products; services and food are not products', () => {
    observeAnalyticsApiResponse(response('get', '/search/unified', {
      params: { q: 'plumber' },
      data: { products: [PRODUCT], services: [{ id: 77, name: 'Home visit by a nurse' }], food: [{ id: 88, name: 'Jollof rice' }] },
    }));
    expect(tracker.trackProductList).toHaveBeenCalledWith([READ], { term: 'plumber' });
    expect(JSON.stringify(vi.mocked(tracker.trackProductList).mock.calls)).not.toMatch(/nurse|Jollof/);
  });

  it('later pages ("load more") are not lists again, but their products are remembered', () => {
    for (const page of [2, '3', 10]) observeAnalyticsApiResponse(response('get', '/search', { params: { q: 'shoes', page }, data: [{ ...PRODUCT, id: 40 }] }));
    observeAnalyticsApiResponse(response('get', '/search/unified', { params: { q: 'shoes', page: '2' }, data: { products: [PRODUCT], services: [] } }));
    expect(tracker.trackProductList).not.toHaveBeenCalled();
    expect(rememberedProduct(40)).not.toBeNull();
  });

  it('a preview of a few products is not a list', () => {
    expect(MIN_LIST_REQUEST_SIZE).toBe(12);
    observeAnalyticsApiResponse(response('get', '/search', { params: { categoryId: 3, limit: 3 }, data: [PRODUCT] }));
    observeAnalyticsApiResponse(response('get', '/products', { params: { limit: '11' }, data: [PRODUCT] }));
    expect(tracker.trackProductList).not.toHaveBeenCalled();
    observeAnalyticsApiResponse(response('get', '/products', { params: { limit: 12 }, data: [PRODUCT] }));
    expect(tracker.trackProductList).toHaveBeenCalledTimes(1);
  });

  it('search helpers are not searches: autocomplete, trending, history, measurement', () => {
    for (const url of ['/search/autocomplete', '/search/trending', '/search/history', '/search/measurement', '/search/image', '/products/featured', '/products/top-selling']) {
      observeAnalyticsApiResponse(response('get', url, { params: { q: 'malaria' }, data: [PRODUCT] }));
    }
    nothingTracked();
  });

  it.each(['/auth/login', '/auth/2fa/verify'])('a session returned by %s is a password sign-in', (url) => {
    observeAnalyticsApiResponse(response('post', url, { body: { email: 'ada@example.com', password: 'hunter2' }, data: { accessToken: 'jwt', user: { id: 7, email: 'ada@example.com' } } }));
    expect(tracker.trackLogin).toHaveBeenCalledTimes(1);
    expect(tracker.trackLogin).toHaveBeenCalledWith('password');
  });

  it('a session returned by the OAuth exchange is a provider sign-in', () => {
    observeAnalyticsApiResponse(response('post', '/auth/oauth/exchange', { body: { code: 'one-time' }, data: { accessToken: 'jwt' } }));
    expect(tracker.trackLogin).toHaveBeenCalledWith('oauth');
  });

  it('an OAuth exchange that returns no session is not a sign-in', () => {
    observeAnalyticsApiResponse(response('post', '/auth/oauth/exchange', { body: { code: 'one-time' }, data: { requiresTwoFactor: true } }));
    observeAnalyticsApiResponse(response('post', '/auth/oauth/exchange', { body: { code: 'one-time' }, data: null }));
    expect(tracker.trackLogin).not.toHaveBeenCalled();
  });

  it('an answer without a session is not a sign-in: a second step is still needed', () => {
    observeAnalyticsApiResponse(response('post', '/auth/login', { data: { requiresTwoFactor: true, challengeId: 'c1' } }));
    observeAnalyticsApiResponse(response('post', '/auth/login', { data: { accessToken: '' } }));
    observeAnalyticsApiResponse(response('post', '/auth/login', { data: { accessToken: 5 } }));
    observeAnalyticsApiResponse(response('post', '/auth/login', { data: null }));
    expect(tracker.trackLogin).not.toHaveBeenCalled();
  });

  it('refreshing a session, signing out and staff sign-ins by other routes are not sign-ins', () => {
    for (const url of ['/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password', '/auth/verify-email', '/admin/auth/login', '/auth/login/extra']) {
      observeAnalyticsApiResponse(response('post', url, { data: { accessToken: 'jwt' } }));
    }
    expect(tracker.trackLogin).not.toHaveBeenCalled();
    expect(tracker.trackSignUp).not.toHaveBeenCalled();
  });

  it('a registration is a sign-up', () => {
    observeAnalyticsApiResponse(response('post', '/auth/register', { body: { email: 'ada@example.com', password: 'hunter2', phone: '08031234567' }, data: { user: { id: 7 } } }));
    expect(tracker.trackSignUp).toHaveBeenCalledWith('password');
    expect(JSON.stringify(spies().map((spy) => spy.mock.calls))).not.toMatch(/ada|hunter2|0803/);
  });

  it('a wishlist add passes the product id and nothing else', () => {
    observeAnalyticsApiResponse(response('post', '/wishlist', { body: { productId: 5, note: 'for Ada' } }));
    expect(tracker.trackWishlistAdd).toHaveBeenCalledWith(5);
    vi.mocked(tracker.trackWishlistAdd).mockClear();
    observeAnalyticsApiResponse(response('post', '/wishlist', { body: { productId: '5' } }));
    observeAnalyticsApiResponse(response('post', '/wishlist/share', { body: { productId: 5 } }));
    observeAnalyticsApiResponse(response('delete', '/wishlist', { body: { productId: 5 } }));
    expect(tracker.trackWishlistAdd).not.toHaveBeenCalled();
  });

  it('an enquiry, a review and a professional-services booking are reported as the bare fact', () => {
    observeAnalyticsApiResponse(response('post', '/marketplace/rfq', { body: { message: 'Call me on 08031234567', email: 'ada@example.com' } }));
    observeAnalyticsApiResponse(response('post', '/reviews', { body: { productId: 5, rating: 1, comment: 'It made my rash worse' } }));
    observeAnalyticsApiResponse(response('post', '/professional-services/listings/77/book', { body: { notes: 'private' } }));
    expect(vi.mocked(tracker.trackAction).mock.calls).toEqual([['generate_lead'], ['review_submitted'], ['service_booking_requested']]);
  });

  it('pharmacy and health bookings, orders and consultations are never reported', () => {
    for (const url of [
      '/pharmacy/orders', '/pharmacy/prescriptions', '/healthcare/consultations', '/healthcare/appointments/5/book', '/health/bookings',
      '/professional-services/listings/77/book/confirm', '/professional-services/listings/abc/book', '/services/listings/77/book',
      '/reviews/5/report', '/marketplace/rfq/5/quotes',
    ]) {
      observeAnalyticsApiResponse(response('post', url, { body: { productId: 5, paymentMethod: 'WALLET' }, data: { accessToken: 'jwt' } }));
    }
    nothingTracked();
  });

  it('a placed order passes its payment method', () => {
    observeAnalyticsApiResponse(response('post', '/orders', { body: { paymentMethod: 'WALLET', shippingAddress: { line1: '1 Ahmadu Bello Way' }, items: [{ productId: 5 }] }, data: { id: 812345, order_number: 'WMPC-1' } }));
    expect(tracker.trackPaymentInfo).toHaveBeenCalledTimes(1);
    expect(tracker.trackPaymentInfo).toHaveBeenCalledWith('WALLET');
    vi.mocked(tracker.trackPaymentInfo).mockClear();
    observeAnalyticsApiResponse(response('post', '/orders/812345/cancel', { body: { paymentMethod: 'WALLET' } }));
    observeAnalyticsApiResponse(response('get', '/orders', { data: [] }));
    expect(tracker.trackPaymentInfo).not.toHaveBeenCalled();
  });

  it('only POST creates an action: the same paths with other methods do nothing', () => {
    for (const method of ['get', 'put', 'patch', 'delete', 'head', 'options']) {
      for (const url of ['/auth/login', '/auth/register', '/wishlist', '/marketplace/rfq', '/reviews', '/orders', '/professional-services/listings/77/book']) {
        observeAnalyticsApiResponse(response(method, url, { body: { productId: 5 }, data: { accessToken: 'jwt' } }));
      }
    }
    nothingTracked();
  });

  it('a successful write asks for a purchase sync; a read does not, and neither do its own requests', () => {
    observeAnalyticsApiResponse(response('get', '/orders'));
    observeAnalyticsApiResponse(response('delete', '/cart/5'));
    expect(sync.requestGoogleAnalyticsSync).not.toHaveBeenCalled();
    observeAnalyticsApiResponse(response('post', '/analytics/google-analytics/events/claim'));
    expect(sync.requestGoogleAnalyticsSync).not.toHaveBeenCalled();
    observeAnalyticsApiResponse(response('post', '/wallet/pay'));
    observeAnalyticsApiResponse(response('put', '/orders/5'));
    observeAnalyticsApiResponse(response('patch', '/refunds/5'));
    expect(sync.requestGoogleAnalyticsSync).toHaveBeenCalledTimes(3);
  });

  it('accepts a request body that is still an object', () => {
    const original = response('post', '/wishlist');
    (original.config as { data: unknown }).data = { productId: 5 };
    observeAnalyticsApiResponse(original);
    expect(tracker.trackWishlistAdd).toHaveBeenCalledWith(5);
  });
});

describe('the click observer', () => {
  /**
   * Click an element with the observer registered the way the app registers
   * it (capture phase, on the document). Returns what a later listener saw:
   * whether the click still reached it, and whether it had been prevented.
   */
  function click(html: string, selector: string): { reached: boolean; prevented: boolean } {
    document.body.innerHTML = html;
    const seen = { reached: false, prevented: false };
    const later = (event: Event) => {
      seen.reached = true;
      seen.prevented = event.defaultPrevented;
      event.preventDefault(); // jsdom cannot navigate; nothing to do with the observer
    };
    document.addEventListener('click', observeAnalyticsClick, { capture: true });
    document.addEventListener('click', later);
    try {
      document.querySelector(selector)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    } finally {
      document.removeEventListener('click', observeAnalyticsClick, { capture: true });
      document.removeEventListener('click', later);
    }
    return seen;
  }

  it('a click on, or inside, a link to a product is reported with the product id', () => {
    click('<a href="/products/5"><img alt="" id="inner"></a>', '#inner');
    expect(tracker.trackSelectItem).toHaveBeenCalledWith(5);
    click(`<a id="link" href="${window.location.origin}/products/6/?ref=home#reviews">x</a>`, '#link');
    expect(tracker.trackSelectItem).toHaveBeenLastCalledWith(6);
  });

  it('never prevents or stops the click', () => {
    expect(click('<a id="link" href="/products/5">x</a>', '#link')).toEqual({ reached: true, prevented: false });
    expect(tracker.trackSelectItem).toHaveBeenCalledTimes(1);
  });

  it('ignores every other link and every other element', () => {
    for (const html of [
      '<a id="t" href="/products">x</a>', '<a id="t" href="/products/top-selling">x</a>', '<a id="t" href="/products/5/reviews">x</a>',
      '<a id="t" href="/pharmacy/medicines/5">x</a>', '<a id="t" href="https://other.example/products/5">x</a>', '<a id="t" href="/stores/5">x</a>',
      '<a id="t" href="/products/abc">x</a>', '<a id="t" href="/products/0">x</a>', '<a id="t">x</a>', '<button id="t">x</button>',
      '<a id="t" href="mailto:ada@example.com">x</a>', '<a id="t" href="http://[bad">x</a>',
    ]) {
      click(html, '#t');
    }
    expect(tracker.trackSelectItem).not.toHaveBeenCalled();
  });

  it('never throws', () => {
    expect(() => observeAnalyticsClick(new Event('click'))).not.toThrow();
    expect(() => observeAnalyticsClick({ target: null } as unknown as Event)).not.toThrow();
  });
});

describe('cart changes', () => {
  const makeStore = () => configureStore({
    reducer: { cart: cartSliceModule.default },
    middleware: (getDefault) => getDefault().concat(cartObserverMiddleware),
  });
  const { addToCart, removeItem, setQuantity, incrementItem, decrementItem, clearCart, hydrateCart, setCartOpen } = cartSliceModule;
  const item = { productId: 5, vendorId: 9, vendorName: 'Acme Store', name: 'Red shoes', price: 1500 };

  function observed() {
    const changes: Array<{ productId: unknown; units: number }> = [];
    const restored = vi.fn();
    setCartObserver({ onChange: (change) => changes.push({ productId: (change.line as { productId: unknown }).productId, units: change.units }), onRestored: restored });
    return { changes, restored };
  }

  it('pins the cart actions that are a person adding or removing units', () => {
    expect([...OBSERVED_CART_ACTIONS].sort()).toEqual(['cart/addToCart', 'cart/decrementItem', 'cart/incrementItem', 'cart/removeItem', 'cart/setQuantity']);
    expect(CART_RESTORED_ACTION).toBe(hydrateCart.type);
    for (const action of [addToCart, removeItem, setQuantity, incrementItem, decrementItem]) expect(OBSERVED_CART_ACTIONS.has(action.type)).toBe(true);
    expect(OBSERVED_CART_ACTIONS.has(clearCart.type)).toBe(false);
    expect(OBSERVED_CART_ACTIONS.has(hydrateCart.type)).toBe(false);
  });

  it('reports the units that actually changed', () => {
    const store = makeStore();
    const { changes } = observed();
    store.dispatch(addToCart({ ...item, quantity: 2 }));
    store.dispatch(addToCart({ ...item, quantity: 3 }));
    store.dispatch(incrementItem(5));
    store.dispatch(decrementItem(5));
    store.dispatch(setQuantity({ productId: 5, quantity: 2 }));
    store.dispatch(removeItem(5));
    expect(changes).toEqual([
      { productId: 5, units: 2 }, { productId: 5, units: 3 }, { productId: 5, units: 1 }, { productId: 5, units: -1 }, { productId: 5, units: -3 }, { productId: 5, units: -2 },
    ]);
  });

  it('reports what the cart did, not what was asked: an add capped by stock counts the units that went in', () => {
    const store = makeStore();
    const { changes } = observed();
    store.dispatch(addToCart({ ...item, quantity: 5, maxStock: 3 }));
    store.dispatch(addToCart({ ...item, quantity: 5, maxStock: 3 }));
    store.dispatch(decrementItem(5));
    store.dispatch(decrementItem(5));
    store.dispatch(decrementItem(5));
    expect(changes).toEqual([{ productId: 5, units: 3 }, { productId: 5, units: -1 }, { productId: 5, units: -1 }]);
  });

  it('tells two lines of one product apart by their options', () => {
    const store = makeStore();
    const { changes } = observed();
    store.dispatch(addToCart({ ...item, options: { color: 'Red' } }));
    store.dispatch(addToCart({ ...item, options: { color: 'Blue' }, quantity: 4 }));
    store.dispatch(removeItem({ productId: 5, options: { color: 'Blue' } }));
    expect(changes.map((change) => change.units)).toEqual([1, 4, -4]);
    expect(store.getState().cart.items).toHaveLength(1);
  });

  it('emptying the cart after an order is not a removal, and restoring it is not an add', () => {
    window.localStorage.setItem('wmpc_cart_v1', JSON.stringify([{ ...item, quantity: 2 }]));
    const store = makeStore();
    const { changes, restored } = observed();
    store.dispatch(hydrateCart());
    expect(restored).toHaveBeenCalledTimes(1);
    store.dispatch(setCartOpen(true));
    store.dispatch(clearCart());
    expect(changes).toEqual([]);
    expect(restored).toHaveBeenCalledTimes(1);
  });

  it('never changes what an action does or returns', () => {
    const plain = configureStore({ reducer: { cart: cartSliceModule.default } });
    const store = makeStore();
    observed();
    for (const action of [addToCart({ ...item, quantity: 2 }), incrementItem(5), setQuantity({ productId: 5, quantity: 9 }), removeItem(5), clearCart()]) {
      expect(store.dispatch(action)).toBe(action);
      plain.dispatch(action);
      expect(store.getState()).toEqual(plain.getState());
    }
  });

  it('without a listener it does not even read the state', () => {
    const getState = vi.fn(() => ({ cart: { items: [] } }));
    const next = vi.fn((action: unknown) => action);
    const action = addToCart({ ...item });
    expect(cartObserverMiddleware({ getState })(next)(action)).toBe(action);
    expect(next).toHaveBeenCalledWith(action);
    expect(getState).not.toHaveBeenCalled();
  });

  it('a failing listener or a broken state cannot break the store', () => {
    const store = makeStore();
    setCartObserver({ onChange: () => { throw new Error('listener exploded'); }, onRestored: () => { throw new Error('listener exploded'); } });
    expect(() => store.dispatch(addToCart({ ...item }))).not.toThrow();
    expect(() => store.dispatch(hydrateCart())).not.toThrow();
    // The cart itself worked as usual.
    expect(store.getState().cart.items).toMatchObject([{ productId: 5, quantity: 1 }]);
    const getState = vi.fn(() => { throw new Error('state exploded'); });
    const action = addToCart({ ...item });
    expect(cartObserverMiddleware({ getState })((value) => value)(action)).toBe(action);
  });

  it('a listener that fails on one change still receives the next', () => {
    const before = { cart: { items: [{ productId: 5, quantity: 1 }, { productId: 6, quantity: 1 }] } };
    const after = { cart: { items: [{ productId: 5, quantity: 3 }, { productId: 6, quantity: 4 }] } };
    const getState = vi.fn().mockReturnValueOnce(before).mockReturnValue(after);
    const seen: number[] = [];
    setCartObserver({
      onChange: (change) => {
        seen.push(change.units);
        if (seen.length === 1) throw new Error('listener exploded');
      },
      onRestored: () => undefined,
    });
    const action = setQuantity({ productId: 5, quantity: 3 });
    expect(cartObserverMiddleware({ getState })((value) => value)(action)).toBe(action);
    expect(seen).toEqual([2, 3]);
  });

  it('works out changes between two cart states', () => {
    const cart = (...items: unknown[]) => ({ cart: { items } });
    expect(cartLineChanges(cart(), cart({ productId: 5, quantity: 2 }))).toEqual([{ line: { productId: 5, quantity: 2 }, units: 2 }]);
    expect(cartLineChanges(cart({ productId: 5, quantity: 2 }), cart())).toEqual([{ line: { productId: 5, quantity: 2 }, units: -2 }]);
    expect(cartLineChanges(cart({ productId: 5, quantity: 2 }), cart({ productId: 5, quantity: 2 }))).toEqual([]);
    for (const broken of [null, undefined, 5, {}, { cart: null }, { cart: { items: 'x' } }, cart(null, 'x', { quantity: 1 }, { productId: '5', quantity: 1 })]) {
      expect(cartLineChanges(broken, broken)).toEqual([]);
      expect(cartLineChanges(broken, cart())).toEqual([]);
    }
  });

  it('hands a change to the tracker as an add or a removal with a positive number of units', () => {
    const cartLine = { productId: 5, name: 'Red shoes', quantity: 4 };
    observeCartChange({ line: cartLine, units: 3 });
    observeCartChange({ line: cartLine, units: -2 });
    observeCartChange({ line: cartLine, units: 0 });
    observeCartChange({ line: cartLine, units: Number.NaN });
    expect(vi.mocked(tracker.trackCartChange).mock.calls).toEqual([['add_to_cart', cartLine, 3], ['remove_from_cart', cartLine, 2]]);
    observeCartRestored();
    expect(tracker.notifyCartRestored).toHaveBeenCalledTimes(1);
  });
});
