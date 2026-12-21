import { expect, test } from '@playwright/test';
import { goto, reload } from './fixtures';

const fixturePost = {
  id: 9001, title: 'Browser navigation fixture', slug: 'browser-navigation-fixture',
  excerpt: 'A fixture for checking article hit areas.', tags: [], cover_image_url: null,
  publication_date: '2026-10-21T12:00:00.000Z', reading_minutes: 1,
  author: { first_name: 'Test', last_name: 'Editor' }, category: null, is_featured: true,
};

async function showArticle(page: import('@playwright/test').Page) {
  await page.route('**/api/v1/blog/posts?*', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ data: [fixturePost], meta: { pagination: { page: 1, limit: 9, total: 1, totalPages: 1 } } }),
  }));
  await goto(page, '/blog');
  await page.getByLabel('Search articles').fill('browser navigation fixture');
  await expect(page.getByTestId('article-card').getByRole('link', { name: fixturePost.title })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
}

for (const [label, width] of [['desktop', 1440], ['mobile', 390]] as const) {
  test(`blog cards do not intercept ${label} navigation`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await showArticle(page);
    const card = page.getByTestId('article-card');
    await page.evaluate(() => {
      document.addEventListener('click', event => {
        const link = (event.target as Element).closest('[data-testid="article-card"] a');
        if (link) {
          (window as unknown as { clickedArticle: string }).clickedArticle = link.getAttribute('href') || '';
          event.preventDefault();
        }
      }, true);
    });
    // The cover remains part of the card's link target, but not the header.
    await card.click({ position: { x: 20, y: 20 } });
    expect(await page.evaluate(() => (window as unknown as { clickedArticle: string }).clickedArticle)).toBe('/blog/browser-navigation-fixture');
    await page.evaluate(() => window.scrollTo(0, 0));
    const trigger = page.getByRole('button', { name: 'Open menu', exact: true });
    const box = await trigger.boundingBox();
    expect(box).not.toBeNull();
    // Empty bar space to the left of the hamburger is not an article or link.
    const empty = { x: 2, y: box!.y + box!.height / 2 };
    expect(await page.evaluate(({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('a,button')), empty)).toBe(false);
    await page.mouse.click(empty.x, empty.y);
    expect(new URL(page.url()).pathname).toBe('/blog');
    // A real pointer click, with Playwright hit-testing enabled, caught the
    // stretched article link covering this button before the fix.
    await trigger.click();
    const panel = page.getByRole('navigation', { name: 'All marketplace pages' });
    await expect(panel).toBeVisible();
    await panel.getByText('Site menu', { exact: true }).click();
    await expect(panel).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/blog');
    await panel.getByRole('button', { name: 'Close menu panel' }).click();
    await expect(panel).toHaveCount(0);
    await trigger.click();
    await panel.locator('a[href="/help"]').first().click();
    await expect(page).toHaveURL(/\/help$/);
    await page.getByRole('button', { name: 'Open menu', exact: true }).click();
    await page.getByRole('navigation', { name: 'All marketplace pages' }).locator('a[href="/blog"]').first().click();
    await expect(page).toHaveURL(/\/blog$/);
  });
}

test('opening and refreshing a shared blog search preserves its filters', async ({ page }) => {
  await goto(page, '/blog?q=wallet&category=buying-guides&page=2');
  await expect(page.getByLabel('Search articles')).toHaveValue('wallet');
  await expect(page).toHaveURL(/q=wallet.*category=buying-guides.*page=2/);
  await reload(page);
  await expect(page.getByLabel('Search articles')).toHaveValue('wallet');
  await expect(page).toHaveURL(/q=wallet.*category=buying-guides.*page=2/);
  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'All marketplace pages' })).toBeVisible();
});

test('desktop primary links and every product preview toggle receive their own clicks', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await showArticle(page);
  const nav = page.getByRole('navigation', { name: 'Global menu' });
  // Capture and cancel only navigation, so each actual pointer target and href
  // can be checked without loading a different app page for every menu item.
  await nav.evaluate(element => {
    element.addEventListener('click', event => {
      const link = (event.target as Element).closest('a');
      if (link) {
        (window as unknown as { lastHeaderHref: string }).lastHeaderHref = link.getAttribute('href') || '';
        event.preventDefault();
      }
    }, true);
  });
  const links = nav.locator('a');
  const count = await links.count();
  expect(count).toBeGreaterThan(10);
  for (let i = 0; i < count; i++) {
    const link = links.nth(i);
    const href = await link.getAttribute('href');
    await link.scrollIntoViewIfNeeded();
    await link.hover();
    await link.click();
    expect(await page.evaluate(() => (window as unknown as { lastHeaderHref: string }).lastHeaderHref)).toBe(href);
    expect(new URL(page.url()).pathname).toBe('/blog');
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  const panel = page.getByRole('navigation', { name: 'All marketplace pages' });
  const toggles = panel.getByRole('button', { name: /^Show products for / });
  const toggleCount = await toggles.count();
  expect(toggleCount).toBeGreaterThan(0);
  for (let i = 0; i < toggleCount; i++) {
    const toggle = toggles.nth(i);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/blog');
  }
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('enterprise mega menu preserves its selected department across hover and click', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await goto(page, '/?preview=ENTERPRISE');
  const nav = page.getByRole('navigation', { name: 'Primary marketplace navigation' });
  for (const name of ['Shop', 'Categories']) {
    const trigger = nav.getByRole('button', { name, exact: true });
    await trigger.click();
    const sections = nav.getByRole('navigation', { name: 'Shop sections' });
    await expect(sections).toBeVisible();
    const panelWidth = await sections.locator('..').evaluate(el => el.getBoundingClientRect().width);
    expect(panelWidth).toBeGreaterThan(900);
    await sections.getByRole('button', { name: 'Fashion' }).click();
    const link = nav.getByRole('link', { name: 'Men', exact: true });
    await expect(link).toBeVisible();
    await link.hover();
    await expect(link).toHaveAttribute('href', '/search?q=men fashion');
    await trigger.click();
    await expect(sections).toHaveCount(0);
  }
  const more = nav.getByRole('button', { name: 'More', exact: true });
  await more.click();
  await expect(nav.getByRole('link', { name: 'Track Order' })).toHaveAttribute('href', '/track-order');
  await page.keyboard.press('Escape');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  expect(new URL(page.url()).pathname).toBe('/');
});
