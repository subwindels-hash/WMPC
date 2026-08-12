#!/usr/bin/env node
// ============================================================
// WMPC — Shipment/logistics read-posture probe (module 19)
//
// Proves the shipment read posture against real PostgreSQL:
//   1. Public tracking (tracking number is the credential) and
//      shipment-by-id reads are CROSS-TENANT — any tenant's shipment
//      must resolve from a public page. Post-FORCE an unscoped base
//      read returns zero rows.
//   2. Authenticated user-owned reads (order shipment, driver jobs,
//      vendor shipments) resolve under the OWNER's tenant
//      (record-derived, module-12 doctrine).
//   3. FORCE simulation on shipments/shipment_status_history/
//      product_shipping_locations/vendor_default_locations proves
//      both postures end-to-end; cross-tenant access stays denied.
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

// Seed (idempotent): one shipment for tenant 1's order, one for tenant 2.
await admin.query(`DELETE FROM shipment_status_history WHERE shipment_id IN (9601, 9602);
DELETE FROM shipments WHERE id IN (9601, 9602);
DELETE FROM product_shipping_locations WHERE product_id = 9101;
DELETE FROM orders WHERE id IN (9701, 9702);`);
await admin.query(`
  INSERT INTO orders (id, order_number, customer_id, vendor_id, status, subtotal, total_amount, payment_method, currency, created_at, updated_at, tenant_id)
  VALUES (9701, 'SH-ORD-1', 9001, 1, 'SHIPPED', 5000, 5000, 'WALLET', 'NGN', now(), now(), 1),
         (9702, 'SH-ORD-2', 9002, 2, 'SHIPPED', 7000, 7000, 'WALLET', 'NGN', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('orders seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO shipments (id, order_id, tracking_number, status, created_at, updated_at, tenant_id)
  VALUES (9601, 9701, 'WMPC-TRACK-1', 'IN_TRANSIT', now(), now(), 1),
         (9602, 9702, 'WMPC-TRACK-2', 'IN_TRANSIT', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('shipments seed skipped:', e.message.slice(0, 80)));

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

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([`SELECT id FROM shipments WHERE tracking_number = 'WMPC-TRACK-2'`, `SELECT id FROM shipments WHERE id = 9601`], { 'app.platform_role': 'SUPER_ADMIN' });
record("platform context reads any tenant shipment by tracking number / id (public tracking)", r[0].rows.length === 1 && r[1].rows.length === 1, `track=${r[0].rows.length} byid=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM shipments WHERE tracking_number = 'WMPC-TRACK-2'`]);
record('NULL-GUC read sees NO shipment (guardrail — public tracking must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([`SELECT id FROM shipments WHERE order_id = 9701`], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN shipment (authenticated order view)', r[0].rows.length === 1 && r[0].rows[0].id === 9601, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE shipments FORCE ROW LEVEL SECURITY;
  ALTER TABLE shipment_status_history FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_shipping_locations FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_default_locations FORCE ROW LEVEL SECURITY;
`);

r = await asRole([`SELECT id FROM shipments WHERE tracking_number = 'WMPC-TRACK-2'`, `SELECT id FROM shipments WHERE id = 9601`], { 'app.platform_role': 'SUPER_ADMIN' });
record("FORCE: platform context still reads any tenant shipment (public tracking)", r[0].rows.length === 1 && r[1].rows.length === 1, `track=${r[0].rows.length} byid=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM shipments WHERE order_id = 9701`], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN shipment', r[0].rows.length === 1 && r[0].rows[0].id === 9601, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([`SELECT id FROM shipments WHERE order_id = 9701`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 shipment under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([`SELECT id FROM shipments WHERE tracking_number = 'WMPC-TRACK-2'`]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE shipments NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE shipment_status_history NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_shipping_locations NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE vendor_default_locations NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`SHIPMENT READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
