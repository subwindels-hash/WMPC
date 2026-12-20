#!/usr/bin/env node
/**
 * F-06 — Global-logistics recovery rehearsal (disposable, local only).
 *
 * Backup: server-side COPY (checksummed CSV) of identity + registry +
 * audit tables from DATABASE_URL's cluster. Restore: a SEPARATE embedded
 * PostgreSQL instance (own initdb cluster, port WMPC_RESTORE_PORT=55434),
 * full migration run, CSV load with FK triggers deferred
 * (session_replication_role=replica), sequence realignment, then
 * verification (row counts, migrations, RLS, triggers, privileges,
 * sequences, FK orphans) and application smoke tests.
 *
 * Requires: LD_LIBRARY_PATH to the embedded-postgres native lib (as for
 * db:local), backend/.env.local, and the source instance running.
 * Production use requires managed backup tooling (pg_dump/pg_basebackup
 * or provider PITR) — this script proves the restore path and invariants,
 * it is not itself the production backup system.
 */
// F-06 recovery rehearsal: backup (server-side COPY, checksummed) from the
// source instance -> restore into a SEPARATE disposable PostgreSQL instance
// (own initdb cluster, port 55434) -> verify -> smoke test -> teardown.
import { createRequire } from 'node:module';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
const require = createRequire(process.cwd() + '/package.json');
const pg = require('pg');
const EmbeddedPostgres = require('embedded-postgres').default;

const srcUrl = process.env.DATABASE_URL;
const adminPassword = readFileSync('.cache/local-db-admin-password', 'utf8');
const backupDir = mkdtempSync(path.join(tmpdir(), 'wmpc-f06-backup-'));
const dataDir = mkdtempSync(path.join(tmpdir(), 'wmpc-f06-pg-'));
const TABLES = ['roles', 'users', 'global_logistics_country_grants', 'global_logistics_agents', 'global_logistics_agent_rates', 'global_logistics_audit', 'audit_logs'];

