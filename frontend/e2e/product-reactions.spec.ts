import { expect, test, type Page } from '@playwright/test';
import { authenticate, customer, goto, json, products, reload } from './fixtures';
import type { ProductReaction, ProductReactionSummary } from '../src/types/product.types';

/** Real browser/UI contracts. PostgreSQL/auth/concurrency are independently
 * exercised by backend/tests/productReactionsRlsDb.test.ts (no stubs there). */
async function installReactions(page: Page, signedIn = true) {
  if (signedIn) await authenticate(page);
  const states = products.map((product, index): ProductReactionSummary => ({
    product_id: product.id, like_count: index === 0 ? 24 : 9999999, unlike_count: index === 0 ? 3 : 1234567,
    user_reaction: null, viewer_id: signedIn ? customer.id : null,
  }));
  const writes: Array<{ productId: number; reaction: ProductReaction | null }> = [];
  let failNext = false;
  await page.route('**/_next/image?**', route => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"/>' }));
  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1/, '');
    if (path === '/users/profile') return json(route, { data: customer });
    if (path === '/auth/providers') return json(route, { data: {
      socialLogin: { google: { enabled: false, label: 'Google' }, apple: { enabled: false, label: 'Apple' } },
      botProtection: { forms: { login: null, register: null, password_reset: null } },
    } });
    if (path === '/products/categories') return json(route, { data: [] });
    if (path === '/search' || path === '/products') return json(route, {
      data: products.map((product, index) => ({ ...product, status: 'ACTIVE', sales_count: 0, reactions: states[index] })),
      meta: { pagination: { page: 1, limit: 24, total: products.length, totalPages: 1 } },
    });
    if (path === '/products/reactions') {
      const ids = (url.searchParams.get('ids') ?? '').split(',').map(Number);
      return json(route, { data: states.filter(state => ids.includes(state.product_id)) });
    }
    const match = path.match(/^\/products\/(\d+)\/reaction$/);
    if (match && request.method() === 'PUT') {
      const productId = Number(match[1]);
      const { reaction } = request.postDataJSON() as { reaction: ProductReaction | null };
      writes.push({ productId, reaction });
      if (failNext) { failNext = false; return json(route, { success: false, error: { message: 'Unavailable' } }, 503); }
      const state = states.find(state => state.product_id === productId)!;
      if (state.user_reaction === 'LIKE') state.like_count--;
      if (state.user_reaction === 'UNLIKE') state.unlike_count--;
      if (reaction === 'LIKE') state.like_count++;
      if (reaction === 'UNLIKE') state.unlike_count++;
      state.user_reaction = reaction;
      return json(route, { data: state });
    }
    return json(route, { data: [] });
  });
  return { states, writes, fail: () => { failNext = true; } };
}

