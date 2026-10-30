#!/usr/bin/env node
// Snapshot the website's authoritative page catalogue for the assistant.
//
// `frontend/src/lib/siteCatalog.ts` drives the real top menu, mega menu, footer,
// sitemap and per-page titles/descriptions. The assistant must describe the
// same pages a visitor can click, so it reads this snapshot instead of keeping
// its own list. `--check` fails CI when a page was published on the website and
// the snapshot was not regenerated.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = path.join(root, 'frontend/src/lib/siteCatalog.ts');
const output = path.join(root, 'backend/src/data/siteCatalog.json');

function loadSitePages() {
  const code = ts.transpileModule(fs.readFileSync(source, 'utf8'), {
    compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require: specifier => { throw new Error(`Unexpected catalogue dependency: ${specifier}`); } }, { filename: source });
  if (!Array.isArray(exports.SITE_PAGES)) throw new Error('siteCatalog.ts did not export SITE_PAGES');
  return exports.SITE_PAGES;
}

/** Keep the field order stable so the snapshot diffs cleanly. */
function serialize(page) {
  const row = { href: page.href, label: page.label, group: page.group, description: page.description };
  if (page.menu !== undefined) row.menu = page.menu;
  if (page.authOnly !== undefined) row.authOnly = page.authOnly;
  if (page.featured !== undefined) row.featured = page.featured;
  if (page.badge !== undefined) row.badge = page.badge;
  return row;
}

const pages = loadSitePages().map(serialize);
const content = `${JSON.stringify(pages, null, 2)}\n`;

if (process.argv.includes('--check')) {
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== content) {
    console.error('Site catalogue snapshot is stale. Run npm run site-catalog:generate.');
    process.exit(1);
  }
  console.log(`Site catalogue synchronized: ${pages.length} published pages`);
} else {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, content);
  console.log(`Generated ${output} (${pages.length} pages)`);
}
