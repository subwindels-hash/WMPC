#!/usr/bin/env node
/**
 * WMPC — Post-restore business integrity verification (real execution).
 *
 * The hosted drill proves a restored database is STRUCTURALLY faithful: rows
 * present, checksums equal, constraints validated, migrations applied. None
 * of that proves the restored database is a coherent business. This script
 * runs the shared invariants in scripts/dr-invariants.mjs — the same module
 * the hosted verifier executes inside the VPC — against a real PostgreSQL
 * database.
 *
 * Running it in CI against the embedded-PostgreSQL restore drill closes a
 * specific hole: invariant SQL that is only ever executed during a genuine
 * disaster. A typo, a renamed column, or a dropped table would otherwise
 * surface for the first time in the middle of a real recovery — the worst
 * possible moment to discover your recovery verification is broken.
 *
 * Usage:
 *   DATABASE_URL=postgresql://wmpc:...@127.0.0.1:5432/wmpc_drill \
 *     node scripts/pg-evidence/dr-business-invariants.mjs
 *
 * Options:
 *   --evidence <path>   write the JSON report to this path
 *   --context <label>   label recorded in the report (e.g. "embedded-restore")
 *
 * Exit code 0 when no CRITICAL invariant failed; 1 otherwise. A query that
 * cannot execute is a FAILURE, never a skip.
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { DR_INVARIANTS, summarizeIntegrity, invariantExecutionFailure } from '../dr-invariants.mjs';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const args = process.argv.slice(2);
const evidencePath = args.includes('--evidence') ? args[args.indexOf('--evidence') + 1] : process.env.DR_INVARIANT_EVIDENCE;
const context = (args.includes('--context') ? args[args.indexOf('--context') + 1] : process.env.DR_INVARIANT_CONTEXT) ?? 'unspecified';

const startedAt = Date.now();
const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();

const { rows: identity } = await client.query('SELECT current_database() AS database, version() AS version');

const results = [];
for (const invariant of DR_INVARIANTS) {
  const began = Date.now();
  try {
    const { rows } = await client.query(invariant.sql);
    const outcome = invariant.evaluate(rows);
    results.push({
      id: invariant.id,
      title: invariant.title,
      category: invariant.category,
      severity: invariant.severity,
      passed: outcome.passed,
      detail: outcome.detail,
      durationMs: Date.now() - began,
    });
  } catch (error) {
    results.push({ ...invariantExecutionFailure(invariant, error), durationMs: Date.now() - began });
  }
}

await client.end();

const integrity = summarizeIntegrity(results);
const report = {
  schemaVersion: 1,
  context,
  database: identity[0].database,
  databaseVersion: identity[0].version,
  generatedAt: new Date().toISOString(),
  durationMs: Date.now() - startedAt,
  total: integrity.total,
  passed: integrity.passed,
  failed: integrity.failed,
  criticalFailures: integrity.criticalFailures,
  warnings: integrity.warnings,
  overallPassed: integrity.overallPassed,
  results,
};

if (evidencePath) {
  fs.mkdirSync(path.dirname(path.resolve(evidencePath)), { recursive: true });
  fs.writeFileSync(path.resolve(evidencePath), `${JSON.stringify(report, null, 2)}\n`);
}

const width = Math.max(...DR_INVARIANTS.map((invariant) => invariant.id.length));
console.log(`\nPost-restore business integrity — ${report.database} (${context})`);
console.log('─'.repeat(width + 32));
for (const result of results) {
  const mark = result.passed ? 'PASS' : result.severity === 'CRITICAL' ? 'FAIL' : 'WARN';
  console.log(`${mark}  ${result.id.padEnd(width)}  ${result.detail}`);
}
console.log('─'.repeat(width + 32));
console.log(`${integrity.passed}/${integrity.total} invariants passed · ${integrity.criticalFailures.length} critical · ${integrity.warnings.length} warning`);
if (evidencePath) console.log(`evidence: ${path.resolve(evidencePath)}`);

if (!integrity.overallPassed) {
  console.error(`\nCRITICAL post-restore integrity failures: ${integrity.criticalFailures.join(', ')}`);
  console.error('The restore is structurally complete but not business-coherent. Do not promote it.');
  process.exit(1);
}
