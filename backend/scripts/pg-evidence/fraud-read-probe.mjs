#!/usr/bin/env node
// ============================================================
// WMPC — Fraud/AML read-posture probe (module 20)
//
// Proves the fraud read posture against real PostgreSQL:
//   1. The fraud engine is a PLATFORM-level control center: alerts
//      span ALL tenants (a fraud actor crosses tenants by definition).
//      Under the SUPER_ADMIN GUC (what the module-20 code uses) the
//      alert list/stats resolve across tenants; a NULL or tenant GUC
//      would return zero rows post-FORCE.
//   2. FORCE simulation on fraud_alerts/fraud_rules/
//      device_fingerprints proves the posture end-to-end.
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

// Seed (idempotent): fraud alerts targeting users in BOTH tenants.
await admin.query(`DELETE FROM fraud_alerts WHERE id IN (9701, 9702);
DELETE FROM device_fingerprints WHERE id IN (9801, 9802);`);
await admin.query(`
  INSERT INTO fraud_alerts (id, target_user_id, alert_type, severity, status, title, description, created_at, updated_at, tenant_id)
  VALUES (9701, 9001, 'MULTI_ACCOUNT', 85, 'PENDING_REVIEW', 't1 alert', 'desc', now(), now(), 1),
         (9702, 9002, 'MULTI_ACCOUNT', 90, 'PENDING_REVIEW', 't2 alert', 'desc', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('fraud_alerts seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO device_fingerprints (id, user_id, fingerprint, ip_address, first_seen, last_seen, tenant_id)
  VALUES (9801, 9001, 'fp-1', '10.0.0.1', now(), now(), 1),
         (9802, 9002, 'fp-2', '10.0.0.2', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('device_fingerprints seed skipped:', e.message.slice(0, 90)));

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

const allAlerts = `SELECT id FROM fraud_alerts WHERE id IN (9701, 9702) ORDER BY id`;
const allFps = `SELECT id FROM device_fingerprints WHERE id IN (9801, 9802) ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([allAlerts, allFps], { 'app.platform_role': 'SUPER_ADMIN' });
record('fraud platform context sees alerts + fingerprints from BOTH tenants (control center)', r[0].rows.length === 2 && r[1].rows.length === 2, `alerts=${r[0].rows.length} fps=${r[1].rows.length}`);

r = await asRole([allAlerts]);
record('NULL-GUC read sees NO fraud alerts (guardrail — fraud engine must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE fraud_alerts FORCE ROW LEVEL SECURITY;
  ALTER TABLE fraud_rules FORCE ROW LEVEL SECURITY;
  ALTER TABLE device_fingerprints FORCE ROW LEVEL SECURITY;
`);

r = await asRole([allAlerts, allFps], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: fraud platform context still sees alerts + fingerprints from BOTH tenants', r[0].rows.length === 2 && r[1].rows.length === 2, `alerts=${r[0].rows.length} fps=${r[1].rows.length}`);

r = await asRole([allAlerts], { 'app.tenant_id': '1' });
record('FORCE: tenant context sees only its own alerts', r[0].rows.length === 1 && r[0].rows[0].id === 9701, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([allAlerts]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE fraud_alerts NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE fraud_rules NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE device_fingerprints NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`FRAUD READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
