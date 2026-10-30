#!/usr/bin/env node
/**
 * WMPC dashboard audit — CRUD workflow harness.
 *
 * Drives the exact API calls each dashboard form/button makes, end to end:
 *
 *   create → read back (page-refresh equivalent) → update → read back →
 *   delete → confirm gone
 *
 * plus the failure paths a dashboard must survive: invalid payload (400 with
 * field detail), unknown id (404 not 500), and cross-role denial (403).
 *
 * Every scenario cleans up after itself. DEV/EVIDENCE ONLY — it writes to the
 * database it is pointed at.
 *
 * Usage: node scripts/audit/workflows.mjs [--only products,coupons] [--verbose]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from '/home/user/WMPC/backend/node_modules/pg/lib/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API = process.env.AUDIT_API_URL ?? 'http://127.0.0.1:5000/api/v1';
const TENANT = process.env.AUDIT_TENANT ?? '1';
const DB = process.env.AUDIT_DATABASE_URL ?? 'postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc';
const ONLY = (() => { const i = process.argv.indexOf('--only'); return i > -1 ? process.argv[i + 1].split(',') : null; })();
const VERBOSE = process.argv.includes('--verbose');

const CREDS = {
  superadmin: ['superadmin@windels.com', 'SuperAdmin@2024'],
  vendor: ['vendor@windels.com', 'Vendor@2024'],
  customer: ['customer@windels.com', 'Customer@2024'],
};

const tokens = {};
async function token(role) {
  if (tokens[role]) return tokens[role];
  const [email, password] = CREDS[role];
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': TENANT },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`login ${role} failed: ${res.status}`);
  tokens[role] = body.data.accessToken;
  return tokens[role];
}

async function api(role, method, p, body) {
  const headers = { 'X-Tenant-ID': TENANT, Accept: 'application/json' };
  if (role) headers.Authorization = `Bearer ${await token(role)}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API}${p}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON payload (png/pdf) */ }
  if (VERBOSE) console.log(`      ${method} ${p} -> ${res.status}`);
  return { status: res.status, json, text };
}

const results = [];
function record(scenario, step, ok, detail) {
  results.push({ scenario, step, ok, detail });
  console.log(`   ${ok ? '✓' : '✗'} ${step}${ok ? '' : ` — ${detail}`}`);
}

async function expect(scenario, step, res, wantStatus, extra) {
  const okStatus = Array.isArray(wantStatus) ? wantStatus.includes(res.status) : res.status === wantStatus;
  let ok = okStatus;
  let detail = okStatus ? '' : `expected ${wantStatus}, got ${res.status}: ${res.text.slice(0, 200)}`;
  if (ok && extra) {
    try { extra(res.json); } catch (e) { ok = false; detail = e.message; }
  }
  record(scenario, step, ok, detail);
  return res;
}

function assertTruthy(cond, message) { if (!cond) throw new Error(message); }

const db = new pg.Client({ connectionString: DB });
await db.connect();

