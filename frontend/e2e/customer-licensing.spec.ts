import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

// Real wallet checkout against scripts/pg-evidence/license-browser-fixture.ts only.
// Never record an authenticated key reveal in a test artifact.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });
test.describe.configure({ retries: 0 });
test('customer accepts a published plan, pays once and opens a licensed case', async ({ page, baseURL }) => {
  test.skip(process.env.WMPC_CUSTOMER_LICENSE_E2E !== 'wmpc_license_e2e', 'Disposable seeded database required');
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  const product = process.env.E2E_DIGITAL_PRODUCT_ID;
  expect(product).toMatch(/^\d+$/);
  const ready = page.waitForResponse('**/api/v1/auth/providers');
  await page.goto('/customer/login');
  await ready;
  await page.locator('#email').fill(process.env.E2E_CUSTOMER_EMAIL!);
  await page.locator('#password').fill(process.env.E2E_CUSTOMER_PASSWORD!);
  const login = page.waitForResponse('**/api/v1/auth/login', { timeout: 10000 });
  await page.locator('form:has(#email) button[type=submit]').click();
  expect((await login).status()).toBe(200);
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.goto(`/products/${product}`);
  await expect(page.getByRole('heading', { name: 'Studio Tools', exact: true }).first()).toBeVisible();
  const plan = page.getByLabel('Choose a plan');
  const agency = await plan
    .locator('option')
    .filter({ hasText: /Agency · v/ })
    .first()
    .innerText();
  await plan.selectOption({ label: agency });
  await page
    .locator('#product-buy-box')
    .getByRole('button', { name: /Buy now/i })
    .click();
  await page.waitForURL(/\/checkout/);
  await expect(plan.locator('option:checked')).toHaveText(agency);
  const pay = page.getByRole('button', { name: /Pay .*from wallet/ });
  await expect(pay).toBeDisabled();
  await page.getByLabel(/I accept these license terms/).check();
  await plan.selectOption({ label: 'Single site · v1' });
  await expect(pay).toBeDisabled();
  await plan.selectOption({ label: agency });
  await page.getByLabel(/I accept these license terms/).check();
  const response = page.waitForResponse((r) => r.url().endsWith('/api/v1/orders') && r.request().method() === 'POST', {
    timeout: 15000,
  });
  await pay.click();
  const result = await response;
  expect(result.status()).toBe(201);
  const order = (await result.json()).data;
  expect(order.managed_units).toBe(1);
  await page.getByRole('link', { name: 'View My Licenses' }).click();
  await page.getByRole('button', { name: new RegExp(order.order_number) }).click();
  await expect(page.getByText(/0 of 5 slots/)).toBeVisible();
  await page.getByRole('button', { name: 'Reveal key' }).click();
  await page.getByLabel('Account password').fill(process.env.E2E_CUSTOMER_PASSWORD!);
  await page.getByRole('button', { name: 'Confirm identity' }).click();
  const dialog = page.getByRole('dialog', { name: 'Reveal license key' });
  await expect(dialog.getByRole('button', { name: 'Copy' })).toBeVisible();
  expect(await dialog.locator('code').evaluate((el) => /^WIND(-[A-Z2-7]{4}){8}$/.test(el.textContent || ''))).toBe(
    true,
  );
  await dialog.getByRole('button', { name: 'Close' }).click();
  expect(
    await page.evaluate(
      () =>
        ![localStorage, sessionStorage].some((storage) =>
          Object.values(storage).some((v) => /WIND(-[A-Z2-7]{4}){8}/.test(v)),
        ),
    ),
  ).toBe(true);
  if (process.env.WMPC_TEST_DELIVERY === '1') {
    await page.getByRole('button', { name: 'Downloads & updates' }).click();
    const transfer = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download 1.0.0', exact: true }).click();
    const downloaded = await transfer;
    expect(downloaded.suggestedFilename()).toBe('windels-1.0.0.bin');
    expect(await readFile(await downloaded.path(), 'utf8')).toBe('Windels browser release fixture');
    await expect(page.getByText('Started', { exact: true })).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: new RegExp(order.order_number) }).click();
    await page.getByRole('button', { name: 'Downloads & updates' }).click();
    await expect(page.getByText('Started', { exact: true })).toBeVisible();
  }
  if (process.env.WMPC_TEST_RENEWALS === '1') {
    await page.getByRole('button', { name: 'Renewals, upgrades & add-ons' }).click();
    await page.getByRole('button', { name: 'Review Activation slots' }).click();
    const review = page.getByRole('dialog', { name: 'Review Activation slots' });
    const confirm = review.getByRole('button', { name: /Pay NGN .* from wallet/ });
    await expect(confirm).toBeDisabled();
    await review.getByLabel(/authorize this one-time wallet payment/).check();
    await confirm.click();
    await expect(page.getByText(/Payment confirmed · Activation slots: 7 slots/)).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: new RegExp(order.order_number) }).click();
    await expect(page.getByText(/0 of 7 slots/)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Support', exact: true }).click();
  await page.getByRole('button', { name: 'Open ticket' }).click();
  await page.getByLabel('Subject', { exact: true }).fill('Installation advice');
  await page.getByLabel('Describe the problem').fill('How do I set up my staging installation?');
  await page.getByRole('button', { name: 'Submit ticket' }).click();
  await expect(page.getByRole('dialog', { name: 'Installation advice' })).toBeVisible();
});

