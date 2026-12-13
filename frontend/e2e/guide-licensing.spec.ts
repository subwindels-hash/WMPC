import { expect, test } from '@playwright/test';

// Creates and retires one public guide on the disposable buyer fixture.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });
test.describe.configure({ retries: 0 });
test('publish, read with keyboard and retire plain text guides', async ({ page, baseURL }) => {
  test.skip(process.env.WMPC_GUIDE_E2E !== 'wmpc_license_e2e', 'Requires the paid browser fixture');
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  const product = process.env.E2E_DIGITAL_PRODUCT_ID;
  expect(product).toMatch(/^\d+$/);
  const ready = page.waitForResponse('**/api/v1/auth/providers');
  await page.goto('/vendor/login');
  await ready;
  await page.locator('#email').fill(process.env.E2E_VENDOR_EMAIL!);
  await page.locator('#password').fill(process.env.E2E_VENDOR_PASSWORD!);
  await page.locator('form:has(#email) button[type=submit]').click();
  await page.waitForURL(/\/dashboard/);
  const docs = async () => {
    await page.goto(`/vendor/products/licensing?productId=${product}`);
    await page.getByRole('button', { name: 'Documentation', exact: true }).click();
  };
  await docs();
  const title = `Setup ${Date.now()}`;
  const body = '<strong>Plain instructions</strong>';
  const dialog = page.getByRole('dialog');
  const row = page.locator('article').filter({ hasText: title }).first();
  await page.getByRole('button', { name: 'New guide' }).click();
  await dialog.getByLabel('Visibility').selectOption('PUBLIC');
  await dialog.getByLabel('Guide title').fill(title);
  await dialog.getByLabel('Instructions').fill(body);
  await dialog.getByRole('button', { name: 'Preview guide' }).click();
  await expect(dialog.locator('p').filter({hasText:body})).toBeVisible();
  await dialog.getByRole('button', { name: 'Save draft' }).click();
  await row.getByRole('button', { name: 'Publish' }).click();
  await dialog.getByRole('button', { name: 'Confirm publication' }).click();
  await expect(row.getByText('Published', { exact: true })).toBeVisible();
  try {
    await page.goto(`/products/${product}`);
    await page
      .getByRole('button', { name: /Product guides/ })
      .first()
      .press('Enter');
    const summary = page.locator('summary').filter({ hasText: title }).first();
    await summary.press('Enter');
    await expect(page.getByText(body, { exact: true }).first()).toBeVisible();
  } finally {
    await docs();
    await row.getByRole('button', { name: 'Retire' }).click();
    await dialog.getByRole('button', { name: 'Confirm retirement' }).click();
    await expect(row.getByText('Retired', { exact: true })).toBeVisible();
  }
});
