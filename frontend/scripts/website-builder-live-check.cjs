/*
 * Live end-to-end check of the website builder on pages other than the
 * homepage, and of the Slider & Carousel Manager. It publishes and then removes
 * /about, a new landing page and a slider, so use a local or staging copy where
 * /about has nothing published.
 *
 *   E2E_BASE_URL=http://127.0.0.1:3000 E2E_SUPER_ADMIN_EMAIL=... \
 *   E2E_SUPER_ADMIN_PASSWORD=... node scripts/website-builder-live-check.cjs
 *
 * CHROMIUM_PATH is optional.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000';
const EMAIL = process.env.E2E_SUPER_ADMIN_EMAIL;
const PASSWORD = process.env.E2E_SUPER_ADMIN_PASSWORD;
if (!EMAIL || !PASSWORD) { console.error('Set E2E_SUPER_ADMIN_EMAIL and E2E_SUPER_ADMIN_PASSWORD'); process.exit(2); }
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'website-builder-'));
const tag = 'W' + Date.now().toString(36);
const step = (m) => console.log('✓', m);
const must = (ok, m) => { if (!ok) throw new Error(m); };

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox', '--disable-gpu'] });
  const admin = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = globalThis.pg = await admin.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.url().includes('homepage-builder') && r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  page.on('dialog', (d) => d.accept());
  page.setDefaultTimeout(90000);

  await page.goto(BASE + '/super-admin/login', { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(5000);
  await page.locator('input[type=email]').fill(EMAIL);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.locator('form button[type=submit]').click();
  await page.waitForURL(/dashboard/);
  await page.goto(BASE + '/dashboard/admin/page-builder');
  await page.getByRole('link', { name: 'Edit About' }).click();
  await page.getByRole('heading', { name: 'Page: About' }).waitFor();
  must(!(await page.getByTestId('status').getByText('Live since').count()), '/about is already published; not touching it');
  step('opened /about from the page list');

  const nav = page.getByRole('navigation', { name: 'Page sections' });
  const settings = page.getByRole('region', { name: 'Section settings' });
  const frame = page.frameLocator('iframe[title="Page preview"]');
  const addText = async (title) => {
    await nav.getByLabel('Add section').selectOption('type:text');
    await settings.getByLabel('Heading', { exact: true }).first().fill(title);
  };
  const publish = () => Promise.all([
    page.waitForResponse((r) => r.url().includes('/homepage-builder/publish') && r.ok()),
    page.getByRole('button', { name: 'Publish', exact: true }).click(),
  ]);
  const visit = async (address, width = 1440) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + address, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(2000);
    return p;
  };

  await nav.getByRole('button', { name: 'Page settings' }).click();
  await settings.getByLabel('Search title').fill(tag + ' About search title');
  await addText(tag + ' about');
  await settings.getByLabel('Position on the page').selectOption('before');
  await frame.getByTestId('page-sections-before').getByText(tag + ' about').waitFor();
  step('preview shows the draft on the real page');
  for (const device of ['tablet', 'mobile', 'desktop']) {
    await page.getByRole('button', { name: device, exact: true }).click();
    await frame.getByText(tag + ' about').waitFor();
  }
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByTestId('status').getByText('Draft saved').waitFor();
  let p = await visit('/about');
  must(!(await p.getByText(tag + ' about').count()), 'draft leaked');
  step('draft is private');
  await publish();
  for (const [name, width] of [['desktop', 1440], ['mobile', 390]]) {
    p = await visit('/about', width);
    await p.getByText(tag + ' about').waitFor();
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await p.screenshot({ path: path.join(OUT, `about-${name}.png`) });
    step(`published /about on ${name}, horizontal overflow ${over}px`);
  }
  p = await visit('/terms');
  must(!(await p.getByText(tag + ' about').count()), '/terms changed');
  step('/terms is unchanged');

  const slug = `${tag}-landing`.toLowerCase();
  await page.goto(BASE + '/dashboard/admin/page-builder');
  await page.getByLabel('New landing page name').fill(slug);
  await page.getByRole('region', { name: 'Website pages' }).getByRole('button', { name: 'Create' }).click();
  await page.getByRole('heading', { name: new RegExp('Page: Pages') }).waitFor();
  await nav.getByRole('button', { name: 'Page settings' }).click();
  await settings.getByLabel('Page content').selectOption('replace');
  await settings.getByLabel('Hide the site footer').check();
  await settings.getByLabel('Search title').fill(tag + ' Landing search title');
  await addText(tag + ' landing');
  await frame.getByRole('heading', { name: tag + ' landing' }).waitFor();
  await publish();
  p = await visit(`/pages/${slug}`);
  await p.getByRole('heading', { name: tag + ' landing' }).waitFor();
  must(!(await p.getByText('Page not found').count()), 'landing page still shows not found');
  must(!(await p.getByTestId('footer-primary-band').count()), 'footer still shown');
  await p.screenshot({ path: path.join(OUT, 'landing.png') });
  step('new landing page is live, with its footer hidden');

  // Built-in wording: copy it into sections, change a heading, publish.
  await page.goto(BASE + '/dashboard/admin/homepage-builder?page=%2Ffaq');
  await page.getByRole('heading', { name: 'Page: Faq' }).waitFor();
  await frame.getByText('All frequently asked questions').waitFor();
  await nav.getByRole('button', { name: 'Page settings' }).click();
  await settings.getByRole('button', { name: 'Edit the built-in text' }).click();
  await nav.getByRole('button', { name: '⠿ All frequently asked questions' }).click();
  await settings.getByLabel('Heading', { exact: true }).first().fill(tag + ' questions');
  await frame.getByRole('heading', { name: tag + ' questions' }).waitFor();
  await publish();
  p = await visit('/faq');
  await p.getByRole('heading', { name: tag + ' questions' }).waitFor();
  must(!(await p.getByRole('heading', { name: 'All frequently asked questions' }).count()), '/faq still shows the old heading');
  must(await p.getByRole('heading', { name: 'Frequently asked questions', exact: true }).count(), '/faq lost its title');
  await p.screenshot({ path: path.join(OUT, 'faq-edited.png'), fullPage: true });
  step('built-in FAQ text copied, edited and published');
  // What a search engine receives: the HTML without running any script.
  const markup = async (address) => (await (await fetch(BASE + address)).text()).replace(/<script[\s\S]*?<\/script>/g, '');
  const settles = async (address, check, message) => {
    for (let i = 0; i < 36; i += 1) {
      if (check(await markup(address))) return;
      await new Promise((r) => setTimeout(r, 5000));
    }
    throw new Error(message);
  };
  await settles('/faq', (html) => html.includes(tag + ' questions') && !html.includes('All frequently asked questions'), 'edited text never reached the server HTML');
  const served_faq = await markup('/faq');
  must(/<h1[^>]*>Frequently asked questions<\/h1>/.test(served_faq), 'no main heading in the server HTML');
  must((served_faq.match(/<main[\s>]/g) ?? []).length === 1, 'expected one main landmark');
  step('edited FAQ is in the server HTML, with one heading and one main landmark');
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/homepage-builder/unpublish') && r.ok()),
    page.getByRole('button', { name: 'Unpublish' }).click(),
  ]);
  p = await visit('/faq');
  must(!(await p.getByRole('heading', { name: tag + ' questions' }).count()), 'faq unpublish failed');
  await settles('/faq', (html) => html.includes('All frequently asked questions') && !html.includes(tag + ' questions'), 'built-in text never returned to the server HTML');
  step('/faq back to built-in, in the browser and the server HTML');

  // Titles come from the server, so read the HTML a search engine receives.
  const served = async (address, check, message) => {
    for (let i = 0; i < 36; i += 1) {
      const html = await (await fetch(BASE + address)).text();
      if (check(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '')) return;
      await new Promise((r) => setTimeout(r, 5000));
    }
    throw new Error(message);
  };
  await served('/about', (t) => t === tag + ' About search title', 'published title never reached /about');
  await served(`/pages/${slug}`, (t) => t === tag + ' Landing search title', 'published title never reached the landing page');
  step('published search titles are in the server HTML');

  for (const address of [`/dashboard/admin/homepage-builder?page=${encodeURIComponent(`/pages/${slug}`)}`, '/dashboard/admin/homepage-builder?page=%2Fabout']) {
    await page.goto(BASE + address);
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/homepage-builder/unpublish') && r.ok()),
      page.getByRole('button', { name: 'Unpublish' }).click(),
    ]);
  }
  p = await visit('/about');
  must(!(await p.getByRole('heading', { name: tag + ' about', exact: true }).count()), 'unpublish failed');
  step('both pages unpublished');
  await served('/about', (t) => t.startsWith('About WMPC'), 'the built-in title did not come back');
  step('the built-in title is back');
  // Slider & Carousel Manager: build a slider with a picture, assign it, publish.
  await page.goto(BASE + '/dashboard/admin/page-builder');
  await page.getByRole('link', { name: 'Slider & Carousel Manager' }).first().click();
  await page.getByRole('heading', { name: 'Slider & Carousel Manager' }).waitFor();
  await page.getByLabel('New slider or carousel').fill(tag + ' sale');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByLabel('Slider name').waitFor();
  await page.getByLabel('Heading', { exact: true }).fill(tag + ' first slide');
  await page.getByLabel('Button label').fill('Shop now');
  await page.getByLabel('Destination').fill('/deals');
  const picture = path.join(OUT, 'slide.png');
  await page.screenshot({ path: picture, clip: { x: 0, y: 0, width: 900, height: 420 } });
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('/homepage-builder/media') && r.ok()),
    page.locator('input[type=file]').first().setInputFiles(picture),
  ]);
  await page.getByRole('button', { name: '+ Add slide' }).click();
  await page.getByLabel('Heading', { exact: true }).fill(tag + ' second slide');
  const preview = page.getByTestId('slider-preview');
  await preview.getByRole('heading', { name: tag + ' second slide' }).waitFor();
  // Drag the text in the preview and see the position control follow it.
  const block = preview.locator('[data-slide] [data-block=text]:visible').nth(1);
  const from = await block.boundingBox();
  await page.mouse.move(from.x + 20, from.y + 10);
  await page.mouse.down();
  await page.mouse.move(from.x + 320, from.y - 40, { steps: 8 });
  await page.mouse.up();
  must(Number(await page.getByLabel(/^Text across/).inputValue()) > 10, 'dragging did not move the text');
  step('created a slider, uploaded a picture, added a slide and dragged its text');
  for (const name of ['Tablet', 'Phone', 'Desktop']) {
    await page.getByRole('button', { name, exact: true }).click();
    await preview.getByText(tag + ' first slide').first().waitFor({ state: 'attached' });
    await page.waitForTimeout(1200);
    const frame_width = await preview.evaluate((el) => el.clientWidth);
    const drawn = (await preview.locator('[data-slider]').boundingBox()).width;
    must(drawn <= frame_width + 1, `${name} preview is ${Math.round(drawn)}px in a ${frame_width}px frame`);
    await page.screenshot({ path: path.join(OUT, `manager-${name}.png`) });
  }
  await page.getByRole('tab', { name: 'Pages' }).click();
  await page.getByRole('button', { name: '+ Homepage' }).click();
  await page.getByRole('button', { name: '+ Deals' }).click();
  await publish();
  step('previewed on three sizes and published to the homepage and deals');
  const live = async (address, width) => {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(`${address}: ${e.message}`));
    await p.goto(BASE + address, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(2000);
    return p;
  };
  for (const [name, width] of [['desktop', 1440], ['mobile', 390]]) {
    p = await live('/', width);
    const region = p.getByRole('region', { name: tag + ' sale' });
    await region.getByRole('heading', { name: tag + ' first slide' }).first().waitFor();
    // Autoplay may already have moved on: start from the first slide. The pointer then pauses it.
    await region.getByRole('button', { name: 'Show slide 1', exact: true }).click();
    await p.waitForTimeout(800);
    await region.getByRole('button', { name: 'Next slide' }).click();
    await region.getByRole('button', { name: 'Show slide 2', exact: true }).and(p.locator('[aria-current=true]')).waitFor();
    await region.getByRole('button', { name: 'Show slide 1', exact: true }).click();
    await p.waitForTimeout(800);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const size = await region.boundingBox();
    await p.screenshot({ path: path.join(OUT, `slider-${name}.png`) });
    step(`slider on the ${name} homepage, ${Math.round(size.width)}x${Math.round(size.height)}px, horizontal overflow ${over}px`);
  }
  must((await markup('/')).includes(tag + ' first slide'), 'slider missing from the homepage server HTML');
  p = await live('/about', 1440);
  must(!(await p.locator('[data-slider]').count()), 'slider appeared on an unassigned page');
  must((await markup('/deals')).includes(tag + ' first slide'), 'slider missing from the server HTML');
  step('assigned pages only, and present in the server HTML');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByText('Create a slider or choose one to edit.').waitFor();
  must(!(await markup('/deals')).includes(tag + ' first slide'), 'deleted slider still served');
  step('deleted the slider and it left the website');
  console.log('page errors:', errors.length ? errors : 'none');
  console.log('screenshots:', OUT);
  if (errors.length) process.exitCode = 1;
  await browser.close();
})().catch(async (e) => { try { await globalThis.pg.screenshot({ path: path.join(OUT, 'fail.png') }); } catch {} console.error('FAILED', e.message.slice(0, 900), OUT); process.exit(1); });
