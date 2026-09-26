#!/usr/bin/env node
// ============================================================
// WMPC — Read-posture probe runner (43 domains), isolated.
//
// Runs every scripts/pg-evidence/*-read-probe.mjs against a DEDICATED,
// freshly migrated database rather than the shared evidence database.
//
// Why a separate database
// -----------------------
// The probes assert read postures using fixtures at fixed primary keys
// (users 1/2 as vendors, 9001-9003 for auth, 9101/9102 for the tenant-1 /
// tenant-2 actors). Every one of them inserts those fixtures with
// `ON CONFLICT (id) DO NOTHING`, which silently succeeds when a row with
// that id already exists but holds different content — the probe then
// asserts against rows that were never inserted and reports a failure that
// has nothing to do with tenant isolation.
//
// That is exactly what happened when the probes ran in the same database as
// the DB-gated test suite: the gift-card tests occupy users 9001/9002 with
// their own e-mail addresses, so auth-read-probe's lookups by e-mail
// returned zero rows. Symmetrically, on a pristine database 9 probes failed
// because they reference fixtures (users 1/2) that only a *previous* probe
// or the test suite had created — so results depended on execution order.
//
// Running here against a private database makes the outcome a function of
// the probes alone. It also means probes that deliberately toggle
// `FORCE ROW LEVEL SECURITY` on and off can no longer leave the shared
// evidence database in a weaker state than they found it.
//
// Usage:
//   DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc \
//   PG_ADMIN_URL=postgresql://postgres:postgres@127.0.0.1:5432/wmpc \
//   node scripts/pg-evidence/run-read-probes.mjs
//
// Exit codes: 0 = every probe passed, 1 = at least one probe failed.
// ============================================================

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROBE_DB = process.env.PROBE_DB_NAME || 'wmpc_read_probes';

if (!process.env.DATABASE_URL || !process.env.PG_ADMIN_URL) {
  console.error('DATABASE_URL and PG_ADMIN_URL are required');
  process.exit(1);
}

const withDatabase = (url, dbName) => {
  const u = new URL(url);
  u.pathname = `/${dbName}`;
  return u.toString();
};
const redact = (url) => url.replace(/:[^:@/]+@/, ':***@');

const appUrl = withDatabase(process.env.DATABASE_URL, PROBE_DB);
const adminUrl = withDatabase(process.env.PG_ADMIN_URL, PROBE_DB);
const maintenanceUrl = withDatabase(process.env.PG_ADMIN_URL, 'postgres');
const appOwner = new URL(process.env.DATABASE_URL).username;

