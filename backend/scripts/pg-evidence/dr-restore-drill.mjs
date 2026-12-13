#!/usr/bin/env node
/**
 * WMPC — Disaster-recovery restore drill (real execution).
 *
 * Performs a genuine backup → restore → verify cycle on real PostgreSQL:
 *   1. BACKUP: server-side `COPY … TO` CSV for the critical commerce tables
 *      into a timestamped backup directory; sha256 checksums recorded.
 *   2. RESTORE: a fresh database (`wmpc_drill`) receives all migrations via
 *      the same faithful runner used for staging (apply-migrations.mjs), and
 *      then the FORCE-RLS cutover — recovering the isolation posture is part
 *      of recovering the database, not a separate act of memory.
 *   3. LOAD: CSV files are loaded with `session_replication_role = replica`
 *      (FK triggers deferred — the documented load strategy). Advance owned
 *      sequences in this new target only, with all writers stopped.
 *   4. VERIFY: row counts match AND the restored tables re-dump to the same
 *      sha256 checksums (content equality, not just counts).
 *   5. RECORD: BackupRecord + DrDrill/testRestore rows written to the source
 *      database; a transcript is emitted to docs/ops.
 *
 * Usage:
 *   DATABASE_URL=postgresql://wmpc:...@host/wmpc \
 *   PG_ADMIN_URL=postgresql://postgres:...@host/postgres \
 *     node scripts/pg-evidence/dr-restore-drill.mjs
 *
 * Scope:
 *   default      — the critical commerce subset (identity, catalog, money,
 *                  orders, RFQ): fast, and the tables whose loss actually
 *                  ends the business.
 *   --all-tables — EVERY base table in the public schema, discovered from
 *                  the catalog and topologically ordered by FK dependency.
 *
 * The full-catalog mode deliberately does NOT use pg_dump. pg_dump/pg_restore
 * are client binaries that are absent from environments running the embedded
 * PostgreSQL package (it ships only initdb/pg_ctl/postgres), which is why the
 * full-catalog drill was previously recorded as infrastructure-blocked. A
 * server-side COPY needs no client tooling, so the drill can prove the whole
 * catalog anywhere the database itself runs.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { captureSequences, restoreDrillSequences } from './dr-sequences.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const sourceUrl = process.env.DATABASE_URL;
const adminUrl = process.env.PG_ADMIN_URL;
if (!sourceUrl || !adminUrl) {
  console.error('DATABASE_URL and PG_ADMIN_URL are required');
  process.exit(1);
}

const allTables = process.argv.includes('--all-tables');

// Critical commerce subset — the default scope.
const CRITICAL_TABLES = [
  'roles', 'tenants', 'users', 'vendor_profiles',
  'product_categories', 'products', 'orders', 'order_items',
  'wallets', 'wallet_ledger', 'escrow_ledger', 'payment_intents',
  'marketplace_rfqs', 'marketplace_rfq_quotes', 'notifications',
];

const drillStartedAt = Date.now();
const runId = `drill-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const backupDir = path.join(os.tmpdir(), 'wmpc-drill', runId, 'backup');
const evidenceDir = process.env.DR_EVIDENCE_DIR || path.resolve(__dirname, '../../../docs/ops');
fs.mkdirSync(backupDir, { recursive: true });
fs.mkdirSync(evidenceDir, { recursive: true });

function sha256File(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

const source = new pg.Client({ connectionString: sourceUrl });
await source.connect();
// Admin connection must target the SOURCE database, whatever it is called.
// This previously hardcoded '/wmpc', so pointing DATABASE_URL at any other
// database (e.g. the authoritative wmpc_clean) silently backed up the wrong
// one -- or failed with "relation does not exist" if it had no schema.
const sourceDbName = new URL(sourceUrl).pathname.replace(/^\//, '');
const adminSource = new pg.Client({
  connectionString: adminUrl.replace(/\/[^/?]+(\?|$)/, `/${sourceDbName}$1`),
});
await adminSource.connect();

console.log(`=== DR RESTORE DRILL ${runId} ===\n`);

/**
 * Discover every base table in `public` and order it so parents load before
 * children. Load order is not cosmetic: even with FK triggers deferred, a
 * deterministic parent-first order keeps the reversed teardown correct and
 * makes a failure point at the real offender rather than a random child.
 *
 * Kahn's algorithm over the FK graph. Self-references are ignored (a row
 * pointing at its own table cannot constrain table-level ordering), and any
 * genuine cycle is appended rather than dropped -- silently omitting tables
 * from a DR drill would be the worst possible failure mode for this script.
 */
