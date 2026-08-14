#!/usr/bin/env node
// ============================================================
// WMPC — Warehouse / Inventory read-posture probe (module 37)
//
// Proves the warehouse/inventory read posture against real PG:
//   1. Inventory history + warehouses/stock/picks are the vendor's OWN data.
//   2. Bins-by-warehouse-id span the mall (id is the credential).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      product_inventory / product_inventory_transactions /
//      warehouses / warehouse_items / pick_lists / warehouse_bins.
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
  DELETE FROM warehouse_bins WHERE id IN (9841, 9842);
  DELETE FROM pick_lists WHERE id IN (9831, 9832);
  DELETE FROM warehouse_items WHERE id IN (9821, 9822);
  DELETE FROM warehouses WHERE id IN (9811, 9812);
  DELETE FROM product_inventory_transactions WHERE id IN (9791, 9792);
  DELETE FROM product_inventory WHERE id IN (9781, 9782);
  DELETE FROM products WHERE id IN (9771, 9772);
`);

await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES (9771, 9101, 'M37 Inv T1', 'm37-inv-t1', 1200, 'NGN', 'ACTIVE', 8, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
         (9772, 9102, 'M37 Inv T2', 'm37-inv-t2', 1400, 'NGN', 'ACTIVE', 3, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('products seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO product_inventory (id, product_id, quantity, reserved, available, incoming, damaged, low_stock_threshold, created_at, updated_at, tenant_id)
  VALUES (9781, 9771, 8, 0, 8, 0, 0, 5, now(), now(), 1),
         (9782, 9772, 3, 0, 3, 0, 0, 5, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('inventory seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO product_inventory_transactions (id, product_id, type, quantity, balance_before, balance_after, reference, note, created_at, tenant_id)
  VALUES (9791, 9771, 'IN', 8, 0, 8, 'M37-TX-T1', 'seed t1', now(), 1),
         (9792, 9772, 'IN', 3, 0, 3, 'M37-TX-T2', 'seed t2', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('inv tx seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO warehouses (id, vendor_id, name, code, region, is_active, created_at, updated_at, tenant_id)
  VALUES (9811, 9101, 'M37 WH T1', 'M37-WH-T1', 'ABJ', true, now(), now(), 1),
         (9812, 9102, 'M37 WH T2', 'M37-WH-T2', 'LOS', true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('warehouses seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO warehouse_items (id, warehouse_id, product_id, quantity, reserved, updated_at, tenant_id)
  VALUES (9821, 9811, 9771, 8, 0, now(), 1),
         (9822, 9812, 9772, 3, 0, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('wh items seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO pick_lists (id, warehouse_id, status, items, created_at, updated_at, tenant_id)
  VALUES (9831, 9811, 'PENDING', '[]', now(), now(), 1),
         (9832, 9812, 'PENDING', '[]', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('picks seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO warehouse_bins (id, warehouse_id, aisle, shelf, bin, capacity, current_qty, created_at, tenant_id)
  VALUES (9841, 9811, 'A', '1', '01', 100, 8, now(), 1),
         (9842, 9812, 'B', '1', '01', 100, 3, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('bins seed skipped:', e.message.slice(0, 90)));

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

const ownInv = `SELECT id FROM product_inventory WHERE id IN (9781, 9782) ORDER BY id`;
const ownTx = `SELECT id FROM product_inventory_transactions WHERE product_id = 9771 ORDER BY id`;
const ownWh = `SELECT id FROM warehouses WHERE vendor_id = 9101 ORDER BY id`;
const ownStock = `SELECT id FROM warehouse_items WHERE id IN (9821, 9822) ORDER BY id`;
const ownPicks = `SELECT id FROM pick_lists WHERE id IN (9831, 9832) ORDER BY id`;
const bins = `SELECT id FROM warehouse_bins WHERE id IN (9841, 9842) ORDER BY id`;
// `ownWh` is deliberately vendor-scoped (vendor_id = 9101) because the owner
// assertion is about ONE vendor's console. Reusing it for the platform-context
// assertion was the bug: that check expects to see BOTH tenants' warehouses,
// but a vendor_id filter caps it at 1 no matter how permissive RLS is, so the
// assertion could never pass. The platform check needs its own cross-tenant
// query over the two seeded warehouses.
const allWh = `SELECT id FROM warehouses WHERE id IN (9811, 9812) ORDER BY id`;

let r = await asRole([ownInv, ownTx, ownWh], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN inventory + ledger + warehouses',
  r[0].rows.length === 1 && r[0].rows[0].id === 9781
    && r[1].rows.length === 1 && r[1].rows[0].id === 9791
    && r[2].rows.length === 1 && r[2].rows[0].id === 9811,
  `inv=${JSON.stringify(r[0].rows.map((x) => x.id))} tx=${JSON.stringify(r[1].rows.map((x) => x.id))} wh=${JSON.stringify(r[2].rows.map((x) => x.id))}`);

r = await asRole([ownInv, ownTx, ownWh, ownStock, ownPicks, bins]);
record('NULL-GUC read sees NO inventory/warehouse rows (guardrail — vendor console reads must use record-derived tenant; bins-by-id must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([ownInv, bins, allWh], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' inventory + bins + warehouses',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2,
  `inv=${r[0].rows.length} bins=${r[1].rows.length} wh=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE product_inventory FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_inventory_transactions FORCE ROW LEVEL SECURITY;
  ALTER TABLE warehouses FORCE ROW LEVEL SECURITY;
  ALTER TABLE warehouse_items FORCE ROW LEVEL SECURITY;
  ALTER TABLE pick_lists FORCE ROW LEVEL SECURITY;
  ALTER TABLE warehouse_bins FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownInv, ownTx, ownWh, ownStock, ownPicks], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN inventory + warehouses + stock + picks',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1
    && r[3].rows.length === 1 && r[3].rows[0].id === 9821
    && r[4].rows.length === 1 && r[4].rows[0].id === 9831,
  `inv=${r[0].rows.length} tx=${r[1].rows.length} wh=${r[2].rows.length} stock=${r[3].rows.length} picks=${r[4].rows.length}`);

r = await asRole([bins, ownInv], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' bins + inventory',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `bins=${r[0].rows.length} inv=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM product_inventory WHERE id = 9781`, `SELECT id FROM warehouses WHERE id = 9811`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 inventory/warehouses under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `inv=${r[0].rows.length} wh=${r[1].rows.length}`);

r = await asRole([ownInv, ownTx, ownWh, ownStock, ownPicks, bins]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE product_inventory NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_inventory_transactions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE warehouses NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE warehouse_items NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE pick_lists NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE warehouse_bins NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`INVENTORY READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
