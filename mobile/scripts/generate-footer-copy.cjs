#!/usr/bin/env node
/* eslint-env node */
/**
 * Generates `src/lib/footerCopy.generated.ts` from the WEB storefront copy
 * catalogue (`frontend/src/lib/uiCopy/*.ts`).
 *
 * Why generate instead of writing a mobile-only catalogue: the platform already
 * ships 12 fully translated storefront languages, maintained in one place and
 * enforced by `frontend/tests/lib/uiCopy.test.ts`. The mobile footer reuses
 * those exact translations instead of inventing a second, drifting set — the
 * same English source string renders the same translation on web and in the
 * app.
 *
 * Usage:
 *   node scripts/generate-footer-copy.cjs           # write the file
 *   node scripts/generate-footer-copy.cjs --check   # fail if the file is stale
 *
 * The footer may only use strings listed in `FOOTER_COPY_KEYS` below; the
 * generated `FooterCopyKey` union makes a typo a type error, and
 * `__tests__/footerCopy.test.ts` fails if this file drifts from the catalogue.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const mobileRoot = path.join(__dirname, '..');
const copyDir = path.join(mobileRoot, '..', 'frontend', 'src', 'lib', 'uiCopy');
const outFile = path.join(mobileRoot, 'src', 'lib', 'footerCopy.generated.ts');

/** Languages that ship a dedicated translation file on web. */
const LANGUAGES = [
  ['fr', 'fr'],
  ['es', 'es'],
  ['pt', 'pt'],
  ['de', 'de'],
  ['ar', 'ar'],
  ['zh', 'zh'],
  ['ha', 'ha'],
  ['yo', 'yo'],
  ['ig', 'ig'],
  ['pcm', 'pcm'],
  ['sw', 'sw'],
];

/**
 * English strings the mobile footer renders, in render order. Every entry must
 * exist in the web catalogue (so it has translations); `--check` fails
 * otherwise.
 */
const FOOTER_COPY_KEYS = [
  // Menu sheet (bottom-bar hamburger) — shares this catalogue with the footer
  'Menu',
  // Pharmacy & healthcare (menu rows; clinical flows stay on the web)
  'Pharmacy & healthcare',
  'Healthcare services',
  // Section headings
  'Back to top',
  'Get to Know Us',
  'Shop',
  'Services & Experiences',
  'Make Money with Us',
  'Let Us Help You',
  // Sign-in band
  'Sign in',
  'Create account',
  // Account & support rows
  'My Account',
  'My orders',
  'Wishlist',
  'Shopping cart',
  'Track order',
  'Messages',
  'My wallet',
  'Appointments & bookings',
  'Help Center',
  'Help',
  'FAQs',
  'Customer care',
  'Returns & refunds',
  // Shopping rows
  'All Categories',
  'Shop all products',
  'Deals',
  'Live shopping',
  'Food vendors',
  'Events & tickets',
  'Live auctions',
  'Buy a Gift Card',
  // Services rows
  'Other services',
  'All services',
  'Vendor Stores',
  'Register as a service provider',
  // Selling rows
  'Sell on WMPC',
  'Become a Seller',
  'Dashboard',
  'Plans & pricing',
  'Subscriptions',
  'Affiliate programme',
  // Company rows
  'About WMPC',
  'Contact us',
  'Blog & stories',
  'Trust & safety',
  'Security',
  // Locale rows
  'Language',
  'Currency',
  'Language and currency',
  'Deliver to',
  'Use device settings',
  // Trust strip + legal
  'Secure Payments',
  '100% Protected',
  'Verified vendors',
  'Fast delivery',
  'Easy returns',
  'Terms of service',
  'Privacy policy',
  'Payment information',
  'Shipping & delivery',
  'Marketplace policies',
  'Accessibility',
  // Branding
  'Proudly Powered by',
];

/**
 * Footer wording that differs from the catalogue key but shares its
 * translations (brand copy uses title case: "Proudly Powered by WIL.®").
 */
const KEY_ALIASES = {
  'Proudly Powered by': 'Proudly powered by',
};

function readEnSources() {
  const source = fs.readFileSync(path.join(copyDir, 'en.ts'), 'utf8');
  const block = source.slice(source.indexOf('['), source.lastIndexOf(']'));
  const out = [];
  for (const match of block.matchAll(/'((?:[^'\\]|\\.)*)'/g)) {
    out.push(match[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
  }
  return out;
}

function unescapeLiteral(value) {
  return value.replace(/\\(.)/g, (_all, character) => {
    if (character === 'n') return '\n';
    if (character === 't') return '\t';
    return character;
  });
}

