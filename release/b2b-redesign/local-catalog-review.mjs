// Local database-backed check; deliberately no API interception or catalog fixtures.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(root, 'frontend/package.json'));
const { chromium } = require('playwright-core');
const custom = (await import(pathToFileURL(process.env.CHROMIUM_MODULE).href)).default;
const browser = await chromium.launch({ executablePath: await custom.executablePath(), args: custom.args.filter(arg => arg !== '--single-process'), headless: true });
const base = process.env.WMPC_REVIEW_URL || 'http://127.0.0.1:3000';
const report = { generatedAt: new Date().toISOString(), environment: 'Local production frontend with real local PostgreSQL/backend. No listings seeded. No API mocks.', api: [], viewports: [] };
try {
  for (const width of [360, 390, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    if (width === 360) {
      for (const endpoint of ['/api/v1/storefront/feed?limit=4&template=B2B', '/api/v1/food/vendors?limit=4']) {
        const response = await page.request.get(base + endpoint);
        const body = await response.json();
        const items = Array.isArray(body.data) ? body.data : body.data?.vendors;
        report.api.push({ endpoint, status: response.status(), success: body.success, records: Array.isArray(items) ? items.length : null });
      }
    }
    await page.goto(base, { waitUntil: 'networkidle' });
    const products = page.getByRole('region', { name: 'Discover products for your business' });
    const food = page.getByRole('region', { name: 'Food vendors · Quick food order' });
    await products.getByText('No products in this selection yet', { exact: true }).waitFor();
    await food.getByText(/No published food menus/).waitFor();
    const result = {
      width, productSection: await products.count() === 1, foodSection: await food.count() === 1,
      noCatalogError: await page.getByRole('button', { name: 'Retry catalog', exact: true }).count() === 0,
      noFoodError: await food.getByRole('alert').count() === 0,
      noSampleKitchens: await food.getByText('Mama Nkechi Kitchen').count() === 0,
      noHorizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    };
    if ([390, 1440].includes(width)) {
      const suffix = width === 390 ? '-mobile' : '';
      await products.screenshot({ path: path.join(root, `release/b2b-redesign/screenshots/after-local-products-empty${suffix}.png`) });
      await food.screenshot({ path: path.join(root, `release/b2b-redesign/screenshots/after-local-food-empty${suffix}.png`) });
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
      result.axeViolations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })).violations.length);
    }
    report.viewports.push(result);
    await page.close();
  }
} finally { await browser.close(); }
await fs.writeFile(path.join(root, 'release/b2b-redesign/local-catalog-review.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (report.api.some(r => r.status !== 200 || !r.success || r.records !== 0) || report.viewports.some(r => Object.values(r).includes(false) || r.axeViolations)) process.exitCode = 1;
