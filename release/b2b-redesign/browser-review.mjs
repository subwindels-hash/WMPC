// Actual-browser evidence. Never intercept APIs or insert catalog fixtures here.
// Run from repository root with an app listening at WMPC_REVIEW_URL (default :3000).
// Set CHROMIUM_MODULE to an installed @sparticuz/chromium ESM entry if system Chrome
// is unavailable; LD_LIBRARY_PATH may also be needed by that executable.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(root, 'frontend/package.json'));
const { chromium } = require('playwright-core');
const axePath = require.resolve('axe-core/axe.min.js');
const custom = process.env.CHROMIUM_MODULE ? (await import(pathToFileURL(process.env.CHROMIUM_MODULE).href)).default : null;
const browser = await chromium.launch(custom ? { executablePath: await custom.executablePath(), args: custom.args.filter(argument => argument !== '--single-process'), headless: true } : { headless: true });
const base = process.env.WMPC_REVIEW_URL || 'http://127.0.0.1:3000';
const destination = path.join(root, 'release/b2b-redesign');
await fs.mkdir(path.join(destination, 'screenshots'), { recursive: true });
const report = { environment: 'Local production frontend; backend unavailable. No intercepted APIs, seeded listings or authenticated session.', generatedAt: new Date().toISOString(), routes: [], interactions: [], accessibility: [] };
const routes = [['home', '/'], ['catalog', '/products'], ['cart', '/cart'], ['categories', '/categories'], ['search', '/search?q=bolts&sort=price_asc&page=2'], ['supplier-unavailable', '/stores/1'], ['product-unavailable', '/products/1'], ['checkout-guest', '/checkout'], ['buyer-guest', '/dashboard'], ['vendor-guest', '/vendor/products'], ['editor-guest', '/vendor/products/1/edit'], ['supplier-inquiry-guest', '/messages?recipientId=7']];
try {
  for (const width of [360, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage();
    const clientErrors = [];
    page.on('pageerror', error => clientErrors.push(error.message));
    for (const [name, route] of routes) {
      const before = clientErrors.length;
      const response = await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
      // React effects/API retries can finish after networkidle, so wait for terminal
      // catalog state where one exists instead of photographing loading skeletons.
      if (name === 'home') await page.getByRole('heading', { level: 1 }).first().waitFor();
      if (['catalog', 'search'].includes(name)) await page.getByRole('button', { name: 'Retry catalog' }).waitFor();
      if (name === 'product-unavailable') await page.getByRole('heading', { name: 'Product unavailable' }).waitFor();
      if (name === 'supplier-unavailable') await page.getByRole('heading', { name: 'Supplier unavailable' }).waitFor();
      const geometry = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
      const item = { name, requestedRoute: route, resolvedPath: new URL(page.url()).pathname, width, httpStatus: response.status(), horizontalOverflow: geometry.document > geometry.viewport, clientErrors: clientErrors.slice(before) };
      if (name === 'home') {
        const hub = page.getByRole('region', { name: 'Wholesale sourcing hub' });
        const services = page.getByRole('region', { name: 'Nigeria services', exact: true });
        const rail = page.getByTestId('nigeria-services-rail');
        item.nigeriaServicesBelowSourcing = await services.evaluate(node => node.previousElementSibling?.querySelector('h2')?.textContent === 'Product sourcing');
        item.allNigeriaServicesSingleRow = await rail.evaluate(node => node.querySelectorAll('a').length === 24 && new Set([...node.querySelectorAll('a')].map(link => link.offsetTop)).size === 1);
        await page.getByRole('button', { name: 'Scroll Nigeria services right' }).click();
        await page.waitForFunction(() => document.querySelector('[data-testid=nigeria-services-rail]').scrollLeft > 0);
        await page.getByRole('button', { name: 'Scroll Nigeria services left' }).click();
        await page.waitForFunction(() => document.querySelector('[data-testid=nigeria-services-rail]').scrollLeft <= 1);
        item.nigeriaServicesScrollBothWays = true;
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.getByRole('button', { name: 'Retry live sessions', exact: true }).waitFor({ state: 'attached' });
        item.liveBelowSlider = await hub.evaluate(node => node.nextElementSibling?.getAttribute('aria-label') === 'Live shopping' && node.nextElementSibling.getBoundingClientRect().top >= node.getBoundingClientRect().bottom);
        item.singleLiveSection = await page.getByRole('region', { name: 'Live shopping' }).count() === 1;
        const upcoming = page.getByRole('region', { name: 'Upcoming events & tickets' });
        await upcoming.getByRole('button', { name: 'Retry upcoming events' }).waitFor();
        item.eventsBelowPlanning = await upcoming.evaluate(node => node.previousElementSibling?.querySelector('h2')?.textContent === 'Planning a larger purchase?');
        item.singleUpcomingSection = await upcoming.count() === 1;
        item.eventsDirectoryLinked = await upcoming.getByRole('link', { name: 'Explore events & tickets →' }).getAttribute('href') === '/events';
        const announcement = page.getByRole('region', { name: 'Site announcements' });
        item.announcementAboveMenu = await announcement.evaluate(node => Boolean(node.compareDocumentPosition(document.querySelector('header')) & Node.DOCUMENT_POSITION_FOLLOWING));
        item.singleSiteAnnouncement = await announcement.count() === 1;
        await announcement.getByRole('button', { name: 'Pause announcements' }).click();
        item.announcementPauseWorks = await announcement.getByRole('button', { name: 'Resume announcements' }).getAttribute('aria-pressed') === 'true';
        await announcement.getByRole('button', { name: 'Resume announcements' }).click();
        await page.evaluate(() => window.scrollTo(0, 0));


        const food = page.getByRole('region', { name: 'Food vendors · Quick food order' });
        item.foodBelowLive = await food.evaluate(node => node.previousElementSibling?.getAttribute('aria-label') === 'Live shopping');
        item.singleFoodSection = await food.count() === 1;
        item.foodDirectoryLinked = await food.getByRole('link', { name: 'View all food vendors' }).getAttribute('href') === '/food';
        item.foodNoDemoKitchens = await food.getByText('Mama Nkechi Kitchen').count() === 0;

        const deals = page.getByRole('link', { name: 'Browse published deals →' });
        await page.getByRole('button', { name: 'Retry catalog', exact: true }).waitFor({ state: 'attached' });
        const apps = page.getByRole('link', { name: 'Explore WMPC apps and integrations →' });
        item.rfqBelowApps = await apps.evaluate(node => node.nextElementSibling?.querySelector('h2')?.textContent === 'Need Something Custom?' && node.nextElementSibling.getBoundingClientRect().top >= node.getBoundingClientRect().bottom);
        item.catalogNoticeBelowDeals = await deals.evaluate(node => node.nextElementSibling?.getAttribute('role') === 'alert' && node.nextElementSibling.getBoundingClientRect().top >= node.getBoundingClientRect().bottom);
      }
      if (['catalog', 'search'].includes(name)) {
        const retry = page.getByRole('button', { name: 'Retry categories', includeHidden: true });
        await retry.waitFor({ state: 'attached' });
        item.categoryRetryAvailable = await retry.count() === 1;
        item.categorySelectionDisabled = await page.getByRole('combobox', { name: 'Category', includeHidden: true }).isDisabled();
      }
      if (width < 768 && ['catalog', 'search'].includes(name)) { item.mobileFiltersCollapsed = await page.locator('details').evaluate(node => !node.open); }
      const protectedPaths = { 'checkout-guest': '/login', 'buyer-guest': '/portal', 'vendor-guest': '/portal', 'editor-guest': '/portal', 'supplier-inquiry-guest': '/login' };
      item.pathMismatch = item.resolvedPath !== (protectedPaths[name] || new URL(route, base).pathname);
      if (name === 'supplier-inquiry-guest') item.recipientRedirectPreserved = new URL(page.url()).searchParams.get('redirect') === '/messages?recipientId=7';
      report.routes.push(item);
      if ((width === 1440) || (width === 390 && ['home', 'catalog', 'cart', 'categories', 'supplier-unavailable'].includes(name))) {
        const suffix = width === 1440 ? '' : '-mobile';
        item.screenshot = `screenshots/after-${name}${suffix}.png`;
        await page.screenshot({ path: path.join(destination, item.screenshot), fullPage: false });
        if (name === 'home') {
          await page.getByRole('region', { name: 'Upcoming events & tickets' }).screenshot({ path: path.join(destination, `screenshots/after-upcoming-events${suffix}.png`) });
          await page.evaluate(() => window.scrollTo(0, 0));
        }

      }
      if ([390, 1440].includes(width) && ['home', 'catalog', 'cart', 'categories'].includes(name)) {
        await page.addScriptTag({ path: axePath });
        const result = await page.evaluate(async () => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }));
        report.accessibility.push({ name, width, violations: result.violations.map(violation => ({ id: violation.id, impact: violation.impact, description: violation.description, elements: violation.nodes.map(node => ({ html: node.html, summary: node.failureSummary })) })) });
      }
    }
    await page.goto(base, { waitUntil: 'networkidle' });
    if (width < 1024) {
      const trigger = page.getByRole('button', { name: 'Open menu', exact: true });
      await trigger.click();
      const dialog = page.getByRole('dialog', { name: 'Marketplace menu' });
      await dialog.waitFor();
      await page.keyboard.press('Shift+Tab');
      const focusTrapped = await dialog.evaluate(node => node.contains(document.activeElement));
      await page.keyboard.press('Escape');
      const closed = await dialog.count() === 0;
      const restored = await trigger.evaluate(node => document.activeElement === node);
      await page.getByRole('button', { name: 'Categories', exact: true }).click();
      const categories = page.getByRole('dialog', { name: 'Categories', exact: true });
      await categories.waitFor();
      await page.keyboard.press('Escape');
      report.interactions.push({ width, name: 'mobile modals', focusTrapped, menuEscapeCloses: closed, menuFocusRestored: restored, categoriesEscapeCloses: await categories.count() === 0 });
    } else {
      const trigger = page.getByRole('button', { name: 'All Categories', exact: true });
      await trigger.click();
      const expanded = await trigger.getAttribute('aria-expanded') === 'true';
      await page.keyboard.press('Escape');
      report.interactions.push({ width, name: 'desktop category navigation', expanded, escapeCloses: await trigger.getAttribute('aria-expanded') === 'false', focusRestored: await trigger.evaluate(node => document.activeElement === node) });
    }
    await page.getByRole('combobox', { name: 'Search the marketplace' }).fill('business supplies');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.waitForURL('**/search?q=business+supplies');
    await page.getByRole('button', { name: 'Retry catalog' }).waitFor();
    await page.getByRole('combobox', { name: 'Sort products' }).selectOption('newest');
    await page.waitForURL('**/search?q=business+supplies&sort=newest');
    report.interactions.push({ width, name: 'search and sort URL', passed: true });
    if (!(await page.locator('details').evaluate(node => node.open))) await page.locator('summary').click();
    await page.getByLabel('Minimum unit price', { exact: true }).fill('50');
    await page.getByLabel('Maximum unit price', { exact: true }).fill('20');
    const beforeInvalidRange = page.url();
    await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
    await page.getByText('Maximum unit price must be greater than or equal to minimum unit price.', { exact: true }).waitFor();
    const invalidRangeKeptUrl = page.url() === beforeInvalidRange;
    await page.getByLabel('Maximum unit price', { exact: true }).fill('60');
    await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
    await page.waitForURL('**/search?q=business+supplies&sort=newest&minPrice=50&maxPrice=60');
    report.interactions.push({ width, name: 'price filter validation and correction', invalidRangeKeptUrl, correctedRangeInUrl: true });
    const previousCart = await page.evaluate(() => localStorage.getItem('wmpc_cart_v1'));
    await page.goto(`${base}/products/1?buy=1`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Product unavailable' }).waitFor();
    await page.waitForURL('**/products/1');
    const retryRequest = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/products/1');
    await page.getByRole('button', { name: 'Retry product', exact: true }).click();
    await retryRequest;
    await page.getByRole('heading', { name: 'Product unavailable' }).waitFor();
    report.interactions.push({ width, name: 'unavailable product retry and buy intent', retryCompleted: true, intentRemoved: !new URL(page.url()).searchParams.has('buy'), cartUnchanged: await page.evaluate(() => localStorage.getItem('wmpc_cart_v1')) === previousCart });
    await context.close();
  }
} finally {
  await fs.writeFile(path.join(destination, 'browser-review.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
const failures = report.routes.filter(item => item.horizontalOverflow || item.clientErrors.length || item.httpStatus !== 200 || item.mobileFiltersCollapsed === false || item.pathMismatch || item.recipientRedirectPreserved === false || item.categoryRetryAvailable === false || item.categorySelectionDisabled === false || item.catalogNoticeBelowDeals === false || item.rfqBelowApps === false || item.liveBelowSlider === false || item.singleLiveSection === false || item.eventsBelowPlanning === false || item.singleUpcomingSection === false || item.eventsDirectoryLinked === false || item.announcementAboveMenu === false || item.singleSiteAnnouncement === false || item.announcementPauseWorks === false || item.foodBelowLive === false || item.singleFoodSection === false || item.foodDirectoryLinked === false || item.foodNoDemoKitchens === false || item.nigeriaServicesBelowSourcing === false || item.allNigeriaServicesSingleRow === false || item.nigeriaServicesScrollBothWays === false);
const accessibilityIssues = report.accessibility.reduce((count, item) => count + item.violations.length, 0);
const interactionFailures = report.interactions.filter(item => Object.values(item).some(value => value === false));
console.log(JSON.stringify({ interactionFailures, routes: report.routes.length, viewportWidths: [360, 390, 768, 1024, 1440], routeFailures: failures, interactions: report.interactions, accessibilityIssues }, null, 2));
if (failures.length || accessibilityIssues || interactionFailures.length) process.exitCode = 1;