const run = (script, env, label, args = []) => {
  try {
    execFileSync(process.execPath, [path.join(__dirname, script), ...args], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
  } catch (err) {
    console.error(`\n${label} failed:\n${err.stdout ?? ''}\n${err.stderr ?? ''}`);
    process.exit(1);
  }
};

// ---------------------------------------------------------------
// 1. Recreate the probe database from scratch.
// ---------------------------------------------------------------
console.log(`[probes] rebuilding ${PROBE_DB} (owner: ${appOwner})`);
{
  const maintenance = new pg.Client({ connectionString: maintenanceUrl });
  await maintenance.connect();
  await maintenance.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
      WHERE datname = $1 AND pid <> pg_backend_pid()`,
    [PROBE_DB],
  );
  await maintenance.query(`DROP DATABASE IF EXISTS ${pg.escapeIdentifier(PROBE_DB)}`);
  await maintenance.query(
    `CREATE DATABASE ${pg.escapeIdentifier(PROBE_DB)} OWNER ${pg.escapeIdentifier(appOwner)}`,
  );
  await maintenance.end();
}

// ---------------------------------------------------------------
// 2. Schema + the same FORCE-RLS cutover the evidence database gets.
// ---------------------------------------------------------------
console.log('[probes] applying migrations');
run('apply-migrations.mjs', { DATABASE_URL: appUrl }, 'migrations');

console.log('[probes] applying FORCE-RLS cutover');
// Executed as the superuser: the cutover GRANTs wmpc_runtime, which the
// application role is a member of but not an admin of.
run('run-sql-file.mjs', { DATABASE_URL: adminUrl }, 'FORCE-RLS cutover', [
  path.resolve(__dirname, '..', 'force-rls-cutover.sql'),
]);

// ---------------------------------------------------------------
// 3. The shared fixture baseline every probe assumes.
//
// 31 of the 43 probes each re-declare these same rows; the other 12 simply
// expect them to exist. Hoisting them here means no probe depends on having
// run after another one. Written as an upsert (not DO NOTHING) so the
// content is guaranteed, and verified afterwards so a silent skip can never
// be mistaken for a passing posture.
// ---------------------------------------------------------------
console.log('[probes] seeding shared fixture baseline');
{
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`
    INSERT INTO users (id, email, password_hash, first_name, last_name, role_id,
      account_status, email_verified, two_factor_enabled, created_at, updated_at, tenant_id)
    VALUES
      -- vendors referenced as vendor_id by 27 probes
      (1,    'vendor-t1@example.com',  'x', 'Vendor', 'One',      1, 'ACTIVE', true, false, now(), now(), 1),
      (2,    'vendor-t2@example.com',  'x', 'Vendor', 'Two',      1, 'ACTIVE', true, false, now(), now(), 2),
      -- auth-read-probe's identity set (it is the only probe that looks users up by e-mail)
      (9001, 'login-test@example.com', 'x', 'T',      'U',        1, 'ACTIVE', true, false, now(), now(), 1),
      (9002, 'dup@example.com',        'x', 'D',      'U',        1, 'ACTIVE', true, false, now(), now(), 1),
      (9003, 'platform@example.com',   'x', 'P',      'U',        1, 'ACTIVE', true, false, now(), now(), NULL),
      -- the canonical tenant-1 / tenant-2 actors used across the domain probes
      (9101, 'wallet-t1@example.com',  'x', 'W',      'One',      1, 'ACTIVE', true, false, now(), now(), 1),
      (9102, 'wallet-t2@example.com',  'x', 'W',      'Two',      1, 'ACTIVE', true, false, now(), now(), 2)
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      tenant_id = EXCLUDED.tenant_id,
      account_status = EXCLUDED.account_status,
      updated_at = now();
  `);

  // Products 9101/9102 are the tenant-1 / tenant-2 catalogue rows. 15 probes
  // each insert them (under different display names, none of which is ever
  // asserted on) and several more — food-read-probe among them — reference
  // them as a foreign key without creating them, so which probe ran first
  // decided whether they existed.
  await admin.query(`
    INSERT INTO products (id, vendor_id, name, slug, price, currency, status, stock, tags,
      average_rating, rating_count, sales_count, created_at, updated_at, product_type, tenant_id)
    VALUES
      (9101, 1, 'Probe T1 Product', 'probe-t1-product', 100, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 1),
      (9102, 2, 'Probe T2 Product', 'probe-t2-product', 200, 'NGN', 'ACTIVE', 5, '{}', 0, 0, 0, now(), now(), 'PHYSICAL', 2)
    ON CONFLICT (id) DO UPDATE SET
      vendor_id = EXCLUDED.vendor_id,
      tenant_id = EXCLUDED.tenant_id,
      status = EXCLUDED.status,
      updated_at = now();
  `);

  const expectedUsers = [1, 2, 9001, 9002, 9003, 9101, 9102];
  const expectedProducts = [9101, 9102];
  const users = await admin.query('SELECT id FROM users WHERE id = ANY($1::int[])', [expectedUsers]);
  const products = await admin.query('SELECT id FROM products WHERE id = ANY($1::int[])', [expectedProducts]);
  await admin.end();

  const missing = [
    ...expectedUsers.filter((id) => !users.rows.some((r) => Number(r.id) === id)).map((id) => `users:${id}`),
    ...expectedProducts.filter((id) => !products.rows.some((r) => Number(r.id) === id)).map((id) => `products:${id}`),
  ];
  if (missing.length) {
    console.error(`[probes] baseline incomplete — missing: ${missing.join(', ')}`);
    process.exit(1);
  }
  console.log(`[probes] baseline ready (${expectedUsers.length} users, ${expectedProducts.length} products)`);
}

// ---------------------------------------------------------------
// 4. Run every probe against the isolated database.
// ---------------------------------------------------------------
const probes = fs
  .readdirSync(__dirname)
  .filter((f) => f.endsWith('-read-probe.mjs'))
  .sort();

console.log(`[probes] running ${probes.length} probes against ${redact(appUrl)}\n`);

const failures = [];
for (const probe of probes) {
  let output = '';
  let ok = true;
  try {
    output = execFileSync(process.execPath, [path.join(__dirname, probe)], {
      env: { ...process.env, DATABASE_URL: appUrl, PG_ADMIN_URL: adminUrl },
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
  } catch (err) {
    ok = false;
    output = `${err.stdout ?? ''}\n${err.stderr ?? ''}`;
  }
  const summary = output.trim().split('\n').filter(Boolean).pop() ?? '(no output)';
  if (ok) {
    console.log(`  PASS  ${probe.replace('-read-probe.mjs', '').padEnd(20)} ${summary}`);
  } else {
    console.log(`  FAIL  ${probe.replace('-read-probe.mjs', '').padEnd(20)} ${summary}`);
    failures.push({ probe, output });
  }
}

if (failures.length) {
  console.log(`\n=== READ-POSTURE PROBES: ${probes.length - failures.length}/${probes.length} passed ===\n`);
  for (const { probe, output } of failures) {
    console.log(`--- ${probe} ---`);
    console.log(
      output
        .split('\n')
        .filter((l) => /^(FAIL|error:)|skipped/i.test(l.trim()))
        .join('\n') || output.slice(-1200),
    );
    console.log('');
  }
  process.exit(1);
}

console.log(`\n=== READ-POSTURE PROBES: ${probes.length}/${probes.length} passed ===`);
