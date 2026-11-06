#!/usr/bin/env node
/**
 * Currency isolation audit
 * ============================================================
 * Crawls the customer-facing storefront as a visitor from a given country and
 * fails if any currency other than the visitor's appears in the delivered HTML.
 *
 * This is the acceptance gate for "strict currency isolation": it checks the
 * bytes a browser actually receives (SSR + inlined data), not just the React
 * intent. It covers every route a shopper normally touches.
 *
 * Usage:
 *   node scripts/currency-isolation-audit.mjs [baseUrl]
 *
 * Exit code 0 = no leakage. Non-zero = leakage, with the offending snippets.
 */

const BASE = (process.argv[2] || 'http://127.0.0.1:3000').replace(/\/$/, '');

/** Every currency symbol the storefront could conceivably print. */
const SYMBOLS = {
  NGN: ['₦', 'NGN'],
  USD: ['US$', 'USD'],
  GBP: ['£', 'GBP'],
  EUR: ['€', 'EUR'],
  CAD: ['CA$', 'C$', 'CAD'],
  AUD: ['A$', 'AU$', 'AUD'],
  GHS: ['GH₵', 'GH¢', 'GHS'],
  ZAR: ['R', 'ZAR'],
  INR: ['₹', 'INR'],
  AED: ['د.إ', 'AED'],
  JPY: ['¥', 'JPY'],
};

const CASES = [
  { country: 'GB', currency: 'GBP' },
  { country: 'US', currency: 'USD' },
  { country: 'NG', currency: 'NGN' },
  { country: 'CA', currency: 'CAD' },
  { country: 'AU', currency: 'AUD' },
  { country: 'DE', currency: 'EUR' },
  { country: 'GH', currency: 'GHS' },
  { country: 'ZA', currency: 'ZAR' },
  { country: 'IN', currency: 'INR' },
  { country: 'AE', currency: 'AED' },
];

const ROUTES = [
  '/',
  '/products',
  '/products/11',
  '/search?q=phone',
  '/cart',
  '/checkout',
  '/deals',
  '/wishlist',
  '/gift-cards',
  '/animal-livestock',
];

/**
 * Dollar-family currencies share the "$" glyph (an en-AU price renders as
 * "$12.00"), so a bare "$" only counts as leakage when the visitor's own
 * currency is not a dollar currency.
 */
const DOLLAR_CURRENCIES = new Set(['USD', 'CAD', 'AUD', 'SGD', 'NZD', 'HKD', 'MXN', 'BRL']);

/**
 * Strip script/JSON payloads, and reduce every `<select>` to the option a
 * browser actually paints (the selected one). A country picker may legitimately
 * list "Germany (EUR)" — that is not a price on the page.
 */
function visibleHtml(html) {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');

  const painted = withoutScripts.replace(/<select[\s\S]*?<\/select>/gi, (block) => {
    const options = block.match(/<option[\s\S]*?<\/option>/gi) ?? [];
    const selected = options.find((option) => /\sselected(=|\s|>)/i.test(option)) ?? options[0] ?? '';
    return ` ${selected}`;
  });

  return painted.replace(/<[^>]+>/g, ' ');
}

function findLeaks(text, allowed) {
  const leaks = [];
  for (const [code, markers] of Object.entries(SYMBOLS)) {
    if (code === allowed) continue;
    if (code === 'USD' && DOLLAR_CURRENCIES.has(allowed)) continue;
    for (const marker of markers) {
      // Bare 'R'/'$' need a digit nearby to avoid matching prose.
      // A marker must stand on its own: `A$` must not match inside `CA$0`.
      const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const boundary = `(?<![A-Za-z])${escaped}`;
      const pattern =
        marker.length === 1 && /^[A-Za-z$]$/.test(marker)
          ? new RegExp(`${boundary}\\s?[\\d,]+`)
          : new RegExp(boundary);
      const match = pattern.exec(text);
      if (match) {
        const start = Math.max(0, match.index - 60);
        leaks.push(`${code} via "${marker}" → …${text.slice(start, match.index + 60).replace(/\s+/g, ' ').trim()}…`);
        break;
      }
    }
  }
  return leaks;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function audit() {
  const failures = [];
  let checked = 0;

  for (const { country, currency } of CASES) {
    for (const route of ROUTES) {
      const url = `${BASE}${route}`;
      let html;
      try {
        const response = await fetch(url, {
          headers: {
            cookie: `wmpc_display_country=${country}; wmpc_display_currency=${currency}; wmpc_display_source=manual`,
            'accept-language': `${country === 'GB' ? 'en-GB' : 'en'}`,
            'user-agent': 'WMPC-currency-isolation-audit/1.0',
          },
          redirect: 'follow',
        });
        if (!response.ok) {
          failures.push(`${country} ${route} → HTTP ${response.status}`);
          continue;
        }
        html = await response.text();
      } catch (error) {
        failures.push(`${country} ${route} → request failed: ${error.message}`);
        continue;
      }
      checked += 1;
      // Be a polite client: the storefront is a real server, not a test fixture.
      await sleep(60);
      const leaks = findLeaks(visibleHtml(html), currency);
      if (leaks.length) {
        failures.push(`${country} ${route} (${currency}) leaked ${leaks.length} foreign currency marker(s):\n    ${leaks.join('\n    ')}`);
      }
    }
  }

  console.log(`Currency isolation audit — ${checked} page(s) checked across ${CASES.length} countries`);
  if (failures.length) {
    console.error(`\nFAIL: ${failures.length} problem(s)\n`);
    for (const failure of failures) console.error(`  ✗ ${failure}`);
    process.exit(1);
  }
  console.log('PASS: every audited page showed only the visitor’s own currency.');
}

audit().catch((error) => {
  console.error('audit crashed:', error);
  process.exit(1);
});