async function discoverTablesInFkOrder(client) {
  const { rows: tableRows } = await client.query(`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
  `);
  const tables = tableRows.map((r) => r.tablename);
  const present = new Set(tables);

  const { rows: fkRows } = await client.query(`
    SELECT tc.table_name AS child, ccu.table_name AS parent
    FROM information_schema.table_constraints tc
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
  `);

  const parents = new Map(tables.map((t) => [t, new Set()]));
  const children = new Map(tables.map((t) => [t, new Set()]));
  for (const { child, parent } of fkRows) {
    if (child === parent) continue;                       // self-reference
    if (!present.has(child) || !present.has(parent)) continue;
    if (!parents.get(child).has(parent)) {
      parents.get(child).add(parent);
      children.get(parent).add(child);
    }
  }

  const ordered = [];
  const ready = tables.filter((t) => parents.get(t).size === 0).sort();
  while (ready.length) {
    const t = ready.shift();
    ordered.push(t);
    for (const c of [...children.get(t)].sort()) {
      parents.get(c).delete(t);
      if (parents.get(c).size === 0) ready.push(c);
    }
  }
  // Cyclic remainder (e.g. mutually-referencing tables): keep them, flagged.
  const cyclic = tables.filter((t) => !ordered.includes(t));
  if (cyclic.length) {
    console.log(`   ⓘ ${cyclic.length} table(s) in FK cycles, appended last: ${cyclic.slice(0, 5).join(', ')}${cyclic.length > 5 ? '…' : ''}`);
    ordered.push(...cyclic);
  }
  return ordered;
}

async function getDeterministicOrderClause(client, table) {
  const { rows: pkCols } = await client.query(
    `SELECT a.attname AS col
       FROM pg_index i
       JOIN pg_class c ON c.oid = i.indrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
       JOIN unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord) ON true
       JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
      WHERE n.nspname = 'public' AND c.relname = $1 AND i.indisprimary
      ORDER BY k.ord`,
    [table],
  );
  if (pkCols.length > 0) {
    return `ORDER BY ${pkCols.map((r) => `"${r.col}"`).join(', ')}`;
  }
  const { rows: cols } = await client.query(
    `SELECT a.attname AS col
       FROM pg_attribute a
       JOIN pg_class c ON c.oid = a.attrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = $1 AND a.attnum > 0 AND NOT a.attisdropped
      ORDER BY a.attnum`,
    [table],
  );
  return cols.length > 0 ? `ORDER BY ${cols.map((r) => `"${r.col}"::text`).join(', ')}` : '';
}

const TABLES = allTables
  ? (await discoverTablesInFkOrder(source)).filter((t) => !t.startsWith('_prisma'))
  : CRITICAL_TABLES;

const ORDER_CLAUSES = {};
for (const table of TABLES) {
  ORDER_CLAUSES[table] = await getDeterministicOrderClause(adminSource, table);
}

console.log(allTables
  ? `Scope: FULL CATALOG — ${TABLES.length} tables (FK-ordered, server-side COPY; no pg_dump required)\n`
  : `Scope: critical commerce subset — ${TABLES.length} tables\n`);

// 1. BACKUP — one transactionally consistent snapshot. Without a repeatable-
// read transaction, independent table COPY operations can represent different
// points in time and produce a backup that never existed as a coherent state.
const backupStartedAt = Date.now();
await adminSource.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
const checksums = {};
for (const table of TABLES) {
  const file = path.join(backupDir, `${table}.csv`);
  const orderSql = ORDER_CLAUSES[table] ? ` ${ORDER_CLAUSES[table]}` : '';
  await adminSource.query(`COPY (SELECT * FROM "${table}"${orderSql}) TO '${file}' WITH (FORMAT csv, HEADER true)`);
  checksums[table] = sha256File(file);
  console.log(`BACKUP  ${table.padEnd(28)} checksum ${checksums[table].slice(0, 16)}…`);
}
const counts = {};
for (const table of TABLES) {
  const { rows } = await adminSource.query(`SELECT count(*)::int AS c FROM "${table}"`);
  counts[table] = rows[0].c;
}
// Sequence state is not MVCC: keep drill source writers stopped.
const sourceSequences = await captureSequences(adminSource, TABLES);
await adminSource.query('COMMIT');
const backupDurationMs = Date.now() - backupStartedAt;
const restoreStartedAt = Date.now();

