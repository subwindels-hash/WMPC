#!/usr/bin/env node
/**
 * WMPC — HTTP benchmark harness.
 *
 * Measures real server response times for the journeys the platform is judged
 * on: catalog browse/search, product detail, storefront, authenticated order
 * history, notifications, wallet, vendor and admin dashboards.
 *
 * Reports p50/p95/p99 per endpoint plus throughput, so before/after claims are
 * backed by numbers rather than impressions.
 *
 * Usage:
 *   node scripts/perf/bench-api.mjs --label baseline
 *   BASE_URL=http://127.0.0.1:5000 node scripts/perf/bench-api.mjs --label after --duration 6
 *
 * Options:
 *   --label <name>     tag written into the results file (default "run")
 *   --duration <sec>   per-endpoint sampling window (default 5)
 *   --concurrency <n>  parallel workers per endpoint (default 8)
 *   --only <substr>    run only endpoints whose name contains substr
 *   --out <dir>        results directory (default docs/perf/results)
 *   --no-auth          skip endpoints requiring a session
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const flag = (name) => args.includes(`--${name}`);

const BASE_URL = process.env.BENCH_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:5000';
const LABEL = argOf('label', 'run');
const DURATION_MS = Number(argOf('duration', '5')) * 1000;
const CONCURRENCY = Number(argOf('concurrency', '8'));
const ONLY = argOf('only', '');
const OUT_DIR = path.resolve(repoRoot, argOf('out', 'docs/perf/results'));
const TENANT = process.env.BENCH_TENANT || '1';
const SKIP_AUTH = flag('no-auth');

// Warm the connection pool before sampling so the first request's TCP/TLS setup
// is not counted as steady-state latency.
async function prime(url, headers) {
  try {
    await fetch(url, { headers });
    await fetch(url, { headers });
  } catch {
    /* endpoint may legitimately fail before auth; sampling records that */
  }
}

// Tokens are cached on disk so repeated benchmark runs do not exhaust the
// auth rate limiter (20 attempts / 15 min per email+IP) that protects logins.
const TOKEN_CACHE = path.join(OUT_DIR, '.tokens.json');

async function cachedLogin(email, password) {
  try {
    const cache = JSON.parse(await fs.readFile(TOKEN_CACHE, 'utf8'));
    const hit = cache[`${BASE_URL}|${email}`];
    if (hit && Date.now() - hit.at < 8 * 60 * 1000) return hit.token;
  } catch {
    /* no cache yet */
  }
  const token = await login(email, password);
  if (token) {
    let cache = {};
    try {
      cache = JSON.parse(await fs.readFile(TOKEN_CACHE, 'utf8'));
    } catch {
      /* first run */
    }
    cache[`${BASE_URL}|${email}`] = { token, at: Date.now() };
    await fs.mkdir(OUT_DIR, { recursive: true });
    await fs.writeFile(TOKEN_CACHE, JSON.stringify(cache));
  }
  return token;
}

async function login(email, password) {
  const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': TENANT },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) return null;
  const body = await res.json();
  return body?.data?.accessToken ?? body?.data?.tokens?.accessToken ?? null;
}

