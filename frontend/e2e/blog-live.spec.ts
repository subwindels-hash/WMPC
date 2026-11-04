import { expect, test } from '@playwright/test';

// Run against a deliberately provisioned API/database, not mocked fixtures:
// BLOG_LIVE_E2E=1 E2E_MODE=staging E2E_BASE_URL=<origin> npx playwright test e2e/blog-live.spec.ts
test.skip(process.env.BLOG_LIVE_E2E !== '1', 'Requires a running API and at least one published article');

for (const [name, width] of [['desktop', 1440], ['mobile', 390]] as const) {
  test(`real blog listing and every published article: ${name}`, async ({ page, request }) => {
    test.setTimeout(600_000);
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400 && response.url().includes('/api/v1/blog/')) errors.push(`${response.status()} ${response.url()}`);
    });
    const posts: Array<{ slug: string; title: string; cover_image_url: string | null; tags: string[] }> = [];
    let totalPages = 1;
    for (let number = 1; number <= totalPages; number++) {
      const response = await request.get(`/api/v1/blog/posts?limit=100&page=${number}`);
      expect(response.ok()).toBeTruthy();
      const result = await response.json();
      posts.push(...result.data);
      totalPages = result.meta.pagination.totalPages;
    }
    expect(posts.length).toBeGreaterThan(0);

    await page.goto('/blog');
    await expect(page.getByRole('heading', { name: 'Latest from the marketplace' })).toBeVisible();
    await expect(page.getByTestId('article-card')).toHaveCount(Math.min(posts.length, 9));
    await page.reload();
    await expect(page.getByTestId('article-card')).toHaveCount(Math.min(posts.length, 9));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    await page.getByRole('button', { name: 'Open menu', exact: true }).click();
    const menu = page.getByRole('navigation', { name: 'All marketplace pages' });
    await expect(menu).toBeVisible();
    await menu.getByText('Site menu', { exact: true }).click();
    await expect(menu).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/blog');
    await menu.getByRole('button', { name: 'Close menu panel' }).click();
    const firstCardLink = page.getByTestId('article-card').first().locator('a').first();
    const firstHref = await firstCardLink.getAttribute('href');
    await firstCardLink.click();
    await expect(page).toHaveURL(new RegExp(`${firstHref}$`));
    await page.getByRole('link', { name: /Back to the Blog/i }).click();
    await expect(page).toHaveURL(/\/blog$/);

    for (const post of posts) {
      await page.goto(`/blog/${encodeURIComponent(post.slug)}`);
      await expect(page.getByRole('heading', { name: post.title, level: 1 })).toBeVisible();
      if (post.tags.includes('sample-content')) expect(post.cover_image_url, post.slug).toBeTruthy();
      if (post.cover_image_url) {
        const hero = page.locator('article > div > header figure img:visible');
        await expect(hero).toBeVisible();
        await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
      }
      await page.reload();
      await expect(page.getByRole('heading', { name: post.title, level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), post.slug).toBeTruthy();
      await page.getByRole('button', { name: 'Open menu', exact: true }).click();
      await expect(page.getByRole('navigation', { name: 'All marketplace pages' })).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(`/blog/${post.slug}`);
    }
    expect(errors).toEqual([]);
  });
}