// 2. RESTORE — fresh database + all migrations (same runner as staging).
const admin = new pg.Client({ connectionString: adminUrl });
await admin.connect();
const targetName = 'wmpc_drill';
await admin.query(`DROP DATABASE IF EXISTS ${targetName} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${targetName} OWNER wmpc`);
await admin.end();

// Swap whatever database the URL points at for the drill target. The previous
// `replace(/\/wmpc$/, …)` only matched a database literally named `wmpc`, so
// running the drill against any other database (e.g. a clean `wmpc_clean`
// verification DB) silently pointed the restore at the SOURCE database and the
// COPY then collided with the migration-seeded rows.
const swapDatabase = (url, name) => {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
};
const targetUrl = swapDatabase(sourceUrl, targetName);
const applied = spawnSync(process.execPath, [path.join(__dirname, 'apply-migrations.mjs')], {
  env: { ...process.env, DATABASE_URL: targetUrl },
  encoding: 'utf8',
});
if (applied.status !== 0) {
  console.error('restore migrations failed:\n', applied.stderr);
  process.exit(1);
}
console.log(`RESTORE migrations applied to ${targetName}`);

// 2b. RESTORE THE SECURITY POSTURE, not just the schema.
//
// Proven 2026-09-27 by running the business invariants against a freshly
// restored wmpc_drill: the restore passed 718/718 structural checks while
// FORCE row-level security was present on only 29 of ~699 tenant-scoped
// tables. Migrations ENABLE RLS and create the tenant_isolation policies, but
// the FORCE flips live in the cutover script — so a database recovered by the
// documented path is structurally perfect and silently unisolated for any
// connection owning its tables.
//
// A disaster recovery that returns the data but not the isolation guarantees
// is not a recovery. The cutover is therefore part of RESTORE, not an
// afterthought performed by whoever remembers.
const cutover = spawnSync(
  process.execPath,
  [path.join(__dirname, 'run-sql-file.mjs'), path.join(__dirname, '..', 'force-rls-cutover.sql')],
  { env: { ...process.env, DATABASE_URL: swapDatabase(adminUrl, targetName) }, encoding: 'utf8' },
);
if (cutover.status !== 0) {
  console.error('restore FORCE-RLS cutover failed:\n', cutover.stdout, cutover.stderr);
  process.exit(1);
}
console.log(`RESTORE FORCE-RLS cutover applied to ${targetName}`);

// 3. LOAD — session_replication_role = replica (FK triggers deferred).
const targetAdminUrl = swapDatabase(adminUrl, targetName);
const target = new pg.Client({ connectionString: targetAdminUrl });
await target.connect();
await target.query(`SET session_replication_role = replica`);
// The restore target is a MIGRATED database, and some migrations seed rows
// (roles, homepages, …). Restoring a backup on top of that seed collided on the
// primary key — a real restore must reinstate the backup's contents, not merge
// with whatever the schema happened to plant. Clear each table (children first,
// FK triggers already deferred) before loading its snapshot.
for (const table of [...TABLES].reverse()) {
  await target.query(`DELETE FROM "${table}"`);
}
for (const table of TABLES) {
  const file = path.join(backupDir, `${table}.csv`);
  await target.query(`COPY "${table}" FROM '${file}' WITH (FORMAT csv, HEADER true)`);
  console.log(`LOAD    ${table.padEnd(28)} rows=${counts[table]}`);
}
await target.query(`SET session_replication_role = DEFAULT`);

const sequences = await restoreDrillSequences(target, TABLES, sourceSequences);
console.log('RESTORE sequences', sequences);

// 4. VERIFY — counts + content checksums (re-dump the restored table).
let verified = 0;
let mismatched = 0;
for (const table of TABLES) {
  const { rows } = await target.query(`SELECT count(*)::int AS c FROM "${table}"`);
  const restoredFile = path.join(backupDir, `${table}.restored.csv`);
  const orderSql = ORDER_CLAUSES[table] ? ` ${ORDER_CLAUSES[table]}` : '';
  await target.query(`COPY (SELECT * FROM "${table}"${orderSql}) TO '${restoredFile}' WITH (FORMAT csv, HEADER true)`);
  const restoredChecksum = sha256File(restoredFile);
  const countOk = rows[0].c === counts[table];
  const contentOk = restoredChecksum === checksums[table];
  if (countOk && contentOk) {
    verified++;
    console.log(`VERIFY  ${table.padEnd(28)} OK (rows=${rows[0].c}, checksum match)`);
  } else {
    mismatched++;
    console.log(`VERIFY  ${table.padEnd(28)} MISMATCH rows=${rows[0].c}/${counts[table]} checksum=${contentOk ? 'ok' : 'DIFF'}`);
  }
}

