import { expect, test } from '@playwright/test';

// Runs after the disposable customer checkout. No production or shared catalog writes.
test.describe.configure({ retries: 0 });
test('staff reviews a paid unit, suspends, reinstates and checks the audit history', async ({ page, baseURL }) => {
  test.skip(process.env.WMPC_ADMIN_LICENSE_E2E !== 'wmpc_license_e2e', 'Requires isolated licensed purchase');
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  const ready = page.waitForResponse('**/api/v1/auth/providers');
  await page.goto('/super-admin/login');
  await ready;
  await page.locator('#email').fill(process.env.E2E_SUPER_EMAIL!);
  await page.locator('#password').fill(process.env.E2E_SUPER_PASSWORD!);
  const login = page.waitForResponse('**/api/v1/auth/login', { timeout: 15000 });
  await page.locator('form:has(#email) button[type=submit]').click();
  expect((await login).status()).toBe(200);
  await page.waitForURL(/\/dashboard/, { timeout: 25000 });
  await page.goto('/dashboard/admin/licensing');
  await page.getByLabel('Tenant ID', { exact: true }).fill('1');
  await page.getByLabel('Case reference or reason').fill('LIC-100 test');
  await page.getByPlaceholder('Buyer, seller, product, order or license ID').fill('Studio Tools');
  await page.getByLabel('Standing').selectOption('DISPUTED');
  const disputed = page.waitForResponse(r=>r.url().includes('/licensing/admin/licenses?') && r.url().includes('status=DISPUTED'));
  await page.getByRole('button', { name: 'Find licenses' }).click();
  expect((await disputed).status()).toBe(200);
  await page.getByLabel('Standing').selectOption('');
  await page.getByRole('button', { name: 'Find licenses' }).click();
  await page.getByRole('button', { name: 'View analytics' }).click();
  await expect(page.getByText('Current balances', { exact: true })).toBeVisible();
  await expect(page.getByText('Units with dispute holds', { exact: true })).toBeVisible();
  await expect(page.getByText('New licenses', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Hide analytics' }).click();
  await page
    .getByRole('button', { name: /Studio Tools.*WMPC-/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: 'Studio Tools' });
  const click = async (name: string) => dialog.getByRole('button', { name, exact: true }).click();
  await click('Payments');
  await expect(dialog.getByText('Verified', { exact: true }).first()).toBeVisible();
  await click('Overview');
  for (const action of ['Suspend', 'Reinstate']) {
    await click(action);
    await dialog.getByLabel('Intervention reason').fill(`LIC-100 test ${action}`);
    await click('Confirm ' + action.toLowerCase());
    await expect(
      dialog.getByRole('button', { name: action === 'Suspend' ? 'Reinstate' : 'Suspend', exact: true }),
    ).toBeVisible();
  }
  await click('Audit history');
  await expect(dialog.getByText('LIC-100 test Reinstate', { exact: true }).first()).toBeVisible();
  await expect(dialog.getByText('LIC-100 test Suspend', { exact: true }).first()).toBeVisible();
  await click('Close');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('heading', { name: 'License management' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
