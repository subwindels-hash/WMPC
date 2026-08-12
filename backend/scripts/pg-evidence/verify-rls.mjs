#!/usr/bin/env node
// ============================================================
// WMPC — tenant-rls-verify.sql executor (staging evidence)
//
// Runs backend/scripts/tenant-rls-verify.sql against the target
// database and prints a concise per-section summary plus the
// global RLS census (ENABLE/FORCE/policy counts). The file is
// pure SQL (no psql meta-commands), so node-postgres can execute
// it verbatim via the simple query protocol.
//
// Usage:
//   DATABASE_URL=postgresql://user:pass@host:5432/db node scripts/pg-evidence/verify-rls.mjs
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const verifySqlPath = path.resolve(__dirname, '../tenant-rls-verify.sql');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const sql = fs
  .readFileSync(verifySqlPath, 'utf8')
  .split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join('\n');

const results = await client.query(sql);
console.log(`tenant-rls-verify.sql executed — ${results.length} result set(s)\n`);

let sectionRows = 0;
for (const res of results) {
  if (!res.fields || !res.fields.length) continue;
  const cols = res.fields.map((f) => f.name).join('|');
  const sample = res.rows[0] ? JSON.stringify(res.rows[0]).slice(0, 160) : '(empty)';
  console.log(`[${res.rows.length} rows] ${cols}`);
  console.log(`   e.g. ${sample}`);
  sectionRows += res.rows.length;
}
console.log(`\nTotal rows across sections: ${sectionRows}`);

const census = await client.query(`
  SELECT
    (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity) AS rls_enabled,
    (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind='r' AND c.relforcerowsecurity) AS rls_forced,
    (SELECT count(*)::int FROM pg_policies WHERE policyname='tenant_isolation') AS policies,
    (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind='r') AS public_tables
`);
const c = census.rows[0];
console.log(`\nCENSUS: ${c.rls_enabled} tables ENABLE RLS · ${c.rls_forced} FORCE RLS · ${c.policies} tenant_isolation policies · ${c.public_tables} public tables`);
await client.end();