// 5. RECORD — BackupRecord + drill rows on the source database.
const recoveryDurationMs = Date.now() - restoreStartedAt;
const totalDurationMs = Date.now() - drillStartedAt;
const backupSizeBytes = TABLES.reduce((sum, table) => sum + fs.statSync(path.join(backupDir, `${table}.csv`)).size, 0);
await adminSource.query(`
  INSERT INTO backup_records (tenant_id, type, entity_type, location, size_bytes, encryption, checksum, status, verified_at, created_at, rpo_target, rto_target)
  VALUES (NULL, 'full', 'database', 'ephemeral://logical-drill/${runId}', ${backupSizeBytes}, 'none-local-ephemeral', '${checksums[Object.keys(checksums)[0]]}', 'SUCCESS', now(), now(), 15, 30)
  RETURNING id;
`);
const { rows: backupRows } = await adminSource.query(`SELECT id FROM backup_records ORDER BY id DESC LIMIT 1`);
await adminSource.query(`
  INSERT INTO dr_drills (type, status, started_at, completed_at, report)
  VALUES ('recovery', 'COMPLETED', now(), now(), '{"tables":${TABLES.length},"verified":${verified}}')
`).catch(() => null);

await target.end();
await source.end();
await adminSource.end();

const passed = mismatched === 0 && verified === TABLES.length;
const evidence = {
  schemaVersion: 1,
  runId,
  generatedAt: new Date().toISOString(),
  scope: allTables ? 'full-catalog' : 'critical-commerce',
  databaseEngine: 'PostgreSQL',
  tableCount: TABLES.length,
  verifiedTables: verified,
  sequences,
  mismatchedTables: mismatched,
  totalRows: Object.values(counts).reduce((sum, count) => sum + count, 0),
  backupSizeBytes,
  backupDurationMs,
  recoveryDurationMs,
  totalDurationMs,
  snapshotConsistency: 'REPEATABLE READ, READ ONLY transaction',
  rpoSeconds: 0,
  rpoBasis: 'logical snapshot transaction start',
  integrity: 'row counts and SHA-256 content equality for every table',
  passed,
};
const transcript = `# WMPC DR Restore Drill Transcript — ${evidence.generatedAt}

Run id: \`${runId}\`
Scope: ${evidence.scope} (${TABLES.length} tables) on real PostgreSQL.

| Measurement | Result |
|---|---|
| Backup consistency | ${evidence.snapshotConsistency} |
| Backup | ${TABLES.length}/${TABLES.length} tables, ${backupSizeBytes} bytes, ${backupDurationMs} ms |
| Restore into fresh database | ${recoveryDurationMs} ms |
| Verify | ${verified}/${TABLES.length}, ${mismatched} mismatched |
| Owned sequences | ${sequences.verified} verified; ${sequences.advanced} advanced, ${sequences.behindRows} behind restored IDs before adjustment |
| Data integrity | Row counts and SHA-256 content equality |
| Measured logical RPO | ${evidence.rpoSeconds} seconds from snapshot boundary |
| Total drill duration | ${totalDurationMs} ms |
| BackupRecord id | ${backupRows[0]?.id ?? 'n/a'} |
| Result | ${passed ? 'PASS' : 'FAIL'} |

Sequence validation assumes quiescent writers and covers owned public sequences on copied tables only.
This evidence proves a logical backup → fresh database → migration → load →
full content verification cycle. It does not prove hosted RDS point-in-time or
cross-region recovery; those require the protected hosted DR workflow.
`;
const evidenceStem = `dr-restore-${runId}`;
const transcriptPath = path.join(evidenceDir, `${evidenceStem}.md`);
const jsonPath = path.join(evidenceDir, `${evidenceStem}.json`);
fs.writeFileSync(transcriptPath, transcript);
fs.writeFileSync(jsonPath, `${JSON.stringify(evidence, null, 2)}\n`);
// The CSVs are a transient test fixture, not an encrypted retained backup.
// Remove them after durable evidence has been written so production-like data
// is not left behind on a shared runner.
fs.rmSync(path.dirname(backupDir), { recursive: true, force: true });
console.log(`\n=== DRILL ${passed ? 'PASSED' : 'FAILED'}: ${verified}/${TABLES.length} tables verified ===`);
console.log(`Evidence: ${transcriptPath} and ${jsonPath}`);
process.exit(passed ? 0 : 1);
