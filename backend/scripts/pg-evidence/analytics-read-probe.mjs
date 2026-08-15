#!/usr/bin/env node
// ============================================================
// WMPC — Analytics/admin-reporting read-posture probe (module 17)
//
// Proves the analytics read posture against real PostgreSQL:
//   1. Vendor dashboards are the VENDOR's OWN data: under the vendor's
//      own tenant GUC they resolve correctly (record-derived tenant,
//      module-12 doctrine) — a NULL GUC would return zero rows
//      post-FORCE for a header-less API client.
//   2. Admin platform stats are PLATFORM-wide: under the SUPER_ADMIN
//      GUC they span all tenants; tenant contexts see only their own.
//   3. FORCE simulation on the analytics tables (orders/analytics_events/
//      bi_reports/scheduled_reports) proves both postures.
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

// Seed (idempotent): orders per vendor tenant + analytics events.
// Order ids 9701/9702 are shared with shipment-read-probe, which leaves
// `shipments` rows referencing them. Deleting the orders first therefore
// tripped shipments_order_id_fkey and aborted this probe whenever the two ran
// in the same session (probe order is alphabetical, so analytics ran first on
// a clean DB and only failed on a re-run — an order-dependent break). Clear the
// dependent rows before the parent, and keep the shipment ids in sync with
// that probe's fixture.
await admin.query(`DELETE FROM analytics_events WHERE id IN (9401, 9402);
DELETE FROM shipments WHERE order_id IN (9701, 9702);
DELETE FROM orders WHERE id IN (9701, 9702);
DELETE FROM bi_reports WHERE id IN (9801, 9802);`);
await admin.query(`
  INSERT INTO orders (id, order_number, customer_id, vendor_id, status, subtotal, total_amount, payment_method, currency, created_at, updated_at, tenant_id)
  VALUES (9701, 'AN-ORD-1', 9001, 1, 'PAID', 5000, 5000, 'WALLET', 'NGN', now(), now(), 1),
         (9702, 'AN-ORD-2', 9002, 2, 'PAID', 7000, 7000, 'WALLET', 'NGN', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('orders seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO analytics_events (id, event_type, vendor_id, metadata, created_at, tenant_id)
  VALUES (9401, 'VIEW', 1, '{}', now(), 1),
         (9402, 'VIEW', 2, '{}', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('analytics seed skipped:', e.message.slice(0, 80)));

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

const vendorOrders = (vid) => `SELECT id FROM orders WHERE vendor_id = ${vid} ORDER BY id`;
const vendorEvents = (vid) => `SELECT id FROM analytics_events WHERE vendor_id = ${vid} ORDER BY id`;
const platformOrders = `SELECT id FROM orders WHERE id IN (9701, 9702) ORDER BY id`;
const platformEvents = `SELECT id FROM analytics_events WHERE id IN (9401, 9402) ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([vendorOrders(1), vendorEvents(1)], { 'app.tenant_id': '1' });
record('vendor tenant context sees its OWN orders + events (vendor dashboard)', r[0].rows.length === 1 && r[1].rows.length === 1, `orders=${JSON.stringify(r[0].rows.map((x) => x.id))} events=${r[1].rows.length}`);

r = await asRole([vendorOrders(1)]);
record('NULL-GUC read sees NO vendor orders (guardrail — vendor dashboards must use the record-derived tenant)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([platformOrders, platformEvents], { 'app.platform_role': 'SUPER_ADMIN' });
record('admin platform context sees ALL tenants\' orders + events (platform stats)', r[0].rows.length === 2 && r[1].rows.length === 2, `orders=${r[0].rows.length} events=${r[1].rows.length}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE orders FORCE ROW LEVEL SECURITY;
  ALTER TABLE analytics_events FORCE ROW LEVEL SECURITY;
  ALTER TABLE bi_reports FORCE ROW LEVEL SECURITY;
  ALTER TABLE scheduled_reports FORCE ROW LEVEL SECURITY;
`);

r = await asRole([vendorOrders(1), vendorEvents(1)], { 'app.tenant_id': '1' });
record('FORCE: vendor tenant context still sees its OWN orders + events', r[0].rows.length === 1 && r[1].rows.length === 1, `orders=${JSON.stringify(r[0].rows.map((x) => x.id))} events=${r[1].rows.length}`);

r = await asRole([platformOrders, platformEvents], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: admin platform context still sees ALL tenants (platform stats)', r[0].rows.length === 2 && r[1].rows.length === 2, `orders=${r[0].rows.length} events=${r[1].rows.length}`);

r = await asRole([vendorOrders(1)], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see vendor 1\'s orders', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([platformOrders]);
record('FORCE: NULL-GUC platform read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE orders NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE analytics_events NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE bi_reports NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE scheduled_reports NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`ANALYTICS READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
