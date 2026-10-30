#!/usr/bin/env node
/**
 * WMPC dashboard audit — authenticated API prober.
 *
 * Logs in as each seeded role, then GETs every endpoint from the route
 * inventory and classifies the outcome. Server errors, timeouts and
 * authenticated-but-401 responses are the signals that a dashboard panel
 * cannot load its data.
 *
 * Usage:
 *   node scripts/audit/probe-api.mjs [--role superadmin|vendor|customer|delivery|all]
 *                                   [--limit N] [--prefix /admin] [--concurrency 8]
 *                                   [--out scripts/audit/probe-results.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const API = process.env.AUDIT_API_URL ?? 'http://127.0.0.1:5000/api/v1';
const TENANT = process.env.AUDIT_TENANT ?? '1';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : dflt;
};
const ROLE = arg('role', 'all');
const LIMIT = Number(arg('limit', '0'));
const PREFIX = arg('prefix', '');
const CONCURRENCY = Number(arg('concurrency', '6'));
const OUT = arg('out', path.join(__dirname, 'probe-results.json'));
const TIMEOUT_MS = Number(arg('timeout', '20000'));

const CREDS = {
  superadmin: ['superadmin@windels.com', 'SuperAdmin@2024'],
  vendor: ['vendor@windels.com', 'Vendor@2024'],
  customer: ['customer@windels.com', 'Customer@2024'],
  delivery: ['delivery@windels.com', 'Delivery@2024'],
};

// Path params that must be substituted for a probe to reach the handler.
// Values are chosen from seeded fixtures; a 404 here means "no fixture for
// this subject", not a broken endpoint, so those are reported separately.
const PARAM_FIXTURES = {
  id: '1',
  productId: '5',
  vendorId: '2',
  userId: '4',
  orderId: '1',
  categoryId: '1',
  couponId: '1',
  campaignId: '1',
  slug: 'suya-spice-box',
  code: 'WELCOME10',
  tenantId: '1',
  vendor_id: '2',
  sku: 'SKU-1',
  key: 'test',
  name: 'test',
  type: 'all',
  role: 'VENDOR',
  status: 'ACTIVE',
  kind: 'all',
};

async function login(role) {
  const [email, password] = CREDS[role];
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': TENANT },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.data?.accessToken) {
    throw new Error(`login failed for ${role}: ${res.status} ${JSON.stringify(body).slice(0, 200)}`);
  }
  return body.data.accessToken;
}

// Routes are declared with Express `:param` syntax; a few documents use
// `{param}`. Both must be substituted or the probe sends a literal ':id' and
// invents 500s that no real dashboard link would trigger.
function fillParams(p) {
  return p
    .replace(/\{([^}]+)\}/g, (_, n) => PARAM_FIXTURES[n] ?? '1')
    .replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (whole, n) => PARAM_FIXTURES[n] ?? '1');
}

function classify(status, latency, bodyText) {
  if (status >= 500) return 'SERVER_ERR';
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status >= 400) return 'CLIENT_ERR';
  return 'OK';
}

async function probeOne(token, ep) {
  const url = `${API}${fillParams(ep.path)}`;
  const started = Date.now();
  let status = 0;
  let bodyText = '';
  let failure = null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, 'X-Tenant-ID': TENANT, Accept: 'application/json' },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    status = res.status;
    bodyText = (await res.text()).slice(0, 600);
  } catch (err) {
    failure = err.name === 'AbortError' ? 'TIMEOUT' : err.message;
  }
  const latency = Date.now() - started;
  const kind = failure ? failure : classify(status, latency, bodyText);
  return {
    verb: ep.verb,
    path: ep.path,
    file: ep.file,
    roles: ep.roles,
    status,
    latency,
    kind,
    failure,
    snippet: failure ? null : bodyText.replace(/\s+/g, ' ').slice(0, 300),
  };
}

async function pool(items, n, fn) {
  const results = new Array(items.length);
  let idx = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (idx < items.length) {
        const i = idx++;
        results[i] = await fn(items[i], i);
      }
    }),
  );
  return results;
}

const inventory = JSON.parse(fs.readFileSync(path.join(__dirname, 'route-inventory.json'), 'utf8'));
let targets = inventory.endpoints.filter((e) => e.verb === 'GET');
if (PREFIX) targets = targets.filter((e) => e.path.startsWith(PREFIX));
if (LIMIT) targets = targets.slice(0, LIMIT);

const roles = ROLE === 'all' ? Object.keys(CREDS) : [ROLE];
const allRuns = [];

for (const role of roles) {
  const token = await login(role);
  const results = await pool(targets, CONCURRENCY, (ep) => probeOne(token, ep));
  const counts = results.reduce((acc, r) => ((acc[r.kind] = (acc[r.kind] ?? 0) + 1), acc), {});
  allRuns.push({ role, counts, results });
  console.log(`${role.padEnd(11)} ${JSON.stringify(counts)}`);
}

fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), api: API, runs: allRuns }, null, 2));

const problems = allRuns.flatMap((run) =>
  run.results
    .filter((r) => ['SERVER_ERR', 'TIMEOUT', 'UNAUTHENTICATED'].includes(r.kind))
    .map((r) => ({ role: run.role, ...r })),
);
console.log(`\nProblem probes (5xx / timeout / 401-with-token): ${problems.length}`);
const seen = new Set();
for (const p of problems) {
  const key = `${p.path}|${p.kind}`;
  if (seen.has(key)) continue;
  seen.add(key);
  console.log(`  [${p.role}] ${p.kind} ${p.status} GET ${p.path} — ${p.snippet?.slice(0, 120) ?? p.failure}`);
}
console.log(`\nFull results: ${path.relative(repoRoot, OUT)}`);
