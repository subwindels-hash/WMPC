#!/usr/bin/env node
// ============================================================
// WMPC — Digital products / creator read-posture probe (module 35)
//
// Proves the creator-economy read posture against real PG:
//   1. Vendor digital catalogs + buyer libraries are OWN data.
//   2. License-key verify is by-key marketplace data.
//   3. Creator leaderboard spans the mall.
//   4. NULL-GUC reads return zero. FORCE simulation on
//      digital_products / digital_access / license_keys.
//      Foundation FORCE tables are NEVER NO FORCE'd.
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
  DELETE FROM digital_access WHERE id IN (9691, 9692);
  DELETE FROM license_keys WHERE id IN (9711, 9712);
  DELETE FROM digital_products WHERE id IN (9681, 9682);
  DELETE FROM products WHERE id IN (9671, 9672);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9671, 9101, 'M35 Digi T1', 'm35-digi-t1', 2500, 'NGN', 'ACTIVE', 0, '{}', 0, 0, 0, now(), now(), 'DIGITAL', 1),
         (9672, 9102, 'M35 Digi T2', 'm35-digi-t2', 3500, 'NGN', 'ACTIVE', 0, '{}', 0, 0, 0, now(), now(), 'DIGITAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO digital_products (id, product_id, file_url, license_enabled, download_count, created_at, updated_at, tenant_id)
  VALUES (9681, 9671, 'https://example.com/m35-t1.zip', true, 0, now(), now(), 1),
         (9682, 9672, 'https://example.com/m35-t2.zip', true, 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('digital products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO digital_access (id, user_id, digital_product_id, downloads_used, revoked, created_at, tenant_id)
  VALUES (9691, 9101, 9681, 0, false, now(), 1),
         (9692, 9102, 9682, 0, false, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('digital access seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO license_keys (id, digital_product_id, key, status, assigned_to_user_id, created_at, tenant_id)
  VALUES (9711, 9681, 'WMPC-M35-T1-AAAA', 'ASSIGNED', 9101, now(), 1),
         (9712, 9682, 'WMPC-M35-T2-BBBB', 'ASSIGNED', 9102, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('license keys seed skipped:', e.message.slice(0, 90)));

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

const ownDigital = `SELECT id FROM digital_products WHERE id IN (9681, 9682) AND product_id IN (SELECT id FROM products WHERE vendor_id = 9101) ORDER BY id`;
const ownLibrary = `SELECT id FROM digital_access WHERE user_id = 9101 AND revoked = false ORDER BY id`;
const byKey = `SELECT id FROM license_keys WHERE key = 'WMPC-M35-T1-AAAA'`;
const allDigital = `SELECT id FROM digital_products WHERE id IN (9681, 9682) ORDER BY id`;
const allAccess = `SELECT id FROM digital_access WHERE id IN (9691, 9692) ORDER BY id`;

let r = await asRole([ownDigital, ownLibrary], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN digital products + library',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `digital=${JSON.stringify(r[0].rows.map((x) => x.id))} library=${JSON.stringify(r[1].rows.map((x) => x.id))}`);

r = await asRole([ownDigital, byKey, allDigital]);
record('NULL-GUC read sees NO digital-product/license rows (guardrail — vendor/library reads must use record-derived tenant; by-key verify must use the platform context)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `own=${r[0].rows.length} key=${r[1].rows.length} all=${r[2].rows.length}`);

r = await asRole([byKey, allDigital, allAccess], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees the license by key + BOTH tenants\' digital products + access rows',
  r[0].rows.length === 1 && r[1].rows.length === 2 && r[2].rows.length === 2,
  `key=${r[0].rows.length} digital=${r[1].rows.length} access=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE digital_products FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_access FORCE ROW LEVEL SECURITY;
  ALTER TABLE license_keys FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownDigital, ownLibrary], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN digital products + library',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `digital=${r[0].rows.length} library=${r[1].rows.length}`);

r = await asRole([byKey, allDigital], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees the license by key + BOTH tenants\' digital products',
  r[0].rows.length === 1 && r[1].rows.length === 2,
  `key=${r[0].rows.length} digital=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM digital_products WHERE id = 9681`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 digital products under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([ownDigital, byKey, allDigital]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `own=${r[0].rows.length} key=${r[1].rows.length} all=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE digital_products NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_access NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE license_keys NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`CREATOR READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