for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
  test(`reaction controls remain horizontal and contained at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1100 });
    await installReactions(page);
    await goto(page, '/products');
    for (const product of products) {
      const group = page.getByRole('group', { name: `Product reactions — ${product.name}` });
      await expect(group).toBeVisible();
      const geometry = await group.evaluate(element => {
        const group = element.getBoundingClientRect();
        const buttons = [...element.querySelectorAll('button')].map(button => button.getBoundingClientRect());
        return {
          horizontal: Math.abs(buttons[0].top - buttons[1].top) < 1,
          contained: buttons.every(button => button.left >= group.left && button.right <= group.right + 1),
          contentFits: [...element.querySelectorAll('button')].every(button => button.scrollWidth <= button.clientWidth + 1),
          viewport: group.left >= 0 && group.right <= innerWidth,
        };
      });
      expect(geometry).toEqual({ horizontal: true, contained: true, contentFits: true, viewport: true });
    }
    // Existing header/filter overflow must not be made worse by the controls.
    const widths = await page.evaluate(() => {
      const current = document.documentElement.scrollWidth;
      const groups = [...document.querySelectorAll<HTMLElement>('[role="group"][aria-label^="Product reactions"]')];
      groups.forEach(group => { group.style.display = 'none'; });
      const withoutReactions = document.documentElement.scrollWidth;
      groups.forEach(group => { group.style.removeProperty('display'); });
      return { current, withoutReactions };
    });
    expect(widths.current).toBe(widths.withoutReactions);
    await expect(page.getByRole('button', { name: `Add to cart — ${products[0].name}` })).toBeVisible();
    await expect(page.getByRole('button', { name: `Buy now — ${products[0].name}` })).toBeVisible();
  });
}

test('large totals fit narrow card bodies while exact numbers remain accessible', async ({ page }) => {
  const api = await installReactions(page);
  api.states[0].like_count = 999000; api.states[0].unlike_count = 123456789;
  await goto(page, '/products');
  const group = page.getByRole('group', { name: `Product reactions — ${products[0].name}` });
  await expect(group).toBeVisible();
  const geometry = await group.evaluate(element => {
    (element.parentElement as HTMLElement).style.width = '104px';
    const group = element.getBoundingClientRect();
    return [...element.querySelectorAll('button')].map(button => ({
      contained: button.getBoundingClientRect().right <= group.right + 1,
      fits: button.scrollWidth <= button.clientWidth + 1,
    }));
  });
  expect(geometry).toEqual([{ contained: true, fits: true }, { contained: true, fits: true }]);
  await expect(group.getByRole('button', { name: /^Like this/ })).toHaveText('👍999K');
  await expect(group.getByRole('button', { name: /^Like this/ })).toHaveAttribute('title', /999,000 likes/);
  await expect(page.getByRole('status').filter({ hasText: '999,000 likes, 123,456,789 unlikes.' })).toHaveCount(1);
});

test('like, unlike, switch, remove, keyboard, refresh and independent cards', async ({ page }) => {
  const api = await installReactions(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await goto(page, '/products');
  const like = page.getByRole('button', { name: `Like this product — ${products[0].name}`, exact: true });
  const unlike = page.getByRole('button', { name: `Unlike this product — ${products[0].name}`, exact: true });
  await expect(like).toHaveText('👍24');
  await like.focus(); await page.keyboard.press('Enter');
  await expect(like).toHaveText('👍25'); await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toBeEnabled();
  await unlike.click();
  await expect(like).toHaveText('👍24'); await expect(unlike).toHaveText('👎4');
  await expect(unlike).toHaveAttribute('aria-pressed', 'true');
  await expect(unlike).toBeEnabled();
  await unlike.click();
  await expect(unlike).toHaveText('👎3'); await expect(unlike).toHaveAttribute('aria-pressed', 'false');
  await expect(unlike).toBeEnabled();
  await unlike.focus(); await page.keyboard.press('Space');
  await expect(unlike).toHaveAttribute('aria-pressed', 'true');
  await expect(unlike).toBeEnabled();
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true'); await expect(unlike).toHaveText('👎3');
  await expect(like).toBeEnabled();
  await reload(page);
  await expect(like).toHaveText('👍25'); await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: `Like this product — ${products[1].name}`, exact: true })).toHaveAttribute('aria-pressed', 'false');
  expect(api.writes).toEqual([
    { productId: products[0].id, reaction: 'LIKE' }, { productId: products[0].id, reaction: 'UNLIKE' },
    { productId: products[0].id, reaction: null }, { productId: products[0].id, reaction: 'UNLIKE' },
    { productId: products[0].id, reaction: 'LIKE' },
  ]);
  expect(errors).toEqual([]);
});

test('failed saves roll back and retry reloads the authoritative counts', async ({ page }) => {
  const api = await installReactions(page);
  await goto(page, '/products');
  const like = page.getByRole('button', { name: `Like this product — ${products[0].name}`, exact: true });
  await expect(like).toBeEnabled();
  api.fail(); await like.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Could not confirm your reaction' })).toBeVisible();
  await expect(like).toHaveText('👍24'); await expect(like).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: `Retry reactions for ${products[0].name}` }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Could not confirm your reaction' })).toHaveCount(0);
  expect(api.writes).toHaveLength(1);
});

test('guests see public counts and are asked to log in without creating a reaction', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const guest = await installReactions(page, false);
  await goto(page, '/products');
  const like = page.getByRole('button', { name: `Like this product — ${products[0].name}`, exact: true });
  await expect(like).toHaveText('👍24');
  await expect(like).toBeEnabled();
  await like.click();
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(page.getByLabel('Email address', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  expect(guest.writes).toHaveLength(0);
  expect(errors).toEqual([]);
});
