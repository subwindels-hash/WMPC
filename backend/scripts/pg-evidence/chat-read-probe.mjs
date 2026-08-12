#!/usr/bin/env node
// ============================================================
// WMPC — Chat/notification read-posture probe (module 18)
//
// Proves the chat/notification read posture against real PostgreSQL:
//   1. Conversations/messages/inbox are USER-owned rows served to
//      header-less clients (socket.io, mobile, API). Under the user's
//      OWN tenant GUC they resolve correctly (record-derived tenant,
//      module-12 doctrine) — a NULL GUC returns zero rows post-FORCE.
//   2. FORCE simulation on conversations/conversation_participants/
//      chat_messages/notifications proves the posture end-to-end.
//   3. Cross-tenant access stays denied (a user in tenant 2 cannot see
//      tenant 1's conversation under its own GUC).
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

// Seed (idempotent): one conversation + participant + message for tenant 1
// (user 9001), one for tenant 2 (user 9002); one notification for user 9001.
await admin.query(`DELETE FROM chat_messages WHERE id IN (9101, 9102);
DELETE FROM conversation_participants WHERE conversation_id IN (9201, 9202);
DELETE FROM conversations WHERE id IN (9201, 9202);
DELETE FROM notifications WHERE id IN (9301, 9302);`);
await admin.query(`
  INSERT INTO conversations (id, type, created_at, updated_at, tenant_id)
  VALUES (9201, 'DIRECT', now(), now(), 1),
         (9202, 'DIRECT', now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`);
await admin.query(`
  INSERT INTO conversation_participants (id, conversation_id, user_id, unread_count, is_muted, joined_at, tenant_id)
  VALUES (9501, 9201, 9001, 0, false, now(), 1),
         (9502, 9202, 9002, 0, false, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('participants seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO chat_messages (id, conversation_id, sender_id, type, moderation_status, is_deleted, created_at, tenant_id)
  VALUES (9101, 9201, 9001, 'TEXT', 'CLEAN', false, now(), 1),
         (9102, 9202, 9002, 'TEXT', 'CLEAN', false, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('messages seed skipped:', e.message.slice(0, 80)));
await admin.query(`
  INSERT INTO notifications (id, user_id, type, channel, title, archived, created_at, tenant_id)
  VALUES (9301, 9001, 'SYSTEM', 'IN_APP', 'hi', false, now(), 1)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('notifications seed skipped:', e.message.slice(0, 80)));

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

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([`SELECT id FROM conversations WHERE id = 9201`, `SELECT id FROM chat_messages WHERE conversation_id = 9201`, `SELECT id FROM notifications WHERE user_id = 9001`], { 'app.tenant_id': '1' });
record('user tenant context sees OWN conversation + messages + notifications', r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `conv=${r[0].rows.length} msgs=${r[1].rows.length} notif=${r[2].rows.length}`);

r = await asRole([`SELECT id FROM conversations WHERE id = 9201`]);
record('NULL-GUC read sees NO conversation (guardrail — user-owned reads must use the record-derived tenant)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE conversations FORCE ROW LEVEL SECURITY;
  ALTER TABLE conversation_participants FORCE ROW LEVEL SECURITY;
  ALTER TABLE chat_messages FORCE ROW LEVEL SECURITY;
  ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
`);

r = await asRole([`SELECT id FROM conversations WHERE id = 9201`, `SELECT id FROM chat_messages WHERE conversation_id = 9201`, `SELECT id FROM notifications WHERE user_id = 9001`], { 'app.tenant_id': '1' });
record('FORCE: user tenant context still sees OWN conversation + messages + notifications', r[0].rows.length === 1 && r[1].rows.length === 1 && r[2].rows.length === 1,
  `conv=${r[0].rows.length} msgs=${r[1].rows.length} notif=${r[2].rows.length}`);

r = await asRole([`SELECT id FROM conversations WHERE id = 9201`], { 'app.tenant_id': '2' });
record('FORCE: tenant 2 cannot see tenant 1 conversation under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([`SELECT id FROM conversations WHERE id = 9201`]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// participant check still works under FORCE (ownership)
r = await asRole([`SELECT conversation_id FROM conversation_participants WHERE conversation_id = 9201 AND user_id = 9001`], { 'app.tenant_id': '1' });
record('FORCE: participant check resolves under own tenant', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE conversations NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE conversation_participants NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE chat_messages NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE notifications NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`CHAT READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
