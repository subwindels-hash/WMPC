import { expect, test, type Page } from '@playwright/test';

// Browser-only fixtures. The application itself must render the public catalog,
// never these rows; an empty/error response is covered by the unit tests.
const departments = Array.from({ length: 14 }, (_, index) => ({
  id: index + 1,
  name: `Department ${index + 1}`,
  slug: `department-${index + 1}`,
  parent_id: null,
  icon: '📦',
  children: index === 0 ? [{ id: 101, name: 'Fixture subcategory', slug: 'fixture-subcategory', parent_id: 1, icon: '🏷️' }] : [],
}));

async function openHome(page: Page) {
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
    const data = path === '/products/categories'
      ? [...departments, ...departments.flatMap(category => category.children)]
      : path === '/storefront/homepage'
        ? { id: 1, name: 'Marketplace', template: 'MARKETPLACE', config: {} }
        : [];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
  });
  await page.goto('/');
  const sidebar = page.getByTestId('homepage-category-sidebar');
  await expect(sidebar.getByRole('link', { name: 'Department 14', exact: true })).toBeAttached();
  await expect(page.getByRole('button', { name: 'Next promotion' })).toBeVisible();
  return sidebar;
}

test('categories sit beside the slider in one row at every width', async ({ page }) => {
  const sidebar = await openHome(page);
  const slider = page.getByRole('region', { name: 'Marketplace promotions' });

  for (const width of [1440, 1280, 1024, 768, 640, 430, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    // Exactly one category column, always rendered next to the slider.
    await expect(page.getByTestId('homepage-category-sidebar')).toHaveCount(1);
    await expect(page.getByTestId('homepage-mobile-categories')).toHaveCount(0);
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'Department 1', exact: true })).toBeVisible();
    await expect(sidebar.getByRole('link', { name: 'View All Categories' })).toBeVisible();

    const [side, hero] = await Promise.all([sidebar.boundingBox(), slider.boundingBox()]);
    expect(side).not.toBeNull();
    expect(hero).not.toBeNull();
    // Same row: side by side, top-aligned, equal height.
    expect(side!.x).toBeLessThan(hero!.x);
    expect(side!.x + side!.width).toBeLessThanOrEqual(hero!.x + 1);
    expect(side!.y).toBeCloseTo(hero!.y, 0);
    expect(side!.height).toBeCloseTo(hero!.height, 0);
    expect(hero!.width).toBeGreaterThan(side!.width);

    // One fluid track: ~23% of the row, floored at 112px and capped at 320px.
    const rowWidth = (await page.getByTestId('homepage-hero-row').boundingBox())!.width;
    const expectedColumn = Math.min(320, Math.max(112, rowWidth * 0.23));
    expect(side!.width).toBeCloseTo(expectedColumn, 0);
    expect(side!.width).toBeGreaterThanOrEqual(112);
    expect(side!.width).toBeLessThanOrEqual(320);
    expect(hero!.height).toBeLessThanOrEqual(width >= 1280 ? 380 : width >= 768 ? 340 : width >= 640 ? 280 : 260);

    // Nothing overflows the viewport, including the narrowed slider copy.
    const overflow = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      const slider = document.querySelector('[aria-label="Marketplace promotions"]')!;
      return [...slider.querySelectorAll('h1, p, a')].some(el => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > limit + 1 || r.left < -1);
      });
    });
    expect(overflow).toBe(false);
  }
});

test('chevron expansion beside the slider works on the narrowest phone width', async ({ page }) => {
  const sidebar = await openHome(page);
  await page.setViewportSize({ width: 320, height: 900 });
  const slider = page.getByRole('region', { name: 'Marketplace promotions' });
  const before = await slider.boundingBox();
  await sidebar.getByRole('button', { name: 'Show subcategories for Department 1' }).click();
  await expect(sidebar.getByRole('button', { name: 'Hide subcategories for Department 1' })).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar.getByRole('link', { name: 'Fixture subcategory' })).toBeVisible();
  const after = await slider.boundingBox();
  expect(after!.height).toBeCloseTo(before!.height, 0);
  expect(after!.x).toBeCloseTo(before!.x, 0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('catalog links, chevron subcategories and View All Categories navigate independently', async ({ page }) => {
  const sidebar = await openHome(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const slider = page.getByRole('region', { name: 'Marketplace promotions' });
  const before = await slider.boundingBox();
  await sidebar.getByRole('button', { name: 'Show subcategories for Department 1' }).click();
  const toggle = sidebar.getByRole('button', { name: 'Hide subcategories for Department 1' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const after = await slider.boundingBox();
  expect(after!.height).toBeCloseTo(before!.height, 0);
  await sidebar.getByRole('link', { name: 'Fixture subcategory' }).click();
  await expect(page).toHaveURL(/\/products\?categoryId=101$/);

  await page.goBack();
  await expect(sidebar.getByRole('link', { name: 'Department 1', exact: true })).toBeVisible();
  await sidebar.getByRole('link', { name: 'Department 1', exact: true }).click();
  await expect(page).toHaveURL(/\/products\?categoryId=1$/);

  await page.goBack();
  await sidebar.getByRole('link', { name: 'View All Categories' }).click();
  await expect(page).toHaveURL(/\/categories$/);
});

test('existing hero arrows, indicators, autoplay and both sponsored banners remain available', async ({ page }) => {
  await openHome(page);
  const slider = page.getByRole('region', { name: 'Marketplace promotions' });
  await slider.getByRole('button', { name: 'Next promotion' }).click();
  await expect(slider.getByRole('button', { name: 'Show promotion 2' })).toHaveAttribute('aria-current', 'true');
  await slider.getByRole('button', { name: 'Previous promotion' }).click();
  await expect(slider.getByRole('button', { name: 'Show promotion 1' })).toHaveAttribute('aria-current', 'true');
  await slider.getByRole('button', { name: 'Show promotion 3' }).click();
  await expect(slider.getByRole('heading', { level: 1 })).toContainText('Shop Better.');
  await slider.getByRole('button', { name: 'Show promotion 1' }).click();
  await expect(slider.getByRole('heading', { level: 1 })).toContainText('Fresh Finds.', { timeout: 10_000 });
  const banners = page.getByRole('complementary', { name: 'Advertisements' });
  await expect(banners.getByRole('link')).toHaveCount(2);
});