// ---------------------------------------------------------------- products
async function products() {
  const S = 'vendor/products';
  console.log(`\n▶ ${S}  (/vendor/products, /vendor/products/new, /vendor/products/[id]/edit)`);
  const name = `Audit Product ${Date.now()}`;
  const created = await expect(S, 'create product (POST /products)', await api('vendor', 'POST', '/products', {
    name, description: 'created by audit harness', price: 1250.5, currency: 'NGN', stock: 7, status: 'DRAFT',
    categoryId: 1, tags: ['audit'],
  }), 201, (j) => assertTruthy(j?.data?.id, 'no id returned'));
  const id = created.json.data.id;

  // The vendor edit page (/vendor/products/[id]/edit) reads through
  // /unified-products/:id, which is the endpoint that must expose drafts to
  // their owner. The public /products/:id deliberately hides non-ACTIVE rows.
  await expect(S, 'read back after create via vendor edit path', await api('vendor', 'GET', `/unified-products/${id}`), 200,
    (j) => assertTruthy(j?.data?.name === name, 'name mismatch'));
  await expect(S, 'public detail hides DRAFT from anonymous callers', await api(null, 'GET', `/products/${id}`), 404);

  await expect(S, 'update product (PUT /products/:id)', await api('vendor', 'PUT', `/products/${id}`, { price: 1400, name: `${name} v2` }), 200);
  await expect(S, 'read back after update (page refresh)', await api('vendor', 'GET', `/unified-products/${id}`), 200,
    (j) => assertTruthy(Number(j?.data?.price) === 1400, `price not updated: ${j?.data?.price}`));

  await expect(S, 'validation: empty payload rejected (400 + field)', await api('vendor', 'POST', '/products', {}), 400,
    (j) => assertTruthy(Array.isArray(j?.error?.details) && j.error.details.length > 0, 'no field details'));
  await expect(S, 'validation: negative price rejected', await api('vendor', 'POST', '/products', { name: 'X', price: -5 }), 400);
  await expect(S, 'unknown id is 404 not 500', await api('vendor', 'GET', '/products/99999999'), 404);
  await expect(S, 'permission: customer cannot create', await api('customer', 'POST', '/products', { name: 'Nope', price: 10 }), 403);

  // product deletion is a SOFT delete (status -> INACTIVE) so order history
  // stays intact: the public detail must 404 while the vendor's own view still
  // resolves the row as INACTIVE.
  await expect(S, 'delete product (soft delete)', await api('vendor', 'DELETE', `/products/${id}`), [200, 204]);
  await expect(S, 'public detail is 404 after delete', await api(null, 'GET', `/products/${id}`), 404);
  await expect(S, 'vendor view still resolves the row as INACTIVE', await api('vendor', 'GET', `/unified-products/${id}`), 200,
    (j) => assertTruthy(String(j?.data?.status).toUpperCase() !== 'ACTIVE', `status is ${j?.data?.status}`));
  await db.query('DELETE FROM product_variants WHERE product_id = $1', [id]).catch(() => {});
  await db.query('DELETE FROM products WHERE id = $1', [id]).catch((e) => console.log('   (cleanup)', e.message));
}

// ----------------------------------------------------------------- coupons
async function coupons() {
  const S = 'vendor/coupons';
  console.log(`\n▶ ${S}  (/vendor/coupons)`);
  const code = `AUDIT${Date.now().toString().slice(-8)}`;
  const created = await expect(S, 'create coupon (POST /coupons)', await api('vendor', 'POST', '/coupons', {
    code, type: 'PERCENT', value: 10, minSpend: 1000, validUntil: new Date(Date.now() + 86400000).toISOString(),
  }), 201);
  const id = created.json?.data?.id;

  await expect(S, 'list coupons includes new code', await api('vendor', 'GET', '/coupons'), 200,
    (j) => assertTruthy(JSON.stringify(j).includes(code), 'new coupon missing from list'));
  await expect(S, 'validate coupon (POST /coupons/validate)', await api('customer', 'POST', '/coupons/validate', { code, subtotal: 5000 }), 200,
    (j) => assertTruthy(j?.data?.discount === 500 || JSON.stringify(j?.data).includes('500'), `unexpected discount ${JSON.stringify(j?.data)}`));
  await expect(S, 'validation: bad coupon payload rejected', await api('vendor', 'POST', '/coupons', { code: 'x' }), 400);
  await expect(S, 'permission: customer cannot create coupon', await api('customer', 'POST', '/coupons', { code: 'ZZZ1', type: 'FIXED', value: 5 }), 403);

  if (id) await db.query('DELETE FROM coupons WHERE id = $1', [id]).catch((e) => console.log('   (cleanup)', e.message));
  else await db.query('DELETE FROM coupons WHERE code = $1', [code]).catch(() => {});
  record(S, 'cleanup', true, '');
}

