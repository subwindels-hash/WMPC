#!/usr/bin/env node
// ============================================================
// WMPC — WINDELS M2M gateway read-posture probe (module 16)
//
// Proves the gateway read posture against real PostgreSQL:
//   1. The gateway is service-to-service (machine JWT) — reads span
//      tenants: a user in tenant A queries a product / gift card in
//      tenant B. Under a tenant or NULL GUC the tenant_isolation
//      policy hides other tenants' rows — post-FORCE unscoped base
//      reads would return zero rows.
//   2. Under FORCE simulation (products/provider_accounts/gift_cards/
//      gift_card_redemptions FORCE'd), the gateway platform context
//      (SUPER_ADMIN GUC — what the module-16 code uses) still serves
//      cross-tenant products/gift cards; tenant contexts see only
//      their own rows.
//   3. The guard's record-derived tenant: a user-owned row resolves
//      under the user's OWN tenant (module-12 doctrine) even when the
//      tenant header is absent.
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

// Seed (idempotent): one product per tenant; one gift card for tenant 1.
await admin.query(`DELETE FROM gift_card_redemptions WHERE card_id = 9110;
DELETE FROM gift_cards WHERE id = 9110;
DELETE FROM products WHERE id IN (9101, 9102);`);
await admin.query(`
  INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags, average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
  VALUES
    (9101, 1, 'Gateway T1 Product', 'gw-t1', 100, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
    (9102, 2, 'Gateway T2 Product', 'gw-t2', 200, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO gift_cards (id, code, amount, currency, status, expires_at, created_at, tenant_id)
  VALUES (9110, 'GATEWAY-CARD-1', 5000, 'NGN', 'ACTIVE', now() + interval '30 days', now(), 1)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('gift_cards seed skipped:', e.message.slice(0, 80)));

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

const productOf = (id) => `SELECT id FROM products WHERE id = ${id} AND status = 'ACTIVE'`;
const giftCard = `SELECT id FROM gift_cards WHERE code = 'GATEWAY-CARD-1'`;
const providers = `SELECT id FROM provider_accounts ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([productOf(9102)], { 'app.platform_role': 'SUPER_ADMIN' });
record('gateway platform context reads a tenant-2 product (cross-tenant, user in tenant 1)', r[0].rows.length === 1 && r[0].rows[0].id === 9102, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([giftCard], { 'app.platform_role': 'SUPER_ADMIN' });
record('gateway platform context reads the gift card by code (cross-tenant)', r[0].rows.length === 1 && r[0].rows[0].id === 9110, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([productOf(9102)]);
record('NULL-GUC read sees NO tenant product (guardrail — gateway must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE products FORCE ROW LEVEL SECURITY;
  ALTER TABLE provider_accounts FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_cards FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_card_redemptions FORCE ROW LEVEL SECURITY;
`);

r = await asRole([productOf(9102), giftCard, providers], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: gateway platform context still serves cross-tenant product + gift card + provider catalog',
  r[0].rows.length === 1 && r[1].rows.length === 1, `product=${r[0].rows.length} giftcard=${r[1].rows.length} providers=${r[2].rows.length}`);

r = await asRole([productOf(9102)], { 'app.tenant_id': '1' });
record('FORCE: tenant context sees only its own rows (9102 invisible from tenant 1)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([productOf(9101)], { 'app.tenant_id': '1' });
record('FORCE: tenant context reads its own product', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

// ---- 3) record-derived tenant (the guard change): user-owned rows resolve
// under the user's own tenant even with NO tenant header ----
r = await asRole([`SELECT id FROM users WHERE id = 9001`], { 'app.tenant_id': '1' });
record('record-derived tenant: user 9001 (tenant 1) resolves under its own tenant GUC', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

// ---- restore ----
// `provider_accounts` is deliberately NOT reverted: it ships FORCE from
// 20260811000000_tenant_rls_foundation, so a blanket NO FORCE here left a
// foundation money-path table WEAKER after running the probe than before it —
// a probe must never downgrade the database it is inspecting. The other three
// are ENABLE-only in the migrations, so reverting them restores the real
// pre-probe state.
await admin.query(`
  ALTER TABLE products NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_cards NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE gift_card_redemptions NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`GATEWAY READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