function pct(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function measure({ name, path: urlPath, headers = {}, method = 'GET', body }) {
  const url = `${BASE_URL}${urlPath}`;
  const hdrs = { 'X-Tenant-ID': TENANT, ...headers };
  await prime(url, hdrs);

  const samples = [];
  let errors = 0;
  let bytes = 0;
  const deadline = Date.now() + DURATION_MS;

  async function worker() {
    while (Date.now() < deadline) {
      const start = process.hrtime.bigint();
      try {
        const res = await fetch(url, { method, headers: hdrs, body });
        await res.arrayBuffer();
        const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
        if (!res.ok) errors += 1;
        else {
          samples.push(elapsed);
          bytes += Number(res.headers.get('content-length') || 0);
        }
      } catch {
        errors += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  samples.sort((a, b) => a - b);
  const total = samples.length + errors;
  return {
    name,
    path: urlPath,
    requests: total,
    errors,
    rps: Number((total / (DURATION_MS / 1000)).toFixed(1)),
    p50: Number(pct(samples, 50).toFixed(1)),
    p95: Number(pct(samples, 95).toFixed(1)),
    p99: Number(pct(samples, 99).toFixed(1)),
    mean: Number((samples.reduce((a, b) => a + b, 0) / (samples.length || 1)).toFixed(1)),
    max: Number((samples[samples.length - 1] ?? 0).toFixed(1)),
  };
}

const PUBLIC_ENDPOINTS = [
  { name: 'health', path: '/health' },
  { name: 'homepage-config', path: '/api/v1/storefront/homepage' },
  { name: 'categories', path: '/api/v1/products/categories' },
  { name: 'catalog-page-1', path: '/api/v1/products?limit=24&page=1' },
  { name: 'catalog-page-8', path: '/api/v1/products?limit=24&page=8' },
  { name: 'catalog-category', path: '/api/v1/products?limit=24&categoryId=6' },
  { name: 'catalog-price-filter', path: '/api/v1/products?limit=24&minPrice=500&maxPrice=20000' },
  { name: 'catalog-search-q', path: '/api/v1/products?limit=24&search=Load%20Product%2012' },
  { name: 'product-detail', path: '/api/v1/products/101' },
  { name: 'storefront-feed', path: '/api/v1/storefront/feed?limit=24' },
  { name: 'search', path: '/api/v1/search?q=load&limit=24' },
  { name: 'search-trending', path: '/api/v1/search/trending' },
  { name: 'autocomplete', path: '/api/v1/search/autocomplete?q=load' },
  { name: 'currency-rates', path: '/api/v1/currency/rates' },
  { name: 'announcement-bar', path: '/api/v1/announcements/bar' },
  { name: 'livestreams', path: '/api/v1/livestreams' },
  { name: 'subscription-plans', path: '/api/v1/subscriptions/plans' },
  { name: 'countries', path: '/api/v1/locations/countries' },
  { name: 'blog-posts', path: '/api/v1/blog/posts?limit=9' },
];

const AUTH_ENDPOINTS = [
  { name: 'auth-me', path: '/api/v1/auth/me' },
  { name: 'profile', path: '/api/v1/users/profile' },
  { name: 'orders-mine', path: '/api/v1/orders?limit=20' },
  { name: 'notifications', path: '/api/v1/notifications?limit=20' },
  { name: 'wallet', path: '/api/v1/wallet' },
  { name: 'wallet-transactions', path: '/api/v1/wallet/transactions?limit=20' },
  { name: 'wishlist', path: '/api/v1/wishlist' },
  { name: 'realtime-events', path: '/api/v1/realtime/events?after=0&limit=50' },
];

const VENDOR_ENDPOINTS = [
  { name: 'vendor-dashboard', path: '/api/v1/analytics/vendor/dashboard' },
  { name: 'vendor-streams', path: '/api/v1/livestreams/vendor/my' },
  { name: 'vendor-settlement-dash', path: '/api/v1/vendor-settlements/dashboard' },
];

const ADMIN_ENDPOINTS = [
  { name: 'admin-stats', path: '/api/v1/admin/stats' },
  { name: 'admin-financial', path: '/api/v1/admin/financial-overview' },
  { name: 'admin-accounts', path: '/api/v1/admin/accounts?limit=20' },
  { name: 'admin-revenue-guardian', path: '/api/v1/revenue-guardian/dashboard' },
];

const results = { label: LABEL, baseUrl: BASE_URL, startedAt: new Date().toISOString(), concurrency: CONCURRENCY, durationMs: DURATION_MS, endpoints: [] };

const matches = (e) => !ONLY || e.name.includes(ONLY);

for (const ep of PUBLIC_ENDPOINTS.filter(matches)) {
  process.stdout.write(`  ${ep.name.padEnd(24)} `);
  const r = await measure(ep);
  console.log(`p50 ${String(r.p50).padStart(7)}ms  p95 ${String(r.p95).padStart(7)}ms  p99 ${String(r.p99).padStart(7)}ms  ${String(r.rps).padStart(6)} rps  err ${r.errors}`);
  results.endpoints.push({ ...r, scope: 'public' });
}

if (!SKIP_AUTH) {
  const customer = await cachedLogin('customer@windels.com', 'Customer@2024');
  const vendor = await cachedLogin('vendor@windels.com', 'Vendor@2024');
  const admin = await cachedLogin('superadmin@windels.com', 'SuperAdmin@2024');

  for (const [label, list, token] of [
    ['customer', AUTH_ENDPOINTS, customer],
    ['vendor', VENDOR_ENDPOINTS, vendor],
    ['admin', ADMIN_ENDPOINTS, admin],
  ]) {
    if (!token) {
      console.log(`  (skipping ${label} endpoints — login failed)`);
      continue;
    }
    for (const ep of list.filter(matches)) {
      process.stdout.write(`  ${ep.name.padEnd(24)} `);
      const r = await measure({ ...ep, headers: { Authorization: `Bearer ${token}` } });
      console.log(`p50 ${String(r.p50).padStart(7)}ms  p95 ${String(r.p95).padStart(7)}ms  p99 ${String(r.p99).padStart(7)}ms  ${String(r.rps).padStart(6)} rps  err ${r.errors}`);
      results.endpoints.push({ ...r, scope: label });
    }
  }
}

results.finishedAt = new Date().toISOString();
await fs.mkdir(OUT_DIR, { recursive: true });
const file = path.join(OUT_DIR, `${LABEL}.json`);
await fs.writeFile(file, JSON.stringify(results, null, 2));
console.log(`\nSaved ${file}`);
