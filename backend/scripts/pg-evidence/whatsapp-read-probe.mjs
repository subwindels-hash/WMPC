#!/usr/bin/env node
// ============================================================
// WMPC — WhatsApp Commerce read-posture probe (module 47)
//
// Proves the WhatsApp commerce read posture against real PG:
//   1. wa_id federation is identity resolution (platform).
//   2. Cart + order-by-number are the owner's OWN data.
//   3. NULL-GUC reads return zero. FORCE simulation on
//      identity_federations / cart_sessions / orders.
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
  DELETE FROM cart_sessions WHERE id IN (10331, 10332);
  DELETE FROM orders WHERE id IN (10341, 10342);
  DELETE FROM identity_federations WHERE id IN (10321, 10322);
`);

await admin.query(`
  INSERT INTO identity_federations (id, provider, user_id, external_id, created_at, tenant_id)
  VALUES (10321, 'whatsapp', 9101, 'm47-wa-t1', now(), 1),
         (10322, 'whatsapp', 9102, 'm47-wa-t2', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('federation seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO cart_sessions (id, user_id, items, status, total, created_at, updated_at, tenant_id)
  VALUES (10331, 9101, '[]'::jsonb, 'ACTIVE', 0, now(), now(), 1),
         (10332, 9102, '[]'::jsonb, 'ACTIVE', 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('cart seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO orders (id, order_number, customer_id, vendor_id, status, subtotal, total_amount, payment_method, currency, created_at, updated_at, tenant_id)
  VALUES (10341, 'WMPC-M47-T1', 9101, 9101, 'PENDING', 100, 100, 'WALLET', 'NGN', now(), now(), 1),
         (10342, 'WMPC-M47-T2', 9102, 9102, 'PENDING', 200, 200, 'WALLET', 'NGN', now(), now(), 2)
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

const ownFed = `SELECT id FROM identity_federations WHERE id IN (10321, 10322) AND tenant_id = 1 ORDER BY id`;
const ownCart = `SELECT id FROM cart_sessions WHERE id IN (10331, 10332) AND tenant_id = 1 ORDER BY id`;
const ownOrd = `SELECT id FROM orders WHERE id IN (10341, 10342) AND tenant_id = 1 ORDER BY id`;
const byWa = `SELECT id FROM identity_federations WHERE provider = 'whatsapp' AND external_id = 'm47-wa-t1'`;
const allFed = `SELECT id FROM identity_federations WHERE id IN (10321, 10322) ORDER BY id`;
const allCart = `SELECT id FROM cart_sessions WHERE id IN (10331, 10332) ORDER BY id`;
const allOrd = `SELECT id FROM orders WHERE id IN (10341, 10342) ORDER BY id`;
const byNum = `SELECT id FROM orders WHERE order_number = 'WMPC-M47-T1'`;

let r = await asRole([ownFed, ownCart, ownOrd], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN federation + cart + order',
  r[0].rows.length === 1 && r[0].rows[0].id === 10321
    && r[1].rows.length === 1 && r[1].rows[0].id === 10331
    && r[2].rows.length === 1 && r[2].rows[0].id === 10341,
  `fed=${JSON.stringify(r[0].rows.map((x) => x.id))} cart=${JSON.stringify(r[1].rows.map((x) => x.id))} ord=${JSON.stringify(r[2].rows.map((x) => x.id))}`);

r = await asRole([ownFed, ownCart, ownOrd, allFed, byWa, byNum]);
record('NULL-GUC read sees NO whatsapp commerce rows (guardrail — wa_id lookup must use the platform context; cart/order must use record-derived tenant)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allFed, byWa, allCart, allOrd, byNum], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' federations + carts + orders (wa_id identity + admin)',
  r[0].rows.length === 2 && r[1].rows.length === 1 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 1,
  `fed=${r[0].rows.length} wa=${r[1].rows.length} cart=${r[2].rows.length} ord=${r[3].rows.length} num=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE identity_federations FORCE ROW LEVEL SECURITY;
  ALTER TABLE cart_sessions FORCE ROW LEVEL SECURITY;
  ALTER TABLE orders FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownFed, ownCart, ownOrd], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN federation + cart + order',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `fed=${r[0].rows.length} cart=${r[1].rows.length} ord=${r[2].rows.length}`);

r = await asRole([allFed, byWa], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' federations (wa_id lookup)',
  r[0].rows.length === 2 && r[1].rows.length === 1,
  `fed=${r[0].rows.length} wa=${r[1].rows.length}`);

r = await asRole([ownCart, ownOrd], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 cart/order under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `cart=${r[0].rows.length} ord=${r[1].rows.length}`);

r = await asRole([ownFed, ownCart, ownOrd, allFed, byWa]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE identity_federations NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE cart_sessions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE orders NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`WHATSAPP READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
