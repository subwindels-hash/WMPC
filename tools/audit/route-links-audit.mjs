#!/usr/bin/env node
/**
 * Internal link audit for the Next.js app.
 *
 * Builds the real route table from `src/app/**\/page.tsx` and checks every
 * internal `href` / `router.push` / `router.replace` / `redirect` target in
 * `src/**` against it. Exits non-zero on a dead link.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const appDir = path.join(root, 'frontend/src/app');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const pages = [];
for (const file of walk(appDir)) {
  if (!file.endsWith('/page.tsx') && !file.endsWith('/route.ts')) continue;
  const rel = path.relative(appDir, file).replace(/(?:^|\/)page\.tsx$/, '').replace(/(?:^|\/)route\.ts$/, '');
  // Route groups — app/(marketing)/about — do not add a path segment.
  const segments = rel.split('/').filter((s) => s && !s.startsWith('('));
  pages.push('/' + segments.join('/'));
}

/** Turn a concrete href into the app-router pattern it would match. */
function toPattern(href) {
  const clean = href.split('?')[0].split('#')[0];
  return clean.length > 1 ? clean.replace(/\/$/, '') : clean;
}

function routeMatches(pattern, href) {
  const target = toPattern(href);
  if (pattern === target) return true;
  const p = pattern.split('/').filter(Boolean);
  const t = target.split('/').filter(Boolean);
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith('[...')) return true;
    if (i >= t.length) return false;
    if (p[i].startsWith('[')) continue;
    if (p[i] !== t[i]) return false;
  }
  return p.length === t.length;
}

const IGNORE = [
  /^\/api\//, /^\/_next\//, /^\/images\//, /^\/icons\//, /^\/fonts\//, /^\/favicon/,
  /^\/manifest/, /^\/robots/, /^\/sitemap/, /^\/sw\.js/, /^\/\.well-known\//, /^\/(?:.*)\.(png|jpg|jpeg|svg|webp|gif|ico|css|js|json|xml|txt|pdf|woff2?)$/i,
];

const files = walk(path.join(root, 'frontend/src')).filter((f) => /\.(ts|tsx)$/.test(f));
const links = [];
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const rel = path.relative(root, file);
  const push = (href, index) => {
    if (!href.startsWith('/') || href.startsWith('//')) return;
    if (IGNORE.some((re) => re.test(href))) return;
    if (href.includes('${')) return; // dynamic, checked manually
    if (!pages.some((page) => routeMatches(page, href))) {
      links.push({ href, file: rel, line: src.slice(0, index).split('\n').length });
    }
  };
  for (const m of src.matchAll(/href=\{?["'`]([^"'`]+)["'`]/g)) push(m[1], m.index);
  for (const m of src.matchAll(/(?:router\.(?:push|replace)|redirect)\(\s*["'`]([^"'`]+)["'`]/g)) push(m[1], m.index);
}

const unique = new Map();
for (const link of links) if (!unique.has(link.href)) unique.set(link.href, link);

console.log(`pages: ${pages.length}`);
console.log(`static internal links checked: ${files.length} files`);
if (!unique.size) {
  console.log('no dead internal links found');
  process.exit(0);
}
for (const link of [...unique.values()].sort((a, b) => a.href.localeCompare(b.href))) {
  console.log(`DEAD  ${link.href}  ← ${link.file}:${link.line}`);
}
console.log(`\n${unique.size} dead link target(s).`);
process.exit(1);
