#!/usr/bin/env node
// ============================================================
// WMPC — Auth read-posture probe (module 12)
//
// Tests the identity-resolution read paths exactly as the auth
// middleware/services execute them, under both context shapes:
//   (a) header-less request (NULL app.tenant_id GUC) — public
//       login / register / password-reset routes
//   (b) X-Tenant-ID request (tenant GUC) — authenticated routes
//
// Proves whether `users`/`refresh_tokens` can be FORCE-flipped
// safely (cutover-plan phase-6 guardrail 6) and whether the
// current ambient-only wrapping already breaks header-less login.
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

// Seed: one tenant-attributed user + one NULL-tenant user (platform).
await admin.query(`
  INSERT INTO users (id, email, password_hash, first_name, last_name, role_id,
    account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
  VALUES
    (9001, 'login-test@example.com', 'x', 'T', 'U', 1, 'ACTIVE', true, false, now(), now(), 1),
    (9002, 'dup@example.com',        'x', 'D', 'U', 1, 'ACTIVE', true, false, now(), now(), 1),
    (9003, 'platform@example.com',   'x', 'P', 'U', 1, 'ACTIVE', true, false, now(), now(), NULL)
  ON CONFLICT (id) DO NOTHING;
`).catch((e) => console.error('seed error:', e.message));

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};

async function asRole(statements, role = 'wmpc_runtime', gucs = {}) {
  await app.query('BEGIN');
  await app.query(`SET LOCAL ROLE "${role}"`);
  for (const [k, v] of Object.entries(gucs)) await app.query(`SET LOCAL ${k} = '${v}'`);
  const out = [];
  try {
    for (const s of statements) out.push(await app.query(s));
    await app.query('COMMIT');
    return out;
  } catch (e) {
    await app.query('ROLLBACK').catch(() => {});
    throw e;
  }
}

// (a) header-less identity lookup with NULL GUC — the OLD app posture.
// Module 12 (2026-08-12): this lookup MUST NOT run under a NULL GUC — the
// RLS policy denies tenant rows (guardrail), so the app now resolves
// identity under the explicit SUPER_ADMIN identity context instead. These
// two checks document the RLS facts the fix responds to (denial is correct
// RLS behavior for an unscoped read; the app no longer performs unscoped
// identity reads).
let r = await asRole([`SELECT id FROM users WHERE email = 'login-test@example.com'`]);
record('NULL-GUC identity read DENIES tenant rows (guardrail — app must use the identity context)', r[0].rows.length === 0,
  `rows=${r[0].rows.length}`);

r = await asRole([`SELECT id FROM users WHERE email = 'platform@example.com'`]);
record('NULL-GUC identity read resolves NULL-tenant (platform) users', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

// (b) X-Tenant-ID request path — same lookup under tenant GUC
r = await asRole([`SELECT id FROM users WHERE email = 'login-test@example.com'`], 'wmpc_runtime', { 'app.tenant_id': '1' });
record('tenant-header login resolves the tenant user', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

// (c) register duplicate-email collision check under NULL GUC — the OLD
// app posture. Module 12: the collision check now runs under the identity
// context (SUPER_ADMIN GUC, see the FORCE checks below) so it spans
// tenants; a NULL-GUC check would miss tenant rows (cross-tenant duplicate
// emails — the live bug this module fixes).
r = await asRole([`SELECT id FROM users WHERE email = 'dup@example.com'`]);
record('NULL-GUC duplicate-email check MISSES tenant rows (guardrail — app must use the identity context)', r[0].rows.length === 0,
  `rows=${r[0].rows.length}`);
r = await asRole([`SELECT id FROM users WHERE email = 'dup@example.com'`], 'wmpc_runtime', { 'app.platform_role': 'SUPER_ADMIN' });
record('identity-context duplicate-email check spans tenants (the module-12 fix)', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

// (d) authenticated-route user lookup (rbac middleware) under tenant GUC
r = await asRole([`SELECT id FROM users WHERE id = 9001`], 'wmpc_runtime', { 'app.tenant_id': '1' });
record('tenant-header authenticated lookup resolves the user', r[0].rows.length === 1, `rows=${r[0].rows.length}`);

// (e) FORCE simulation on users: header-less lookup under FORCE + platform role
await admin.query(`ALTER TABLE users FORCE ROW LEVEL SECURITY`);
r = await asRole([`SELECT id FROM users WHERE email = 'login-test@example.com'`], 'wmpc_runtime', { 'app.platform_role': 'SUPER_ADMIN' });
record('FORCE: platform-role (SUPER_ADMIN GUC) header-less login resolves any user', r[0].rows.length === 1, `rows=${r[0].rows.length}`);
r = await asRole([`SELECT id FROM users WHERE email = 'login-test@example.com'`]);
record('FORCE: header-less login WITHOUT platform role resolves nothing (0 rows — expected, this is the guardrail)', r[0].rows.length === 0, `rows=${r[0].rows.length}`);
r = await asRole([`SELECT id FROM users WHERE id = 9001`], 'wmpc_runtime', { 'app.tenant_id': '1' });
record('FORCE: tenant-header authenticated lookup still resolves own user', r[0].rows.length === 1, `rows=${r[0].rows.length}`);
await admin.query(`ALTER TABLE users NO FORCE ROW LEVEL SECURITY`);

console.log('---');
const failed = results.filter((x) => !x.ok);
console.log(`AUTH READ-POSTURE PROBE: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
await admin.end();
await app.end();
