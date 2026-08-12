#!/usr/bin/env node
// ============================================================
// WMPC — B2B read-posture probe (module 43)
//
// Proves the B2B read posture against real PG:
//   1. Account / PO / quote rows are the owner's OWN data.
//   2. Public by-id / by-reg / by-quote-number + admin lists
//      span tenants (platform).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      b2b_accounts / purchase_orders / b2b_quotes.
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
  DELETE FROM b2b_quotes WHERE id IN (10191, 10192);
  DELETE FROM purchase_orders WHERE id IN (10181, 10182);
  DELETE FROM b2b_accounts WHERE id IN (10171, 10172);
`);

await admin.query(`
  INSERT INTO b2b_accounts (id, company_name, reg_number, contact_email, credit_limit, payment_terms, status, owner_id, created_at, updated_at, tenant_id)
  VALUES (10171, 'M43 Co T1', 'm43-reg-t1', 't1@b2b.example', 10000, 'NET_30', 'APPROVED', 9101, now(), now(), 1),
         (10172, 'M43 Co T2', 'm43-reg-t2', 't2@b2b.example', 8000, 'NET_30', 'APPROVED', 9102, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('accounts seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO purchase_orders (id, po_number, account_id, vendor_id, status, items, total, created_at, updated_at, tenant_id)
  VALUES (10181, 'PO-M43-T1', 10171, 9101, 'SUBMITTED', '[]', 500, now(), now(), 1),
         (10182, 'PO-M43-T2', 10172, 9102, 'SUBMITTED', '[]', 700, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('po seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO b2b_quotes (id, quote_number, account_id, vendor_id, items, status, created_at, updated_at, tenant_id)
  VALUES (10191, 'QT-M43-T1', 10171, 9101, '[]', 'SENT', now(), now(), 1),
         (10192, 'QT-M43-T2', 10172, 9102, '[]', 'SENT', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('quotes seed skipped:', e.message.slice(0, 90)));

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

const ownAcct = `SELECT id FROM b2b_accounts WHERE owner_id = 9101 ORDER BY id`;
const ownPo = `SELECT id FROM purchase_orders WHERE vendor_id = 9101 ORDER BY id`;
const ownQt = `SELECT id FROM b2b_quotes WHERE vendor_id = 9101 ORDER BY id`;
const allAcct = `SELECT id FROM b2b_accounts WHERE id IN (10171, 10172) ORDER BY id`;
const allPo = `SELECT id FROM purchase_orders WHERE id IN (10181, 10182) ORDER BY id`;
const allQt = `SELECT id FROM b2b_quotes WHERE id IN (10191, 10192) ORDER BY id`;
const byReg = `SELECT id FROM b2b_accounts WHERE reg_number = 'm43-reg-t1'`;
const byNum = `SELECT id FROM b2b_quotes WHERE quote_number = 'QT-M43-T1'`;

let r = await asRole([ownAcct, ownPo, ownQt], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN account + PO + quote',
  r[0].rows.length === 1 && r[0].rows[0].id === 10171
    && r[1].rows.length === 1 && r[1].rows[0].id === 10181
    && r[2].rows.length === 1 && r[2].rows[0].id === 10191,
  `acct=${JSON.stringify(r[0].rows.map((x) => x.id))} po=${JSON.stringify(r[1].rows.map((x) => x.id))} qt=${JSON.stringify(r[2].rows.map((x) => x.id))}`);

r = await asRole([ownAcct, ownPo, ownQt, allAcct, allQt]);
record('NULL-GUC read sees NO b2b rows (guardrail — owner lists must use record-derived tenant; public/admin lists must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allAcct, allPo, allQt, byReg, byNum], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' accounts + POs + quotes (public by-id/reg/number + admin console)',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 1 && r[4].rows.length === 1,
  `acct=${r[0].rows.length} po=${r[1].rows.length} qt=${r[2].rows.length} reg=${r[3].rows.length} num=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE b2b_accounts FORCE ROW LEVEL SECURITY;
  ALTER TABLE purchase_orders FORCE ROW LEVEL SECURITY;
  ALTER TABLE b2b_quotes FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownAcct, ownPo, ownQt], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN account + PO + quote',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `acct=${r[0].rows.length} po=${r[1].rows.length} qt=${r[2].rows.length}`);

r = await asRole([allAcct, allPo, allQt], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' accounts + POs + quotes',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2,
  `acct=${r[0].rows.length} po=${r[1].rows.length} qt=${r[2].rows.length}`);

r = await asRole([ownAcct, ownPo], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 accounts/POs under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `acct=${r[0].rows.length} po=${r[1].rows.length}`);

r = await asRole([ownAcct, ownPo, ownQt, allAcct, allQt]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE b2b_accounts NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE purchase_orders NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE b2b_quotes NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`B2B READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
