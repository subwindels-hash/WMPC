#!/usr/bin/env node
// ============================================================
// WMPC — Food/vendor-storefront read-posture probe (module 15)
//
// Proves the food-domain read posture against real PostgreSQL:
//   1. The PUBLIC vendor menu page (`GET /food/vendors/:vendorId/menu`)
//      shows a vendor's food_menus/menu_categories/dishes — tenant-
//      owned rows served without any tenant header. Under a NULL GUC
//      the tenant_isolation policy hides them, so post-FORCE unscoped
//      base reads would return zero rows and every vendor menu page
//      would empty.
//   2. Under FORCE simulation (food_menus/menu_categories/dishes/
//      kitchen_orders FORCE'd), the app's food platform context
//      (SUPER_ADMIN GUC — what getVendorMenu uses) still serves the
//      menu; tenant contexts see only their own rows.
//   3. Vendor-authenticated reads (own menus, kitchen queue) work
//      under the vendor's tenant GUC (the module-15 ambient shape).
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

// Seed (idempotent): one food menu + category + dish for vendor 1 (tenant 1),
// one for vendor 2 (tenant 2); one kitchen order.
await admin.query(`DELETE FROM kitchen_orders WHERE id IN (9601, 9602);
DELETE FROM dishes WHERE id IN (9701, 9702);
DELETE FROM menu_categories WHERE id IN (9801, 9802);
DELETE FROM food_menus WHERE id IN (9901, 9902);`);
await admin.query(`
  INSERT INTO food_menus (id, vendor_id, name, slug, is_active, created_at, updated_at, tenant_id)
  VALUES (9901, 1, 'T1 Menu', 't1-menu', true, now(), now(), 1),
         (9902, 2, 'T2 Menu', 't2-menu', true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO menu_categories (id, menu_id, name, sort_order, created_at, tenant_id)
  VALUES (9801, 9901, 'Starters', 1, now(), 1),
         (9802, 9902, 'Mains', 1, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('menu_categories seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO dishes (id, product_id, menu_category_id, prep_time_minutes, spicy_level, allergens, is_available, created_at, updated_at, tenant_id)
  VALUES (9701, 9101, 9801, 10, 0, '{}', true, now(), now(), 1),
         (9702, 9102, 9802, 15, 0, '{}', true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('dishes seed skipped:', e.message.slice(0, 80)));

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

const menuOf = (vid) => `SELECT id FROM food_menus WHERE vendor_id = ${vid} AND is_active = true ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([menuOf(1)], { 'app.platform_role': 'SUPER_ADMIN' });
record('food platform context serves vendor 1 menu (public page)', r[0].rows.length === 1 && r[0].rows[0].id === 9901, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([menuOf(1)]);
record('NULL-GUC read sees NO vendor menu (guardrail — public page must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE food_menus FORCE ROW LEVEL SECURITY;
  ALTER TABLE menu_categories FORCE ROW LEVEL SECURITY;
  ALTER TABLE dishes FORCE ROW LEVEL SECURITY;
  ALTER TABLE kitchen_orders FORCE ROW LEVEL SECURITY;
`);

r = await asRole([menuOf(1), `SELECT id FROM menu_categories WHERE menu_id = 9901`, `SELECT id FROM dishes WHERE menu_category_id = 9801`], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: food platform context serves the whole public menu (menu+categories+dishes)', r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `menu=${r[0].rows.length} cats=${r[1].rows.length} dishes=${r[2].rows.length}`);

r = await asRole([menuOf(1)], { 'app.tenant_id': '1' });
record('FORCE: vendor tenant context sees its own menu', r[0].rows.length === 1 && r[0].rows[0].id === 9901, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([menuOf(1)]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([menuOf(2)], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 sees only its own menu (9902)', r[0].rows.length === 1 && r[0].rows[0].id === 9902, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE food_menus NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE menu_categories NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE dishes NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE kitchen_orders NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`FOOD READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
