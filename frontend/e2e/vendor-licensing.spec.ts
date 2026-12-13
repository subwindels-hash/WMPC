import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

// Writes immutable plan history. Run only on an explicitly selected, disposable
// local product, never on a seller's live catalog or against a mocked API.
test('seller publishes terms without enrolling the product or creating a license', async ({ page, baseURL }) => {
  test.skip(process.env.WMPC_LICENSING_BROWSER !== '1', 'Requires an isolated licensing setup');
  expect(['localhost', '127.0.0.1']).toContain(new URL(baseURL!).hostname);
  const product = process.env.E2E_DIGITAL_PRODUCT_ID;
  expect(product).toMatch(/^\d+$/);
  const title = `Seller test ${randomUUID()}`;
  const ready = page.waitForResponse('**/api/v1/auth/providers');
  await page.goto('/vendor/login');
  await ready;
  await page.locator('#email').fill(process.env.E2E_VENDOR_EMAIL!);
  await page.locator('#password').fill(process.env.E2E_VENDOR_PASSWORD!);
  await page.locator('form:has(#email) button[type=submit]').click();
  await page.waitForURL(/\/dashboard/);
  await page.goto(`/vendor/products/licensing?productId=${product}`);
  await expect(page.getByText(/Managed sales off/)).toBeVisible();
  await page.getByRole('button', { name: /Create plan/ }).click();
  await page.getByLabel('Plan name').fill(title);
  await page.getByLabel('Support length').fill('6');
  await page.getByLabel('Support (NGN)').fill('1800');
  await page.getByLabel('Support count').fill('6');
  await page.getByLabel('Activation slots (NGN)').fill('500');
  await page.getByLabel('Activation slots count').fill('2');
  await page.getByLabel('License terms').fill('Use on one registered website.');
  await page.getByLabel('Refund policy').fill('Marketplace policy applies.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  const plan = page.locator('article').filter({ hasText: title });
  await expect(plan.getByText('Draft', { exact: true })).toBeVisible();
  await plan.getByRole('button', { name: 'Publish' }).click();
  await page.getByLabel('Reason', { exact: true }).fill('Verify publication');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(plan.getByText('Published', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Managed sales off/)).toBeVisible();
  for (const text of [
    'Published',
    'Lifetime',
    '6 months',
    '12 months',
    'Support · 6 months · NGN 1800.00',
    'Activation slots · 2 slots · NGN 500.00',
  ]) {
    await expect(plan.getByText(text, { exact: true })).toBeVisible();
  }
  await plan.getByRole('button', { name: 'Retire' }).click();
  await page.getByLabel('Reason', { exact: true }).fill('Test complete');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(plan.getByText('Retired', { exact: true })).toBeVisible();
  if (process.env.WMPC_TEST_REPORTS === '1') {
    await page.getByRole('button', { name: 'Analytics', exact: true }).click();
    await expect(page.getByText('Current balances', { exact: true })).toBeVisible();
    await expect(page.getByText('No paid changes in this period.')).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, empty] of [
    ['Issued licenses', 'No licenses issued'],
    ['Support tickets', 'No technical tickets'],
    ['Releases', 'No releases yet'],
  ]) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByText(empty, { exact: true })).toBeVisible();
  }
});
