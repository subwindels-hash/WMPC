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
  expect((await ask('Find zxqvnoexist123')).answer).toContain('exact match');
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
  await input.fill('Find Evidence shoes');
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
});
