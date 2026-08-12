#!/usr/bin/env node
// ============================================================
// WMPC — Customer Care / AI Workforce read-posture probe (module 46)
//
// Proves the care/workforce read posture against real PG:
//   1. Timeline / tickets / care conversations are the owner's OWN data.
//   2. Admin catalogs (segments / departments / unscoped conversations)
//      span tenants (platform).
//   3. NULL-GUC reads return zero. FORCE simulation on
//      support_tickets / customer_interactions /
//      customer_care_conversations / customer_segments /
//      ai_agent_departments.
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
  DELETE FROM customer_care_conversations WHERE id IN (10291, 10292);
  DELETE FROM support_tickets WHERE id IN (10271, 10272);
  DELETE FROM customer_interactions WHERE id IN (10281, 10282);
  DELETE FROM customer_segments WHERE id IN (10301, 10302);
  DELETE FROM ai_agent_departments WHERE id IN (10311, 10312);
`);

await admin.query(`
  INSERT INTO support_tickets (id, user_id, subject, description, status, priority, created_at, updated_at, tenant_id)
  VALUES (10271, 9101, 'M46 ticket T1', 'owner timeline', 'OPEN', 'MEDIUM', now(), now(), 1),
         (10272, 9102, 'M46 ticket T2', 'other tenant', 'OPEN', 'MEDIUM', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('tickets seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO customer_interactions (id, user_id, interaction_type, created_at, tenant_id)
  VALUES (10281, 9101, 'support', now(), 1),
         (10282, 9102, 'support', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('interactions seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO customer_care_conversations (id, session_key, customer_user_id, status, language, priority, messages, created_at, updated_at, tenant_id)
  VALUES (10291, 'm46-sess-t1', 9101, 'OPEN', 'en', 'NORMAL', '[]'::jsonb, now(), now(), 1),
         (10292, 'm46-sess-t2', 9102, 'OPEN', 'en', 'NORMAL', '[]'::jsonb, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('conversations seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO customer_segments (id, name, description, rules, member_count, is_active, created_at, updated_at, tenant_id)
  VALUES (10301, 'm46-seg-t1', 'M46 T1', '{}'::jsonb, 0, true, now(), now(), 1),
         (10302, 'm46-seg-t2', 'M46 T2', '{}'::jsonb, 0, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('segments seed skipped:', e.message.slice(0, 90)));

await admin.query(`
  INSERT INTO ai_agent_departments (id, name, slug, routing_intents, created_at, tenant_id)
  VALUES (10311, 'M46 Dept T1', 'm46-dept-t1', '{}', now(), 1),
         (10312, 'M46 Dept T2', 'm46-dept-t2', '{}', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('departments seed skipped:', e.message.slice(0, 90)));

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

const ownTk = `SELECT id FROM support_tickets WHERE id IN (10271, 10272) AND tenant_id = 1 ORDER BY id`;
const ownIx = `SELECT id FROM customer_interactions WHERE id IN (10281, 10282) AND tenant_id = 1 ORDER BY id`;
const ownCv = `SELECT id FROM customer_care_conversations WHERE id IN (10291, 10292) AND tenant_id = 1 ORDER BY id`;
const allTk = `SELECT id FROM support_tickets WHERE id IN (10271, 10272) ORDER BY id`;
const allIx = `SELECT id FROM customer_interactions WHERE id IN (10281, 10282) ORDER BY id`;
const allCv = `SELECT id FROM customer_care_conversations WHERE id IN (10291, 10292) ORDER BY id`;
const allSeg = `SELECT id FROM customer_segments WHERE id IN (10301, 10302) ORDER BY id`;
const allDept = `SELECT id FROM ai_agent_departments WHERE id IN (10311, 10312) ORDER BY id`;

let r = await asRole([ownTk, ownIx, ownCv], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN ticket + timeline + care conversation',
  r[0].rows.length === 1 && r[0].rows[0].id === 10271
    && r[1].rows.length === 1 && r[1].rows[0].id === 10281
    && r[2].rows.length === 1 && r[2].rows[0].id === 10291,
  `tk=${JSON.stringify(r[0].rows.map((x) => x.id))} ix=${JSON.stringify(r[1].rows.map((x) => x.id))} cv=${JSON.stringify(r[2].rows.map((x) => x.id))}`);

r = await asRole([ownTk, ownIx, ownCv, allTk, allSeg, allDept]);
record('NULL-GUC read sees NO care/workforce rows (guardrail — user timelines must use record-derived tenant; admin catalogs must use the platform context)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

r = await asRole([allTk, allIx, allCv, allSeg, allDept], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' tickets + timelines + conversations + segments + departments',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2
    && r[3].rows.length === 2 && r[4].rows.length === 2,
  `tk=${r[0].rows.length} ix=${r[1].rows.length} cv=${r[2].rows.length} seg=${r[3].rows.length} dept=${r[4].rows.length}`);

await admin.query(`
  ALTER TABLE support_tickets FORCE ROW LEVEL SECURITY;
  ALTER TABLE customer_interactions FORCE ROW LEVEL SECURITY;
  ALTER TABLE customer_care_conversations FORCE ROW LEVEL SECURITY;
  ALTER TABLE customer_segments FORCE ROW LEVEL SECURITY;
  ALTER TABLE ai_agent_departments FORCE ROW LEVEL SECURITY;
`);

r = await asRole([ownTk, ownIx, ownCv], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN ticket + timeline + care conversation',
  r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `tk=${r[0].rows.length} ix=${r[1].rows.length} cv=${r[2].rows.length}`);

r = await asRole([allTk, allCv, allSeg, allDept], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' tickets + conversations + segments + departments',
  r[0].rows.length === 2 && r[1].rows.length === 2 && r[2].rows.length === 2 && r[3].rows.length === 2,
  `tk=${r[0].rows.length} cv=${r[1].rows.length} seg=${r[2].rows.length} dept=${r[3].rows.length}`);

r = await asRole([ownTk, ownCv], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 tickets/conversations under its own GUC',
  r[0].rows.length === 0 && r[1].rows.length === 0,
  `tk=${r[0].rows.length} cv=${r[1].rows.length}`);

r = await asRole([ownTk, ownIx, ownCv, allTk, allSeg]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)',
  r.every((x) => x.rows.length === 0),
  `counts=${r.map((x) => x.rows.length).join(',')}`);

await admin.query(`
  ALTER TABLE support_tickets NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE customer_interactions NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE customer_care_conversations NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE customer_segments NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE ai_agent_departments NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`CUSTOMER-CARE READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
