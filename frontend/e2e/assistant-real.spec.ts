import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

test('real marketplace assistant conversation, retrieval and responsive results', async ({ page }) => {
  await page.goto('/search?ai=1');
  const panel = page.getByRole('region', { name: 'Platform assistant' });
  const input = panel.getByRole('textbox', { name: 'Ask the WMPC assistant' });
  async function ask(message: string) {
    await input.fill(message);
    const pending = page.waitForResponse(response => response.url().includes('/ai/assistant/public/turn') && response.request().method() === 'POST');
    await input.press('Enter');
    const response = await pending;
    expect(response.status()).toBe(200);
    const payload = (await response.json()).data;
    await expect(panel).toContainText(payload.answer);
    return payload;
  }
  expect((await ask('Hey, how are you doing?')).intent).toBe('casual');
  expect((await ask('Can you help me find something?')).answer).toContain('What products');
  const shoes = await ask('Find Evidence shoes');
  expect(shoes.groups.products.length).toBeGreaterThan(0);
  await expect(panel).toContainText('Synthetic Evidence Store');
  await expect(panel.locator('img').first()).toBeVisible();
  const filtered = await ask('Under ₦50,000');
  expect(filtered.groups.products.length).toBeGreaterThan(0);
  expect(filtered.groups.products.every((row: { price: number }) => Number(row.price) <= 50000)).toBe(true);
  const cheaper = await ask('Show me something cheaper.');
  expect(cheaper.groups.products.every((row: { price: number }) => Number(row.price) <= 50000)).toBe(true);
  expect((await ask('Find a vendor near me')).answer).toContain('city');
  const services = await ask('I need somebody to design my website.');
  expect(services.groups.products).toEqual([]);
  expect(services.groups.services.length).toBeGreaterThan(0);
  await expect(panel.locator('a[href^="/services/listings/"]').first()).toBeVisible();
  expect((await ask('Can you tell me what this post is about?')).answer).toContain('share');
  expect((await ask('Summarize /pages/assistant-browser-evidence')).answer).toContain('synthetic browser test');
  await expect(panel.locator('a[href="/pages/assistant-browser-evidence"]')).toBeVisible();
  expect((await ask('Summarize /blog/assistant-browser-evidence')).answer).toContain('synthetic article');
  expect((await ask('How do I track my order?')).answer).toContain('Sign in');
  expect((await ask('Find zxqvnoexist123')).answer).toContain('published listing');
  await page.screenshot({ path: `test-results/assistant-real/${test.info().project.name}.png`, fullPage: false });
  const bounds = await panel.boundingBox();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
});

test('floating assistant uses the same grounded endpoint', async ({ page }) => {
  await page.goto('/search');
  await page.getByRole('button', { name: /^(Open WMPC AI Agent|WMPC AI Assistant)$/ }).click();
  const dialog = page.getByRole('dialog', { name: 'WMPC AI Agent chat' });
  const input = dialog.getByRole('textbox', { name: 'Message WMPC AI Agent' });
  await input.fill('Help me find products');
  await input.press('Enter');
  await expect(dialog).toContainText('What products are you looking for');
  await input.fill('Evidence shoes');
  await input.press('Enter');
  await expect(dialog).toContainText('Synthetic Evidence Store');
  await expect(dialog.locator('a[href^="/products/"]').first()).toBeVisible();
});

test('real database outage is shown as unavailable, not an empty catalogue', async ({ page }) => {
  test.skip(process.env.WMPC_TEST_DB_OUTAGE !== '1', 'Run only with the isolated test database deliberately stopped');
  await page.goto('/search?ai=1');
  const panel = page.getByRole('region', { name: 'Platform assistant' });
  const input = panel.getByRole('textbox', { name: 'Ask the WMPC assistant' });
  for (const message of ['Find Evidence shoes', 'I want WMPC gift card.']) {
  await input.fill(message);
  const pending = page.waitForResponse(response => response.url().includes('/ai/assistant/public/turn') && response.request().method() === 'POST');
  await input.press('Enter');
  const response = await pending;
  const data = (await response.json()).data;
  if (response.ok()) {
    expect(data.grounding.source).toBe('retrieval_error');
    expect(data.groups.products).toEqual([]);
  } else expect(response.status()).toBeGreaterThanOrEqual(500);
  await expect(panel).toContainText('unavailable');
  await expect(panel).not.toContainText('exact match');
  }
});

// Synthetic credentials are generated only by the guarded local seeder and
// stored in ignored .cache, never committed or printed in test evidence.
function localAccountFixture() {
  const origin = new URL(process.env.E2E_BASE_URL || 'http://127.0.0.1:3000');
  if (!['127.0.0.1', 'localhost'].includes(origin.hostname)) throw new Error('Synthetic account journeys require the isolated local app');
  return JSON.parse(fs.readFileSync(path.resolve(process.cwd(), '../backend/.cache/assistant-browser-fixtures.json'), 'utf8')) as { customerEmail: string; vendorEmail: string; password: string; products: number[]; vendor: number };
}

