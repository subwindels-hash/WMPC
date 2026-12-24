/*
 * Live end-to-end check of the Homepage Builder against a running site and API.
 * It publishes and then unpublishes the homepage, so use a local or staging
 * copy. It stops at once if a layout is already published.
 *
 *   E2E_BASE_URL=http://127.0.0.1:3000 E2E_SUPER_ADMIN_EMAIL=... \
 *   E2E_SUPER_ADMIN_PASSWORD=... node scripts/homepage-builder-live-check.cjs
 *
 * Uploads need the API's malware scanner. CHROMIUM_PATH is optional.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const EMAIL = process.env.E2E_SUPER_ADMIN_EMAIL;
const PASSWORD = process.env.E2E_SUPER_ADMIN_PASSWORD;
if (!EMAIL || !PASSWORD) { console.error('Set E2E_SUPER_ADMIN_EMAIL and E2E_SUPER_ADMIN_PASSWORD'); process.exit(2); }
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'homepage-builder-'));
const BANNER = path.join(OUT, 'banner.png');
// A 1x1 PNG is enough to exercise scanning, type checks and storage.
fs.writeFileSync(BANNER, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
const tag = 'E2E ' + Date.now().toString(36);
const step = (m) => console.log('✓', m);
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--disable-gpu'] });
  const admin = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = globalThis.pg = await admin.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.url().includes('homepage-builder') && r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  page.on('dialog', (d) => d.accept());
  page.setDefaultTimeout(120000);
  const publicHas = async (text, expected) => {
    for (let i = 0; i < 40; i++) {
      const html = await (await fetch(BASE + '/')).text();
      if (html.includes(text) === expected) return true;
      await new Promise((r) => setTimeout(r, 3000));
    }
    return false;
  };

  await page.goto(BASE + '/super-admin/login', { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(8000);
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/dashboard/);
  await page.goto(BASE + '/dashboard/admin/homepage-builder');
  await page.getByRole('heading', { name: 'Homepage Builder' }).waitFor();
  if (await page.getByTestId('status').getByText('Live since').count()) throw new Error('A layout is already published; not touching it');
  step('super admin opened the builder');
  const frame = page.frameLocator('iframe[title="Homepage preview"]');
  await frame.locator('[data-section="hero"]').waitFor();
  step('preview shows the existing homepage sections');

  const nav = page.getByRole('navigation', { name: 'Homepage sections' });
  const settings = page.getByRole('region', { name: 'Section settings' });
  await nav.getByLabel('Add section').selectOption('type:slides');
  await settings.getByLabel('Heading', { exact: true }).first().fill(tag);
  await settings.getByRole('button', { name: 'Add slide' }).click();
  const slide = settings.getByRole('group', { name: 'slide 1' });
  await slide.getByLabel('Heading').fill(tag + ' slide');
  await slide.locator('input[type=file]').first().setInputFiles(BANNER);
  await slide.locator('img').first().waitFor();
  step('image uploaded');
  // Move the new section to the top.
  for (let i = 0; i < 25; i++) {
    const up = nav.getByRole('button', { name: `Move ${tag} up` });
    if (await up.isDisabled()) break;
    await up.click();
  }
  await frame.getByText(tag + ' slide').waitFor();
  step('live preview shows the unsaved section');
  await nav.getByLabel('Add section').selectOption('starter:2');
  await frame.getByRole('heading', { name: 'New arrivals' }).waitFor();
  step('new arrivals section shows ' + await frame.locator('[data-section="productList"] a[href^="/products/"]').count() + ' product links');

  await page.getByTestId('status').getByText('Unsaved changes').waitFor();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByTestId('status').getByText('Draft saved').waitFor();
  if (!(await publicHas(tag, false))) throw new Error('draft leaked');
  step('draft saved, public homepage unchanged');
  await page.reload();
  await nav.getByRole('button', { name: `⠿ ${tag}` }).waitFor();
  step('draft survived reload');

  await page.getByRole('button', { name: 'mobile', exact: true }).click();
  await page.waitForTimeout(8000); await page.screenshot({ path: path.join(OUT, 'builder.png') });
  await frame.getByText(tag + ' slide').waitFor();
  await page.screenshot({ path: path.join(OUT, 'builder.png') });
  await page.getByRole('button', { name: 'desktop', exact: true }).click();

  await nav.getByRole('button', { name: 'Site style' }).click();
  await settings.getByLabel('Font').selectOption('serif');
  await settings.getByLabel('Brand colour').fill('#1a4f8b');
  await frame.getByTestId('site-style').waitFor({ state: 'attached' });
  await nav.getByRole('button', { name: 'Footer', exact: true }).click();
  await settings.getByLabel('Brand line').fill(tag + ' brandline');
  await nav.getByRole('button', { name: 'Header and navigation' }).click();
  await settings.getByLabel('Show the wishlist icon').uncheck();
  await settings.getByLabel('Show the cart icon').uncheck();
  await settings.getByLabel('Search position').selectOption('below');
  await frame.getByTestId('header-search-row').waitFor();
  await frame.getByTestId('footer-custom-band').getByText(tag + ' brandline').waitFor();
  step('footer and header settings preview');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByTestId('status').getByText('Live since').waitFor();
  if (!(await publicHas(tag + ' slide', true))) throw new Error('not published');
  step('published to the public homepage');

  for (const [name, size] of [['desktop', { width: 1440, height: 900 }], ['tablet', { width: 820, height: 1180 }], ['mobile', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport: size });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + '/', { waitUntil: 'load', timeout: 120000 });
    await p.getByText(tag + ' slide').waitFor({ timeout: 60000 });
    await p.getByText(tag + ' brandline').waitFor({ timeout: 60000 });
    await p.waitForTimeout(3000);
    if (await p.locator('header a[href="/wishlist"]').count()) throw new Error('wishlist still shown');
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await p.getByTestId('header-search-row').waitFor();
    if (await p.locator('button[aria-label="Cart"]').locator('visible=true').count()) throw new Error('cart icon still shown');
    await p.screenshot({ path: path.join(OUT, `public-${name}.png`) });
    // The footer and menu settings must also apply away from the homepage.
    await p.goto(BASE + '/about', { waitUntil: 'load', timeout: 120000 });
    await p.getByText(tag + ' brandline').waitFor({ timeout: 60000 });
    await p.getByRole('button', { name: /menu|categories/i }).locator('visible=true').first().click();
    await p.getByRole('link', { name: 'Shopping cart' }).first().waitFor();
    const style = await p.evaluate(() => {
      const site = document.querySelector('[data-wmpc-site]');
      return { font: getComputedStyle(site).fontFamily, action: getComputedStyle(site).getPropertyValue('--market-action').trim() };
    });
    if (!style.font.includes('Georgia') || style.action !== '#1a4f8b') throw new Error('site style missing on /about: ' + JSON.stringify(style));
    await p.screenshot({ path: path.join(OUT, `about-styled-${name}.png`) });
    step(`public ${name}: horizontal overflow ${over}px, site style applied on /about`);
    await ctx.close();
  }

  await nav.getByRole('button', { name: `⠿ ${tag}` }).click();
  await settings.getByLabel('Heading', { exact: true }).first().fill(tag + ' v2');
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/homepage-builder/publish') && r.ok()),
    page.getByRole('button', { name: 'Publish', exact: true }).click(),
  ]);
  await page.getByRole('button', { name: 'Versions' }).click();
  const versions = page.getByRole('region', { name: 'Versions' });
  await versions.locator('li').nth(1).waitFor();
  await versions.locator('li').nth(1).getByRole('button', { name: 'Restore live' }).click(); // the publish before this one
  await nav.getByRole('button', { name: `⠿ ${tag}`, exact: true }).waitFor();
  step('earlier version restored');

  await page.getByRole('button', { name: 'Unpublish' }).click();
  await page.getByTestId('status').getByText('The built-in layout is live').waitFor();
  if (!(await publicHas(tag + ' slide', false))) throw new Error('unpublish failed');
  const after = await (await browser.newContext()).newPage();
  await after.goto(BASE + '/about', { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {});
  await after.waitForTimeout(3000);
  if (await after.getByTestId('site-style').count()) throw new Error('site style still applied after unpublish');
  step('built-in homepage restored');
  console.log('page errors:', errors.length ? errors : 'none');
  console.log('screenshots:', OUT);
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch(async (e) => { try { await globalThis.pg.screenshot({ path: path.join(OUT, 'fail.png') }); } catch {} console.error('FAILED', e.message.slice(0, 900)); process.exit(1); });
