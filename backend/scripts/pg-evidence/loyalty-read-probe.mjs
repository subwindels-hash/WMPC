#!/usr/bin/env node
// ============================================================
// WMPC — Loyalty/bundles read-posture probe (module 24)
//
// Proves the loyalty/bundles read posture against real PostgreSQL:
//   1. Loyalty accounts/transactions are the USER's OWN data served
//      to header-less clients: under the owner's OWN tenant GUC they
//      resolve correctly (record-derived, module-12 doctrine); a
//      NULL GUC returns zero rows post-FORCE.
//   2. Product bundles are PUBLIC product-facing data (storefront
//      across the whole mall): the platform context (SUPER_ADMIN GUC)
//      sees every tenant's bundles.
//   3. FORCE simulation on loyalty_accounts/loyalty_transactions/
//      product_bundles proves the posture end-to-end.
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

// Seed (idempotent): loyalty account + transaction for user 9001 (tenant 1);
// one bundle per tenant.
await admin.query(`DELETE FROM loyalty_transactions WHERE id IN (9701, 9702);
DELETE FROM loyalty_accounts WHERE user_id IN (9001, 9002);
DELETE FROM product_bundles WHERE id IN (9801, 9802);`);
await admin.query(`
  INSERT INTO loyalty_accounts (id, user_id, points_balance, lifetime_points, tier, created_at, updated_at, tenant_id)
  VALUES (9901, 9001, 500, 1500, 'GOLD', now(), now(), 1),
         (9902, 9002, 200, 800, 'SILVER', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('loyalty_accounts seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO loyalty_transactions (id, user_id, points, reason, balance_after, created_at, tenant_id)
  VALUES (9701, 9001, 500, 'PURCHASE', 500, now(), 1),
         (9702, 9002, 200, 'PURCHASE', 200, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('loyalty_transactions seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO product_bundles (id, vendor_id, name, slug, bundle_price, is_active, created_at, updated_at, tenant_id)
  VALUES (9801, 1, 'T1 Bundle', 't1-bundle', 3000, true, now(), now(), 1),
         (9802, 2, 'T2 Bundle', 't2-bundle', 4000, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('product_bundles seed skipped:', e.message.slice(0, 90)));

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

const myAccount = `SELECT id FROM loyalty_accounts WHERE user_id = 9001 ORDER BY id`;
const myTxns = `SELECT id FROM loyalty_transactions WHERE user_id = 9001 ORDER BY id`;
const bundles = `SELECT id FROM product_bundles WHERE is_active = true AND id IN (9801, 9802) ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([myAccount, myTxns], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN loyalty account + transactions', r[0].rows.length === 1 && r[1].rows.length === 1, `acct=${JSON.stringify(r[0].rows.map((x) => x.id))} txns=${r[1].rows.length}`);

r = await asRole([myAccount]);
record('NULL-GUC read sees NO loyalty account (guardrail — user-owned reads must use the record-derived tenant)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([bundles], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' bundles (public storefront)', r[0].rows.length === 2, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE loyalty_accounts FORCE ROW LEVEL SECURITY;
  ALTER TABLE loyalty_transactions FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_bundles FORCE ROW LEVEL SECURITY;
`);

r = await asRole([myAccount, myTxns], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN loyalty account + transactions', r[0].rows.length === 1 && r[1].rows.length === 1, `acct=${r[0].rows.length} txns=${r[1].rows.length}`);

r = await asRole([bundles], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' bundles', r[0].rows.length === 2, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([`SELECT id FROM loyalty_accounts WHERE user_id = 9001`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 loyalty account under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([bundles]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE loyalty_accounts NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE loyalty_transactions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE product_bundles NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`LOYALTY READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
