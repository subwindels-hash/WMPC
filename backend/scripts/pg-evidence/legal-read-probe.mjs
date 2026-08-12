#!/usr/bin/env node
// ============================================================
// WMPC — Legal / Compliance pages read-posture probe (module 52)
//
// Proves the legal/compliance read posture against real PG:
//   1. Owner tenant context reads its OWN data request + consent.
//   2. Public legal documents + accessibility rows span tenants
//      (platform SUPER_ADMIN).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      legal_documents / data_requests / consent_records /
//      accessibility_compliances.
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
  DELETE FROM data_requests WHERE id IN (10531, 10532);
  DELETE FROM consent_records WHERE id IN (10541, 10542);
  DELETE FROM accessibility_compliances WHERE id IN (10551, 10552);
  DELETE FROM legal_documents WHERE id IN (10521, 10522);
`);

await admin.query(`
  INSERT INTO legal_documents (id, type, version, title, body, effective_at, is_active, created_at, updated_at, tenant_id)
  VALUES (10521, 'TERMS_OF_SERVICE', 'm52-v1', 'M52 ToS T1', 'owner terms', now(), true, now(), now(), 1),
         (10522, 'COOKIE_POLICY', 'm52-v2', 'M52 Cookie T2', 'other cookie', now(), true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('legal_documents seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO data_requests (id, user_id, type, status, created_at, updated_at, tenant_id)
  VALUES (10531, 9101, 'ACCESS', 'PENDING', now(), now(), 1),
         (10532, 9102, 'ACCESS', 'PENDING', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('data_requests seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO consent_records (id, user_id, consent_type, status, source, version, granted_at, created_at, tenant_id)
  VALUES (10541, 9101, 'cookie', 'GRANTED', 'user', 1, now(), now(), 1),
         (10542, 9102, 'cookie', 'GRANTED', 'user', 1, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('consent_records seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO accessibility_compliances (id, entity_type, entity_id, wcag_version, level, status, checked_at, tenant_id)
  VALUES (10551, 'page', 1, '2.2', 'AA', 'FAIL', now(), 1),
         (10552, 'page', 2, '2.2', 'AA', 'FAIL', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('a11y seed skipped:', e.message.slice(0, 90)));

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

const ownDoc = `SELECT id FROM legal_documents WHERE id IN (10521, 10522) AND tenant_id = 1 ORDER BY id`;
const ownReq = `SELECT id FROM data_requests WHERE id IN (10531, 10532) AND tenant_id = 1 ORDER BY id`;
const ownCon = `SELECT id FROM consent_records WHERE id IN (10541, 10542) AND tenant_id = 1 ORDER BY id`;
const ownA11y = `SELECT id FROM accessibility_compliances WHERE id IN (10551, 10552) AND tenant_id = 1 ORDER BY id`;
const allDoc = `SELECT id FROM legal_documents WHERE id IN (10521, 10522) ORDER BY id`;
const allReq = `SELECT id FROM data_requests WHERE id IN (10531, 10532) ORDER BY id`;
const allCon = `SELECT id FROM consent_records WHERE id IN (10541, 10542) ORDER BY id`;
const allA11y = `SELECT id FROM accessibility_compliances WHERE id IN (10551, 10552) ORDER BY id`;
const byType = `SELECT id FROM legal_documents WHERE type = 'TERMS_OF_SERVICE' AND is_active = true AND id IN (10521, 10522)`;

let r = await asRole([ownDoc, ownReq, ownCon, ownA11y], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN legal doc + data request + consent + a11y row',
  r[0].rows.length === 1 && r[0].rows[0].id === 10521
    && r[1].rows.length === 1 && r[1].rows[0].id === 10531
    && r[2].rows.length === 1 && r[2].rows[0].id === 10541
    && r[3].rows.length === 1 && r[3].rows[0].id === 10551,
  `doc=${JSON.stringify(r[0].rows.map((x) => x.id))} req=${JSON.stringify(r[1].rows.map((x) => x.id))} con=${JSON.stringify(r[2].rows.map((x) => x.id))} a11y=${JSON.stringify(r[3].rows.map((x) => x.id))}`);

r = await asRole([ownDoc, ownReq, ownCon, allDoc, byType, allA11y]);
record('NULL-GUC read sees NO legal/compliance rows (guardrail — public legal pages must use the platform context; user GDPR/consent must use record-derived tenant)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allDoc, byType, allReq, allCon, allA11y], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' legal docs + requests + consents + a11y rows',
  r[0].rows.length === 2 && r[1].rows.length === 1 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 2,
  `doc=${r[0].rows.length} tos=${r[1].rows.length} req=${r[2].rows.length} con=${r[3].rows.length} a11y=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE legal_documents FORCE ROW LEVEL SECURITY;
  ALTER TABLE data_requests FORCE ROW LEVEL SECURITY;
  ALTER TABLE consent_records FORCE ROW LEVEL SECURITY;
  ALTER TABLE accessibility_compliances FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownDoc, ownReq, ownCon, ownA11y], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN legal doc + data request + consent + a11y row',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1 && r[3].rows.length === 1,
  `doc=${r[0].rows.length} req=${r[1].rows.length} con=${r[2].rows.length} a11y=${r[3].rows.length}`);

r = await asRole([allDoc, byType, allA11y], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' legal docs + a11y rows (public pages)',
  r[0].rows.length === 2 && r[1].rows.length === 1 && r[2].rows.length === 2,
  `doc=${r[0].rows.length} tos=${r[1].rows.length} a11y=${r[2].rows.length}`);

r = await asRole([ownReq, ownCon], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 data-request/consent under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `req=${r[0].rows.length} con=${r[1].rows.length}`);

r = await asRole([ownDoc, ownReq, ownCon, allDoc, byType, allA11y]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE legal_documents NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE data_requests NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE consent_records NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE accessibility_compliances NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`LEGAL READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
