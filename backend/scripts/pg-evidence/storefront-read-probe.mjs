#!/usr/bin/env node
// ============================================================
// WMPC — Storefront/catalog read-posture probe (module 13)
//
// Proves the catalog read posture against the real PostgreSQL:
//   1. Marketplace feed semantics — the public feed shows EVERY
//      tenant's ACTIVE products (cross-tenant mall). Under a tenant
//      or NULL GUC the tenant_isolation policy hides other tenants'
//      rows, so post-FORCE unscoped reads would return zero rows.
//   2. Under FORCE simulation (products/product_views/flash_sales/
//      order_items FORCE'd), the app's platform catalog context
//      (SUPER_ADMIN GUC — what the module-13 code uses) still sees
//      the whole mall; tenant contexts see only their own rows.
//   3. recordProductView attribution: a view create under the
//      PRODUCT's own tenant passes WITH CHECK; under a wrong tenant
//      it is denied.
// ============================================================

import pg from 'pg';

const appUrl = process.env.DATABASE_URL;
const adminUrl = process.env.PG_ADMIN_URL;
if (!appUrl || !adminUrl) {
  console.error('DATABASE_URL and PG_ADMIN_URL are required');
  process.exit(1);
}

const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
const app = new pg.Client({ connectionString: appUrl });
await app.connect();

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

// Seed: two tenants, products each, one flash sale, one view.
// Idempotent across re-runs: probe rows are removed first.
await admin.query(`DELETE FROM product_views WHERE id IN (9301,9302,9303,9304);
DELETE FROM flash_sales WHERE id = 9201;
DELETE FROM products WHERE id IN (9101,9102);`);
await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES
    (9101, 1, 'T1 Feed Product', 't1-feed', 100, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
    (9102, 2, 'T2 Feed Product', 't2-feed', 200, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO flash_sales (id, product_id, sale_price, original_price, starts_at, ends_at, is_active, created_at, updated_at, tenant_id)
  VALUES (9201, 9101, 80, 100, now() - interval '1 hour', now() + interval '1 day', true, now(), now(), 1)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('flash_sales seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO product_views (id, product_id, user_id, session_id, created_at, tenant_id)
  VALUES (9301, 9101, 9001, 'sess-a', now(), 1)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('product_views seed skipped:', e.message.slice(0, 80)));

async function asRole(statements, gucs = {}) {
  await app.query('BEGIN');
  await app.query('SET LOCAL ROLE "wmpc_runtime"');
  for (const [k, v] of Object.entries(gucs)) await app.query(`SET LOCAL ${k} = '${v}'`);
  const out = [];
  try {
    for (const st of statements) out.push(await app.query(st));
    await app.query('COMMIT');
    return out;
  } catch (e) {
    await app.query('ROLLBACK').catch(() => {});
    throw e;
  }
}

const feed = `SELECT id FROM products WHERE name IN ('T1 Feed Product','T2 Feed Product') ORDER BY id`;
const sales = `SELECT product_id FROM flash_sales WHERE product_id IN (9101, 9102) AND is_active = true ORDER BY product_id`;
const views = `SELECT product_id FROM product_views WHERE product_id IN (9101, 9102) ORDER BY product_id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([feed], { 'app.platform_role': 'SUPER_ADMIN' });
record('catalog context (SUPER_ADMIN GUC) sees BOTH tenants\' products (mall)', r[0].rows.length === 2, `rows=${r[0].rows.length}`);

r = await asRole([feed], { 'app.tenant_id': '1' });
record('tenant context sees only its own products', r[0].rows.length === 1 && r[0].rows[0].id === 9101, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([feed]);
record('NULL-GUC read sees NO tenant products (guardrail — app must use the catalog context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- 2) FORCE simulation on the catalog tables ----
await admin.query(`
  ALTER TABLE products FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_views FORCE ROW LEVEL SECURITY;
  ALTER TABLE flash_sales FORCE ROW LEVEL SECURITY;
  ALTER TABLE order_items FORCE ROW LEVEL SECURITY;
`);

r = await asRole([feed, sales, views], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: catalog context still sees the whole mall (feed+flash+views)', r[0].rows.length === 2 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `feed=${r[0].rows.length} flash=${r[1].rows.length} views=${r[2].rows.length}`);

r = await asRole([feed, sales, views], { 'app.tenant_id': '1' });
record('FORCE: tenant context still sees only its own rows', r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `feed=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([feed]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- 3) recordProductView attribution under FORCE ----
// the app: product tenant resolved under catalog context, then create under catalogWriteContext(product.tenant_id)
r = await asRole([`SELECT tenant_id FROM products WHERE id = 9101`], { 'app.platform_role': 'SUPER_ADMIN' });
const productTenant = r[0].rows[0].tenant_id;
record('catalog context resolves the product\'s tenant (9101 -> tenant 1)', productTenant === 1, `tenant_id=${productTenant}`);

try {
  await asRole([`INSERT INTO product_views (id, product_id, user_id, session_id, created_at, tenant_id) VALUES (9302, 9101, 9001, 'sess-b', now(), ${productTenant})`], { 'app.tenant_id': String(productTenant) });
  record('view create under the PRODUCT\'s own tenant passes WITH CHECK (FORCE)', true, '');
} catch (e) {
  record('view create under the product\'s own tenant passes WITH CHECK (FORCE)', false, e.message.slice(0, 70));
}

try {
  await asRole([`INSERT INTO product_views (id, product_id, user_id, session_id, created_at, tenant_id) VALUES (9303, 9102, 9001, 'sess-c', now(), 1)`], { 'app.tenant_id': '2' });
  record('view create under a WRONG tenant is denied (WITH CHECK)', false, 'succeeded — cross-tenant view write allowed');
} catch (e) {
  record('view create under a WRONG tenant is denied (WITH CHECK)', /new row violates row-level security policy/.test(e.message), e.message.slice(0, 70));
}

try {
  await asRole([`INSERT INTO product_views (id, product_id, user_id, session_id, created_at, tenant_id) VALUES (9304, 9101, 9001, 'sess-d', now(), NULL)`], { 'app.tenant_id': '1' });
  record('NULL-tenant view create is denied (WITH CHECK)', false, 'succeeded');
} catch (e) {
  record('NULL-tenant view create is denied (WITH CHECK)', /new row violates row-level security policy/.test(e.message), e.message.slice(0, 70));
}

// ---- restore ----
await admin.query(`
  ALTER TABLE products NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_views NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE flash_sales NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE order_items NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`STOREFRONT READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
