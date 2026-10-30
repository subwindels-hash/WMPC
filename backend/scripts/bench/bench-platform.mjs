#!/usr/bin/env node
/**
 * WMPC platform-wide HTTP benchmark (phase 2).
 *
 * Extends bench-http.mjs by covering the authenticated journeys that actually
 * dominate real usage (order history, wallet, notifications, vendor analytics,
 * admin dashboards) with real seeded volumes, plus the public discovery paths.
 * Reports cold (first hit) and warm p50/p95/p99 latency, transfer size and
 * status codes for every endpoint, and saves the raw result JSON so before /
 * after runs can be compared like for like.
 *
 * Usage:
 *   node scripts/bench/bench-platform.mjs --label baseline [--requests 30]
 */
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = 'true';
    else { out[key] = next; i += 1; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const BASE = process.env.BENCH_BASE_URL || 'http://127.0.0.1:5000';
const LABEL = args.label || 'run';
const OUT = args.out || `scripts/bench/results/${LABEL}.json`;
const SAMPLES = Number(args.requests || process.env.BENCH_REQUESTS || 30);
const CONCURRENCY = Number(args.concurrency || process.env.BENCH_CONCURRENCY || 4);

const ACCOUNTS = {
  customer: 'customer@windels.test',
  vendor: 'vendor@windels.test',
  admin: 'admin@windels.test',
  superadmin: 'superadmin@windels.test',
};
const PASSWORD = 'Password123!';

async function login(email) {
  const res = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Tenant-ID': '1' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`login failed for ${email}: ${res.status}`);
  const body = await res.json();
  return body.data.accessToken;
}

// Resolve a real product id from the seeded catalogue instead of hard-coding one
// that may not exist in this dataset (a 404 measures the router, not the query).
const SAMPLE_PRODUCT_ID = await (async () => {
  try {
    const res = await fetch(`${BASE}/api/v1/products?limit=1`, { headers: { 'X-Tenant-ID': '1' } });
    const body = await res.json();
    const first = Array.isArray(body?.data) ? body.data[0] : body?.data?.items?.[0];
    return first?.id ?? 1;
  } catch {
    return 1;
  }
})();

const ENDPOINTS = [
  // ---- Public discovery (also covered by bench-http, kept for context) ----
  { name: 'storefront-homepage', path: '/api/v1/storefront/homepage', auth: null },
  { name: 'storefront-feed', path: '/api/v1/storefront/feed?limit=24', auth: null },
  { name: 'categories', path: '/api/v1/products/categories', auth: null },
  { name: 'product-list', path: '/api/v1/products?page=1&limit=20', auth: null },
  { name: 'product-detail', path: `/api/v1/products/${SAMPLE_PRODUCT_ID}`, auth: null },
  { name: 'search', path: '/api/v1/search?q=wireless&page=1&limit=20', auth: null },
  { name: 'search-unified', path: '/api/v1/search/unified?q=phone&page=1&limit=20', auth: null },
  { name: 'autocomplete', path: '/api/v1/search/autocomplete?q=wire', auth: null },
  { name: 'storefront-top-selling', path: '/api/v1/storefront/top-selling?limit=20', auth: null },
  { name: 'recommendations', path: `/api/v1/storefront/products/${SAMPLE_PRODUCT_ID}/recommendations`, auth: null },

  // ---- Customer journeys ----
  { name: 'orders-page1', path: '/api/v1/orders?page=1&limit=20', auth: 'customer' },
  { name: 'orders-page5', path: '/api/v1/orders?page=5&limit=20', auth: 'customer' },
  { name: 'wallet', path: '/api/v1/wallet', auth: 'customer' },
  { name: 'wallet-transactions', path: '/api/v1/wallet/transactions?page=1&limit=20', auth: 'customer' },
  { name: 'notifications', path: '/api/v1/notifications', auth: 'customer' },
  { name: 'notification-history', path: '/api/v1/notifications/history?limit=20', auth: 'customer' },
  { name: 'notification-preferences', path: '/api/v1/notifications/preferences', auth: 'customer' },
  { name: 'wishlist', path: '/api/v1/wishlist', auth: 'customer' },
  // The cart router is mounted behind the integration service-auth middleware
  // (`/integrations/windels/cart`); the customer-session equivalent benchmarked
  // here is the profile read, which exercises the same tenant resolution path.
  { name: 'customer-profile', path: '/api/v1/users/profile', auth: 'customer' },
  { name: 'realtime-events', path: '/api/v1/realtime/events', auth: 'customer' },
  { name: 'recently-viewed', path: '/api/v1/storefront/recently-viewed', auth: 'customer' },

  // ---- Vendor journeys ----
  { name: 'vendor-store-settings', path: '/api/v1/store/settings', auth: 'vendor' },
  { name: 'vendor-dashboard', path: '/api/v1/analytics/vendor/dashboard', auth: 'vendor' },
  { name: 'vendor-products', path: '/api/v1/products?page=1&limit=20&vendor=me', auth: 'vendor' },
  { name: 'vendor-orders', path: '/api/v1/orders?page=1&limit=20', auth: 'vendor' },
  { name: 'vendor-success-performance', path: '/api/v1/vendor-success/performance', auth: 'vendor' },

  // ---- Admin journeys ----
  { name: 'admin-operations-overview', path: '/api/v1/admin/operations-overview', auth: 'admin' },
  { name: 'admin-system-health', path: '/api/v1/admin/system-health', auth: 'admin' },
  { name: 'admin-permissions', path: '/api/v1/admin/permissions', auth: 'admin' },
  { name: 'admin-settings', path: '/api/v1/admin/settings', auth: 'admin' },
  { name: 'admin-revenue', path: '/api/v1/admin/reports/revenue', auth: 'admin' },
  { name: 'admin-payouts', path: '/api/v1/admin/reports/payouts', auth: 'admin' },
  { name: 'admin-api-usage', path: '/api/v1/admin/api-usage', auth: 'admin' },
  { name: 'admin-audit-log', path: '/api/v1/admin/audit-log?limit=25', auth: 'admin' },
  { name: 'admin-moderation', path: '/api/v1/admin/moderation', auth: 'admin' },
  { name: 'admin-launch-readiness', path: '/api/v1/admin/launch-readiness', auth: 'admin' },
  { name: 'admin-retention', path: '/api/v1/admin/reports/retention', auth: 'admin' },
  { name: 'admin-platform-stats', path: '/api/v1/analytics/admin/stats', auth: 'admin' },
];

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    samples: sorted.length,
    p50Ms: Math.round(percentile(sorted, 50) * 100) / 100,
    p95Ms: Math.round(percentile(sorted, 95) * 100) / 100,
    p99Ms: Math.round(percentile(sorted, 99) * 100) / 100,
    avgMs: Math.round((sum / Math.max(1, sorted.length)) * 100) / 100,
    minMs: Math.round((sorted[0] ?? 0) * 100) / 100,
    maxMs: Math.round((sorted[sorted.length - 1] ?? 0) * 100) / 100,
  };
}

