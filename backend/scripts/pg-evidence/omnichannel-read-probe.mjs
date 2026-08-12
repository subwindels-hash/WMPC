#!/usr/bin/env node
// ============================================================
// WMPC — Omnichannel / POS edge read-posture probe (module 44)
//
// Proves the omnichannel read posture against real PG:
//   1. Channel catalog + channel-order lists are admin consoles
//      that span tenants (platform).
//   2. POS/edge device + offline-queue lists are admin consoles
//      that span tenants (platform).
//   3. Owner tenant sees its OWN rows. NULL-GUC reads return
//      zero. FORCE simulation on omnichannel_channels /
//      channel_orders / edge_devices / offline_queues.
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
  DELETE FROM channel_orders WHERE id IN (10221, 10222);
  DELETE FROM channel_inventory_syncs WHERE id IN (10211, 10212);
  DELETE FROM omnichannel_channels WHERE id IN (10201, 10202);
  DELETE FROM offline_queues WHERE id IN (10241, 10242);
  DELETE FROM edge_devices WHERE id IN (10231, 10232);
`);

await admin.query(`
  INSERT INTO omnichannel_channels (id, name, display_name, config, is_active, sync_status, created_at, tenant_id)
  VALUES (10201, 'm44-web', 'M44 Web T1', '{}'::jsonb, true, 'IDLE', now(), 1),
         (10202, 'm44-api', 'M44 API T2', '{}'::jsonb, true, 'IDLE', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('channels seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO channel_inventory_syncs (id, channel_id, product_id, quantity, status, tenant_id)
  VALUES (10211, 10201, 10201, 10, 'SYNCED', 1),
         (10212, 10202, 10202, 4, 'SYNCED', 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('inventory seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO channel_orders (id, channel_id, external_order_id, data, status, created_at, tenant_id)
  VALUES (10221, 10201, 'm44-ext-t1', '{}'::jsonb, 'PENDING', now(), 1),
         (10222, 10202, 'm44-ext-t2', '{}'::jsonb, 'PENDING', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('orders seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO edge_devices (id, name, device_type, status, sync_mode, created_at, updated_at, tenant_id)
  VALUES (10231, 'M44 POS T1', 'POS', 'ONLINE', 'HYBRID', now(), now(), 1),
         (10232, 'M44 POS T2', 'POS', 'ONLINE', 'HYBRID', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('devices seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO offline_queues (id, device_id, operation, payload, status, created_at, tenant_id)
  VALUES (10241, 10231, 'create_order', '{}'::jsonb, 'PENDING', now(), 1),
         (10242, 10232, 'create_order', '{}'::jsonb, 'PENDING', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('queues seed skipped:', e.message.slice(0, 90)));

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

const ownCh = `SELECT id FROM omnichannel_channels WHERE id IN (10201, 10202) AND tenant_id = 1 ORDER BY id`;
const ownOrd = `SELECT id FROM channel_orders WHERE id IN (10221, 10222) AND tenant_id = 1 ORDER BY id`;
const ownDev = `SELECT id FROM edge_devices WHERE id IN (10231, 10232) AND tenant_id = 1 ORDER BY id`;
const ownQ = `SELECT id FROM offline_queues WHERE id IN (10241, 10242) AND tenant_id = 1 ORDER BY id`;
const allCh = `SELECT id FROM omnichannel_channels WHERE id IN (10201, 10202) ORDER BY id`;
const allOrd = `SELECT id FROM channel_orders WHERE id IN (10221, 10222) ORDER BY id`;
const allDev = `SELECT id FROM edge_devices WHERE id IN (10231, 10232) ORDER BY id`;
const allQ = `SELECT id FROM offline_queues WHERE id IN (10241, 10242) ORDER BY id`;
const byName = `SELECT id FROM omnichannel_channels WHERE name = 'm44-web'`;

let r = await asRole([ownCh, ownOrd, ownDev, ownQ], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN channel + order + POS device + queue',
  r[0].rows.length === 1 && r[0].rows[0].id === 10201
    && r[1].rows.length === 1 && r[1].rows[0].id === 10221
    && r[2].rows.length === 1 && r[2].rows[0].id === 10231
    && r[3].rows.length === 1 && r[3].rows[0].id === 10241,
  `ch=${JSON.stringify(r[0].rows.map((x) => x.id))} ord=${JSON.stringify(r[1].rows.map((x) => x.id))} dev=${JSON.stringify(r[2].rows.map((x) => x.id))} q=${JSON.stringify(r[3].rows.map((x) => x.id))}`);

r = await asRole([ownCh, ownOrd, ownDev, ownQ, allCh, allOrd]);
record('NULL-GUC read sees NO omnichannel/POS rows (guardrail — admin channel/order/device/queue lists must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allCh, allOrd, allDev, allQ, byName], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' channels + orders + devices + queues (admin console)',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 1,
  `ch=${r[0].rows.length} ord=${r[1].rows.length} dev=${r[2].rows.length} q=${r[3].rows.length} name=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE omnichannel_channels FORCE ROW LEVEL SECURITY;
  ALTER TABLE channel_inventory_syncs FORCE ROW LEVEL SECURITY;
  ALTER TABLE channel_orders FORCE ROW LEVEL SECURITY;
  ALTER TABLE edge_devices FORCE ROW LEVEL SECURITY;
  ALTER TABLE offline_queues FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownCh, ownOrd, ownDev, ownQ], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN channel + order + device + queue',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1 && r[3].rows.length === 1,
  `ch=${r[0].rows.length} ord=${r[1].rows.length} dev=${r[2].rows.length} q=${r[3].rows.length}`);

r = await asRole([allCh, allOrd, allDev, allQ], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' channels + orders + devices + queues',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `ch=${r[0].rows.length} ord=${r[1].rows.length} dev=${r[2].rows.length} q=${r[3].rows.length}`);

r = await asRole([ownCh, ownOrd], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 channels/orders under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `ch=${r[0].rows.length} ord=${r[1].rows.length}`);

r = await asRole([ownCh, ownOrd, ownDev, ownQ, allCh, allQ]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE omnichannel_channels NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE channel_inventory_syncs NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE channel_orders NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE edge_devices NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE offline_queues NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`OMNICHANNEL READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
