#!/usr/bin/env node
// ============================================================
// WMPC — Announcements read-posture probe (module 51)
//
// Proves the announcement read posture against real PG:
//   1. Owner tenant context reads its OWN announcement + impression.
//   2. Public catalog + bar span tenants (platform SUPER_ADMIN).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      announcements / announcement_impressions.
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
  DELETE FROM announcement_impressions WHERE id IN (10501, 10502);
  DELETE FROM announcements WHERE id IN (10491, 10492);
`);

await admin.query(`
  INSERT INTO announcements (id, title, message, type, status, priority, locations, channels,
    language, display_position, max_shown, dismissible, is_vendor_announcement,
    requires_moderation, moderation_status, created_at, updated_at, tenant_id)
  VALUES (10491, 'm51-bar-t1', 'Owner bar T1', 'INFORMATIONAL', 'ACTIVE', 'GENERAL_INFORMATION',
            ARRAY['HOMEPAGE']::text[], ARRAY['IN_APP']::text[], 'en', 'TOP', 1, true, false,
            false, 'APPROVED', now(), now(), 1),
         (10492, 'm51-bar-t2', 'Other bar T2', 'INFORMATIONAL', 'ACTIVE', 'GENERAL_INFORMATION',
            ARRAY['HOMEPAGE']::text[], ARRAY['IN_APP']::text[], 'en', 'TOP', 1, true, false,
            false, 'APPROVED', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('announcements seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO announcement_impressions (id, announcement_id, user_id, location, created_at, tenant_id)
  VALUES (10501, 10491, 9101, 'HOMEPAGE', now(), 1),
         (10502, 10492, 9102, 'HOMEPAGE', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('impressions seed skipped:', e.message.slice(0, 90)));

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

const ownAn = `SELECT id FROM announcements WHERE id IN (10491, 10492) AND tenant_id = 1 ORDER BY id`;
const ownIm = `SELECT id FROM announcement_impressions WHERE id IN (10501, 10502) AND tenant_id = 1 ORDER BY id`;
const allAn = `SELECT id FROM announcements WHERE id IN (10491, 10492) ORDER BY id`;
const allIm = `SELECT id FROM announcement_impressions WHERE id IN (10501, 10502) ORDER BY id`;
const bar = `SELECT id FROM announcements WHERE status = 'ACTIVE' AND id IN (10491, 10492) ORDER BY id`;

let r = await asRole([ownAn, ownIm], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN announcement + impression',
  r[0].rows.length === 1 && r[0].rows[0].id === 10491
    && r[1].rows.length === 1 && r[1].rows[0].id === 10501,
  `an=${JSON.stringify(r[0].rows.map((x) => x.id))} im=${JSON.stringify(r[1].rows.map((x) => x.id))}`);

r = await asRole([ownAn, ownIm, allAn, bar]);
record('NULL-GUC read sees NO announcement rows (guardrail — public catalog/bar must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allAn, bar, allIm], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' announcements + bar + impressions',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2,
  `an=${r[0].rows.length} bar=${r[1].rows.length} im=${r[2].rows.length}`);

await admin.query(`
  ALTER TABLE announcements FORCE ROW LEVEL SECURITY;
  ALTER TABLE announcement_impressions FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownAn, ownIm], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN announcement + impression',
  r[0].rows.length === 1 && r[1].rows.length === 1,
  `an=${r[0].rows.length} im=${r[1].rows.length}`);

r = await asRole([allAn, bar], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' announcements (public bar)',
  r[0].rows.length === 2 && r[1].rows.length === 2,
  `an=${r[0].rows.length} bar=${r[1].rows.length}`);

r = await asRole([ownAn, ownIm], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 announcement/impression under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `an=${r[0].rows.length} im=${r[1].rows.length}`);

r = await asRole([ownAn, ownIm, allAn, bar]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE announcements NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE announcement_impressions NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`ANNOUNCEMENT READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
