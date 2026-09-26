import { expect, test } from '@playwright/test';
import { authenticate, customer, installCustomerApi, products } from './fixtures';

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
    await page.getByRole('link', { name: 'Create an account' }).click();
    await page.getByLabel('First name').fill('Ada');
    await page.getByLabel('Last name').fill('Okafor');
    await page.getByLabel('Email', { exact: true }).fill(customer.email);
    await page.getByLabel('Password', { exact: true }).fill('SecurePass123!');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    expect(registration).toMatchObject({ email: customer.email, firstName: 'Ada', lastName: 'Okafor', roleName: 'CUSTOMER' });
    await expect.poll(() => page.evaluate(() => localStorage.getItem('wmpc_access_token'))).toBe('registered-access');
  });

  test('completes a tenant-aware multi-vendor checkout without duplicate group keys', async ({ page }) => {
    const createdOrders: any[] = [];
    await authenticate(page);
    await installCustomerApi(page, createdOrders);

    await page.goto('/products');
    await expect(page.getByRole('heading', { name: 'Browse products' })).toBeVisible();

    for (const product of products) {
      await page.getByRole('link', { name: new RegExp(product.name) }).click();
      await expect(page.getByRole('heading', { name: product.name })).toBeVisible();
      await page.getByRole('button', { name: 'Add to cart' }).click();
      await page.goto('/products');
    }

    await page.goto('/cart');
    await expect(page.getByText(products[0].name, { exact: true })).toBeVisible();
    await expect(page.getByText(products[1].name, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Increase quantity' }).first().click();
    await page.getByRole('button', { name: 'Proceed to checkout' }).click();

    await page.getByLabel('Full name').fill('Ada Okafor');
    await page.getByLabel('Phone').fill('+2348012345678');
    await page.getByLabel('Address').fill('12 Constitution Avenue');
    await page.getByLabel('City').fill('Abuja');
    await page.getByLabel('State / Region').fill('FCT');
    await page.getByRole('button', { name: /Paystack/ }).click();
    await page.getByRole('button', { name: 'Place 2 order(s)' }).click();

    await expect(page).toHaveURL(/\/orders$/);
    // Reload after the redirect so the history fetch observes both completed
    // vendor-group responses rather than an in-flight client transition.
    await page.reload();
    await expect(page.getByText('WMPC-E2E-1')).toBeVisible();
    // Outbound requests, rather than the paginated history projection, are
    // the authoritative assertion for multi-vendor splitting.
    expect(createdOrders).toHaveLength(2);
    expect(createdOrders.map((order) => order.requestBody.vendorId)).toEqual([701, 702]);
    expect(new Set(createdOrders.map((order) => order.requestBody.idempotencyKey)).size).toBe(2);
    for (const order of createdOrders) {
      expect(order.requestHeaders.authorization).toBe('Bearer e2e-access-token');
      expect(order.requestHeaders['x-tenant-id']).toBe('tenant-e2e-abuja');
      expect(order.requestBody.shippingAddress).toMatchObject({ city: 'Abuja', country: 'NG' });
      expect(order.requestBody.paymentMethod).toBe('PAYSTACK');
    }
  });

  test('creates and publishes a typed vendor product', async ({ page }) => {
    await authenticate(page);
    let published: Record<string, unknown> | undefined;
    await page.route('**/api/v1/product-types', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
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
    await page.getByRole('button', { name: 'Continue with Physical Product' }).click();
    await expect(page.getByText('A shipped item')).toBeVisible();
    await page.getByLabel('Product name').fill('E2E Ankara Tote');
    await page.getByLabel('Price').fill('15000');
    await page.getByLabel('Stock').fill('8');
    await page.getByRole('button', { name: 'Publish product' }).click();

    await expect(page.getByText(/Created E2E Ankara Tote as PHYSICAL \(ACTIVE\)/)).toBeVisible();
    expect(published).toEqual({ name: 'E2E Ankara Tote', price: 15000, stock: 8, publish: true });
  });
});
