#!/usr/bin/env node
// ============================================================
// WMPC — Events/community read-posture probe (module 21)
//
// Proves the events read posture against real PostgreSQL:
//   1. Public event listing/detail are CROSS-TENANT marketplace
//      surfaces — any tenant's PUBLISHED event must show. Under the
//      SUPER_ADMIN GUC (what the module-21 code uses) they resolve
//      across tenants; NULL/tenant GUCs return zero rows post-FORCE.
//   2. User-owned reads (my tickets) resolve under the OWNER's
//      tenant (record-derived, module-12 doctrine).
//   3. FORCE simulation on events/event_tickets/ticket_purchases/
//      stream_sessions proves the posture end-to-end.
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

// Seed (idempotent): one PUBLISHED event per tenant + one ticket purchase
// for user 9001 (tenant 1).
await admin.query(`DELETE FROM ticket_purchases WHERE id IN (9701, 9702);
DELETE FROM event_tickets WHERE id IN (9801, 9802);
DELETE FROM events WHERE id IN (9901, 9902);
DELETE FROM stream_sessions WHERE id IN (9951, 9952);`);
await admin.query(`
  INSERT INTO events (id, vendor_id, title, slug, status, start_time, end_time, is_featured, created_at, updated_at, tenant_id)
  VALUES (9901, 1, 'T1 Event', 't1-event', 'PUBLISHED', now() + interval '1 day', now() + interval '2 days', true, now(), now(), 1),
         (9902, 2, 'T2 Event', 't2-event', 'PUBLISHED', now() + interval '1 day', now() + interval '2 days', false, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('events seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO event_tickets (id, event_id, name, price, quantity_total, quantity_sold, created_at, tenant_id)
  VALUES (9801, 9901, 'General', 1000, 100, 0, now(), 1),
         (9802, 9902, 'General', 1500, 100, 0, now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('event_tickets seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO ticket_purchases (id, user_id, event_id, ticket_id, quantity, unit_price, total_amount, status, ticket_code, created_at, tenant_id)
  VALUES (9701, 9001, 9901, 9801, 2, 1000, 2000, 'PAID', 'TIX-9701', now(), 1)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('ticket_purchases seed skipped:', e.message.slice(0, 90)));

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

const published = `SELECT id FROM events WHERE status = 'PUBLISHED' AND id IN (9901, 9902) ORDER BY id`;
const myTickets = `SELECT id FROM ticket_purchases WHERE user_id = 9001 ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([published], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' published events (public listing)', r[0].rows.length === 2, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([published]);
record('NULL-GUC read sees NO published events (guardrail — public listing must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([myTickets], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN ticket purchases (my tickets)', r[0].rows.length === 1 && r[0].rows[0].id === 9701, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE events FORCE ROW LEVEL SECURITY;
  ALTER TABLE event_tickets FORCE ROW LEVEL SECURITY;
  ALTER TABLE ticket_purchases FORCE ROW LEVEL SECURITY;
  ALTER TABLE stream_sessions FORCE ROW LEVEL SECURITY;
`);

r = await asRole([published], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' published events', r[0].rows.length === 2, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([myTickets], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN tickets', r[0].rows.length === 1 && r[0].rows[0].id === 9701, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([`SELECT id FROM events WHERE id = 9902`], { 'app.tenant_id': '1' });
record('FORCE: tenant 1 cannot see tenant 2 event under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([published]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE events NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE event_tickets NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE ticket_purchases NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE stream_sessions NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`EVENT READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
