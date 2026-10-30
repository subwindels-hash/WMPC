#!/usr/bin/env node
/**
 * WMPC backend HTTP benchmark harness.
 *
 * Measures latency percentiles (p50/p95/p99), throughput, error rate and
 * transfer size for the platform's highest-traffic public journeys. Cold
 * (first request per endpoint) and warm statistics are reported separately,
 * mirroring how real users hit a freshly started API vs. a warm one.
 *
 * Usage:
 *   node scripts/bench/bench-http.mjs --label baseline --out scripts/bench/results/baseline.json
 *
 * Requires the API to be listening (default http://127.0.0.1:5000) and the
 * benchmark dataset from seed-bench.mjs to be loaded.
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
    if (next === undefined || next.startsWith('--')) {
      out[key] = 'true';
    } else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const BASE = process.env.BENCH_BASE_URL || 'http://127.0.0.1:5000';
const LABEL = args.label || 'run';
const OUT = args.out || `scripts/bench/results/${LABEL}.json`;
const WARM_REQUESTS = Number(args.requests || process.env.BENCH_REQUESTS || 100);
const CONCURRENCY = Number(args.concurrency || process.env.BENCH_CONCURRENCY || 8);
const TENANT_ID = args.tenant || '1';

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
  { name: 'health', path: '/health', tenant: false },
  { name: 'categories', path: '/api/v1/products/categories', tenant: true },
  { name: 'storefront-feed', path: '/api/v1/storefront/feed?limit=24', tenant: true },
  { name: 'product-list', path: '/api/v1/products?page=1&limit=20', tenant: true },
  { name: 'product-list-page3', path: '/api/v1/products?page=3&limit=20', tenant: true },
  { name: 'product-detail', path: `/api/v1/products/${SAMPLE_PRODUCT_ID}`, tenant: true },
  { name: 'search-keyword', path: '/api/v1/search?q=wireless&page=1&limit=20', tenant: true },
  { name: 'search-keyword-2', path: '/api/v1/search?q=laptop&page=1&limit=20', tenant: true },
  { name: 'search-broad', path: '/api/v1/search?q=premium&page=1&limit=20', tenant: true },
  { name: 'search-unified', path: '/api/v1/search/unified?q=phone&page=1&limit=20', tenant: true },
  { name: 'top-selling', path: '/api/v1/storefront/top-selling?limit=20', tenant: true },
  { name: 'categories-no-tenant', path: '/api/v1/products/categories', tenant: false },
];

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function stats(latencies, bytes) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const total = sorted.length;
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    samples: total,
    minMs: sorted[0] ?? 0,
    p50Ms: Math.round(percentile(sorted, 50) * 100) / 100,
    p95Ms: Math.round(percentile(sorted, 95) * 100) / 100,
    p99Ms: Math.round(percentile(sorted, 99) * 100) / 100,
    maxMs: sorted[sorted.length - 1] ?? 0,
    avgMs: Math.round((sum / Math.max(1, total)) * 100) / 100,
    avgBytes: Math.round(bytes / Math.max(1, total)),
  };
}

async function hit(endpoint) {
  const headers = endpoint.tenant && TENANT_ID ? { 'X-Tenant-ID': TENANT_ID } : {};
  const start = performance.now();
  const res = await fetch(`${BASE}${endpoint.path}`, { headers });
  const body = await res.arrayBuffer();
  const latency = performance.now() - start;
  return { latency, status: res.status, bytes: body.byteLength, ok: res.ok };
}

async function benchmark(endpoint) {
  // Cold: single pristine request against an un-warmed code/DB/cache path.
  let cold = null;
  try {
    cold = await hit(endpoint);
  } catch (err) {
    cold = { latency: 0, status: 0, bytes: 0, ok: false, error: String(err) };
  }

  const latencies = [];
  const bytes = [];
  let errors = 0;
  let statuses = {};
  let inflight = 0;
  let next = 0;
  async function worker() {
    while (next < WARM_REQUESTS) {
      const index = next++;
      inflight++;
      try {
        const r = await hit(endpoint);
        if (!r.ok) errors += 1;
        statuses[r.status] = (statuses[r.status] || 0) + 1;
        latencies[index] = r.latency;
        bytes[index] = r.bytes;
      } catch (err) {
        errors += 1;
        statuses.ERR = (statuses.ERR || 0) + 1;
        latencies[index] = 0;
        bytes[index] = 0;
        console.warn(`  ! ${endpoint.name} request failed: ${String(err)}`);
      } finally {
        inflight--;
      }
    }
  }
  const warmStart = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const wallMs = performance.now() - warmStart;
  const warm = stats(latencies.filter((n) => n > 0), bytes.reduce((a, b) => a + b, 0));
  return {
    endpoint: endpoint.name,
    path: endpoint.path,
    tenantHeader: endpoint.tenant,
    cold: {
      status: cold.status,
      ok: cold.ok,
      latencyMs: Math.round(cold.latency * 100) / 100,
      bytes: cold.bytes,
      error: cold.error || null,
    },
    warm: { ...warm, rps: Math.round((WARM_REQUESTS / Math.max(1, wallMs)) * 1000) },
    errors,
    statuses,
  };
}

async function main() {
  // Wait for the API to be reachable.
  for (let i = 0; i < 30; i += 1) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) break;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log(`🏁 Benchmark "${LABEL}" — ${WARM_REQUESTS} warm requests × ${CONCURRENCY} concurrency per endpoint`);
  const results = [];
  for (const endpoint of ENDPOINTS) {
    const result = await benchmark(endpoint);
    results.push(result);
    console.log(
      `  ${endpoint.name.padEnd(22)} cold ${String(result.cold.latencyMs).padStart(8)}ms  warm p50 ${String(result.warm.p50Ms).padStart(7)}ms  p95 ${String(result.warm.p95Ms).padStart(7)}ms  p99 ${String(result.warm.p99Ms).padStart(7)}ms  ${result.warm.rps} rps  ${(result.warm.avgBytes / 1024).toFixed(1)} KiB`,
    );
  }
  const payload = {
    label: LABEL,
    timestamp: new Date().toISOString(),
    baseUrl: BASE,
    warmRequests: WARM_REQUESTS,
    concurrency: CONCURRENCY,
    node: process.version,
    results,
  };
  const outPath = path.isAbsolute(OUT) ? OUT : path.join(root, OUT);
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(payload, null, 2));
  console.log(`\n📄 Saved ${outPath}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
