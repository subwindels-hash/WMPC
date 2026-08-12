#!/usr/bin/env node
// ============================================================
// WMPC — Affiliate/commission read-posture probe (module 23)
//
// Proves the affiliate/commission read posture against real PostgreSQL:
//   1. Program listing/detail + link-by-code are PUBLIC cross-tenant
//      surfaces (affiliate marketplace; the code is the credential) —
//      platform scope. Post-FORCE an unscoped base read returns zero
//      rows.
//   2. User-owned reads (my links) resolve under the OWNER's tenant
//      (record-derived, module-12 doctrine).
//   3. FORCE simulation on affiliate_programs/affiliate_links/
//      commission_records proves the posture end-to-end.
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

// Seed (idempotent): one active program + link per tenant.
await admin.query(`DELETE FROM affiliate_links WHERE id IN (9701, 9702);
DELETE FROM affiliate_programs WHERE id IN (9801, 9802);`);
await admin.query(`
  INSERT INTO affiliate_programs (id, vendor_id, commission_rate, min_payout, is_active, created_at, updated_at, tenant_id)
  VALUES (9801, 1, 10, 1000, true, now(), now(), 1),
         (9802, 2, 15, 1000, true, now(), now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('affiliate_programs seed skipped:', e.message.slice(0, 90)));
await admin.query(`
  INSERT INTO affiliate_links (id, program_id, affiliate_id, code, created_at, tenant_id)
  VALUES (9701, 9801, 9001, 'AFF-T1', now(), 1),
         (9702, 9802, 9002, 'AFF-T2', now(), 2)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.log('affiliate_links seed skipped:', e.message.slice(0, 90)));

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

const programs = `SELECT id FROM affiliate_programs WHERE is_active = true AND id IN (9801, 9802) ORDER BY id`;
const linkByCode = `SELECT id FROM affiliate_links WHERE code = 'AFF-T2'`;
const myLinks = `SELECT id FROM affiliate_links WHERE affiliate_id = 9001 ORDER BY id`;

// ---- 1) Pre-FORCE semantics ----
let r = await asRole([programs, linkByCode], { 'app.platform_role': 'SUPER_ADMIN' });
record('platform context sees BOTH tenants\' programs + any link by code (public marketplace)', r[0].rows.length === 2 && r[1].rows.length === 1, `programs=${r[0].rows.length} link=${r[1].rows.length}`);

r = await asRole([programs]);
record('NULL-GUC read sees NO programs (guardrail — public listing must use the platform context)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([myLinks], { 'app.tenant_id': '1' });
record('owner tenant context reads its OWN links (my links)', r[0].rows.length === 1 && r[0].rows[0].id === 9701, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

// ---- 2) FORCE simulation ----
await admin.query(`
  ALTER TABLE affiliate_programs FORCE ROW LEVEL SECURITY;
  ALTER TABLE affiliate_links FORCE ROW LEVEL SECURITY;
  ALTER TABLE affiliate_referrals FORCE ROW LEVEL SECURITY;
  ALTER TABLE commission_records FORCE ROW LEVEL SECURITY;
`);

r = await asRole([programs, linkByCode], { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform context still sees BOTH tenants\' programs + any link by code', r[0].rows.length === 2 && r[1].rows.length === 1, `programs=${r[0].rows.length} link=${r[1].rows.length}`);

r = await asRole([myLinks], { 'app.tenant_id': '1' });
record('FORCE: owner tenant context still reads its OWN links', r[0].rows.length === 1 && r[0].rows[0].id === 9701, `rows=${JSON.stringify(r[0].rows.map((x) => x.id))}`);

r = await asRole([`SELECT id FROM affiliate_programs WHERE id = 9802`], { 'app.tenant_id': '1' });
record('FORCE: tenant 1 cannot see tenant 2 program under its own GUC', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

r = await asRole([programs]);
record('FORCE: NULL-GUC read returns ZERO rows (the failure the module prevents)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);

// ---- restore ----
await admin.query(`
  ALTER TABLE affiliate_programs NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE affiliate_links NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE affiliate_referrals NO FORCE ROW LEVEL SECURITY;
  ALTER TABLE commission_records NO FORCE ROW LEVEL SECURITY;
`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`AFFILIATE READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
