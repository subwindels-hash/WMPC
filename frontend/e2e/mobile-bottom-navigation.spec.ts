import { devices, expect, test, type Page } from '@playwright/test';
import { authenticate, goto, installCustomerApi, products } from './fixtures';

// These tests are about the phone bar, so the browser has to look like a phone:
// the bar is hidden by `[@media(hover:hover)_and_(pointer:fine)]:hidden` and a
// viewport width alone does not change the pointer capabilities. Without this the
// navigation was correctly hidden and every assertion below failed. Each test
// still sets its own viewport width; only the input capabilities are inherited.
test.use({ ...devices['Pixel 7'] });

const ITEM_KEYS = ['home', 'categories', 'search', 'assistant', 'cart', 'account', 'menu'];

async function expectMobileNavigation(page: Page) {
  const nav = page.getByTestId('mobile-bottom-navigation');
  await expect(nav).toBeVisible({ timeout: 30_000 });
  await expect(nav.locator('[data-mobile-nav-item]')).toHaveCount(7);
  await expect(nav.locator('svg')).toHaveCount(7);
  expect(await nav.locator('[data-mobile-nav-item]').evaluateAll((items) =>
    items.map((item) => item.getAttribute('data-mobile-nav-item')),
  )).toEqual(ITEM_KEYS);
  return nav;
}

test.beforeEach(async ({ page }) => {
  await page.route('**/_next/image?**', route => route.fulfill({
    status: 200,
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#ede9fe"/></svg>',
  }));
});

