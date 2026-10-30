#!/usr/bin/env node
/**
 * WMPC dashboard audit — permission matrix.
 *
 * For every endpoint the inventory says is protected, asserts the guard that
 * protects it actually fires:
 *
 *   A. authentication — with no token, a protected endpoint must never answer 2xx.
 *   B. role gate      — with a CUSTOMER token, a route restricted to
 *                       ADMIN/VENDOR/etc must answer 403 (never 2xx, never 400:
 *                       requireRoles runs as middleware, before body validation).
 *
 * Progresses are reported per class so a regression names the exact route.
 *
 * Usage:
 *   node scripts/audit/probe-permissions.mjs [--mode auth|role|all]
 *                                            [--prefix /admin] [--limit N]
 *                                            [--concurrency 8] [--json out]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API = process.env.AUDIT_API_URL ?? 'http://127.0.0.1:5000/api/v1';
const TENANT = process.env.AUDIT_TENANT ?? '1';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };

const MODE = arg('mode', 'all');
const PREFIX = arg('prefix', '');
const LIMIT = Number(arg('limit', '0'));
const CONCURRENCY = Number(arg('concurrency', '8'));
const OUT = arg('json', path.join(__dirname, 'permission-results.json'));
const TIMEOUT_MS = Number(arg('timeout', '25000'));

const PARAM_FIXTURES = {
  id: '1', productId: '5', vendorId: '2', userId: '4', orderId: '1', categoryId: '1',
  couponId: '1', campaignId: '1', slug: 'suya-spice-box', code: 'WELCOME10', tenantId: '1',
  vendor_id: '2', sku: 'SKU-1', key: 'test', name: 'test', role: 'VENDOR', ref: '1',
};

function fillParams(p) {
  return p
    .replace(/\{([^}]+)\}/g, (_, n) => PARAM_FIXTURES[n] ?? '1')
    .replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (_w, n) => PARAM_FIXTURES[n] ?? '1');
}

async function login(email, password) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': TENANT },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`login ${email}: ${res.status}`);
  return body.data.accessToken;
}

async function call(ep, token) {
  const headers = { 'X-Tenant-ID': TENANT, Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const init = { method: ep.verb, headers };
  if (!['GET', 'DELETE', 'HEAD'].includes(ep.verb)) {
    headers['Content-Type'] = 'application/json';
    init.body = '{}';
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    const res = await fetch(`${API}${fillParams(ep.path)}`, { ...init, signal: ctrl.signal });
    clearTimeout(timer);
    const text = (await res.text()).slice(0, 300);
    return { status: res.status, text: text.replace(/\s+/g, ' ') };
  } catch (err) {
    return { status: 0, text: err.name === 'AbortError' ? 'TIMEOUT' : String(err.message) };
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

const inventory = JSON.parse(fs.readFileSync(path.join(__dirname, 'route-inventory.json'), 'utf8'));
let endpoints = inventory.endpoints;
if (PREFIX) endpoints = endpoints.filter((e) => e.path.startsWith(PREFIX));
if (LIMIT) endpoints = endpoints.slice(0, LIMIT);

const findings = [];
const runs = [];

// ---- A. authentication -------------------------------------------------
if (MODE === 'all' || MODE === 'auth') {
  const protectedEps = endpoints.filter((e) => e.auth === 'required');
  const results = await pool(protectedEps, CONCURRENCY, async (ep) => {
    const r = await call(ep, null);
    return { ...ep, ...r };
  });
  const leaks = results.filter((r) => r.status >= 200 && r.status < 300);
  runs.push({ check: 'authentication', tested: results.length, failures: leaks.length });
  console.log(`authentication: ${results.length} protected endpoints, ${leaks.length} answered 2xx without a token`);
  for (const l of leaks) findings.push({ check: 'AUTH_LEAK', verb: l.verb, path: l.path, file: l.file, status: l.status, snippet: l.text });
}

// ---- B. role gate ------------------------------------------------------
if (MODE === 'all' || MODE === 'role') {
  const customerToken = await login('customer@windels.com', 'Customer@2024');
  const gated = endpoints.filter((e) => e.roles && !e.roles.includes('CUSTOMER'));
  const results = await pool(gated, CONCURRENCY, async (ep) => {
    const r = await call(ep, customerToken);
    return { ...ep, ...r };
  });
  // A working middleware chain yields 403 for a customer. 2xx means the gate
  // is missing; 400/404 means the request reached business logic or a router
  // that should have rejected the role outright.
  const wrong = results.filter((r) => r.status !== 403);
  runs.push({ check: 'role-gate', tested: results.length, failures: wrong.length });
  console.log(`role gate:      ${results.length} role-restricted endpoints, ${wrong.length} did not return 403 for a CUSTOMER`);
  const grouped = wrong.reduce((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
  console.log('  status breakdown:', JSON.stringify(grouped));
  for (const w of wrong) findings.push({ check: 'ROLE_GATE', verb: w.verb, path: w.path, file: w.file, roles: w.roles, status: w.status, snippet: w.text });
}

// ---- C. granular permission gate --------------------------------------
// requirePermission('products','create') is enforced from the RBAC tables. A
// CUSTOMER holds none of these, so the endpoint must answer 403; a 2xx means
// the permission check is not wired for that route.
if (MODE === 'all' || MODE === 'permission') {
  const permissionToken = await login('customer@windels.com', 'Customer@2024');
  const gated = endpoints.filter((e) => Array.isArray(e.permissions) && e.permissions.length === 2);
  const results = await pool(gated, CONCURRENCY, async (ep) => {
    const r = await call(ep, permissionToken);
    return { ...ep, ...r };
  });
  // 404 is acceptable for a permission-gated read of a missing fixture only
  // when it did NOT reach the handler; requirePermission runs as middleware,
  // so anything other than 403 means the gate did not fire.
  const wrong = results.filter((r) => r.status !== 403);
  runs.push({ check: 'permission-gate', tested: results.length, failures: wrong.length });
  console.log(`permission gate: ${results.length} permission-restricted endpoints, ${wrong.length} did not return 403 for a CUSTOMER`);
  const grouped = wrong.reduce((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
  console.log('  status breakdown:', JSON.stringify(grouped));
  for (const w of wrong) findings.push({ check: 'PERMISSION_GATE', verb: w.verb, path: w.path, file: w.file, permissions: w.permissions, status: w.status, snippet: w.text });
}

fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), runs, findings }, null, 2));
console.log(`\nfindings: ${findings.length}`);
const seen = new Set();
for (const f of findings) {
  const k = `${f.check}|${f.verb}|${f.path}`;
  if (seen.has(k)) continue;
  seen.add(k);
  console.log(`  [${f.check}] ${f.status} ${f.verb} ${f.path}${f.roles ? ` (roles: ${f.roles.join(',')})` : ''} — ${f.snippet?.slice(0, 110)}`);
}
console.log(`\nResults: ${path.relative(path.resolve(__dirname, '../..'), OUT)}`);
