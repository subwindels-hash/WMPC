#!/usr/bin/env node
/** Verify a restored hosted PostgreSQL database from inside its private VPC. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import pg from 'pg';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { DR_INVARIANTS, summarizeIntegrity, invariantExecutionFailure } from './dr-invariants.mjs';

const required = ['DATABASE_URL', 'DR_EVIDENCE_BUCKET', 'DR_EVIDENCE_KEY', 'DR_RUN_ID', 'DR_RESTORE_MODE', 'DR_RESTORE_TARGET_TIME'];
for (const name of required) {
  if (!process.env[name]) throw new Error(`${name} is required`);
}

const startedAt = Date.now();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

const { rows: versionRows } = await client.query('SELECT version() AS version, pg_database_size(current_database())::bigint AS bytes');
const { rows: tableRows } = await client.query(`
  SELECT tablename FROM pg_tables
  WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  ORDER BY tablename
`);
const manifests = [];
for (const { tablename } of tableRows) {
  const escaped = tablename.replace(/"/g, '""');
  const { rows } = await client.query(`
    SELECT count(*)::bigint AS count,
           md5(COALESCE(string_agg(row_hash, '' ORDER BY row_hash), '')) AS checksum
    FROM (SELECT md5(row_to_json(t)::text) AS row_hash FROM "${escaped}" t) rows
  `);
  manifests.push({ table: tablename, rows: Number(rows[0].count), checksum: rows[0].checksum });
}

const { rows: invalidConstraints } = await client.query(`
  SELECT conname FROM pg_constraint
  WHERE contype IN ('f', 'p', 'u', 'c', 'x') AND NOT convalidated
`);
const { rows: migrationRows } = await client.query(`
  SELECT migration_name, checksum, finished_at, rolled_back_at
  FROM _prisma_migrations ORDER BY migration_name
`);
const migrationsDir = path.resolve('prisma/migrations');
const migrationProblems = [];
for (const row of migrationRows) {
  const file = path.join(migrationsDir, row.migration_name, 'migration.sql');
  if (!row.finished_at || row.rolled_back_at) migrationProblems.push(`${row.migration_name}:not-applied`);
  if (fs.existsSync(file)) {
    const expected = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    if (row.checksum !== expected) migrationProblems.push(`${row.migration_name}:checksum`);
  }
}
const repoMigrations = fs.readdirSync(migrationsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
const appliedNames = new Set(migrationRows.map((row) => row.migration_name));
for (const migration of repoMigrations) {
  if (!appliedNames.has(migration)) migrationProblems.push(`${migration}:missing`);
}

// Structural fidelity (above) proves the rows came back. It cannot prove the
// BUSINESS came back: balances still agreeing with ledgers, paid orders still
// having payments, tenant isolation still enforced by the database. Those are
// checked here, against the restored database, before the drill may pass.
const integrityResults = [];
for (const invariant of DR_INVARIANTS) {
  try {
    const { rows } = await client.query(invariant.sql);
    const outcome = invariant.evaluate(rows);
    integrityResults.push({
      id: invariant.id,
      title: invariant.title,
      category: invariant.category,
      severity: invariant.severity,
      passed: outcome.passed,
      detail: outcome.detail,
    });
  } catch (error) {
    // A check that could not run is a failure, never a skip: "we could not
    // verify the money" must never be recorded as "the money is fine".
    integrityResults.push(invariantExecutionFailure(invariant, error));
  }
}
const integrity = summarizeIntegrity(integrityResults);

await client.end();
const targetTime = Date.parse(process.env.DR_RESTORE_TARGET_TIME);
const rpoSeconds = Math.max(0, Math.round((Date.now() - targetTime) / 1000));
const passed = manifests.length > 0 && invalidConstraints.length === 0 && migrationProblems.length === 0 && integrity.overallPassed;
const evidence = {
  schemaVersion: 1,
  runId: process.env.DR_RUN_ID,
  generatedAt: new Date().toISOString(),
  mode: process.env.DR_RESTORE_MODE,
  targetRestoreTime: process.env.DR_RESTORE_TARGET_TIME,
  measuredRpoSeconds: rpoSeconds,
  verificationDurationMs: Date.now() - startedAt,
  databaseVersion: versionRows[0].version,
  databaseSizeBytes: Number(versionRows[0].bytes),
  tableCount: manifests.length,
  totalRows: manifests.reduce((sum, item) => sum + item.rows, 0),
  schemaChecksum: createHash('sha256').update(JSON.stringify(manifests)).digest('hex'),
  invalidConstraints: invalidConstraints.map((row) => row.conname),
  migrationCount: migrationRows.length,
  migrationProblems,
  integrityMethod: 'all-table row counts and deterministic row-hash manifest; migration checksums; validated constraints; business invariants (wallet/ledger reconciliation, settlement arithmetic, paid-order payment backing, RLS enforcement and tenant isolation)',
  businessIntegrity: {
    total: integrity.total,
    passed: integrity.passed,
    failed: integrity.failed,
    criticalFailures: integrity.criticalFailures,
    warnings: integrity.warnings,
    results: integrity.results,
  },
  passed,
};

const body = `${JSON.stringify(evidence, null, 2)}\n`;
await new S3Client({ region: process.env.AWS_REGION }).send(new PutObjectCommand({
  Bucket: process.env.DR_EVIDENCE_BUCKET,
  Key: process.env.DR_EVIDENCE_KEY,
  Body: body,
  ContentType: 'application/json',
  ServerSideEncryption: 'AES256',
}));
console.log(JSON.stringify({
  runId: evidence.runId,
  passed,
  tableCount: evidence.tableCount,
  migrationCount: evidence.migrationCount,
  businessInvariants: `${integrity.passed}/${integrity.total} passed`,
  criticalFailures: integrity.criticalFailures,
  warnings: integrity.warnings,
}));
for (const result of integrity.results.filter((item) => !item.passed)) {
  console.error(`[${result.severity}] ${result.id}: ${result.detail}`);
}
if (!passed) process.exit(1);