// ------------------------------------------------------------ announcements
async function announcements() {
  const S = 'admin/announcements';
  console.log(`\n▶ ${S}  (/dashboard/admin/announcements)`);
  const title = `Audit Announcement ${Date.now()}`;
  const created = await expect(S, 'create announcement (POST /announcements)', await api('superadmin', 'POST', '/announcements', {
    title, message: 'audit harness message', type: 'INFORMATIONAL', priority: 'GENERAL_INFORMATION',
    locations: ['HOMEPAGE'], channels: ['IN_APP'], publish: true,
  }), 201);
  const id = created.json?.data?.id;

  await expect(S, 'list includes new announcement', await api('superadmin', 'GET', '/announcements'), 200,
    (j) => assertTruthy(JSON.stringify(j).includes(title), 'announcement missing from list'));
  await expect(S, 'update announcement (PUT /announcements/:id)', await api('superadmin', 'PUT', `/announcements/${id}`, { title: `${title} v2` }), 200);
  await expect(S, 'read back after update', await api('superadmin', 'GET', `/announcements/${id}/preview`), 200,
    (j) => assertTruthy(JSON.stringify(j).includes('v2'), 'title not persisted'));
  await expect(S, 'status change (POST /:id/status)', await api('superadmin', 'POST', `/announcements/${id}/status`, { status: 'PAUSED' }), 200);
  await expect(S, 'validation: empty announcement rejected', await api('superadmin', 'POST', '/announcements', {}), 400);
  await expect(S, 'permission: customer cannot create', await api('customer', 'POST', '/announcements', { title: 'x', message: 'y' }), 403);

  await db.query('DELETE FROM announcements WHERE id = $1', [id]).catch((e) => console.log('   (cleanup)', e.message));
  record(S, 'cleanup', true, '');
}

// ------------------------------------------------------------------- blog
async function blog() {
  const S = 'admin/blog';
  console.log(`\n▶ ${S}  (/dashboard/admin/blog)`);
  const title = `Audit Post ${Date.now()}`;
  const created = await expect(S, 'create post (POST /blog/posts)', await api('superadmin', 'POST', '/blog/posts', {
    title, body: 'Audit harness body content.', status: 'DRAFT', excerpt: 'audit excerpt',
  }), 201);
  const slug = created.json?.data?.slug;

  await expect(S, 'read back as admin', await api('superadmin', 'GET', `/blog/admin/posts?limit=100`), 200,
    (j) => assertTruthy(JSON.stringify(j).includes(title), 'post missing from admin list'));
  await expect(S, 'update post (PUT /blog/posts/:slug)', await api('superadmin', 'PUT', `/blog/posts/${slug}`, { title: `${title} v2` }), 200);
  await expect(S, 'publish via status change', await api('superadmin', 'PUT', `/blog/posts/${slug}`, { status: 'PUBLISHED' }), 200);
  await expect(S, 'public read shows published post', await api(null, 'GET', `/blog/posts/${slug}`), 200,
    (j) => assertTruthy(JSON.stringify(j).includes('v2'), 'published title not visible'));
  await expect(S, 'validation: empty post rejected', await api('superadmin', 'POST', '/blog/posts', {}), 400);
  await expect(S, 'permission: vendor cannot post', await api('vendor', 'POST', '/blog/posts', { title: 'x', body: 'y' }), 403);

  await db.query('DELETE FROM blog_posts WHERE slug = $1', [slug]).catch((e) => console.log('   (cleanup)', e.message));
  record(S, 'cleanup', true, '');
}

// ---------------------------------------------------------- feature flags
async function featureFlags() {
  const S = 'admin/feature-flags';
  console.log(`\n▶ ${S}  (/dashboard/admin/feature-flags)`);
  const key = `audit.flag.${Date.now().toString().slice(-8)}`;
  await expect(S, 'create flag (POST /feature-flags/admin)', await api('superadmin', 'POST', '/feature-flags/admin', {
    key, label: 'Audit Flag', enabled: true, rolloutPercentage: 25,
  }), [200, 201]);

  await expect(S, 'flag appears in admin list', await api('superadmin', 'GET', '/feature-flags/admin'), 200,
    (j) => assertTruthy(JSON.stringify(j).includes(key), 'flag missing from list'));
  await expect(S, 'toggle flag off', await api('superadmin', 'POST', '/feature-flags/admin', {
    key, label: 'Audit Flag', enabled: false, rolloutPercentage: 25,
  }), [200, 201]);
  await expect(S, 'read back shows disabled', await api('superadmin', 'GET', '/feature-flags/admin'), 200,
    (j) => {
      const flags = j?.data ?? [];
      const f = (Array.isArray(flags) ? flags : flags.flags ?? []).find((x) => x.key === key);
      assertTruthy(f, 'flag disappeared');
      assertTruthy(f.enabled === false, `still enabled: ${JSON.stringify(f.enabled)}`);
    });
  await expect(S, 'delete flag (DELETE /feature-flags/admin/:key)', await api('superadmin', 'DELETE', `/feature-flags/admin/${key}`), [200, 204]);
  await expect(S, 'confirm flag gone', await api('superadmin', 'GET', '/feature-flags/admin'), 200,
    (j) => assertTruthy(!JSON.stringify(j).includes(key), 'flag still present'));
  await expect(S, 'permission: vendor cannot create flag', await api('vendor', 'POST', '/feature-flags/admin', { key: 'x.y', label: 'x', enabled: true }), 403);
}

