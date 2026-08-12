#!/usr/bin/env node
// ============================================================
// WMPC — Orders/checkout read-posture probe (module 26)
//
// Proves the order/refund/return/cart read posture against real PG:
//   1. getOrder is a by-id lookup: platform context (SUPER_ADMIN GUC)
//      resolves any tenant's order; a NULL GUC returns zero rows.
//   2. listOrders for a CUSTOMER is the user's OWN data: under the
//      owner's tenant GUC their orders resolve; another tenant cannot
//      see them.
//   3. Admin refund/return/cart consoles are PLATFORM-wide.
//   4. FORCE simulation on orders/refunds/return_requests/cart_sessions.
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

await admin.query(`DELETE FROM refunds WHERE id IN (9861, 9862);
DELETE FROM return_requests WHERE id IN (9871, 9872);
DELETE FROM cart_sessions WHERE id IN (9881, 9882);
DELETE FROM orders WHERE id IN (9851, 9852);`);

await admin.query(`
  INSERT INTO orders (id, order_number, customer_id, vendor_id, status, subtotal, total_amount, payment_method, currency, created_at, updated_at, tenant_id)
  VALUES (9851, 'M26-ORD-1', 9101, 9101, 'PAID', 1500, 1500, 'WALLET', 'NGN', now(), now(), 1),
         (9852, 'M26-ORD-2', 9102, 9102, 'PAID', 2500, 2500, 'WALLET', 'NGN', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('orders seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO refunds (id, order_id, amount, reason, status, created_at, updated_at, tenant_id)
  VALUES (9861, 9851, 1500, 'test', 'PENDING', now(), now(), 1),
         (9862, 9852, 2500, 'test', 'PENDING', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('refunds seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO return_requests (id, order_id, user_id, type, reason, status, audit_history, created_at, updated_at, tenant_id)
  VALUES (9871, 9851, 9101, 'RETURN', 'test', 'REQUESTED', '[]', now(), now(), 1),
         (9872, 9852, 9102, 'RETURN', 'test', 'REQUESTED', '[]', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('return_requests seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO cart_sessions (id, user_id, items, status, total, created_at, updated_at, tenant_id)
  VALUES (9881, 9101, '[]', 'ACTIVE', 100, now(), now(), 1),
         (9882, 9102, '[]', 'ACTIVE', 200, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('cart_sessions seed skipped:', e.message.slice(0, 90)));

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

const byId = `SELECT id FROM orders WHERE id = 9851`;
const myOrders = `SELECT id FROM orders WHERE customer_id = 9101 ORDER BY id`;
const allSeed = `SELECT id FROM orders WHERE id IN (9851, 9852) ORDER BY id`;
const refunds = `SELECT id FROM refunds WHERE id IN (9861, 9862) ORDER BY id`;
const returns = `SELECT id FROM return_requests WHERE id IN (9871, 9872) ORDER BY id`;
const carts = `SELECT id FROM cart_sessions WHERE id IN (9881, 9882) ORDER BY id`;

let r = await asRole([byId, myOrders], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN order by id + list',
  r[0].rows.length === 1 && r[1].rows.length >= 1,
  `byid=${JSON.stringify(r[0].rows.map((x) => x.id))} list=${r[1].rows.length}`);

r = await asRole([byId]);
record('NULL-GUC read sees NO order (guardrail — getOrder must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([allSeed, refunds, returns, carts], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' orders + refunds + returns + carts (admin console)',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `orders=${r[0].rows.length} refunds=${r[1].rows.length} returns=${r[2].rows.length} carts=${r[3].rows.length}`);

await admin.query(`
  ALTER TABLE orders FORCE ROW LEVEL SECURITY;
  ALTER TABLE refunds FORCE ROW LEVEL SECURITY;
  ALTER TABLE return_requests FORCE ROW LEVEL SECURITY;
  ALTER TABLE cart_sessions FORCE ROW LEVEL SECURITY;
`);

r = await asRole([byId, myOrders], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN order by id + list',
  r[0].rows.length === 1 && r[1].rows.length >= 1,
  `byid=${r[0].rows.length} list=${r[1].rows.length}`);

r = await asRole([allSeed, refunds], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' orders + refunds',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `orders=${r[0].rows.length} refunds=${r[1].rows.length}`);

r = await asRole([byId], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 order under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([byId, refunds]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `orders=${r[0].rows.length} refunds=${r[1].rows.length}`);

await admin.query(`
  ALTER TABLE orders NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE refunds NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE return_requests NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE cart_sessions NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`ORDER READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