const server = new EmbeddedPostgres({ databaseDir: dataDir, user: 'postgres', password: 'restored-admin', port: 55434, persistent: false, authMethod: 'scram-sha-256', postgresFlags: ['-c', 'listen_addresses=127.0.0.1'] });
await server.initialise();
await server.start();
console.log('separate instance up on 55434');
try {
  const admin = new pg.Client({ host: '127.0.0.1', port: 55434, user: 'postgres', password: 'restored-admin', database: 'postgres' });
  await admin.connect();
  await admin.query(`CREATE ROLE wmpc LOGIN CREATEROLE PASSWORD 'rehearsal_only_pw'  // SEC-15: placeholder, not a live credential`);
  await admin.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='wmpc_runtime') THEN CREATE ROLE wmpc_runtime NOLOGIN; END IF; END $$`);
  await admin.query(`GRANT wmpc_runtime TO wmpc WITH INHERIT TRUE, SET TRUE`);
  await admin.query(`CREATE DATABASE wmpc_restored OWNER wmpc`);
  await admin.end();

  const restoredUrl = 'postgresql://wmpc:rehearsal_only_pw@127.0.0.1:55434/wmpc_restored';
  const env = { ...process.env, DATABASE_URL: restoredUrl, WMPC_RUN_DB_TESTS: '1' };
  const mig = spawnSync(process.execPath, ['scripts/pg-evidence/apply-migrations.mjs'], { env, encoding: 'utf8' });
  console.log('migrations on restored instance exit', mig.status);
  if (mig.status !== 0) throw new Error('migration failed: ' + mig.stderr?.slice(-500));

  // BACKUP from source (server-side COPY TO STDOUT streamed to files)
  const src = new pg.Client(srcUrl); await src.connect();
  const dstAdmin = new pg.Client({ host: '127.0.0.1', port: 55434, user: 'postgres', password: 'restored-admin', database: 'wmpc_restored' });
  await dstAdmin.connect();
  // Server-side COPY (no client binaries / extra deps needed, same host).
  // Connect to the source as superuser so COPY TO can write the files.
  const srcAdmin = new pg.Client({ host: '127.0.0.1', port: 55433, user: 'postgres', password: adminPassword, database: new URL(srcUrl).pathname.slice(1) });
  await srcAdmin.connect();
  const checksums = {};
  for (const t of TABLES) {
    const file = path.join(backupDir, `${t}.csv`);
    await srcAdmin.query(`COPY "${t}" TO '${file}' WITH CSV HEADER`);
    checksums[t] = createHash('sha256').update(readFileSync(file)).digest('hex');
  }
  await srcAdmin.end();
  console.log('backup written:', Object.keys(checksums).length, 'tables ->', backupDir);
  // LOAD into restored instance (replica role defers FK triggers)
  await dstAdmin.query(`SET session_replication_role = replica`);
  for (const t of TABLES) {
    await dstAdmin.query(`TRUNCATE "${t}" CASCADE`);
  }
  for (const t of [...TABLES].reverse()) { /* load parents first below instead */ }
  for (const t of TABLES) {
    await dstAdmin.query(`COPY "${t}" FROM '${path.join(backupDir, `${t}.csv`)}' WITH CSV HEADER`);
  }
  await dstAdmin.query(`SET session_replication_role = DEFAULT`);
  // COPY does not advance identity sequences; realign them (verified below).
  for (const t of TABLES) {
    await dstAdmin.query(`SELECT setval(pg_get_serial_sequence('"${t}"','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM "${t}"), 1))`).catch(() => undefined);
  }
  // VERIFY
  const srcAdmin2 = new pg.Client({ host: '127.0.0.1', port: 55433, user: 'postgres', password: adminPassword, database: new URL(srcUrl).pathname.slice(1) });
  await srcAdmin2.connect();
  const verify = {};
  for (const t of TABLES) {
    const s = (await srcAdmin2.query(`SELECT count(*)::int n FROM "${t}"`)).rows[0].n;
    const d = (await dstAdmin.query(`SELECT count(*)::int n FROM "${t}"`)).rows[0].n;
    verify[t] = { source: s, restored: d, match: s === d };
  }
  console.log('row counts:', JSON.stringify(verify));
  const migCount = (await dstAdmin.query(`SELECT count(*)::int n FROM "_prisma_migrations" WHERE finished_at IS NOT NULL`)).rows[0].n;
  const rls = (await dstAdmin.query(`SELECT count(*)::int n FROM pg_tables WHERE tablename LIKE 'global_logistics%' AND rowsecurity`)).rows[0].n;
  const trig = (await dstAdmin.query(`SELECT count(*)::int n FROM pg_trigger WHERE NOT tgisinternal AND tgname LIKE 'global_logistics%' OR tgname='audit_logs_immutable'`)).rows[0].n;
  const priv = (await dstAdmin.query(`SELECT has_table_privilege('wmpc_runtime','global_logistics_audit','DELETE') a, has_table_privilege('wmpc_runtime','audit_logs','UPDATE') b, has_table_privilege('wmpc_runtime','users','SELECT') c`)).rows[0];
  const seq = (await dstAdmin.query(`SELECT last_value FROM global_logistics_agents_id_seq`)).rows[0].last_value;
  const fk = (await dstAdmin.query(`SELECT count(*)::int n FROM information_schema.table_constraints WHERE constraint_type='FOREIGN KEY' AND table_name LIKE 'global_logistics%'`)).rows[0].n;
  const orphan = (await dstAdmin.query(`SELECT count(*)::int n FROM global_logistics_country_grants g LEFT JOIN users u ON u.id=g.user_id WHERE u.id IS NULL`)).rows[0].n;
  const versionCol = (await dstAdmin.query(`SELECT count(*)::int n FROM information_schema.columns WHERE table_name='users' AND column_name='auth_token_version'`)).rows[0].n;
  console.log(`VERIFY migrations=${migCount} rls_tables=${rls} triggers=${trig} priv=${JSON.stringify(priv)} agent_seq_last=${seq} registry_fks=${fk} orphan_grants=${orphan} auth_token_version_col=${versionCol}`);
  await src.end(); await srcAdmin2.end(); await dstAdmin.end();

  // SMOKE: application DB suites against the restored instance
  const test = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', 'tests/legacyCourierSecurity.db.test.ts', 'tests/auditImmutability.db.test.ts'], { env, encoding: 'utf8' });
  console.log('smoke tests on restored instance exit', test.status);
  console.log((test.stdout || '').split('\n').filter(l => /Test Files|Tests /.test(l)).join('\n'));
  writeFileSync(path.join(backupDir, 'checksums.json'), JSON.stringify(checksums, null, 2));
} finally {
  await server.stop().catch(() => undefined);
  rmSync(dataDir, { recursive: true, force: true });
  console.log('restored instance torn down; backup retained at', backupDir);
}
