#!/usr/bin/env node
// ============================================================
// WMPC — Search/geo read-posture probe (module 14)
//
// Proves the search-domain read posture against real PostgreSQL:
//   1. Search is a CROSS-TENANT marketplace surface — results,
//      autocomplete, and trending span every tenant's ACTIVE
//      products/analytics (mall semantics). Under a tenant or NULL
//      GUC the tenant_isolation policy hides other tenants' rows,
//      so post-FORCE unscoped reads would return zero rows.
//   2. Under FORCE simulation (products/analytics_events/
//      product_region_pricing/search_index FORCE'd), the app's
//      platform contexts (SUPER_ADMIN GUC — what the module-14 code
//      uses) still see the whole mall; tenant contexts see only
//      their own rows; NULL-GUC reads see zero.
//   3. User-scoped history (search_history) is tenant-scoped — the
//      user's own tenant context sees the user's rows.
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

// Seed (idempotent): two tenants' products, one SEARCH analytics event per
// tenant, one search_history row for user 9001 (tenant 1), one region price.
await admin.query(`DELETE FROM product_region_pricing WHERE product_id = 9101;
DELETE FROM search_history WHERE user_id IN (9001, 9002);
DELETE FROM analytics_events WHERE id IN (9401, 9402);
DELETE FROM products WHERE id IN (9101, 9102);`);
await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES
    (9101, 1, 'T1 Widget', 't1-widget', 100, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
    (9102, 2, 'T2 Widget', 't2-widget', 200, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO analytics_events (id, event_type, metadata, created_at, tenant_id)
  VALUES (9401, 'SEARCH', '{"q":"widget"}', now(), 1),
         (9402, 'SEARCH', '{"q":"gadget"}', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('analytics seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO search_history (id, user_id, query, created_at, tenant_id)
  VALUES (9501, 9001, 'widget', now(), 1)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('search_history seed skipped:', e.message.slice(0, 80)));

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

const search = `SELECT id FROM products WHERE name IN ('T1 Widget','T2 Widget') AND status = 'ACTIVE' ORDER BY id`;
const trend = `SELECT id FROM analytics_events WHERE id IN (9401, 9402) ORDER BY id`;
const region = `SELECT product_id FROM product_region_pricing ORDER BY product_id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([search], { 'app.platform_role': 'SUPER_ADMIN' });
record('search platform context sees BOTH tenants\' products', r[0].rows.length === 2, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([search], { 'app.tenant_id': '1' });
record('tenant context sees only its own products', r[0].rows.length === 1 && r[0].rows[0].id === 9101, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([search]);
record('NULL-GUC search read sees NO tenant products (guardrail)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE products FORCE ROW LEVEL SECURITY;
  ALTER TABLE analytics_events FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_region_pricing FORCE ROW LEVEL SECURITY;
  ALTER TABLE search_history FORCE ROW LEVEL SECURITY;
  ALTER TABLE search_indexes FORCE ROW LEVEL SECURITY;
`);

r = await asRole([search, trend, region], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: search platform context sees the whole mall (search+trend+region)', r[0].rows.length === 2 && r[1].rows.length === 2, `search=${r[0].rows.length} trend=${r[1].rows.length}`);

r = await asRole([search], { 'app.tenant_id': '1' });
record('FORCE: tenant context sees only its own products', r[0].rows.length === 1 && r[0].rows[0].id === 9101, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([search]);
record('FORCE: NULL-GUC search read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- 3) user-scoped search history (tenant context = the module-14 recentSearches shape) ----
r = await asRole([`SELECT query FROM search_history WHERE user_id = 9001`], { 'app.tenant_id': '1' });
record("FORCE: user OWN tenant context reads their history", r[0].rows.length === 1 && r[0].rows[0].query === 'widget', `rows=${JSON.stringify(r[0].rows)}`);

r = await asRole([`SELECT query FROM search_history WHERE user_id = 9001`], { 'app.tenant_id': '2' });
record("FORCE: ANOTHER tenant context sees nothing of the user history", r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE products NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE analytics_events NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_region_pricing NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE search_history NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE search_indexes NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`SEARCH READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
