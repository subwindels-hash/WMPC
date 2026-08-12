#!/usr/bin/env node
// ============================================================
// WMPC — User profile read-posture probe (module 54)
//
// Proves the user-profile read posture against real PG:
//   1. Owner tenant context reads its OWN user + identity +
//      credential + verification attempt.
//   2. NULL-GUC reads return zero. Platform SUPER_ADMIN sees
//      both tenants.
//   3. FORCE simulation on users / digital_identities /
//      digital_credentials / verifiable_credentials /
//      verification_attempts.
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
  DELETE FROM digital_credentials WHERE id IN (10621, 10622);
  DELETE FROM verifiable_credentials WHERE id IN (10631, 10632);
  DELETE FROM verification_attempts WHERE id IN (10651, 10652);
  DELETE FROM digital_identities WHERE id IN (10611, 10612);
  DELETE FROM verification_providers WHERE id IN (10641, 10642);
`);

await admin.query(`
  INSERT INTO digital_identities (id, user_id, did, verification_level, credentials, is_active, created_at, updated_at, tenant_id)
  VALUES (10611, 9101, 'did:wmpc:m54:t1', 'BASIC', '[]'::jsonb, true, now(), now(), 1),
         (10612, 9102, 'did:wmpc:m54:t2', 'BASIC', '[]'::jsonb, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('digital_identities seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO digital_credentials (id, identity_id, credential_type, issuer, subject, status, created_at, tenant_id)
  VALUES (10621, 10611, 'membership', 'wmpc', 't1', 'VALID', now(), 1),
         (10622, 10612, 'membership', 'wmpc', 't2', 'VALID', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('digital_credentials seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO verifiable_credentials (id, holder_user_id, type, issuer, revocation_id, proof, status, issued_at, created_at, tenant_id)
  VALUES (10631, 9101, 'KYC', 'wmpc', 'm54-rev-t1', '{}'::jsonb, 'ISSUED', now(), now(), 1),
         (10632, 9102, 'KYC', 'wmpc', 'm54-rev-t2', '{}'::jsonb, 'ISSUED', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('verifiable_credentials seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO verification_providers (id, name, provider_type, cost_per_check, currency, is_active, created_at, tenant_id)
  VALUES (10641, 'm54-prov-t1', 'kyc', 100, 'NGN', true, now(), 1),
         (10642, 'm54-prov-t2', 'kyc', 200, 'NGN', true, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('verification_providers seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO verification_attempts (id, user_id, check_type, status, latency_ms, created_at, tenant_id)
  VALUES (10651, 9101, 'KYC', 'PENDING', 0, now(), 1),
         (10652, 9102, 'KYC', 'PENDING', 0, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('verification_attempts seed skipped:', e.message.slice(0, 90)));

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

const ownUser = `SELECT id FROM users WHERE id IN (9101, 9102) AND tenant_id = 1 ORDER BY id`;
const ownDid = `SELECT id FROM digital_identities WHERE id IN (10611, 10612) AND tenant_id = 1 ORDER BY id`;
const ownCred = `SELECT id FROM digital_credentials WHERE id IN (10621, 10622) AND tenant_id = 1 ORDER BY id`;
const ownVc = `SELECT id FROM verifiable_credentials WHERE id IN (10631, 10632) AND tenant_id = 1 ORDER BY id`;
const ownAtt = `SELECT id FROM verification_attempts WHERE id IN (10651, 10652) AND tenant_id = 1 ORDER BY id`;
const allUser = `SELECT id FROM users WHERE id IN (9101, 9102) ORDER BY id`;
const allDid = `SELECT id FROM digital_identities WHERE id IN (10611, 10612) ORDER BY id`;
const allCred = `SELECT id FROM digital_credentials WHERE id IN (10621, 10622) ORDER BY id`;
const allVc = `SELECT id FROM verifiable_credentials WHERE id IN (10631, 10632) ORDER BY id`;
const allAtt = `SELECT id FROM verification_attempts WHERE id IN (10651, 10652) ORDER BY id`;
const allProv = `SELECT id FROM verification_providers WHERE id IN (10641, 10642) ORDER BY id`;

let r = await asRole([ownUser, ownDid, ownCred, ownVc, ownAtt], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN user + identity + credential + VC + attempt',
  r[0].rows.length === 1 && r[0].rows[0].id === 9101
    && r[1].rows.length === 1 && r[1].rows[0].id === 10611
    && r[2].rows.length === 1 && r[2].rows[0].id === 10621
    && r[3].rows.length === 1 && r[3].rows[0].id === 10631
    && r[4].rows.length === 1 && r[4].rows[0].id === 10651,
  `user=${JSON.stringify(r[0].rows.map((x) => x.id))} did=${JSON.stringify(r[1].rows.map((x) => x.id))} cred=${JSON.stringify(r[2].rows.map((x) => x.id))} vc=${JSON.stringify(r[3].rows.map((x) => x.id))} att=${JSON.stringify(r[4].rows.map((x) => x.id))}`);

r = await asRole([ownUser, ownDid, ownCred, allUser, allDid, allAtt]);
record('NULL-GUC read sees NO user-profile rows (guardrail — own profile must use record-derived tenant; admin catalogs must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allUser, allDid, allCred, allVc, allAtt, allProv], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' users + identities + credentials + attempts + providers',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 2 && r[5].rows.length === 2,
  `user=${r[0].rows.length} did=${r[1].rows.length} cred=${r[2].rows.length} vc=${r[3].rows.length} att=${r[4].rows.length} prov=${r[5].rows.length}`);

await admin.query(`
  ALTER TABLE users FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_identities FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_credentials FORCE ROW LEVEL SECURITY;
  ALTER TABLE verifiable_credentials FORCE ROW LEVEL SECURITY;
  ALTER TABLE verification_attempts FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownUser, ownDid, ownCred, ownVc, ownAtt], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN user + identity + credential + VC + attempt',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1
    && r[3].rows.length === 1 && r[4].rows.length === 1,
  `user=${r[0].rows.length} did=${r[1].rows.length} cred=${r[2].rows.length} vc=${r[3].rows.length} att=${r[4].rows.length}`);

r = await asRole([allUser, allDid, allCred, allVc, allAtt], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' users + identities + credentials + attempts',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 2,
  `user=${r[0].rows.length} did=${r[1].rows.length} cred=${r[2].rows.length} vc=${r[3].rows.length} att=${r[4].rows.length}`);

r = await asRole([ownUser, ownDid], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 user/identity under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `user=${r[0].rows.length} did=${r[1].rows.length}`);

r = await asRole([ownUser, ownDid, ownCred, allUser, allDid, allAtt]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE users NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_identities NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE digital_credentials NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE verifiable_credentials NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE verification_attempts NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`USER PROFILE READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
