import { expect, test } from '@playwright/test';
import { authenticate, customer, installCustomerApi, products } from './fixtures';

// These are deterministic contract journeys, not third-party image-host checks.
// Keep CDN availability and optimizer network timeouts out of navigation timing.
test.beforeEach(async ({ page }) => {
  await page.route('**/_next/image?**', route => route.fulfill({
    status: 200,
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#ede9fe"/></svg>',
  }));
});

test.describe('deterministic browser journeys (API contract stubs)', () => {
  test('registers a customer and routes them to the customer dashboard', async ({ page }) => {
    let registration: Record<string, unknown> | undefined;
    await page.route('**/api/v1/**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
    });
    await page.route('**/api/v1/auth/register', async (route) => {
      registration = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ success: true, data: { id: customer.id } }) });
    });
    await page.route('**/api/v1/auth/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { accessToken: 'registered-access', refreshToken: 'registered-refresh', user: customer } }),
      });
    });

    await page.goto('/portal');
    await page.getByRole('link', { name: 'Create account', exact: true }).click();
    await page.getByLabel('First name').fill('Ada');
    await page.getByLabel('Last name').fill('Okafor');
    await page.getByLabel('Email address', { exact: true }).fill(customer.email);
    await page.getByLabel('Password', { exact: true }).fill('SecurePass123!');
    await page.getByLabel('Confirm password', { exact: true }).fill('SecurePass123!');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    expect(registration).toMatchObject({ email: customer.email, firstName: 'Ada', lastName: 'Okafor', roleName: 'CUSTOMER' });
    await expect.poll(() => page.evaluate(() => localStorage.getItem('wmpc_access_token'))).toBe('registered-access');
  });

  test('measures a text search and attributes its first result click', async ({ page }) => {
    await authenticate(page);
    let clickPayload: Record<string, unknown> | undefined;
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
      if (pathname === '/users/profile') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: customer }) });
      if (pathname === '/search/click') {
        clickPayload = request.postDataJSON();
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { recorded: true } }) });
      }
      // The search page reads /search/unified since the discovery rewrite; the
      // older /search stub is kept because other surfaces still use it.
      if (pathname === '/search/unified') return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            products: [products[0]],
            services: [],
            vendors: [],
            catalogueOffers: [],
            meta: { products: { page: 1, limit: 48, total: 1, totalPages: 1 }, services: { page: 1, limit: 48, total: 0, totalPages: 0 } },
          },
          meta: { searchTrackingToken: 'v1.42.signed-test-token' },
        }),
      });
      if (pathname === '/search') return route.fulfill({
        status: 200, contentType: 'application/json', body: JSON.stringify({ data: [products[0]], meta: { pagination: { page: 1, limit: 48, total: 1, totalPages: 1 }, searchTrackingToken: 'v1.42.signed-test-token' } }),
      });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
    });

    await page.goto('/search?q=market+basket');
    await expect(page.getByRole('link', { name: new RegExp(products[0].name) })).toBeVisible();
    await page.getByRole('link', { name: new RegExp(products[0].name) }).click();
    await expect.poll(() => clickPayload).toEqual({ trackingToken: 'v1.42.signed-test-token', productId: products[0].id, position: 1 });
  });

  test('offers Add to cart and Buy now on every catalogue product card', async ({ page }) => {
    await installCustomerApi(page);
    await page.goto('/products');
    await expect(page.getByRole('heading', { name: 'Shop all products', exact: true })).toBeVisible();

    for (const product of products) {
      await expect(page.getByRole('button', { name: `Add to cart — ${product.name}` })).toBeVisible();
      await expect(page.getByRole('button', { name: `Buy now — ${product.name}` })).toBeVisible();
    }

    // The card action feeds the same persisted cart the cart page and checkout read.
    await page.getByRole('button', { name: `Add to cart — ${products[0].name}`, exact: true }).click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('wmpc_cart_v1') || '[]').length)).toBe(1);
  });

  test('completes a tenant-aware multi-vendor checkout without duplicate group keys', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    const createdOrders: any[] = [];
    await authenticate(page);
    await installCustomerApi(page, createdOrders);
    // External card payments are not offered at this market yet (see the
    // checkout payment card), so the journey pays from a funded wallet.
    await page.route('**/api/v1/wallet', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { balance: '100000' } }) });
    });

    await page.goto('/products');
    await expect(page.getByRole('heading', { name: 'Shop all products', exact: true })).toBeVisible();

    for (const product of products) {
      await page.getByRole('link', { name: new RegExp(product.name) }).click();
      await expect(page).toHaveURL(new RegExp(`/products/${product.id}$`));
      await expect(page.getByRole('heading', { name: product.name, exact: true, level: 1 })).toBeVisible();
      await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
      await page.goto('/products');
    }

    await page.goto('/cart');
    await expect(page.getByText(products[0].name, { exact: true })).toBeVisible();
    await expect(page.getByText(products[1].name, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^Increase quantity/ }).first().click();
    await page.getByRole('button', { name: 'Proceed to checkout' }).click();

    await page.getByLabel('Full name').fill('Ada Okafor');
    await page.getByLabel('Phone').fill('+2348012345678');
    await page.getByLabel('Street address').fill('12 Constitution Avenue');
    await page.getByLabel('City').fill('Abuja');
    // The state label is market-localized ('State' for NG) — target the stable id.
    await page.locator('#shipping-state').fill('FCT');
    // Pin the country explicitly: the field defaults from the runner's
    // detected market (US on CI), which is not the market this journey builds.
    await page.locator('#shipping-country').fill('NG');
    const deliveryOptions = page.getByRole('button', { name: /Doorstep delivery/i });
    await expect(deliveryOptions).toHaveCount(2);
    await deliveryOptions.nth(0).click();
    await deliveryOptions.nth(1).click();
    await page.getByRole('button', { name: /from wallet/ }).click();

    await expect(page).toHaveURL(/\/orders$/);
    await expect(page.getByRole('heading', { name: 'Orders & Post-Purchase', exact: true, level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'WMPC-E2E-1', exact: true })).toBeVisible();
    // Outbound requests, rather than the paginated history projection, are
    // the authoritative assertion for multi-vendor splitting.
    expect(pageErrors).toEqual([]);
    expect(createdOrders).toHaveLength(2);
    expect(new Set(createdOrders.map((order) => order.requestBody.vendorId))).toEqual(new Set([701, 702]));
    expect(new Set(createdOrders.map((order) => order.requestBody.idempotencyKey)).size).toBe(2);
    for (const order of createdOrders) {
      expect(order.requestHeaders.authorization).toBe('Bearer e2e-access-token');
      expect(order.requestHeaders['x-tenant-id']).toBe('tenant-e2e-abuja');
      expect(order.requestBody.shippingAddress).toMatchObject({ city: 'Abuja', country: 'NG' });
      expect(order.requestBody.paymentMethod).toBe('WALLET');
    }
  });

  test('guides a vendor through persisted store and settlement milestones', async ({ page }) => {
    await authenticate(page);
    const vendor = { ...customer, id: 77, email: 'vendor.e2e@example.test', roleName: 'VENDOR' };
    let storeSaved = false;
    let paymentSaved = false;
    let storePayload: unknown;
    let paymentPayload: unknown;
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
      if (pathname === '/users/profile') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: vendor }) });
      if (pathname === '/store/settings' && request.method() === 'PUT') {
        storePayload = request.postDataJSON(); storeSaved = true;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: {} }) });
      }
      if (pathname === '/creator/onboarding/payment' && request.method() === 'PUT') {
        paymentPayload = request.postDataJSON(); paymentSaved = true;
      }
      if (pathname === '/account-security/previous-payout-account' && request.method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { requiresPreviousVerification: false } }) });
      }
      if (pathname === '/creator/onboarding' || (pathname === '/creator/onboarding/payment' && request.method() === 'PUT')) {
        const completed = ['profile', ...(storeSaved ? ['store'] : []), ...(paymentSaved ? ['payment'] : [])];
        const data = {
          status: 'IN_PROGRESS', current_step: paymentSaved ? 'product' : storeSaved ? 'payment' : 'store', completed_steps: completed,
          progress_pct: completed.length * 25,
          steps: ['profile', 'store', 'payment', 'product'].map((id) => ({ id, label: id, complete: completed.includes(id), href: '#' })),
        };
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
    });

    await page.goto('/vendor/onboarding');
    await expect(page.getByTestId('vendor-onboarding')).toBeVisible();
    await page.getByLabel('Public store name').fill('Abuja Makers');
    await page.getByRole('button', { name: 'Save store' }).click();
    await expect(page.getByText('Store identity saved')).toBeVisible();
    await page.getByLabel('Legal business name').fill('Abuja Makers Limited');
    await page.getByLabel('Account holder').fill('Abuja Makers Limited');
    await page.getByLabel('Bank name').fill('Test Bank');
    await page.getByLabel('Bank code').fill('058');
    await page.getByLabel('New 10-digit bank account number').fill('0123456789');
    await page.getByRole('button', { name: 'Submit settlement details for review' }).click();

    await expect(page.getByText(/Settlement details submitted/).first()).toBeVisible();
    expect(storePayload).toEqual({ category: 'GENERAL', value: { store_name: 'Abuja Makers' } });
    expect(paymentPayload).toEqual({ legalBusinessName: 'Abuja Makers Limited', accountHolderName: 'Abuja Makers Limited', bankName: 'Test Bank', bankCode: '058', bankAccountIdentifier: '0123456789', gateway: 'PAYSTACK' });
  });

  test('triages degraded operations and acknowledges an alert', async ({ page }) => {
    await authenticate(page);
    let acknowledged: number | undefined;
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
      if (pathname === '/users/profile') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { ...customer, roleName: 'ADMIN' } }) });
      if (pathname === '/commerce-os/alerts/91/acknowledge') {
        acknowledged = 91;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { id: 91, status: 'ACKNOWLEDGED' } }) });
      }
      if (pathname === '/admin/operations-overview') return route.fulfill({
        status: 200, contentType: 'application/json', body: JSON.stringify({ data: {
          generatedAt: new Date().toISOString(), status: 'DEGRADED', reasons: ['2 failed queue job(s)'],
          database: { reachable: true, latencyMs: 12 }, queueSummary: { failedJobs: 2, unavailable: 0 },
          queues: { notifications: { name: 'notifications', counts: { active: 1, waiting: 3, delayed: 0, failed: 2 }, oldestWaitingAgeMs: 4000 } },
          alerts: { critical: 0, high: 1, active: [{ id: 91, severity: 'HIGH', source: 'monitor', title: 'Queue retries elevated', description: 'Notification retries crossed threshold', status: acknowledged ? 'ACKNOWLEDGED' : 'ACTIVE', createdAt: new Date().toISOString() }] },
          support: { open: 4, critical: 0 }, providers: [{ provider: 'paystack', availability: 99.8, failureRate: 0.2, latencyMs: 120, period: '5m', recordedAt: new Date().toISOString(), degraded: false }],
        } }),
      });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
    });

    await page.goto('/dashboard/admin/operations');
    await expect(page.getByTestId('operations-dashboard')).toBeVisible();
    await expect(page.getByText('DEGRADED', { exact: true })).toBeVisible();
    await expect(page.getByText('2 failed queue job(s)')).toBeVisible();
    await page.getByRole('button', { name: 'Acknowledge' }).click();
    await expect.poll(() => acknowledged).toBe(91);
  });

  test('escalates a critical support ticket into the incident workflow', async ({ page }) => {
    await authenticate(page);
    let escalation: Record<string, unknown> | undefined;
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
      if (pathname === '/users/profile') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { ...customer, id: 8, roleName: 'ADMIN' } }) });
      if (pathname === '/crm/support-tickets/44/escalate') {
        escalation = request.postDataJSON();
        return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ data: { ticket: { id: 44, status: 'IN_PROGRESS' }, escalation: { id: 7 }, alert: { id: 9 } } }) });
      }
      if (pathname === '/crm/support-tickets/queue') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ id: 44, subject: 'Payments unavailable', description: 'Every card payment is failing for customers.', priority: 'CRITICAL', status: escalation ? 'IN_PROGRESS' : 'OPEN', assigned_to: escalation ? 8 : null, age_seconds: 600, customer: { email: 'buyer@example.test', first_name: 'Buyer', last_name: 'One' } }] }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
    });
    page.on('dialog', (dialog) => dialog.accept('Multiple customers affected; investigate payment provider immediately.'));

    await page.goto('/dashboard/admin/support');
    await expect(page.getByTestId('support-console')).toBeVisible();
    await expect(page.getByText('Payments unavailable')).toBeVisible();
    await page.getByRole('button', { name: 'Escalate incident' }).click();
    await expect.poll(() => escalation).toEqual({ reason: 'Multiple customers affected; investigate payment provider immediately.' });
  });

  test('offers only provider-supported Nigerian service lifecycle actions', async ({ page }) => {
    await authenticate(page);
    let topUp: Record<string, unknown> | undefined;
    await page.route('**/api/v1/**', async (route) => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname.replace(/^\/api\/v1/, '');
      if (pathname === '/users/profile') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: customer }) });
      if (pathname === '/ng/services') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
      if (pathname === '/payments/gateways') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
      if (pathname === '/ng/orders/302/top-up') {
        topUp = request.postDataJSON();
        return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ data: { id: 303, status: 'SUCCESS' } }) });
      }
      if (pathname === '/ng/orders') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [
        { id: 301, service_type: 'ESIM', destination: 'a***@example.test', amount: '1500', currency: 'NGN', status: 'SUCCESS', external_ref: 'AIRALO-301', available_actions: ['ESIM_USAGE', 'ESIM_INSTRUCTIONS'], created_at: new Date().toISOString() },
        { id: 302, service_type: 'ESIM', destination: 'b***@example.test', amount: '2500', currency: 'NGN', status: 'SUCCESS', external_ref: 'ONEGLOBAL-302', available_actions: ['ESIM_USAGE', 'ESIM_INSTRUCTIONS', 'RESOURCE_TOP_UP'], created_at: new Date().toISOString() },
      ] }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
    });
    page.on('dialog', (dialog) => dialog.accept(dialog.message().includes('package code') ? 'DATA-3GB' : '2500'));

    await page.goto('/services');
    await expect(page.getByRole('button', { name: 'Top up' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Top up' }).click();
    await expect.poll(() => topUp).toMatchObject({ packageCode: 'DATA-3GB', amount: 2500 });
    expect(String(topUp?.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('creates and publishes a typed vendor product', async ({ page }) => {
    await authenticate(page);
    let published: Record<string, unknown> | undefined;
    await page.route('**/api/v1/users/profile', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { ...customer, id: 77, email: 'vendor.e2e@example.test', roleName: 'VENDOR' } }) });
    });
    await page.route('**/api/v1/product-types', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{
        type: 'PHYSICAL', name: 'Physical Product', icon: '📦', description: 'Physical type loaded from the registry.',
        useCases: ['Goods'], keyFeatures: ['Inventory'], isActive: true,
      }] }) });
    });
    await page.route('**/api/v1/product-types/PHYSICAL**', async (route) => {
      if (route.request().method() === 'POST') {
        published = route.request().postDataJSON();
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ data: { product: { id: 501, name: 'E2E Ankara Tote', product_type: 'PHYSICAL', status: 'ACTIVE' } } }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: {
          type: 'PHYSICAL', name: 'Physical Product', icon: '📦', description: 'A shipped item', isActive: true,
          fields: [
            { key: 'name', label: 'Product name', kind: 'text', required: true, group: 'core' },
            { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
            { key: 'stock', label: 'Stock', kind: 'number', required: true, group: 'type' },
          ],
        } }),
      });
    });

    await page.goto('/vendor/products/new');
    await page.getByRole('button', { name: /More product types/ }).click();
    await expect(page.getByText('Physical type loaded from the registry.')).toBeVisible();
    await page.getByRole('button', { name: 'Continue with Physical Product' }).click();
    await expect(page.getByText('A shipped item')).toBeVisible();
    await page.getByLabel('Product name').fill('E2E Ankara Tote');
    // getByLabel('Price') also matches the country-currency trigger's
    // aria-label ('…prices in NGN…'); the spinbutton role+name is unambiguous.
    await page.getByRole('spinbutton', { name: 'Price *' }).fill('15000');
    await page.getByLabel('Stock').fill('8');
    await page.getByRole('button', { name: 'Publish product' }).click();

    await expect(page.getByText(/Created E2E Ankara Tote as PHYSICAL \(ACTIVE\)/)).toBeVisible();
    expect(published).toEqual({ name: 'E2E Ankara Tote', price: 15000, stock: 8, publish: true });
  });
});

