#!/usr/bin/env node
// ============================================================
// WMPC — Livestream read-posture probe (module 42)
//
// Proves the livestream read posture against real PG:
//   1. Public catalog + by-id detail span the mall.
//   2. Vendor console streams are the vendor's OWN data.
//   3. NULL-GUC reads return zero. FORCE simulation on
//      live_streams / live_stream_products.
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
  DELETE FROM live_stream_products WHERE id IN (10161, 10162);
  DELETE FROM live_streams WHERE id IN (10151, 10152);
`);

await admin.query(`
  INSERT INTO live_streams (id, vendor_id, title, status, is_featured, is_recorded, viewer_count, created_at, updated_at, tenant_id)
  VALUES (10151, 9101, 'M42 Live T1', 'LIVE', true, false, 3, now(), now(), 1),
         (10152, 9102, 'M42 Live T2', 'SCHEDULED', false, false, 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('streams seed skipped:', e.message.slice(0, 90)));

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

const own = `SELECT id FROM live_streams WHERE vendor_id = 9101 ORDER BY id`;
const all = `SELECT id FROM live_streams WHERE id IN (10151, 10152) ORDER BY id`;
const byId = `SELECT id FROM live_streams WHERE id = 10151`;

let r = await asRole([own], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN livestream',
  r[0].rows.length === 1 && r[0].rows[0].id === 10151,
  `ids=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([own, all, byId]);
record('NULL-GUC read sees NO livestream rows (guardrail — public catalog/by-id must use the platform context; vendor console must use record-derived tenant)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([all, byId], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' livestreams (public catalog + by-id)',
  r[0].rows.length === 2 && r[1].rows.length === 1,
  `all=${r[0].rows.length} byId=${r[1].rows.length}`);

await admin.query(`
  ALTER TABLE live_streams FORCE ROW LEVEL SECURITY;
  ALTER TABLE live_stream_products FORCE ROW LEVEL SECURITY;
`);

r = await asRole([own], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN livestream',
  r[0].rows.length === 1, `rows=${r[0].rows.length}`);

r = await asRole([all], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' livestreams',
  r[0].rows.length === 2, `rows=${r[0].rows.length}`);

r = await asRole([own], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 livestreams under its own GUC',
  r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([own, all, byId]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE live_streams NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE live_stream_products NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`LIVESTREAM READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
