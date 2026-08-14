#!/usr/bin/env node
// ============================================================
// WMPC — Tax / AML / Financial Crime read-posture probe (module 50)
//
// Proves the tax/AML/financial-crime read posture against real PG:
//   1. Owner tenant context reads its OWN tax rule + AML row +
//      compliance check + financial event.
//   2. Admin / checkout catalogs span tenants (platform SUPER_ADMIN).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      tax_rules / aml_transaction_monitorings / compliance_checks /
//      financial_domain_events.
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
  DELETE FROM tax_rules WHERE id IN (10451, 10452);
  DELETE FROM aml_transaction_monitorings WHERE id IN (10461, 10462);
  DELETE FROM compliance_checks WHERE id IN (10471, 10472);
  DELETE FROM financial_domain_events WHERE id IN (10481, 10482);
`);

await admin.query(`
  INSERT INTO tax_rules (id, jurisdiction, tax_type, rate, is_inclusive, min_amount, is_active, created_at, updated_at, tenant_id)
  VALUES (10451, 'm50-j1', 'VAT', 7.50, false, 0, true, now(), now(), 1),
         (10452, 'm50-j2', 'VAT', 15.00, false, 0, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('tax_rules seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO aml_transaction_monitorings (id, user_id, amount, currency, risk_score, status, detected_at, tenant_id)
  VALUES (10461, 9101, 1000, 'NGN', 80, 'FLAGGED', now(), 1),
         (10462, 9102, 2000, 'NGN', 85, 'FLAGGED', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('aml seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO compliance_checks (id, user_id, check_type, status, risk_level, created_at, updated_at, tenant_id)
  VALUES (10471, 9101, 'KYC', 'PENDING', 'LOW', now(), now(), 1),
         (10472, 9102, 'KYC', 'PENDING', 'LOW', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('checks seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO financial_domain_events (id, event_key, event_type, emitted_by, status, payload, deliveries, attempts, occurred_at, created_at, tenant_id)
  VALUES (10481, 'm50-evt-t1', 'payment_intent.succeeded', 'SYSTEM', 'RECEIVED', '{}'::jsonb, '[]'::jsonb, 0, now(), now(), 1),
         (10482, 'm50-evt-t2', 'payment_intent.succeeded', 'SYSTEM', 'RECEIVED', '{}'::jsonb, '[]'::jsonb, 0, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('events seed skipped:', e.message.slice(0, 90)));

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

const ownTax = `SELECT id FROM tax_rules WHERE id IN (10451, 10452) AND tenant_id = 1 ORDER BY id`;
const ownAml = `SELECT id FROM aml_transaction_monitorings WHERE id IN (10461, 10462) AND tenant_id = 1 ORDER BY id`;
const ownChk = `SELECT id FROM compliance_checks WHERE id IN (10471, 10472) AND tenant_id = 1 ORDER BY id`;
const ownEvt = `SELECT id FROM financial_domain_events WHERE id IN (10481, 10482) AND tenant_id = 1 ORDER BY id`;
const allTax = `SELECT id FROM tax_rules WHERE id IN (10451, 10452) ORDER BY id`;
const allAml = `SELECT id FROM aml_transaction_monitorings WHERE id IN (10461, 10462) ORDER BY id`;
const allChk = `SELECT id FROM compliance_checks WHERE id IN (10471, 10472) ORDER BY id`;
const allEvt = `SELECT id FROM financial_domain_events WHERE id IN (10481, 10482) ORDER BY id`;
const byJur = `SELECT id FROM tax_rules WHERE jurisdiction = 'm50-j1'`;

let r = await asRole([ownTax, ownAml, ownChk, ownEvt], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN tax rule + AML row + compliance check + financial event',
  r[0].rows.length === 1 && r[0].rows[0].id === 10451
    && r[1].rows.length === 1 && r[1].rows[0].id === 10461
    && r[2].rows.length === 1 && r[2].rows[0].id === 10471
    && r[3].rows.length === 1 && r[3].rows[0].id === 10481,
  `tax=${JSON.stringify(r[0].rows.map((x) => x.id))} aml=${JSON.stringify(r[1].rows.map((x) => x.id))} chk=${JSON.stringify(r[2].rows.map((x) => x.id))} evt=${JSON.stringify(r[3].rows.map((x) => x.id))}`);

r = await asRole([ownTax, ownAml, ownChk, allTax, allAml, byJur]);
record('NULL-GUC read sees NO tax/AML rows (guardrail — checkout tax + AML consoles must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allTax, allAml, allChk, allEvt, byJur], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' tax rules + AML rows + checks + events (checkout + admin)',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 1,
  `tax=${r[0].rows.length} aml=${r[1].rows.length} chk=${r[2].rows.length} evt=${r[3].rows.length} jur=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE tax_rules FORCE ROW LEVEL SECURITY;
  ALTER TABLE aml_transaction_monitorings FORCE ROW LEVEL SECURITY;
  ALTER TABLE compliance_checks FORCE ROW LEVEL SECURITY;
  ALTER TABLE financial_domain_events FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownTax, ownAml, ownChk, ownEvt], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN tax rule + AML row + check + event',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1 && r[3].rows.length === 1,
  `tax=${r[0].rows.length} aml=${r[1].rows.length} chk=${r[2].rows.length} evt=${r[3].rows.length}`);

r = await asRole([allTax, allAml, allChk, allEvt, byJur], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' tax rules + AML rows + checks + events',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 1,
  `tax=${r[0].rows.length} aml=${r[1].rows.length} chk=${r[2].rows.length} evt=${r[3].rows.length} jur=${r[4].rows.length}`);

r = await asRole([ownTax, ownAml, ownChk], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 tax/AML/check under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0 && r[2].rows.length === 0,
  `tax=${r[0].rows.length} aml=${r[1].rows.length} chk=${r[2].rows.length}`);

r = await asRole([ownTax, ownAml, ownChk, allTax, allEvt, byJur]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

// `financial_domain_events` is deliberately NOT reverted: it ships FORCE from
// 20260811000000_tenant_rls_foundation, so a blanket NO FORCE here left a
// foundation money-path table WEAKER after running the probe than before it —
// a probe must never downgrade the database it is inspecting. The other three
// are ENABLE-only in the migrations, so reverting them restores the real
// pre-probe state.
await admin.query(`
  ALTER TABLE tax_rules NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE aml_transaction_monitorings NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE compliance_checks NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`TAX/AML READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
