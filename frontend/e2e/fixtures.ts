import { Page, Route } from '@playwright/test';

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