async function hit(endpoint, token) {
  const headers = { 'X-Tenant-ID': '1' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const started = performance.now();
  const res = await fetch(`${BASE}${endpoint.path}`, { headers });
  const body = await res.arrayBuffer();
  return {
    ms: performance.now() - started,
    status: res.status,
    bytes: body.byteLength,
  };
}

async function runPool(items, worker, concurrency) {
  let index = 0;
  const workers = Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (index < items.length) {
      const current = index;
      index += 1;
      await worker(items[current], current);
    }
  });
  await Promise.all(workers);
}

async function main() {
  await mkdir(path.join(root, 'scripts/bench/results'), { recursive: true });
  const tokens = {};
  for (const [role, email] of Object.entries(ACCOUNTS)) {
    try {
      tokens[role] = await login(email);
    } catch (error) {
      console.warn(`⚠️  ${role} login failed: ${error.message}`);
      tokens[role] = null;
    }
  }

  const results = {};
  for (const endpoint of ENDPOINTS) {
    const token = endpoint.auth ? tokens[endpoint.auth] : null;
    if (endpoint.auth && !token) {
      results[endpoint.name] = { skipped: true, reason: 'no token' };
      continue;
    }
    // Cold = very first request after the API has not served this path.
    const cold = await hit(endpoint, token);
    const latencies = [];
    let bytes = 0;
    let errors = 0;
    let status = cold.status;
    const queue = Array.from({ length: SAMPLES }, (_, i) => i);
    await runPool(queue, async () => {
      const sample = await hit(endpoint, token);
      latencies.push(sample.ms);
      bytes += sample.bytes;
      status = sample.status;
      if (sample.status >= 400) errors += 1;
    }, CONCURRENCY);
    results[endpoint.name] = {
      path: endpoint.path,
      status,
      coldMs: Math.round(cold.ms * 100) / 100,
      ...stats(latencies),
      avgBytes: Math.round(bytes / Math.max(1, latencies.length)),
      errorRate: Math.round((errors / Math.max(1, latencies.length)) * 1000) / 1000,
    };
    const row = results[endpoint.name];
    console.log(
      `  ${endpoint.name.padEnd(28)} ${String(row.status).padEnd(4)} cold ${String(row.coldMs).padStart(8)}ms  p50 ${String(row.p50Ms).padStart(7)}ms  p95 ${String(row.p95Ms).padStart(7)}ms  p99 ${String(row.p99Ms).padStart(7)}ms  ${row.avgBytes}B`,
    );
  }

  const file = path.join(root, OUT);
  await writeFile(file, JSON.stringify({ label: LABEL, when: new Date().toISOString(), samples: SAMPLES, concurrency: CONCURRENCY, results }, null, 2));
  console.log(`\n📄 Saved ${file}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
