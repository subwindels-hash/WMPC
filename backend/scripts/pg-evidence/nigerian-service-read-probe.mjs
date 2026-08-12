#!/usr/bin/env node
// ============================================================
// WMPC — Nigerian Services read-posture probe (module 30)
//
// Proves the Nigerian-services read posture against real PG:
//   1. Public catalog is marketplace data: platform context sees
//      every tenant's enabled services; a NULL GUC returns zero.
//   2. listMyOrders is the user's OWN data under the owner's tenant.
//   3. Admin usage dashboard is PLATFORM-wide.
//   4. FORCE simulation on nigerian_service_catalog /
//      nigerian_service_orders / nigerian_service_logs.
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
  DELETE FROM nigerian_service_logs WHERE order_id IN (9361, 9362);
  DELETE FROM nigerian_service_orders WHERE id IN (9361, 9362);
  DELETE FROM nigerian_service_catalog WHERE id IN (9351, 9352);
`);

await admin.query(`
  INSERT INTO nigerian_service_catalog (id, service_type, provider, label, category, is_enabled, price_markup, config, created_at, updated_at, tenant_id)
  VALUES (9351, 'AIRTIME', 'SANDBOX', 'M30 Airtime', 'telecom', true, 0, '{}', now(), now(), 1),
         (9352, 'DATA', 'SANDBOX', 'M30 Data', 'telecom', true, 0, '{}', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('catalog seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO nigerian_service_orders (id, user_id, service_type, provider, destination, amount, currency, status, created_at, updated_at, tenant_id)
  VALUES (9361, 9101, 'AIRTIME', 'SANDBOX', '0803****1111', 1000, 'NGN', 'SUCCESS', now(), now(), 1),
         (9362, 9102, 'DATA', 'SANDBOX', '0803****2222', 2000, 'NGN', 'SUCCESS', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('orders seed skipped:', e.message.slice(0, 90)));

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

const catalog = `SELECT id FROM nigerian_service_catalog WHERE id IN (9351, 9352) ORDER BY id`;
const myOrders = `SELECT id FROM nigerian_service_orders WHERE user_id = 9101 ORDER BY id`;
const allOrders = `SELECT id FROM nigerian_service_orders WHERE id IN (9361, 9362) ORDER BY id`;

let r = await asRole([myOrders], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN service orders', r[0].rows.length === 1, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([myOrders]);
record('NULL-GUC read sees NO service orders (guardrail — user-owned reads must use the record-derived tenant)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([catalog, allOrders], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' catalog + orders (public catalog + admin console)',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `catalog=${r[0].rows.length} orders=${r[1].rows.length}`);

await admin.query(`
  ALTER TABLE nigerian_service_catalog FORCE ROW LEVEL SECURITY;
  ALTER TABLE nigerian_service_orders FORCE ROW LEVEL SECURITY;
  ALTER TABLE nigerian_service_logs FORCE ROW LEVEL SECURITY;
`);

r = await asRole([myOrders], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN service orders', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

r = await asRole([catalog, allOrders], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' catalog + orders',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `catalog=${r[0].rows.length} orders=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM nigerian_service_orders WHERE user_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 service orders under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([catalog, myOrders]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `catalog=${r[0].rows.length} orders=${r[1].rows.length}`);

await admin.query(`
  ALTER TABLE nigerian_service_catalog NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE nigerian_service_orders NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE nigerian_service_logs NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`NIGERIAN SERVICE READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