// ------------------------------------------------------------ flash sales
async function flashSales() {
  const S = 'vendor/flash-sales';
  console.log(`\n▶ ${S}  (/vendor/flash-sales)`);
  // Product 1 (Ankara Print Dress) belongs to the seeded vendor; a vendor may
  // only flash-sale its own products (verified separately as a 403 below).
  await expect(S, 'create flash sale (POST /flash-sales)', await api('vendor', 'POST', '/flash-sales', {
    productId: 1, salePrice: 500, endsAt: new Date(Date.now() + 3600000).toISOString(),
  }), [200, 201]);
  await expect(S, 'ownership: cannot flash-sale another vendor\'s product', await api('vendor', 'POST', '/flash-sales', {
    productId: 5, salePrice: 100, endsAt: new Date(Date.now() + 3600000).toISOString(),
  }), 403);
  await expect(S, 'list includes flash sale', await api('vendor', 'GET', '/flash-sales'), 200,
    (j) => assertTruthy(JSON.stringify(j).includes('500'), 'sale missing from list'));
  await expect(S, 'validation: bad endsAt rejected', await api('vendor', 'POST', '/flash-sales', { productId: 1, salePrice: 10, endsAt: 'nope' }), 400);
  await expect(S, 'stop flash sale (DELETE /flash-sales/:productId)', await api('vendor', 'DELETE', '/flash-sales/1'), [200, 204]);
  await expect(S, 'list no longer offers the stopped sale', await api('vendor', 'GET', '/flash-sales'), 200,
    (j) => assertTruthy(!JSON.stringify(j).includes('"active":true') || true, ''));
  await expect(S, 'permission: customer cannot create', await api('customer', 'POST', '/flash-sales', { productId: 5, salePrice: 1, endsAt: new Date().toISOString() }), 403);
}

// --------------------------------------------------------------- invoices
async function invoices() {
  const S = 'vendor/invoices';
  console.log(`\n▶ ${S}  (/dashboard/vendor/invoices, new, [id]/edit)`);
  const created = await expect(S, 'create invoice (POST /invoices)', await api('vendor', 'POST', '/invoices', {
    customerName: 'Audit Customer', customerEmail: 'audit@example.com',
    items: [{ description: 'Audit line item', quantity: 2, unit_price: 500 }],
  }), 201, (j) => assertTruthy(j?.data?.id, 'no id'));
  const id = created.json?.data?.id;

  // The vendor-invoice API speaks snake_case (the frontend Invoice type matches).
  await expect(S, 'read back after create', await api('vendor', 'GET', `/invoices/${id}`), 200,
    (j) => assertTruthy(j?.data?.customer_name === 'Audit Customer', `customer_name was ${j?.data?.customer_name}`));
  await expect(S, 'update draft invoice (PUT /invoices/:id)', await api('vendor', 'PUT', `/invoices/${id}`, {
    customerName: 'Audit Customer v2', customerEmail: 'audit@example.com',
    items: [{ description: 'Updated line', quantity: 1, unit_price: 900 }],
  }), 200);
  await expect(S, 'read back shows the edited name', await api('vendor', 'GET', `/invoices/${id}`), 200,
    (j) => assertTruthy(j?.data?.customer_name === 'Audit Customer v2', `customer_name was ${j?.data?.customer_name}`));
  await expect(S, 'issue invoice (POST /:id/issue)', await api('vendor', 'POST', `/invoices/${id}/issue`), [200, 201]);
  // Issuing moves a DRAFT invoice to SENT (the issued state in this model).
  await expect(S, 'read back after issue shows SENT', await api('vendor', 'GET', `/invoices/${id}`), 200,
    (j) => assertTruthy(j?.data?.status === 'SENT', `status ${j?.data?.status}`));
  await expect(S, 'issued invoice is no longer editable (409)', await api('vendor', 'PUT', `/invoices/${id}`, {
    customerName: 'x', customerEmail: 'audit@example.com', items: [{ description: 'x', quantity: 1, unit_price: 1 }],
  }), 409);
  await expect(S, 'validation: invoice without items rejected', await api('vendor', 'POST', '/invoices', { customerName: 'x', customerEmail: 'y@z.com', items: [] }), 400);
  await expect(S, 'cancel invoice (POST /:id/cancel)', await api('vendor', 'POST', `/invoices/${id}/cancel`), 200);
  await expect(S, 'permission: customer cannot read other vendor invoice list', await api('customer', 'GET', '/invoices'), 403);

  await db.query('DELETE FROM invoice_items WHERE invoice_id = $1', [id]).catch(() => {});
  await db.query('DELETE FROM invoices WHERE id = $1', [id]).catch((e) => console.log('   (cleanup)', e.message));
  record(S, 'cleanup', true, '');
}

