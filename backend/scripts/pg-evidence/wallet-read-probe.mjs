#!/usr/bin/env node
// ============================================================
// WMPC — Wallet/escrow/payments read-posture probe (module 25)
//
// Proves the money-path read posture against real PostgreSQL:
//   1. Wallets + ledger + payment transactions are the USER's OWN
//      data served to header-less clients: under the owner's OWN
//      tenant GUC they resolve correctly (record-derived, module-12
//      doctrine); a NULL GUC returns zero rows post-FORCE.
//   2. Admin escrow/wallet totals + payment-engine consoles
//      (payment_intents is foundation FORCE) are PLATFORM-wide:
//      SUPER_ADMIN GUC sees every tenant; a NULL GUC sees nothing.
//   3. FORCE simulation on wallets/wallet_ledger/escrow_ledger/
//      payment_transactions/payment_intents proves the posture.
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

// Seed (idempotent): users 9101/9102 (tenants 1/2) + wallets + ledger
// + payment_transactions + one escrow per tenant (via a dummy order)
// + payment_intents (foundation FORCE table).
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

await admin.query(`DELETE FROM wallet_ledger WHERE id IN (9601, 9602);
DELETE FROM payment_transactions WHERE id IN (9501, 9502);
DELETE FROM escrow_ledger WHERE id IN (9401, 9402);
DELETE FROM wallets WHERE id IN (9301, 9302);
DELETE FROM payment_intents WHERE id IN (9201, 9202);
DELETE FROM orders WHERE id IN (9801, 9802);`);

await admin.query(`
  INSERT INTO wallets (id, user_id, balance, pending_balance, frozen_balance, currency, is_frozen, created_at, updated_at, tenant_id)
  VALUES (9301, 9101, 5000, 0, 0, 'NGN', false, now(), now(), 1),
         (9302, 9102, 3000, 0, 0, 'NGN', false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('wallets seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO wallet_ledger (id, wallet_id, type, category, amount, balance_before, balance_after, status, created_at, tenant_id)
  VALUES (9601, 9301, 'CREDIT', 'DEPOSIT', 5000, 0, 5000, 'COMPLETED', now(), 1),
         (9602, 9302, 'CREDIT', 'DEPOSIT', 3000, 0, 3000, 'COMPLETED', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('wallet_ledger seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO payment_transactions (id, user_id, gateway, gateway_reference, amount, currency, status, created_at, updated_at, tenant_id)
  VALUES (9501, 9101, 'PAYSTACK', 'PAY-T1-W25', 5000, 'NGN', 'SUCCESS', now(), now(), 1),
         (9502, 9102, 'PAYSTACK', 'PAY-T2-W25', 3000, 'NGN', 'SUCCESS', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('payment_transactions seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO orders (id, order_number, customer_id, vendor_id, status, subtotal, total_amount, payment_method, currency, created_at, updated_at, tenant_id)
  VALUES (9801, 'W25-ORD-1', 9101, 9101, 'PAID', 1000, 1000, 'WALLET', 'NGN', now(), now(), 1),
         (9802, 'W25-ORD-2', 9102, 9102, 'PAID', 2000, 2000, 'WALLET', 'NGN', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('orders seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO escrow_ledger (id, order_id, amount_held, amount_released, amount_refunded, status, created_at, updated_at, tenant_id)
  VALUES (9401, 9801, 1000, 0, 0, 'HELD', now(), now(), 1),
         (9402, 9802, 2000, 0, 0, 'HELD', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('escrow_ledger seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO payment_intents (id, intent_key, amount, currency, payment_method, status, risk_level, routing_reasons, metadata, created_at, updated_at, tenant_id)
  VALUES (9201, 'pi-w25-t1', 1000, 'NGN', 'CARD', 'PENDING', 'LOW', '{}', '{}', now(), now(), 1),
         (9202, 'pi-w25-t2', 2000, 'NGN', 'CARD', 'PENDING', 'LOW', '{}', '{}', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('payment_intents seed skipped:', e.message.slice(0, 90)));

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

const myWallet = `SELECT id FROM wallets WHERE user_id = 9101 ORDER BY id`;
const myLedger = `SELECT id FROM wallet_ledger WHERE wallet_id = 9301 ORDER BY id`;
const myPays = `SELECT id FROM payment_transactions WHERE user_id = 9101 ORDER BY id`;
const escrows = `SELECT id FROM escrow_ledger WHERE id IN (9401, 9402) ORDER BY id`;
const intents = `SELECT id FROM payment_intents WHERE id IN (9201, 9202) ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([myWallet, myLedger, myPays], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN wallet + ledger + payment history',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `wallet=${JSON.stringify(r[0].rows.map((x) => x.id))} ledger=${r[1].rows.length} pays=${r[2].rows.length}`);

r = await asRole([myWallet]);
record('NULL-GUC read sees NO wallet (guardrail — user-owned reads must use the record-derived tenant)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([escrows, intents], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' escrows + payment intents (admin console)',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `escrows=${JSON.stringify(r[0].rows.map((x) => x.id))} intents=${JSON.stringify(r[1].rows.map((x) => x.id))}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE wallets FORCE ROW LEVEL SECURITY;
  ALTER TABLE wallet_ledger FORCE ROW LEVEL SECURITY;
  ALTER TABLE escrow_ledger FORCE ROW LEVEL SECURITY;
  ALTER TABLE payment_transactions FORCE ROW LEVEL SECURITY;
  ALTER TABLE payment_intents FORCE ROW LEVEL SECURITY;
`);

r = await asRole([myWallet, myLedger, myPays], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN wallet + ledger + payments',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `wallet=${r[0].rows.length} ledger=${r[1].rows.length} pays=${r[2].rows.length}`);

r = await asRole([escrows, intents], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' escrows + intents',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `escrows=${r[0].rows.length} intents=${r[1].rows.length}`);

r = await asRole([`SELECT id FROM wallets WHERE user_id = 9101`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 wallet under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([myWallet, intents]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `wallets=${r[0].rows.length} intents=${r[1].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE wallets NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE wallet_ledger NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE escrow_ledger NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE payment_transactions NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`WALLET READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
 (failed.length) process.exit(1);
await admin.end();
await app.end();