function normalizeCopyKey(text) {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function readLanguageBlock(code) {
  const file = path.join(copyDir, `${code}.ts`);
  const source = fs.readFileSync(file, 'utf8');
  const start = source.indexOf('`');
  const end = source.lastIndexOf('`');
  if (start === -1 || end <= start) throw new Error(`${file}: no template literal`);
  const raw = unescapeLiteral(source.slice(start + 1, end));
  const map = {};
  for (const line of raw.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab === -1) continue;
    const english = normalizeCopyKey(line.slice(0, tab));
    const translation = line.slice(tab + 1).trim();
    if (english && translation) map[english] = translation;
  }
  return map;
}

function build() {
  const english = readEnSources();
  const englishKeys = new Set(english.map(normalizeCopyKey));
  const missing = FOOTER_COPY_KEYS.filter((key) => {
    const lookup = normalizeCopyKey(KEY_ALIASES[key] ?? key);
    return !englishKeys.has(lookup);
  });
  if (missing.length) {
    throw new Error(
      `These footer strings are not in frontend/src/lib/uiCopy/en.ts, so they ` +
        `have no translations. Add them to the web catalogue or use an existing ` +
        `string:\n  ${missing.join('\n  ')}`,
    );
  }

  const perLanguage = {};
  const coverage = {};
  for (const [code, file] of LANGUAGES) {
    const map = readLanguageBlock(file);
    const translated = {};
    let hits = 0;
    for (const key of FOOTER_COPY_KEYS) {
      const lookup = translateKey(key);
      const value = map[normalizeCopyKey(lookup)];
      if (value) {
        translated[key] = value;
        hits += 1;
      }
    }
    perLanguage[code] = translated;
    coverage[code] = hits;
  }

  return { perLanguage, coverage };
}

function translateKey(key) {
  return KEY_ALIASES[key] ?? key;
}

function render({ perLanguage, coverage }) {
  const lines = [];
  lines.push('/**');
  lines.push(' * GENERATED FILE — do not edit by hand.');
  lines.push(' *');
  lines.push(' * `node scripts/generate-footer-copy.cjs` (in `mobile/`) rebuilds it from the');
  lines.push(' * shared storefront copy catalogue (`frontend/src/lib/uiCopy/*.ts`), so the');
  lines.push(' * mobile footer speaks exactly the same 12 languages as the web storefront.');
  lines.push(' * `__tests__/footerCopy.test.ts` fails when this file is stale.');
  lines.push(' *');
  lines.push(' * Translation coverage for the strings below:');
  for (const [code, hits] of Object.entries(coverage)) {
    lines.push(` *   ${code}: ${hits}/${FOOTER_COPY_KEYS.length}`);
  }
  lines.push(' */');
  lines.push('');
  lines.push('export const FOOTER_COPY_SOURCES = [');
  for (const key of FOOTER_COPY_KEYS) {
    lines.push(`  ${JSON.stringify(key)},`);
  }
  lines.push('] as const;');
  lines.push('');
  lines.push('export type FooterCopyKey = (typeof FOOTER_COPY_SOURCES)[number];');
  lines.push('');
  lines.push(
    'export const FOOTER_COPY: Record<',
  );
  lines.push('  string,');
  lines.push('  Partial<Record<FooterCopyKey, string>>');
  lines.push('> = {');
  for (const [code, map] of Object.entries(perLanguage)) {
    lines.push(`  ${code}: {`);
    for (const key of FOOTER_COPY_KEYS) {
      if (!map[key]) continue;
      lines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(map[key])},`);
    }
    lines.push('  },');
  }
  lines.push('};');
  lines.push('');
  return lines.join('\n');
}

function main() {
  const built = build();
  const output = render(built);
  const checkOnly = process.argv.includes('--check');
  const current = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '';
  if (checkOnly) {
    if (current !== output) {
      console.error(
        '[footer-copy] src/lib/footerCopy.generated.ts is stale — run ' +
          '`npm run generate:footer-copy` in mobile/.',
      );
      process.exit(1);
    }
    console.log('[footer-copy] up to date with the web copy catalogue.');
    return;
  }
  fs.writeFileSync(outFile, output);
  console.log(`[footer-copy] wrote ${path.relative(mobileRoot, outFile)}`);
  for (const [code, hits] of Object.entries(built.coverage)) {
    console.log(`  ${code}: ${hits}/${FOOTER_COPY_KEYS.length} strings translated`);
  }
}

main();
