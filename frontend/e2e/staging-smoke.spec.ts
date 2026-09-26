import { expect, test } from '@playwright/test';

const email = process.env.E2E_CUSTOMER_EMAIL;
const password = process.env.E2E_CUSTOMER_PASSWORD;

if (!email || !password) {
  throw new Error('E2E_CUSTOMER_EMAIL and E2E_CUSTOMER_PASSWORD are required for staging smoke tests');
}

test('deployed customer can authenticate and load their order history', async ({ page }) => {
  const apiFailures: string[] = [];
  page.on('response', (response) => {
    if (response.url().includes('/api/v1/') && response.status() >= 500) {
      apiFailures.push(`${response.status()} ${response.request().method()} ${response.url()}`);
    }
  });

  await page.goto('/customer/login');
  await expect(page.getByRole('heading', { name: 'Customer Sign In' })).toBeVisible();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in as Customer' }).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);

  await page.goto('/orders');
  await expect(page.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Order #' })).toBeVisible();
  expect(apiFailures, `staging API 5xx responses:\n${apiFailures.join('\n')}`).toEqual([]);
});
