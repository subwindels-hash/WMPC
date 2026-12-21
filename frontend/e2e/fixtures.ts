import { Page, Route } from '@playwright/test';

/**
 * Wait until the client tree has hydrated (see Providers.tsx: it sets
 * `data-hydrated` on <html> from its mount effect). Playwright actionability
 * cannot see React hydration: a `fill` issued before hydration is wiped when
 * React re-renders the controlled input with its initial state. Every page
 * interaction in this suite must happen after this resolves — use the `goto`
 * wrapper below and call `waitForHydration` after any other full navigation.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForSelector('html[data-hydrated="true"]', { state: 'attached', timeout: 60_000 });
}

/** Transient connection-level failures (dev-server resets under load) are
 * retried once; anything else surfaces immediately. */
async function navigateWithRetry<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (error) {
    const message = String(error);
    if (!/net::ERR_(CONNECTION_RESET|CONNECTION_REFUSED|CONNECTION_CLOSED|EMPTY_RESPONSE)/.test(message)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return op();
  }
}

/** `page.goto` that also waits for client hydration before returning. */
export async function goto(page: Page, url: string, options?: Parameters<Page['goto']>[1]) {
  const response = await navigateWithRetry(() => page.goto(url, options));
  await waitForHydration(page);
  return response;
}

/** `page.reload` that also waits for client hydration before returning. */
export async function reload(page: Page, options?: Parameters<Page['reload']>[0]) {
  const response = await navigateWithRetry(() => page.reload(options));
  await waitForHydration(page);
  return response;
}


export const customer = {
  id: 41,
  email: 'customer.e2e@example.test',
  firstName: 'Ada',
  lastName: 'Okafor',
  first_name: 'Ada',
  last_name: 'Okafor',
  roleName: 'CUSTOMER',
};

const vendors = [
  { id: 701, name: 'Abuja Essentials' },
  { id: 702, name: 'Kaduna Home Goods' },
];

export const products = vendors.map((vendor, index) => ({
  id: 101 + index,
  vendor_id: vendor.id,
  name: index === 0 ? 'Handwoven Market Basket' : 'Indigo Table Runner',
  slug: index === 0 ? 'handwoven-market-basket' : 'indigo-table-runner',
  description: 'A deterministic E2E fixture product.',
  price: index === 0 ? '12500' : '8500',
  currency: 'NGN',
  stock: 20,
  images: null,
  tags: ['made-in-nigeria'],
  average_rating: '4.8',
  rating_count: 12,
  created_at: '2026-09-20T10:00:00.000Z',
  vendor: { vendor_profile: { business_name: vendor.name } },
}));

export async function authenticate(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('wmpc_access_token', 'e2e-access-token');
    localStorage.setItem('wmpc_refresh_token', 'e2e-refresh-token');
    localStorage.setItem('wmpc_tenant_id', 'tenant-e2e-abuja');
    localStorage.removeItem('persist:cart');
  });
}

export async function installCustomerApi(page: Page, createdOrders: any[] = []) {
  // Serve every optimized image as an instant 1×1 SVG: the real optimizer
  // (sharp) starves the dev server on image-heavy marketing pages and pushed
  // hydration past its timeout.
  await page.route('**/_next/image?**', route => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"/>' }));
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');

    if (path === '/users/profile') return json(route, { data: customer });
    if (path === '/products/categories') return json(route, { data: [{ id: 1, name: 'Home', slug: 'home' }] });
    if (path === '/products' && request.method() === 'GET') return json(route, { data: products });
    // The discovery rewrite made the search page read /search/unified instead of
    // /search. Without this stub the page fell back to "no results" and any
    // journey that lands on /search after an interaction could not find a card.
    if (path === '/search/unified' && request.method() === 'GET') return json(route, {
      data: {
        products,
        services: [],
        vendors: [],
        catalogueOffers: [],
        meta: { products: { page: 1, limit: 48, total: products.length, totalPages: 1 }, services: { page: 1, limit: 48, total: 0, totalPages: 0 } },
      },
      meta: { searchTrackingToken: 'v1.42.signed-test-token' },
    });
    if (path === '/search' && request.method() === 'GET') return json(route, {
      data: products,
      meta: { pagination: { page: 1, limit: 24, total: products.length, totalPages: 1 } },
    });
    if (/^\/products\/\d+$/.test(path)) {
      const id = Number(path.split('/').pop());
      return json(route, { data: products.find((product) => product.id === id) });
    }
    if (path === '/wallet') return json(route, { data: { balance: '0' } });
    if (path === '/delivery/addresses' && request.method() === 'GET') return json(route, { data: [] });
    if (path === '/delivery/options' && request.method() === 'POST') {
      const body = request.postDataJSON();
      return json(route, {
        data: {
          options: [
            {
              method: 'HOME_DELIVERY',
              serviceLevel: 'STANDARD',
              providerCode: null,
              providerName: 'WMPC Local Dispatch',
              quoteRef: `DLQ-E2E-${body.vendorId}`,
              amount: 1500,
              currency: 'NGN',
              isEstimate: false,
              source: 'PRICING_RULE',
              etaMinDays: 1,
              etaMaxDays: 2,
              etaLabel: '1–2 business days',
              breakdown: [{ label: 'Standard delivery', amount: 1500 }],
              expiresAt: '2099-01-01T00:00:00.000Z',
              notes: [],
            },
          ],
          notes: [],
        },
      });
    }
    if (path === '/delivery/quotes' && request.method() === 'POST') {
      const body = request.postDataJSON();
      return json(route, {
        data: {
          quoteRef: `DLQ-E2E-${body.vendorId}`,
          status: 'QUOTED',
          method: body.method ?? 'HOME_DELIVERY',
          serviceLevel: body.serviceLevel ?? 'STANDARD',
          providerCode: body.providerCode ?? null,
          source: 'PRICING_RULE',
          amount: 1500,
          currency: 'NGN',
          isEstimate: false,
          breakdown: [{ label: 'Standard delivery', amount: 1500 }],
          etaMinDays: 1,
          etaMaxDays: 2,
          etaText: '1–2 business days',
          expiresAt: '2099-01-01T00:00:00.000Z',
          notes: [],
        },
      });
    }
    if (path === '/orders' && request.method() === 'POST') {
      const body = request.postDataJSON();
      const order = {
        id: 9000 + createdOrders.length,
        order_number: `WMPC-E2E-${createdOrders.length + 1}`,
        status: 'PENDING',
        total_amount: body.items.reduce((sum: number, item: any) => sum + item.unitPrice * item.quantity, 0),
        shipping_fee: 0,
        items: body.items,
        created_at: '2026-09-26T12:00:00.000Z',
        requestHeaders: request.headers(),
        requestBody: body,
      };
      createdOrders.push(order);
      return json(route, { data: order });
    }
    if (path === '/orders' && request.method() === 'GET') return json(route, { data: createdOrders });
    if (path.startsWith('/shipments/order/') || path === '/shipping/track') return json(route, { data: null });

    return json(route, { data: [] });
  });
}

export async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}
