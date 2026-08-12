#!/usr/bin/env node
// ============================================================
// WMPC — Wishlist read-posture probe (module 29)
//
// Proves the wishlist read posture against real PG:
//   1. Wishlist items are the USER's OWN data: under the owner's
//      tenant GUC their items resolve; a NULL GUC returns zero
//      rows post-FORCE.
//   2. Another tenant cannot see the owner's wishlist.
//   3. FORCE simulation on wishlist_items.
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

await admin.query(`
  INSERT INTO roles (id, name, created_at, updated_at)
  VALUES (1, 'VENDOR', now(), now())
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('roles seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO users (id, email, password_hash, first_name, last_name, role_id,
    account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
  VALUES
    (9101, 'wallet-t1@example.com', 'x', 'W', 'One', 1, 'ACTIVE', true, false, now(), now(), 1),
    (9102, 'wallet-t2@example.com', 'x', 'W', 'Two', 1, 'ACTIVE', true, false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('users seed skipped:', e.message.slice(0, 80)));

await admin.query(`
  DELETE FROM wishlist_items WHERE id IN (9321, 9322);
  DELETE FROM products WHERE id IN (9331, 9332);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9331, 9101, 'M29 T1', 'm29-t1', 100, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
         (9332, 9102, 'M29 T2', 'm29-t2', 200, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO wishlist_items (id, user_id, product_id, created_at, tenant_id)
  VALUES (9321, 9101, 9331, now(), 1),
         (9322, 9102, 9332, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('wishlist_items seed skipped:', e.message.slice(0, 90)));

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

const myList = `SELECT id FROM wishlist_items WHERE user_id = 9101 ORDER BY id`;
const byPair = `SELECT id FROM wishlist_items WHERE user_id = 9101 AND product_id = 9331`;
const both = `SELECT id FROM wishlist_items WHERE id IN (9321, 9322) ORDER BY id`;

let r = await asRole([myList, byPair], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN wishlist + membership check',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `list=${JSON.stringify(r[0].rows.map((x) => x.id))} status=${r[1].rows.length}`);

r = await asRole([myList]);
record('NULL-GUC read sees NO wishlist (guardrail — user-owned reads must use the record-derived tenant)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([both], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' wishlist items (admin/debug)', r[0].rows.length === 2, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

await admin.query(`ALTER TABLE wishlist_items FORCE ROW LEVEL SECURITY;`);

r = await asRole([myList, byPair], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN wishlist + membership check',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `list=${r[0].rows.length} status=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM wishlist_items WHERE user_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 wishlist under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([myList, both]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `mine=${r[0].rows.length} both=${r[1].rows.length}`);

await admin.query(`ALTER TABLE wishlist_items NO FORCE ROW LEVEL SECURITY;`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`WISHLIST READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