test('seven-icon navigation works with real route, assistant, menu, cart and account state', async ({ page }, testInfo) => {
  // Generous ceiling: cold dev-server route compiles stack up beyond 120 s in CI.
  test.setTimeout(480_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await authenticate(page);
  await installCustomerApi(page);
  await goto(page, '/');
  const nav = await expectMobileNavigation(page);
  await expect(page.getByRole('button', { name: 'Open WMPC AI Agent' })).toBeHidden();

  await expect(nav.locator('[data-mobile-nav-item="home"]')).toHaveAttribute('aria-current', 'page');
  expect(await nav.evaluate((element) => getComputedStyle(element).position)).toBe('fixed');
  expect(await nav.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');
  expect(await nav.locator('[data-mobile-nav-item="home"]').evaluate((element) => getComputedStyle(element).color)).toBe('rgb(230, 120, 23)');
  const initialBox = await nav.boundingBox();
  expect(initialBox).not.toBeNull();
  expect(initialBox!.y + initialBox!.height).toBeCloseTo(844, 0);
  // Re-locate each icon inside the poll: a transient React remount can detach
  // a cached handle mid-measurement, and a stale handle never recovers.
  const icons = nav.locator('svg');
  const iconCount = await icons.count();
  for (let i = 0; i < iconCount; i++) {
    await expect
      .poll(async () => {
        const box = await nav.locator('svg').nth(i).boundingBox();
        return box ? `${box.width}x${box.height}` : null;
      }, { timeout: 10_000 })
      .toBe('28x28');
  }
  await page.screenshot({ path: testInfo.outputPath('homepage-mobile.png'), animations: 'disabled' });

  await page.evaluate(() => window.scrollTo(0, 600));
  const scrolledBox = await nav.boundingBox();
  expect(scrolledBox!.y).toBeCloseTo(initialBox!.y, 0);
  await page.evaluate(() => window.scrollTo(0, 0));

  await nav.locator('[data-mobile-nav-item="categories"]').click();
  await expect(page).toHaveURL(/\/categories$/);
  await expect(nav.locator('[data-mobile-nav-item="categories"]')).toHaveAttribute('aria-current', 'page');
  await nav.locator('[data-mobile-nav-item="search"]').click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(nav.locator('[data-mobile-nav-item="search"]')).toHaveAttribute('aria-current', 'page');

  await nav.locator('[data-mobile-nav-item="assistant"]').click();
  await expect(page.getByRole('dialog', { name: 'WMPC AI Agent chat' })).toBeVisible();
  await expect(nav.locator('[data-mobile-nav-item="assistant"]')).toHaveAttribute('aria-expanded', 'true');
  const assistantBox = await page.getByRole('dialog', { name: 'WMPC AI Agent chat' }).boundingBox();
  const navBox = await nav.boundingBox();
  expect(assistantBox!.y + assistantBox!.height).toBeLessThan(navBox!.y);
  await page.getByRole('button', { name: 'Close AI Agent', exact: true }).click();

  await nav.locator('[data-mobile-nav-item="menu"]').click();
  await expect(page.getByRole('dialog', { name: 'Marketplace menu' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Marketplace menu' }).getByRole('link', { name: 'All services', exact: true })).toHaveAttribute('href', '/services');
  await expect(page.getByRole('dialog', { name: 'Marketplace menu' }).getByRole('link', { name: 'All pages', exact: true })).toHaveAttribute('href', '/all-pages');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Marketplace menu' })).toHaveCount(0);

  await goto(page, `/products/${products[0].id}`);
  await expect(page.getByRole('heading', { name: products[0].name, exact: true })).toBeVisible();
  await expectMobileNavigation(page);
  await page.screenshot({ path: testInfo.outputPath('product-mobile.png'), animations: 'disabled' });
  await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Your cart' })).toBeVisible();
  await page.getByRole('button', { name: 'Close cart', exact: true }).click();
  await expect(nav.locator('[data-mobile-nav-item="cart"]')).toHaveAttribute('aria-label', 'Shopping Cart, 1 item');

  await nav.locator('[data-mobile-nav-item="cart"]').click();
  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByRole('heading', { name: 'Your cart', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Proceed to checkout' })).toBeVisible();
  await expect(nav.locator('[data-mobile-nav-item="cart"]')).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: testInfo.outputPath('cart-mobile.png'), animations: 'disabled' });

  await nav.locator('[data-mobile-nav-item="account"]').click();
  await expect(page).toHaveURL(/\/profile$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();
  await expect(nav.locator('[data-mobile-nav-item="account"]')).toHaveAttribute('aria-current', 'page');
  await expect(nav.locator('[data-mobile-nav-item="account"]')).toHaveAttribute('href', '/profile');
  await page.screenshot({ path: testInfo.outputPath('account-mobile.png'), animations: 'disabled' });
});

test('direct loads preserve one global bar across the customer route family', async ({ page }) => {
  // 23 routes × (load + hydration + assertions) can exceed 240 s when the dev
  // server compiles routes cold (CI), so keep a generous ceiling.
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await authenticate(page);
  await installCustomerApi(page);

  const routes = [
    '/',
    '/products',
    '/products?productType=DIGITAL',
    '/products?productType=BUNDLE',
    `/products/${products[0].id}`,
    '/categories',
    '/search?q=basket',
    '/stores/701',
    '/services',
    '/services/101',
    '/learning',
    '/courses/101',
    '/events',
    '/events/101',
    '/subscriptions',
    '/bookings',
    '/cart',
    '/checkout',
    '/orders',
    '/wallet',
    '/notification-center',
    '/profile',
    '/account/link-telegram',
  ];

  for (const route of routes) {
    await goto(page, route);
    await expectMobileNavigation(page);
    await expect(page.getByTestId('mobile-bottom-navigation')).toHaveCount(1);
  }
});

test('narrow phones and tablets fit the bar, desktop hides it, and every application shell includes it', async ({ page }) => {
  // Generous ceiling: cold dev-server route compiles stack up beyond 120 s in CI.
  test.setTimeout(480_000);
  await authenticate(page);
  await installCustomerApi(page);

  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 900 });
    await goto(page, '/categories');
    const nav = await expectMobileNavigation(page);
    const box = await nav.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    for (const item of await nav.locator('[data-mobile-nav-item]').all()) {
      const itemBox = await item.boundingBox();
      expect(itemBox!.x).toBeGreaterThanOrEqual(0);
      expect(itemBox!.x + itemBox!.width).toBeLessThanOrEqual(width);
    }
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await goto(page, '/');
  await expect(page.getByTestId('mobile-bottom-navigation')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Open WMPC AI Agent' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['/admin/login', '/vendor/login', '/dashboard', '/telegram-mini-app']) {
    await goto(page, route);
    await expectMobileNavigation(page);
    await expect(page.getByTestId('mobile-bottom-navigation')).toHaveCount(1);
  }
});
