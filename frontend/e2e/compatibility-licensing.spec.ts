import { expect, test } from '@playwright/test';

// Creates and withdraws one synthetic stable release on the disposable buyer fixture.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });
test.describe.configure({ retries: 0 });
test('seller publishes compatibility and buyers compare a setup locally', async ({ page, baseURL }) => {
  test.skip(process.env.WMPC_COMPATIBILITY_E2E !== 'wmpc_license_e2e', 'Requires the paid browser fixture');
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
  const releases = async () => {
    await page.goto(`/vendor/products/licensing?productId=${product}`);
    await page.getByRole('button', { name: 'Releases', exact: true }).click();
  };
  await releases();
  const version = `2.${Math.floor(Date.now() / 1000000)}.${Date.now() % 1000000}`;
  const dialog = page.getByRole('dialog');
  const row = page.locator('article').filter({ hasText: version }).first();
  await page.getByRole('button', { name: /New release/ }).click();
  await dialog.getByLabel('Version', { exact: true }).fill(version);
  await dialog.getByLabel('Changelog').fill('Compatibility test release');
  await dialog.getByRole('button', { name: /Add compatibility rule/ }).click();
  await dialog.getByLabel('From (inclusive)').fill('8.2');
  await dialog.getByLabel('Before (exclusive)').fill('9');
  await dialog.getByLabel('Memory (MiB)').fill('512');
  await dialog
    .locator('input[type=file]')
    .setInputFiles({
      name: 'test.bin',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('Local compatibility fixture'),
    });
  await dialog.getByRole('button', { name: 'Upload package' }).click();
  await row.getByRole('button', { name: 'Publish' }).click();
  await dialog.getByRole('button', { name: 'Publish release' }).click();
  await expect(row.getByRole('button', { name: 'Withdraw' })).toBeVisible();
  try {
    await page.getByRole('button', { name: /New release/ }).click();
    await expect(dialog.getByLabel('From (inclusive)')).toHaveValue('8.2');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await page.goto(`/products/${product}`);
    await page.getByText(`Compatibility & requirements · ${version}`, { exact: true }).first().click();
    await page.getByRole('button', { name: 'Check my setup' }).first().click();
    await page.getByLabel('Your PHP').first().fill('8.3');
    await expect(page.getByText('Tested', { exact: true }).first()).toBeVisible();
  } finally {
    await releases();
    await row.getByRole('button', { name: 'Withdraw' }).click();
    await dialog.getByLabel('Withdrawal reason').fill('End browser fixture');
    await dialog.getByRole('button', { name: 'Withdraw release' }).click();
    await expect(row.getByText('Withdrawn', { exact: true })).toBeVisible();
  }
});