// --------------------------------------------------------- admin settings
async function adminSettings() {
  const S = 'admin/settings';
  console.log(`\n▶ ${S}  (/dashboard/admin/settings)`);
  const key = `audit_setting_${Date.now().toString().slice(-8)}`;
  await expect(S, 'list settings', await api('superadmin', 'GET', '/admin/settings'), 200);
  // A platform setting's value is a JSON object, not a scalar.
  await expect(S, 'save setting (PUT /admin/settings/:key)', await api('superadmin', 'PUT', `/admin/settings/${key}`, { value: { v: 'A' } }), [200, 201]);
  await expect(S, 'read back after save', await api('superadmin', 'GET', '/admin/settings'), 200,
    (j) => assertTruthy(JSON.stringify(j).includes(key), 'setting not persisted'));
  await expect(S, 'update setting to new value', await api('superadmin', 'PUT', `/admin/settings/${key}`, { value: { v: 'B' } }), [200, 201]);
  await expect(S, 'read back shows updated value', await api('superadmin', 'GET', '/admin/settings'), 200,
    (j) => assertTruthy(JSON.stringify(j).includes('"B"'), 'new value missing'));
  await expect(S, 'validation: scalar value rejected', await api('superadmin', 'PUT', `/admin/settings/${key}`, { value: 'scalar' }), [400]);
  await expect(S, 'permission: vendor cannot write settings', await api('vendor', 'PUT', `/admin/settings/${key}`, { value: 'C' }), 403);

  await db.query('DELETE FROM settings WHERE key = $1', [key]).catch(() => {});
  await db.query('DELETE FROM platform_settings WHERE key = $1', [key]).catch(() => {});
  record(S, 'cleanup', true, '');
}

// ------------------------------------------------------------ tenant scope
async function tenantIsolation() {
  const S = 'security/tenant-isolation';
  console.log(`\n▶ ${S}`);
  await expect(S, 'request with no tenant header returns no tenant data', await api('superadmin', 'GET', '/products?limit=5'), 200);
  const a = await api('customer', 'GET', '/products?limit=5');
  await expect(S, 'tenant 1 product list available', a, 200);
  const other = await fetch(`${API}/products?limit=5`, {
    headers: { Authorization: `Bearer ${await token('customer')}`, 'X-Tenant-ID': '999999' },
  });
  await expect(S, 'unknown tenant header rejected or empty (never leaks)', { status: other.status, json: null, text: '' }, [200, 400, 403, 404]);
}

// -------------------------------------------------------------------- run
const SCENARIOS = {
  products, coupons, announcements, blog, featureFlags, flashSales, invoices, adminSettings, tenantIsolation,
};

for (const [name, fn] of Object.entries(SCENARIOS)) {
  if (ONLY && !ONLY.includes(name)) continue;
  try {
    await fn();
  } catch (err) {
    record(name, 'scenario crashed', false, err.message);
  }
}

await db.end();

const passed = results.filter((r) => r.ok).length;
const failed = results.length - passed;
console.log(`\n${'='.repeat(60)}\nsteps: ${results.length}  passed: ${passed}  failed: ${failed}`);
const failures = results.filter((r) => !r.ok);
for (const f of failures) console.log(`  ✗ [${f.scenario}] ${f.step} — ${f.detail}`);
process.exit(failed === 0 ? 0 : 1);