test('real customer login, owned wallet and cart-to-checkout navigation', async ({ page }) => {
  const fixture = localAccountFixture();
  await page.goto('/login');
  await page.getByLabel('Email address').fill(fixture.customerEmail);
  await page.getByLabel('Password', { exact: true }).fill(fixture.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard(?:[/?]|$)/);
  await expect(page.locator('aside a[href="/gift-cards"]').first()).toHaveAttribute('href', '/gift-cards');
  const walletResponse = page.waitForResponse(response => /\/api\/v1\/wallet\/?$/.test(response.url()) && response.request().method() === 'GET');
  await page.goto('/wallet');
  expect((await walletResponse).status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Wallet', exact: true }).first()).toBeVisible();
  await expect(page.getByText('Available Balance', { exact: true })).toBeVisible();
  await expect(page.getByText('No transactions yet', { exact: true })).toBeVisible();
  await page.goto(`/products/${fixture.products[0]}`);
  await page.getByRole('button', { name: /^Add to cart/ }).first().click();
  await page.getByRole('button', { name: 'Close cart', exact: true }).click();
  await page.goto('/cart');
  await expect(page.getByRole('heading', { name: 'Your cart', exact: true })).toBeVisible();
  await expect(page.getByText('Evidence shoes 1', { exact: true }).first()).toBeVisible();
  await page.goto('/checkout');
  await expect(page.getByRole('heading', { name: 'Secure checkout', exact: true })).toBeVisible();
  await expect(page.getByLabel('Address', { exact: true })).toBeVisible();
  // No live payment is submitted by browser smoke tests. Payment/wallet ledger
  // mutation is separately verified by the real DB + signed sandbox suites.
});

test('real vendor login and owned catalogue workflows', async ({ page }) => {
  const fixture = localAccountFixture();
  await page.goto('/vendor/login');
  await page.getByLabel('Email address').fill(fixture.vendorEmail);
  await page.getByLabel('Password', { exact: true }).fill(fixture.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/vendor(?:\?.*)?$/);
  const catalogue = page.waitForResponse(response => response.url().includes('/api/v1/products?') && response.url().includes(`vendorId=${fixture.vendor}`));
  await page.goto('/vendor/products');
  expect((await catalogue).status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Product catalog', exact: true })).toBeVisible();
  await expect(page.getByText('Evidence shoes 1', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: '+ New product', exact: true })).toBeVisible();
});

test('real WMPC gift-card assistant links preserve currency and denomination', async ({ page }) => {
  await page.goto('/search?ai=1');
  const panel = page.getByRole('region', { name: 'Platform assistant' });
  const input = panel.getByRole('textbox', { name: 'Ask the WMPC assistant' });
  await input.fill('I want a USD 5 gift card.');
  const pending = page.waitForResponse(response => response.url().includes('/assistant/public/turn') && response.request().method() === 'POST');
  await input.press('Enter');
  const response = await pending;
  expect(response.status()).toBe(200);
  const data = (await response.json()).data;
  expect(data.groups.products).toHaveLength(1);
  const offer = data.groups.products[0];
  expect(offer).toMatchObject({ currency: 'USD', denomination: 5 });
  await expect(panel).toContainText('face values');
  const link = panel.locator(`a[href="${offer.url}"]`);
  await expect(link).toBeVisible();
  await expect(link.locator('img')).toBeVisible();
  expect((await page.request.get(offer.image)).status()).toBe(200);
  await link.click();
  await expect(page).toHaveURL(/\/gift-cards\?currency=USD&denominationId=/);
  await expect(page.getByLabel('Gift card currency', { exact: true })).toHaveValue('USD');
  await expect(page.getByRole('link', { name: 'Sign in to buy', exact: true })).toBeVisible();
  // Reading catalogue/designs is public. Purchase confirmation remains signed in.
  await page.screenshot({ path: `test-results/assistant-real/gift-${test.info().project.name}.png` });
});

test('real website gift-card search and floating chat use specialized links', async ({ page }) => {
  await page.goto('/search?q=WMPC%20gift%20voucher&productType=GIFT_CARD&currency=USD&denomination=5');
  const section = page.getByRole('region', { name: 'Specialized catalogue results' });
  await expect(section).toBeVisible();
  await expect(section).toContainText('face value');
  await expect(section.locator('a')).toHaveCount(1);
  await page.getByText('Filters: category, location, price, rating and availability', { exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Currency', exact: true })).toHaveValue('USD');
  await expect(section.locator('a[href^="/gift-cards?"]').first()).toBeVisible();
  await page.getByRole('button', { name: /^(Open WMPC AI Agent|WMPC AI Assistant)$/ }).click();
  const dialog = page.getByRole('dialog', { name: 'WMPC AI Agent chat' });
  const input = dialog.getByRole('textbox', { name: 'Message WMPC AI Agent' });
  await input.fill('I want a USD 5 gift card.');
  await input.press('Enter');
  await expect(dialog.locator('a[href^="/gift-cards?currency=USD&denominationId="]').first()).toBeVisible();
  await expect(dialog).toContainText('face value');
  await expect(dialog.locator('a[href^="/products/"]')).toHaveCount(0);
});
