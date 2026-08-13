#!/usr/bin/env node
/**
 * WMPC — execute an operational SQL file against staging/embedded PostgreSQL.
 *
 * Used for evidence scripts that ship as .sql artifacts (FORCE-RLS cutover,
 * rollback, verify). Multi-statement safe: the whole file runs in ONE
 * implicit transaction per statement-group as PostgreSQL executes it —
 * statements are sent verbatim via the pg driver's simple query protocol.
 *
 * Usage:
 *   DATABASE_URL=postgresql://user:pass@host/db \
 *     node scripts/pg-evidence/run-sql-file.mjs <path.sql>
 *
 * Exit codes: 0 = ok, 1 = SQL error.
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/pg-evidence/run-sql-file.mjs <file.sql>');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const sql = fs.readFileSync(path.resolve(file), 'utf8');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(sql);
  console.log(`✅ executed ${path.basename(file)}`);
} catch (error) {
  console.error(`❌ ${path.basename(file)} FAILED: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
