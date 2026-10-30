#!/usr/bin/env node
/**
 * WMPC dashboard audit — page smoke prober.
 *
 * Enumerates every App Router page (page.tsx) and requests it from the running
 * Next.js server, reporting anything that is not a success/redirect and any
 * body that looks like a crash or a client-side error boundary.
 *
 * Usage: node scripts/audit/probe-pages.mjs [--base http://127.0.0.1:3000]
 *                                          [--only dashboard|vendor|admin|all]
 *                                          [--concurrency 6] [--json out]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const appDir = path.join(repoRoot, 'frontend/src/app');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };

const BASE = arg('base', 'http://127.0.0.1:3000');
const ONLY = arg('only', 'all');
const CONCURRENCY = Number(arg('concurrency', '5'));
const OUT = arg('json', path.join(__dirname, 'page-results.json'));

/** Map a page.tsx path to a URL, substituting fixtures for dynamic segments. */
const SEGMENT_FIXTURES = { id: '1', vendorId: '2', productId: '5', orderId: '1', service: 'airtime', token: 'abc' };

function collect(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, acc);
    else if (entry.name === 'page.tsx' || entry.name === 'page.ts') acc.push(full);
  }
  return acc;
}

const pages = collect(appDir).map((file) => {
  let route = '/' + path.relative(appDir, path.dirname(file)).split(path.sep).join('/');
  route = route.replace(/\/\(([^)]+)\)/g, ''); // route groups
  route = route.replace(/\/\[\[?\.{0,3}([^\]]+)\]\]?/g, (_, name) => {
    const key = name.replace(/^\.{3}/, '');
    return `/${SEGMENT_FIXTURES[key] ?? '1'}`;
  });
  return route.replace(/\/$/, '') || '/';
});

const filtered = ONLY === 'all'
  ? pages
  : pages.filter((p) => p.startsWith(`/${ONLY}`));

const seen = new Set();
const targets = filtered.filter((p) => (seen.has(p) ? false : (seen.add(p), true)));

// The HTTP status is authoritative. Text heuristics are unreliable here: the
// App Router serialises the not-found boundary into the RSC payload of EVERY
// page, so grepping for "This page could not be found" flags the whole site.
// Only markers that mean the server actually rendered a crash page are used.
function looksBroken(status, body) {
  if (status >= 400) return `HTTP ${status}`;
  if (/<title>Application error:<\/title>/i.test(body)) return 'error boundary';
  if (/data-nextjs-error|__next_error__/.test(body)) return 'next error page';
  return null;
}

async function probe(route) {
  const started = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90000);
    const res = await fetch(`${BASE}${route}`, { redirect: 'manual', signal: ctrl.signal });
    clearTimeout(timer);
    const body = await res.text();
    const problem = looksBroken(res.status, body);
    return { route, status: res.status, ms: Date.now() - started, problem, title: body.match(/<title>([^<]*)<\/title>/)?.[1] ?? null };
  } catch (err) {
    return { route, status: 0, ms: Date.now() - started, problem: err.name === 'AbortError' ? 'TIMEOUT' : err.message };
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

console.log(`probing ${targets.length} pages against ${BASE} …`);
const results = await pool(targets, CONCURRENCY, probe);

const counts = results.reduce((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), base: BASE, counts, results }, null, 2));

console.log('status counts:', JSON.stringify(counts));
const broken = results.filter((r) => r.problem);
console.log(`\nPROBLEM PAGES: ${broken.length}`);
for (const b of broken) console.log(`  ${String(b.status).padEnd(4)} ${b.route.padEnd(60)} ${b.problem}`);
console.log(`\nResults: ${path.relative(repoRoot, OUT)}`);
