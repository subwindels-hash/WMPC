#!/usr/bin/env node
// ============================================================
// WMPC — Vendor Store / SLA / Success read-posture probe (module 40)
//
// Proves the vendor-console read posture against real PG:
//   1. SLA config + performance + health are the vendor's OWN data.
//   2. Marketplace revenue averages span tenants (benchmark).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      vendor_slas / vendor_performances / vendor_health_scores /
//      vendor_store_settings. Foundation FORCE tables are NEVER
//      NO FORCE'd.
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
  DELETE FROM vendor_health_scores WHERE id IN (10071, 10072);
  DELETE FROM vendor_performances WHERE id IN (10061, 10062);
  DELETE FROM vendor_slas WHERE id IN (10051, 10052);
  DELETE FROM vendor_store_settings WHERE id IN (10081, 10082);
`);

await admin.query(`
  INSERT INTO vendor_slas (id, vendor_id, on_time_target_pct, fulfillment_target_pct, max_response_hours, updated_at, tenant_id)
  VALUES (10051, 9101, 95, 98, 24, now(), 1),
         (10052, 9102, 90, 95, 12, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('sla seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO vendor_performances (id, vendor_id, period, revenue, orders, rating, fulfillment_rate, response_time_hours, score, created_at, tenant_id)
  VALUES (10061, 9101, '2026-08', 5000, 4, 4.5, 98, 6, 88, now(), 1),
         (10062, 9102, '2026-08', 3000, 2, 4.0, 90, 10, 70, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('perf seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO vendor_health_scores (id, vendor_id, overall_score, factors, level, updated_at, tenant_id)
  VALUES (10071, 9101, 88, '{}', 'HEALTHY', now(), 1),
         (10072, 9102, 70, '{}', 'AT_RISK', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('health seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO vendor_store_settings (id, vendor_id, settings, created_at, updated_at, tenant_id)
  VALUES (10081, 9101, '{}', now(), now(), 1),
         (10082, 9102, '{}', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('store seed skipped:', e.message.slice(0, 90)));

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

const ownSla = `SELECT id FROM vendor_slas WHERE vendor_id = 9101 ORDER BY id`;
const ownPerf = `SELECT id FROM vendor_performances WHERE vendor_id = 9101 ORDER BY id`;
const ownHealth = `SELECT id FROM vendor_health_scores WHERE vendor_id = 9101 ORDER BY id`;
const ownStore = `SELECT id FROM vendor_store_settings WHERE vendor_id = 9101 ORDER BY id`;
const allPerf = `SELECT id FROM vendor_performances WHERE id IN (10061, 10062) ORDER BY id`;
const allSla = `SELECT id FROM vendor_slas WHERE id IN (10051, 10052) ORDER BY id`;

let r = await asRole([ownSla, ownPerf, ownHealth, ownStore], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN sla + performance + health + store settings',
  r[0].rows.length === 1 && r[0].rows[0].id === 10051
    && r[1].rows.length === 1 && r[1].rows[0].id === 10061
    && r[2].rows.length === 1 && r[2].rows[0].id === 10071
    && r[3].rows.length === 1 && r[3].rows[0].id === 10081,
  `sla=${JSON.stringify(r[0].rows.map((x) => x.id))} perf=${JSON.stringify(r[1].rows.map((x) => x.id))} health=${JSON.stringify(r[2].rows.map((x) => x.id))} store=${JSON.stringify(r[3].rows.map((x) => x.id))}`);

r = await asRole([ownSla, ownPerf, ownHealth, ownStore]);
record('NULL-GUC read sees NO vendor console rows (guardrail — vendor reads must use record-derived tenant; marketplace average must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allPerf, allSla], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' performance + sla (marketplace benchmark)',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `perf=${r[0].rows.length} sla=${r[1].rows.length}`);

await admin.query(`
  ALTER TABLE vendor_slas FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_performances FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_health_scores FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_store_settings FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownSla, ownPerf, ownHealth, ownStore], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN sla + performance + health + store settings',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1 && r[3].rows.length === 1,
  `sla=${r[0].rows.length} perf=${r[1].rows.length} health=${r[2].rows.length} store=${r[3].rows.length}`);

r = await asRole([allPerf, allSla], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' performance + sla',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `perf=${r[0].rows.length} sla=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM vendor_slas WHERE vendor_id = 9101`, `SELECT id FROM vendor_performances WHERE vendor_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 sla/performance under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `sla=${r[0].rows.length} perf=${r[1].rows.length}`);

r = await asRole([ownSla, ownPerf, ownHealth, ownStore]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE vendor_slas NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_performances NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_health_scores NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_store_settings NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`VENDOR READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
