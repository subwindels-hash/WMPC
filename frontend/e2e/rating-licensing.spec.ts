import { test, expect, type Page } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
test.describe.configure({ retries: 0 });
async function login(page: Page, role: 'customer' | 'vendor') {
  const ready = page.waitForResponse('**/api/v1/auth/providers');
  await page.goto(`/${role}/login`);
  await ready;
  await page.locator('#email').fill(process.env[`E2E_${role.toUpperCase()}_EMAIL`]!);
  await page.locator('#password').fill(process.env[`E2E_${role.toUpperCase()}_PASSWORD`]!);
  await page.locator('form:has(#email) button[type=submit]').click();
  await page.waitForURL(/\/dashboard/);
}
test('resolved case has one editable private support rating', async ({ page, browser, baseURL }) => {
  test.skip(process.env.WMPC_RATING_E2E !== 'wmpc_license_e2e', 'Isolated paid fixture only');
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  const product = process.env.E2E_DIGITAL_PRODUCT_ID;
  expect(product).toMatch(/^\d+$/);
  const title = `Configuration ${Date.now()}`;
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, 'customer');
  await page.goto('/library/licenses');
  await page
    .getByRole('button', { name: /Studio Tools/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Support', exact: true }).click();
  await page.getByRole('button', { name: 'Open ticket' }).click();
  await page.getByLabel('Subject', { exact: true }).fill(title);
  await page.getByLabel('Describe the problem').fill('Where are settings?');
  await page.getByRole('button', { name: 'Submit ticket' }).click();
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  const seller = await browser.newPage({ baseURL });
  try {
    await login(seller, 'vendor');
    await seller.goto(`/vendor/products/licensing?productId=${product}`);
    await seller.getByRole('button', { name: 'Support tickets' }).click();
    await seller.getByRole('button', { name: new RegExp(title) }).click();
    const thread = seller.getByRole('dialog', { name: title });
    await thread.getByLabel('Reply', { exact: true }).fill('Open the preferences panel.');
    await thread.getByRole('button', { name: 'Send reply' }).click();
    await expect(thread.getByText('Open the preferences panel.')).toBeVisible();
    await thread.getByLabel('Change status').selectOption('RESOLVED');
    await thread.getByLabel('Reason').fill('Settings located');
    await thread.getByRole('button', { name: 'Update status' }).click();
    await expect(thread.getByText('Resolved', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: new RegExp(title) }).click();
    for (const [i, name] of [
      'Response time',
      'Problem resolution',
      'Technical knowledge',
      'Customer experience',
    ].entries()) {
      await dialog
        .getByRole('group', { name })
        .getByText(String(i + 1), { exact: true })
        .click();
    }
    await dialog.getByLabel(/Private note/).fill('Synthetic feedback for review');
    await dialog.getByRole('button', { name: 'Submit rating' }).click();
    await expect(dialog.getByText(/Awaiting review/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Edit rating' }).click();
    await dialog.getByRole('group', { name: 'Response time' }).getByText('5').click();
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog.getByText('5.0 / 5')).toBeVisible();
    await thread.getByRole('button', { name: 'Close', exact: true }).click();
    await seller.getByRole('button', { name: new RegExp(title) }).click();
    await expect(thread).toBeVisible();
    await expect(thread).not.toContainText('Synthetic feedback');
  } finally {
    await seller.close();
  }
});
