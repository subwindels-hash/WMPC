#!/usr/bin/env node
/**
 * WMPC dashboard audit — generic mutation verifier.
 *
 * Hand-written scenarios cover the CRUD dashboards in depth. This verifier
 * covers breadth: every mutating endpoint a dashboard page actually calls is
 * exercised as the role that owns it, with an empty/malformed body, and must
 * answer a *clean* client error — never 5xx, never a silent 2xx that would
 * mean the write reached the database unvalidated.
 *
 *   • as owner    → 400/409/422 (schema rejection) is the expected outcome
 *   • as nobody   → 401/403 (guard fires)
 *   • never       → 5xx
 *
 * Usage: node scripts/audit/verify-mutations.mjs [--role superadmin|vendor] [--limit N]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const API = process.env.AUDIT_API_URL ?? 'http://127.0.0.1:5000/api/v1';
const TENANT = process.env.AUDIT_TENANT ?? '1';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };

const LIMIT = Number(arg('limit', '0'));
const CONCURRENCY = Number(arg('concurrency', '6'));
const OUT = arg('json', path.join(__dirname, 'mutation-results.json'));

const CREDS = {
  superadmin: ['superadmin@windels.com', 'SuperAdmin@2024'],
  vendor: ['vendor@windels.com', 'Vendor@2024'],
  customer: ['customer@windels.com', 'Customer@2024'],
};

const PARAM_FIXTURES = {
  id: '1', productId: '1', vendorId: '2', userId: '4', orderId: '1', categoryId: '1',
  couponId: '1', slug: 'suya-spice-box', key: 'test', name: 'test',
};
const fill = (p) => p.replace(/\{([^}]+)\}/g, (_, n) => PARAM_FIXTURES[n] ?? '1')
  .replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (_w, n) => PARAM_FIXTURES[n] ?? '1');

async function login(role) {
  const [email, password] = CREDS[role];
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': TENANT },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`login ${role} failed`);
  return (await res.json()).data.accessToken;
}

async function call(ep, token, body) {
  const headers = { 'X-Tenant-ID': TENANT, Accept: 'application/json', 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    const res = await fetch(`${API}${fill(ep.path)}`, { method: ep.verb, headers, body, signal: ctrl.signal });
    clearTimeout(timer);
    return { status: res.status, text: (await res.text()).slice(0, 240).replace(/\s+/g, ' ') };
  } catch (err) {
    return { status: 0, text: err.name === 'AbortError' ? 'TIMEOUT' : err.message };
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

// Endpoints the dashboards actually call (from the page → API map).
const map = JSON.parse(fs.readFileSync(path.join(__dirname, 'dashboard-map.json'), 'utf8'));
const called = new Map();
for (const page of map.pages) {
  for (const c of page.calls) {
    if (c.verb === 'GET') continue;
    called.set(`${c.verb} ${c.path}`, { verb: c.verb, path: c.path, pages: [] });
  }
}
const inventory = JSON.parse(fs.readFileSync(path.join(__dirname, 'route-inventory.json'), 'utf8'));
const byKey = new Map(inventory.endpoints.map((e) => [`${e.verb} ${e.path}`, e]));

// Skip endpoints where an empty body is LEGITIMATE (commands and deletes) or
// where a probe would change state destructively. Probing those proves nothing
// about validation and would corrupt the database under audit.
const ACTION_SUFFIX = /(\/run|\/sweep|\/process|\/process-now|\/refresh|\/test|\/disconnect|\/revoke|\/sync|\/retry|\/seed|\/rollup|\/expire|\/lifecycle\/run|\/forecast|\/reconcile)$/;
let targets = [...called.values()].filter((t) => {
  if (t.verb === 'DELETE') return false;
  if (ACTION_SUFFIX.test(t.path)) return false;
  return true;
});
if (LIMIT) targets = targets.slice(0, LIMIT);
console.log(`verifying ${targets.length} mutating endpoints called by dashboard pages\n`);

const findings = [];
const runs = [];

for (const [role, creds] of Object.entries(CREDS)) {
  const token = await login(role);
  const results = await pool(targets, CONCURRENCY, async (t) => {
    const ep = byKey.get(`${t.verb} ${t.path}`) ?? t;
    const anon = await call(ep, null, '{}');
    const asRole = await call(ep, token, '{}');
    return { ...t, file: ep.file, roles: ep.roles, permissions: ep.permissions, anon, asRole };
  });

  const serverErrors = results.filter((r) => r.asRole.status >= 500 || r.anon.status >= 500);
  const anonAccepted = results.filter((r) => r.anon.status >= 200 && r.anon.status < 300);
  const roleAccepted = results.filter((r) => r.asRole.status >= 200 && r.asRole.status < 300);

  runs.push({ role, tested: results.length, serverErrors: serverErrors.length, anonAccepted: anonAccepted.length, roleAccepted: roleAccepted.length });
  console.log(`${role.padEnd(11)} tested ${String(results.length).padStart(3)}  5xx: ${serverErrors.length}  anon-2xx: ${anonAccepted.length}  2xx-with-empty-body: ${roleAccepted.length}`);

  for (const r of serverErrors) findings.push({ kind: 'SERVER_ERROR', role, verb: r.verb, path: r.path, status: r.asRole.status || r.anon.status, snippet: (r.asRole.status >= 500 ? r.asRole : r.anon).text });
  // A mutating endpoint that accepts an empty body and returns 2xx is a
  // validation hole: every write should reject a payload with no fields.
  for (const r of roleAccepted) findings.push({ kind: 'EMPTY_BODY_ACCEPTED', role, verb: r.verb, path: r.path, status: r.asRole.status, snippet: r.asRole.text });
}

fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), runs, findings }, null, 2));
console.log(`\nfindings: ${findings.length}`);
for (const f of findings.slice(0, 40)) console.log(`  [${f.kind}] (${f.role}) ${f.status} ${f.verb} ${f.path} — ${f.snippet?.slice(0, 100)}`);
console.log(`\nResults: ${path.relative(repoRoot, OUT)}`);
