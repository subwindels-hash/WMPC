import { expect, test } from '@playwright/test';
import { authenticate, customer, json } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', (route) => json(route, { data: new URL(route.request().url()).pathname.endsWith('/users/profile') ? customer : [] }));
});

for (const [name, width] of [['mobile', 390], ['tablet', 768], ['desktop', 1440]] as const) {
  test(`public API reference search, examples and controls fit ${name}`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 1000 });
    const mutations: string[] = [];
    const integrationCalls: string[] = [];
    page.on('request', (request) => {
      if (request.method() !== 'GET' && request.url().includes('/api/v1/')) mutations.push(request.url());
      if (/\/api\/v1\/(auth|wallet|orders|payments|shipments|creator|appointments|events)(\/|\?|$)/.test(request.url())) integrationCalls.push(request.url());
    });
    await page.goto('/developer/api');
    await expect(page.getByRole('heading', { name: 'API Documentation', exact: true })).toBeVisible();
    const search = page.getByRole('searchbox', { name: 'Search endpoints' });
    await search.fill('wallet');
    await expect(page.getByText('2 of 19 operations', { exact: true })).toBeVisible();
    await page.getByLabel('Functional group').selectOption('Orders');
    await expect(page.getByText('No endpoints matched.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await search.fill('/api/v1/auth/login');
    const operation = page.locator('#auth_login');
    await expect(operation).toHaveAttribute('open', '');
    await operation.getByRole('button', { name: 'JavaScript', exact: true }).click();
    await expect(operation.getByRole('button', { name: 'JavaScript', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(operation.getByRole('textbox', { name: 'Sign in JavaScript example', exact: true })).toHaveValue(/https:\/\/api\.example\.invalid/);
    if (name === 'desktop') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await operation.getByRole('button', { name: 'Copy Sign in JavaScript example', exact: true }).click();
      await expect(operation.getByText('Copied', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('await fetch(');
    }
    for (const control of [search, page.getByLabel('Functional group'), operation]) {
      expect(await control.evaluate((element) => { const rect = element.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth; })).toBe(true);
    }
    expect(mutations).toEqual([]);
    expect(integrationCalls).toEqual([]);
  });
}

test('safe public download and guessed internal documents never expose the full inventory', async ({ request }) => {
  const response = await request.get('/developer/api/openapi.json');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/json');
  const spec = await response.json();
  expect(Object.values(spec.paths).flatMap((entry) => Object.keys(entry as object))).toHaveLength(19);
  expect(JSON.stringify(spec)).not.toMatch(/\/admin\/|secret_hash|key_hash|SESSION_TRACKER|src\/controllers/);
  for (const path of ['/developer/api/internal', '/developer/api/windels-platform.openapi.yaml', '/api-reference-review.json', '/backend/docs/api-reference-review.json', '/windels-platform.openapi.yaml']) expect((await request.get(path)).status()).toBe(404);
});

for (const role of ['CUSTOMER', 'VENDOR', 'ADMIN']) {
  test(`${role} sees the same public subset, not privileged documentation`, async ({ page }) => {
    await page.route('**/api/v1/users/profile', (route) => json(route, { data: { ...customer, roleName: role } }));
    await authenticate(page);
    await page.goto('/developer/api');
    await expect(page.getByText('19 of 19 operations', { exact: true })).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search endpoints' }).fill('/admin/');
    await expect(page.getByText('No endpoints matched.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Customer Help Center' })).toHaveAttribute('href', '/help');
  });
}
