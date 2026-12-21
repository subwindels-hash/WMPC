import { expect, test } from '@playwright/test';
import { authenticate, customer, goto, json } from './fixtures';

// Public help is hand-authored, so no live database is needed for these
// browser contracts. Internal API authorization has its own backend tests.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/v1/**', (route) => {
    const isProfile = new URL(route.request().url()).pathname.endsWith('/users/profile');
    return json(route, { data: isProfile ? customer : [] });
  });
});

for (const [name, width] of [['mobile', 390], ['tablet', 768], ['desktop', 1440]] as const) {
  test(`help search and controls fit ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await goto(page, '/help');
    const search = page.getByRole('searchbox', { name: 'Search help articles' });
    await expect(search).toBeVisible();
    expect(await search.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth;
    })).toBe(true);
    await search.fill('refund');
    await expect(page.getByRole('link', { name: /Refunds, disputes and payment support/ })).toBeVisible();
    await search.fill('zzzznotanarticle');
    await expect(page.getByRole('heading', { name: /No articles matched/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Contact support', exact: true })).toHaveAttribute('href', '/support');
    await page.getByRole('button', { name: 'Clear search', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Getting started', exact: true })).toBeVisible();
  });
}

test('category navigation, combined filtering and article pages work', async ({ page }) => {
  await goto(page, '/help');
  await page.getByRole('button', { name: 'Selling on WMPC', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Getting started', exact: true })).toHaveCount(0);
  await page.getByRole('searchbox').fill('password');
  await expect(page.getByRole('link', { name: /Password recovery and account security/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'All topics', exact: true }).click();
  await page.getByRole('link', { name: /Password recovery and account security/ }).click();
  await expect(page.getByRole('heading', { name: 'Password recovery and account security', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Reset your password →', exact: true })).toHaveAttribute('href', '/forgot-password');
  await page.getByRole('link', { name: 'Account, safety and support', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Account, safety and support', exact: true })).toBeVisible();
});

test('legacy routes never return engineering content and unknown help slugs 404', async ({ request }) => {
  for (const path of ['/Documentation', '/documentation', '/docs', '/docs/session-tracker', '/documentation/threat-model']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(308);
    expect(response.headers().location).toBe('/help');
    expect(await response.text()).not.toContain('SESSION_TRACKER');
  }
  expect((await request.get('/help/not-a-help-article')).status()).toBe(404);
});

test('help remains available with a verified signed-in identity', async ({ page }) => {
  await authenticate(page);
  await goto(page, '/help');
  await expect(page.getByRole('heading', { name: 'WMPC Help Center', exact: true })).toBeVisible();
  await page.getByRole('searchbox').fill('vendor payout');
  await expect(page.getByRole('link', { name: /Vendor commissions, payouts and settlement/ })).toBeVisible();
});
