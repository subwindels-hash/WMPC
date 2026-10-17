// Real production-build geometry; no mocked API data.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(root, 'frontend/package.json'));
const { chromium } = require('playwright-core');
const custom = (await import(pathToFileURL(process.env.CHROMIUM_MODULE).href)).default;
const browser = await chromium.launch({ executablePath: await custom.executablePath(), args: custom.args.filter(arg => arg !== '--single-process'), headless: true });
const results = [];
try {
  for (const width of [360, 390, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' });
    await page.goto(process.env.WMPC_REVIEW_URL || 'http://127.0.0.1:3000', { waitUntil: 'networkidle' });
    await page.getByRole('contentinfo', { name: 'WMPC wholesale footer' }).waitFor();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const geometry = await page.evaluate(() => {
      const launcher = document.querySelector('[aria-label="Open WMPC AI Agent"]');
      const footer = document.querySelector('footer[aria-label="WMPC wholesale footer"]');
      const icon = launcher.getBoundingClientRect();
      const intersects = r => r.left < icon.right && r.right > icon.left && r.top < icon.bottom && r.bottom > icon.top;
      const overlaps = [...footer.querySelectorAll('p, a, h2, img')].filter(node => intersects(node.getBoundingClientRect())).map(node => node.textContent || node.getAttribute('alt'));
      const nav = document.querySelector('nav[aria-label="Mobile primary navigation"]');
      return { overlaps, iconBottom: icon.bottom, footerCreditBottom: Math.max(...[...footer.querySelectorAll('p')].map(p => p.getBoundingClientRect().bottom)), mobileNavClear: getComputedStyle(nav).display === 'none' || icon.bottom <= nav.getBoundingClientRect().top, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    const button = page.getByRole('button', { name: 'Open WMPC AI Agent' });
    await button.click();
    await page.getByRole('dialog', { name: 'WMPC AI Agent chat' }).waitFor();
    await page.getByRole('button', { name: 'Close WMPC AI Agent' }).click();
    const result = { width, ...geometry, chatOpensAndCloses: await page.getByRole('dialog', { name: 'WMPC AI Agent chat' }).count() === 0 };
    results.push(result);
    if ([390, 1440].includes(width)) await page.screenshot({ path: path.join(root, `release/b2b-redesign/screenshots/after-footer-clearance${width === 390 ? '-mobile' : ''}.png`) });
    await page.close();
  }
} finally { await browser.close(); }
const report = { generatedAt: new Date().toISOString(), environment: 'Local production build; backend unavailable; no API mocks.', results };
await fs.writeFile(path.join(root, 'release/b2b-redesign/footer-clearance-review.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (results.some(r => r.overlaps.length || !r.mobileNavClear || r.overflow || !r.chatOpensAndCloses)) process.exitCode = 1;
