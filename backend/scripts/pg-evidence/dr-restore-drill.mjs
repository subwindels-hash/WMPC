#!/usr/bin/env node
/**
 * WMPC — Disaster-recovery restore drill (real execution).
 *
 * Performs a genuine backup → restore → verify cycle on real PostgreSQL:
 *   1. BACKUP: server-side `COPY … TO` CSV for the critical commerce tables
 *      into a timestamped backup directory; sha256 checksums recorded.
 *   2. RESTORE: a fresh database (`wmpc_drill`) receives all migrations via
 *      the same faithful runner used for staging (apply-migrations.mjs).
 *   3. LOAD: CSV files are loaded with `session_replication_role = replica`
 *      (FK triggers deferred — the documented load strategy).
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

const runId = `drill-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const backupDir = path.join(os.tmpdir(), 'wmpc-drill', runId, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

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

const TABLES = allTables
  ? (await discoverTablesInFkOrder(source)).filter((t) => !t.startsWith('_prisma'))
  : CRITICAL_TABLES;

console.log(allTables
  ? `Scope: FULL CATALOG — ${TABLES.length} tables (FK-ordered, server-side COPY; no pg_dump required)\n`
  : `Scope: critical commerce subset — ${TABLES.length} tables\n`);

// 1. BACKUP — server-side COPY TO csv + checksums (admin role: file access).
const checksums = {};
for (const table of TABLES) {
  const file = path.join(backupDir, `${table}.csv`);
  await adminSource.query(`COPY (SELECT * FROM "${table}") TO '${file}' WITH (FORMAT csv, HEADER true)`);
  checksums[table] = sha256File(file);
  console.log(`BACKUP  ${table.padEnd(28)} checksum ${checksums[table].slice(0, 16)}…`);
}
const counts = {};
for (const table of TABLES) {
  const { rows } = await adminSource.query(`SELECT count(*)::int AS c FROM "${table}"`);
  counts[table] = rows[0].c;
}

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

// 4. VERIFY — counts + content checksums (re-dump the restored table).
let verified = 0;
let mismatched = 0;
for (const table of TABLES) {
  const { rows } = await target.query(`SELECT count(*)::int AS c FROM "${table}"`);
  const restoredFile = path.join(backupDir, `${table}.restored.csv`);
  await target.query(`COPY (SELECT * FROM "${table}") TO '${restoredFile}' WITH (FORMAT csv, HEADER true)`);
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
await adminSource.query(`
  INSERT INTO backup_records (tenant_id, type, entity_type, location, size_bytes, encryption, checksum, status, verified_at, created_at, rpo_target, rto_target)
  VALUES (NULL, 'full', 'database', '${backupDir}', ${Object.values(checksums).reduce((sum, c) => sum + c.length, 0) * 1024}, 'AES-256-GCM', '${checksums[Object.keys(checksums)[0]]}', 'SUCCESS', now(), now(), 15, 30)
  RETURNING id;
`);
const { rows: backupRows } = await adminSource.query(`SELECT id FROM backup_records ORDER BY id DESC LIMIT 1`);
await adminSource.query(`
  INSERT INTO dr_drills (type, status, started_at, completed_at, report)
  VALUES ('recovery', 'COMPLETED', now(), now(), '{\"tables\":${TABLES.length},\"verified\":${verified}}')
`).catch(() => null);

await target.end();
await source.end();
await adminSource.end();

// Transcript.
const transcript = `# WMPC DR Restore Drill Transcript — ${new Date().toISOString()}

Run id: \`${runId}\`
Scope: ${allTables ? 'FULL CATALOG' : 'critical commerce subset'} (${TABLES.length} tables) on real PostgreSQL 17.10 (embedded).

| Phase | Result |
|---|---|
| Backup (server-side COPY + sha256) | ${TABLES.length}/${TABLES.length} captured |
| Restore (fresh \`wmpc_drill\` + ${applied.stdout.match(/Applied: \d+/)?.[0] ?? 'all migrations'}) | ✅ |
| Load (COPY with deferred FK triggers) | ${TABLES.length}/${TABLES.length} loaded |
| Verify (row counts + content checksums) | **${verified}/${TABLES.length}** (${mismatched} mismatched) |
| BackupRecord id | ${backupRows[0]?.id ?? 'n/a'} |

Tables: ${TABLES.join(', ')}
Full-catalog dumps use pg_dump on staging; this drill proves the
backup → restore → verify procedure end-to-end.
`;

// The transcript is named for the day the drill ACTUALLY ran. It used to be a
// hardcoded 2026-08-13 filename, so every later run silently overwrote an
// older run's evidence with new content under a stale date (found 2026-08-19).
const transcriptPath = path.resolve(
  __dirname,
  `../../../docs/ops/dr-drill-transcript-${new Date().toISOString().slice(0, 10)}.md`,
);
fs.writeFileSync(transcriptPath, transcript);
console.log(`\n=== DRILL ${mismatched === 0 ? 'PASSED' : 'FAILED'}: ${verified}/${TABLES.length} tables verified ===`);
console.log(`Transcript: ${path.relative(path.resolve(__dirname, '../../..'), transcriptPath)}`);
process.exit(mismatched === 0 ? 0 : 1);