test('customer opens a dispatched license notice from the private inbox', async ({ page, baseURL }) => {
  test.skip(
    process.env.WMPC_TEST_LICENSE_INBOX !== 'wmpc_license_e2e',
    'Requires committed moderation notices on the disposable DB',
  );
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  const ready = page.waitForResponse('**/api/v1/auth/providers');
  await page.goto('/customer/login');
  await ready;
  await page.locator('#email').fill(process.env.E2E_CUSTOMER_EMAIL!);
  await page.locator('#password').fill(process.env.E2E_CUSTOMER_PASSWORD!);
  await page.locator('form:has(#email) button[type=submit]').click();
  await page.waitForURL(/\/dashboard/, { timeout: 20000 });
  await page.goto('/notification-center');
  const card = page.locator('article').filter({ hasText: 'License reinstated' }).first();
  await expect(card).toBeVisible();
  await card.getByRole('link', { name: /My Licenses/ }).click();
  await expect(page).toHaveURL(/\/library\/licenses/);
});

test('Update Center opens the existing delivery controls without consuming a grant', async ({ page, baseURL }) => {
  test.skip(process.env.WMPC_UPDATE_CENTER_E2E !== 'wmpc_license_e2e', 'Requires a paid software fixture');
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  await page.setViewportSize({ width: 390, height: 844 });
  const ready = page.waitForResponse('**/api/v1/auth/providers');
  await page.goto('/customer/login');
  await ready;
  await page.locator('#email').fill(process.env.E2E_CUSTOMER_EMAIL!);
  await page.locator('#password').fill(process.env.E2E_CUSTOMER_PASSWORD!);
  await page.locator('form:has(#email) button[type=submit]').click();
  await page.waitForURL(/\/dashboard/, { timeout: 25000 });
  let writes = 0;
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/licensing/downloads')) writes++;
  });
  await page.goto('/library/licenses');
  await page.getByRole('link', { name: 'Update Center' }).click();
  await expect(page.getByRole('heading', { name: 'Update Center' })).toBeVisible();
  const unit = page.locator('article').filter({ hasText: 'Studio Tools' }).first();
  await expect(unit.getByText('Latest stable', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Latest is a security update' }).click();
  await expect(page.getByText('No matching software')).toBeVisible();
  await page.getByRole('button', { name: 'All software' }).click();
  await unit.getByRole('button', { name: /Review releases/ }).click();
  await expect(page.getByText('Download history', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /← Update Center/ }).click();
  await expect(unit).toBeVisible();
  expect(writes).toBe(0);
});