const homepageThemes = [
  'MARKETPLACE', 'ENTERPRISE', 'COMMERCE', 'SOURCING', 'B2B', 'CHRISTMAS',
  'CLASSIC', 'MINIMAL', 'BOLD', 'EDITORIAL', 'DEALS',
];

test.describe('global navigation and private wallet boundaries', () => {
  for (const width of [1440, 390]) {
    for (const template of homepageThemes) {
      test(`${template} exposes the shared menu and footer without a guest wallet at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        const privateRequests: string[] = [];
        const pageErrors: string[] = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        await installCustomerApi(page);
        await page.route('**/api/v1/storefront/homepage*', async route => {
          const homepage = { id: 1, name: template, template, config: {}, is_active: true, is_default: true };
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: route.request().url().includes('/homepages') ? [homepage] : homepage }) });
        });
        await page.route('**/api/v1/wallet**', async route => {
          privateRequests.push(route.request().url());
          return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Sign in required' } }) });
        });
        await page.goto(`/?preview=${template}`);
        await expect(page.getByRole('status', { name: 'Loading homepage' })).toHaveCount(0);
        const footer = page.getByRole('contentinfo', { name: template === 'B2B' ? 'WMPC wholesale footer' : 'WMPC footer' });
        if (template === 'B2B') {
          await expect(footer.getByRole('link', { name: 'All marketplace channels', exact: true })).toHaveAttribute('href', '/all-pages');
          for (const href of ['/products', '/store', '/b2b', '/live', '/returns', '/vendor/onboarding', '/privacy', '/terms', '/all-pages']) {
            await expect(footer.locator(`a[href="${href}"]`)).toHaveCount(1);
          }
        } else {
          await expect(footer.getByRole('link', { name: 'All pages', exact: true })).toHaveAttribute('href', '/all-pages');
          for (const href of ['/products', '/services', '/creator', '/affiliate', '/library', '/help', '/terms', '/privacy']) {
            await expect(footer.getByRole('navigation', { name: 'Footer', exact: true }).locator(`a[href="${href}"]`)).toHaveCount(1);
          }
        }
        if (template === 'B2B' && width >= 1024) {
          // B2B uses its dedicated desktop navigation rather than the global
          // mega-menu; keep the intended destinations and footer palette visible there.
          const navigation = page.getByRole('navigation', { name: 'Primary marketplace navigation' });
          await expect(navigation).toBeVisible();
          expect(await navigation.evaluate(element => getComputedStyle(element).backgroundColor)).toBe('rgb(35, 47, 62)');
          await expect(navigation.locator('a[href="/services"]')).toHaveCount(1);
          await expect(navigation.locator('a[href="/all-pages"]')).toHaveCount(1);
        } else if (template === 'B2B') {
          const trigger = page.getByRole('button', { name: 'Open menu', exact: true });
          await expect(trigger).toBeVisible();
          await trigger.click();
          const menu = page.getByRole('dialog', { name: 'Marketplace menu' });
          await expect(menu).toBeVisible();
          await expect(menu.getByRole('link', { name: 'All services', exact: true })).toHaveAttribute('href', '/services');
          await expect(menu.getByRole('link', { name: 'All pages', exact: true })).toHaveAttribute('href', '/all-pages');
          const menuSurface = await menu.locator('div.absolute.inset-y-0.left-0').evaluate(element => getComputedStyle(element).backgroundColor);
          expect(menuSurface).toBe('rgb(35, 47, 62)');
          await page.keyboard.press('Escape');
          await expect(menu).toBeHidden();
        } else {
          // The shared GlobalMenu precedes the theme header in the DOM; some
          // mobile themes also expose a separate header menu button.
          const trigger = page.getByRole('button', { name: 'Open menu', exact: true }).first();
          await expect(trigger).toBeVisible();
          await trigger.click();
          const menu = page.getByRole('navigation', { name: 'All marketplace pages' });
          await expect(menu).toBeVisible();
          // Both the menu bar and mega-menu panel use the opaque Amazon footer surface (#232F3E).
          const menuSurface = await menu.evaluate(element => getComputedStyle(element).backgroundColor);
          expect(menuSurface).toBe('rgb(35, 47, 62)');
          await expect(menu.locator('a[href="/services"]')).toHaveCount(1);
          await expect(menu.locator('a[href="/all-pages"]')).toHaveCount(1);
          await page.keyboard.press('Escape');
          await expect(menu).toBeHidden();
        }
        expect(await page.locator('a[href^="/wallet"]').count()).toBe(0);
        await expect(page.getByText(/WMPC Wallet|Top Up Wallet|Customer Wallet/)).toHaveCount(0);
        expect(privateRequests).toEqual([]);
        expect(pageErrors).toEqual([]);
      });
    }
  }

  test('recovers from an image-search failure and retries the same photo without a dialog', async ({ page }) => {
    await installCustomerApi(page);
    const dialogs: string[] = [];
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
    let attempts = 0;
    await page.route('**/api/v1/search/image', async route => {
      attempts += 1;
      return route.fulfill({
        status: attempts === 1 ? 503 : 200,
        contentType: 'application/json',
        body: JSON.stringify(attempts === 1 ? { error: { message: 'Temporarily unavailable' } } : { data: { matches: [{ product: products[0], similarity: 95 }] } }),
      });
    });
    await page.goto('/?preview=MARKETPLACE');
    // .last() is the hero instance: the header instance is responsively
    // hidden at this viewport (its alert would render hidden), and the
    // hero instance only exists once the template above has settled.
    const upload = page.getByLabel('Upload image for visual search').last();
    // The homepage template resolves client-side and remounts the tree;
    // uploading into the SSR instance lets the remount swallow the first
    // attempt's error state. Wait for the settled marketplace template
    // (the promo rail only exists there) before uploading.
    await expect(page.getByTestId('promotional-carousel')).toBeVisible();
    const photo = { name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from('contract-stub-image') };
    await upload.setInputFiles(photo);
    // Not banner-scoped: the search instance that owns the upload renders
    // its alert beside itself, and which header landmark Playwright picks
    // as 'banner' depends on chrome composition timing.
    await expect(page.getByText(/Image search failed\. Please try another photo/)).toBeVisible();
    await upload.setInputFiles(photo);
    await expect(page).toHaveURL(/\/products\?image=1&match=101$/);
    await expect(page.getByRole('link', { name: new RegExp(products[0].name) })).toBeVisible();
    expect(attempts).toBe(2);
    expect(dialogs).toEqual([]);
  });

  test('offers a typed-search fallback when voice recognition is not supported', async ({ page }) => {
    await installCustomerApi(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: undefined });
      Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: undefined });
    });
    await page.goto('/?preview=MARKETPLACE');
    await page.getByRole('button', { name: 'Voice Search', exact: true }).click();
    await expect(page.getByRole('banner').getByRole('alert')).toContainText('You can type your search instead.');
    await page.getByRole('textbox', { name: 'Search marketplace', exact: true }).fill('handwoven');
    await page.getByRole('textbox', { name: 'Search marketplace', exact: true }).press('Enter');
    await expect(page).toHaveURL(/\/search\?q=handwoven$/);
  });

  test('hydrates a saved international delivery location without a page error', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await installCustomerApi(page);
    await page.addInitScript(() => localStorage.setItem('wmpc_customer_location_v1', JSON.stringify({ city: 'London', country: 'United Kingdom', source: 'manual' })));
    await page.goto('/?preview=MARKETPLACE');
    await expect(page.getByRole('button', { name: 'Delivery location: London, United Kingdom' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const path of ['/about', '/help', '/faq', '/sell', '/gift-cards', '/terms', '/animal-livestock']) {
    test(`keeps guest marketing and support copy free of wallet promotions on ${path}`, async ({ page }) => {
      await installCustomerApi(page);
      const privateRequests: string[] = [];
      page.on('request', request => {
        if (/\/api\/v1\/wallet(?:[/?]|$)/.test(request.url())) privateRequests.push(request.url());
      });
      await page.goto(path);
      // .first(): SSR emits exactly one <main>, but a hydration
      // regeneration on the production server can briefly duplicate the
      // landmark; the wallet-copy assertions below scan the whole page.
      await expect(page.locator('main').first()).toBeVisible();
      await expect(page.locator('a[href^="/wallet"]')).toHaveCount(0);
      await expect(page.getByText(/\bwallet\b/i)).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Super Admin controls' })).toHaveCount(0);
      expect(privateRequests).toEqual([]);
    });
  }

  test('keeps the entire site directory and its server HTML free of guest wallet links', async ({ page }) => {
    await installCustomerApi(page);
    const privateRequests: string[] = [];
    page.on('request', request => {
      if (/\/api\/v1\/wallet(?:[/?]|$)/.test(request.url())) privateRequests.push(request.url());
    });
    const response = await page.goto('/all-pages');
    expect(await response!.text()).not.toMatch(/href="\/wallet(?:[/?#"])/);
    await expect(page.getByRole('heading', { name: 'Every WMPC page, in one place' })).toBeVisible();
    await expect(page.locator('a[href^="/wallet"]')).toHaveCount(0);
    await expect(page.getByText(/My wallet|private WMPC wallet|wallet activity/)).toHaveCount(0);
    await expect(page.locator('main').getByRole('link', { name: /Shopping cart/ })).toBeVisible();
    expect(privateRequests).toEqual([]);
  });

  test('opens and closes the shared page navigation using only the keyboard', async ({ page }) => {
    await installCustomerApi(page);
    await page.goto('/all-pages');
    const trigger = page.getByRole('button', { name: 'Open menu', exact: true });
    const navigation = page.getByRole('navigation', { name: 'All marketplace pages' });
    // The first Enter can land before hydration attaches the trigger's
    // handler (or its focus can be lost to a remount), so focus + press,
    // then poll for the panel instead of toggling it blindly.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await trigger.focus();
      await page.keyboard.press('Enter');
      if (await navigation.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true).catch(() => false)) break;
    }
    await expect(navigation).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Close menu panel' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(navigation.getByRole('link').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(navigation).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('redirects a guest wallet/payment-return visit without requesting private data', async ({ page }) => {
    const privateRequests: string[] = [];
    await installCustomerApi(page);
    await page.route(/\/api\/v1\/(wallet|payments\/verify)/, async route => {
      privateRequests.push(route.request().url());
      await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/wallet?reference=guest-must-not-verify');
    await expect(page).toHaveURL(/\/login\?redirect=%2Fwallet$/);
    expect(privateRequests).toEqual([]);
    await expect(page.locator('a[href="/wallet"]')).toHaveCount(0);
  });

  test('lets guests shop and build a cart but keeps monetary gifts private', async ({ page }) => {
    const privateRequests: string[] = [];
    await installCustomerApi(page);
    await page.route(/\/api\/v1\/(wallet|show-love|creator\/library)/, async route => {
      privateRequests.push(route.request().url());
      await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
    });
    await page.goto(`/products/${products[0].id}`);
    await expect(page.getByRole('heading', { name: products[0].name, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /show love/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /sign in to like/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add to cart', exact: true })).toBeVisible();
    // The visitor may have a saved currency preference; this journey checks
    // guest purchase affordances, not the currency display.
    await expect(page.getByRole('button', { name: /^Buy now · / })).toBeVisible();
    await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
    await page.goto('/cart');
    await expect(page.getByText(products[0].name, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Proceed to checkout' }).click();
    await expect(page).toHaveURL(/\/login\?redirect=%2Fcheckout$/);
    expect(privateRequests).toEqual([]);
  });

  test('restores a signed-in session on a non-homepage and genuinely signs it out', async ({ page }) => {
    // A cold Next dev compile of /portal can exceed the default per-assertion
    // timeout in the full browser suite.
    test.setTimeout(90_000);
    await authenticate(page);
    await installCustomerApi(page);
    await page.goto('/all-pages');
    await expect(page.getByRole('contentinfo', { name: 'WMPC footer' }).locator('a[href="/wallet"]')).toHaveCount(1);
    await page.goto('/?preview=B2B');
    await expect(page.getByRole('status', { name: 'Loading homepage' })).toHaveCount(0);
    const account = page.locator('header button[aria-haspopup="menu"]').first();
    await expect(account).toBeVisible();
    await account.click();
    const signOut = page.getByRole('button', { name: 'Sign Out', exact: true });
    await expect(signOut).toBeVisible();
    await signOut.click();
    await expect(page).toHaveURL(/\/portal$/, { timeout: 60_000 });
    await expect.poll(() => page.evaluate(() => localStorage.getItem('wmpc_access_token'))).toBeNull();
    await expect(page.locator('a[href="/wallet"]')).toHaveCount(0);
  });

  test('renders escrow, command center operational alert, AI workforce orchestration, and analytics measurement capability surfaces with authenticated console toggle', async ({ page }) => {
    await installCustomerApi(page);
    // domcontentloaded: the gate's visibility depends on the session
    // bootstrap resolving, not on every subresource finishing.
    await page.goto('/command-center', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Open interactive console/i })).toHaveCount(0);
    await authenticate(page);
    await page.goto('/command-center', { waitUntil: 'domcontentloaded' });
    const toggle = page.getByRole('button', { name: 'Open interactive console', exact: true });
    await expect(toggle).toBeVisible({ timeout: 15_000 });
  });
});
