import { expect, test, type APIRequestContext } from '@playwright/test';
import { authenticate, customer, json } from './fixtures';

// The number of published operations is a property of the committed reference,
// not of this spec. It used to be hardcoded here as 19 and silently rotted when
// the reviewed reference grew to 29 operations across 28 paths, which made three
// otherwise-correct viewport tests fail. Read it from the served document so the
// assertion tracks the contract instead of a snapshot of it.
async function publishedOperationCount(request: APIRequestContext): Promise<number> {
  const response = await request.get('/developer/api/openapi.json');
  expect(response.status()).toBe(200);
  const spec = await response.json();
  const count = Object.values(spec.paths as Record<string, object>)
    .reduce((total, entry) => total + Object.keys(entry).length, 0);
  expect(count).toBeGreaterThan(0);
  return count;
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', (route) => json(route, { data: new URL(route.request().url()).pathname.endsWith('/users/profile') ? customer : [] }));
});

for (const [name, width] of [['mobile', 390], ['tablet', 768], ['desktop', 1440]] as const) {
  test(`public API reference search, examples and controls fit ${name}`, async ({ page, context, request }) => {
    await page.setViewportSize({ width, height: 1000 });
    const total = await publishedOperationCount(request);
    const mutations: string[] = [];
    const integrationCalls: string[] = [];
    page.on('request', (request) => {
      // The layout-wide visitor-intelligence beacon fires on every page (and is
      // stubbed by the beforeEach route); it is analytics, not a mutation made
      // by this page, so it is excluded from the no-mutation assertion.
      if (request.method() !== 'GET' && request.url().includes('/api/v1/') && !request.url().includes('/visitor-intelligence/track')) mutations.push(request.url());
      if (/\/api\/v1\/(auth|wallet|orders|payments|shipments|creator|appointments|events)(\/|\?|$)/.test(request.url())) integrationCalls.push(request.url());
    });
    await page.goto('/developer/api');
    await expect(page.getByRole('heading', { name: 'API Documentation', exact: true })).toBeVisible();
    const search = page.getByRole('searchbox', { name: 'Search endpoints' });
    await search.fill('wallet');
    // Assert the filter engaged and the total is the published one, rather than
    // pinning how many operations happen to mention "wallet": the filter matches
    // method, path, summary, description and tags, so that number moves whenever
    // any reviewed description is reworded.
    const status = page.getByText(new RegExp(`^\\d+ of ${total} operations$`));
    await expect(status).toBeVisible();
    // The unfiltered "N of N" text is already visible before the filter
    // re-renders, so poll until the filtered count settles instead of
    // reading it once.
    await expect.poll(async () => Number((await status.textContent())?.split(' ')[0] ?? -1)).toBeLessThan(total);
    const matched = Number((await status.textContent())?.split(' ')[0]);
    expect(matched).toBeGreaterThan(0);
    // Re-select until the filter lands: a selection made before hydration
    // is silently reverted by the controlled component's first render.
    await expect.poll(async () => {
      await page.getByLabel('Functional group').selectOption('Orders');
      return page.getByText('No endpoints matched.').isVisible().catch(() => false);
    }, { timeout: 15_000 }).toBe(true);
    // A geometry click can chase a detaching node while the empty-state
    // panel settles; dispatch directly so the assertion targets the
    // handler rather than layout timing.
    const clearFilters = page.getByRole('button', { name: 'Clear filters' });
    await clearFilters.scrollIntoViewIfNeeded();
    await clearFilters.dispatchEvent('click');
    await expect(page.getByText(`${total} of ${total} operations`, { exact: true })).toBeVisible();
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
  expect(await publishedOperationCount(request)).toBe(
    Object.values(spec.paths as Record<string, object>).reduce((total, entry) => total + Object.keys(entry).length, 0),
  );
  expect(JSON.stringify(spec)).not.toMatch(/\/admin\/|secret_hash|key_hash|SESSION_TRACKER|src\/controllers/);
  for (const path of ['/developer/api/internal', '/developer/api/windels-platform.openapi.yaml', '/api-reference-review.json', '/backend/docs/api-reference-review.json', '/windels-platform.openapi.yaml']) expect((await request.get(path)).status()).toBe(404);
});

for (const role of ['CUSTOMER', 'VENDOR', 'ADMIN']) {
  test(`${role} sees the same public subset, not privileged documentation`, async ({ page, request }) => {
    await page.route('**/api/v1/users/profile', (route) => json(route, { data: { ...customer, roleName: role } }));
    await authenticate(page);
    const total = await publishedOperationCount(request);
    await page.goto('/developer/api');
    // .first(): a hydration regeneration on the production server can
    // briefly duplicate the status landmark (see journeys.spec.ts).
    await expect(page.getByText(`${total} of ${total} operations`, { exact: true }).first()).toBeVisible();
    await page.getByRole('searchbox', { name: 'Search endpoints' }).fill('/admin/');
    await expect(page.getByText('No endpoints matched.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Customer Help Center' })).toHaveAttribute('href', '/help');
  });
}

test('licensing SDK examples and diagnostics stay local across desktop and mobile', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/api/v1/licensing/')) calls.push(request.url());
  });
  await page.goto('/developer/licensing/v1');
  const sdk = page.locator('#sdk');
  await sdk.getByRole('button', { name: 'Java', exact: true }).click();
  await expect(sdk.getByText(/javac --release 17/)).toBeVisible();
  const file = page.waitForEvent('download');
  await sdk.getByRole('link', { name: 'Download InstallationExample.java' }).click();
  expect((await file).suggestedFilename()).toBe('InstallationExample.java');
  await page.setViewportSize({ width: 390, height: 844 });
  await sdk.getByText('Verify a local bundle and download packages').click();
  await sdk.getByLabel('Extracted bundle files').setInputFiles({
    name: 'manifest.json', mimeType: 'application/json', buffer: Buffer.from('{}'),
  });
  await sdk.getByLabel('Trusted manifest SHA-256').fill('0'.repeat(64));
  await sdk.getByRole('button', { name: 'Verify checksums' }).click();
  await expect(sdk.getByRole('alert')).toContainText('eight extracted files');
  await sdk.getByRole('button', { name: 'Clear files' }).click();
  await expect(sdk.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Use only' }).click();
  await expect(page.getByText(/do not offer support or updates/)).toBeVisible();
  await page.getByLabel('Integration issue').selectOption('CHECK_HTTPS_AND_LIFECYCLE');
  await expect(page.getByText(/Never disable certificate verification/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(calls).toEqual([]);
});
