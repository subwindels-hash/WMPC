#!/usr/bin/env node
/**
 * WMPC — Embedded PostgreSQL bootstrap for staging-class evidence.
 *
 * Starts a REAL PostgreSQL server from the embedded-postgres npm binaries
 * (used in sandboxes where Docker/apt egress is unavailable), then creates
 * the roles/database shape the migrations and runtime expect:
 *   - role `wmpc` LOGIN CREATEROLE (the app connection role)
 *   - role `wmpc_runtime` NOLOGIN (created idempotently; the foundation
 *     migration also re-asserts it)
 *   - `wmpc` granted membership in `wmpc_runtime` WITH INHERIT + SET
 *     (phase-5b requirement: without WITH SET, `SET LOCAL ROLE` is denied)
 *   - database `wmpc` owned by `wmpc`
 *
 * The process stays alive so the spawned postgres server keeps running;
 * stop with SIGTERM/SIGINT (pg.stop() runs on exit).
 *
 * Usage:
 *   node scripts/pg-evidence/start-embedded-pg.mjs            # 127.0.0.1:5432
 *   PGPORT=55432 node scripts/pg-evidence/start-embedded-pg.mjs
 */
import embeddedPostgresModule from 'embedded-postgres';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const EmbeddedPostgres = embeddedPostgresModule.default ?? embeddedPostgresModule;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PGPORT ?? 5432);
const databaseDir = process.env.PGDATA ?? path.join(os.tmpdir(), `wmpc-pg-${port}`);
const appUser = 'wmpc';
const appPassword = 'wmpc_dev';
const runtimeRole = 'wmpc_runtime';
const database = 'wmpc';

const server = new EmbeddedPostgres({
  databaseDir,
  user: 'postgres',
  password: 'postgres',
  port,
  persistent: false,
});

await server.initialise();
await server.start();
console.log(`[embedded-pg] postgres listening on 127.0.0.1:${port} (data: ${databaseDir})`);

// Superuser bootstrap: roles + database.
const admin = new pg.Client({ host: '127.0.0.1', port, user: 'postgres', password: 'postgres', database: 'postgres' });
await admin.connect();
await admin.query(`DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${runtimeRole}') THEN
    CREATE ROLE "${runtimeRole}" NOLOGIN;
  END IF;
END $$;`);
const { rows: appRows } = await admin.query(`SELECT 1 FROM pg_roles WHERE rolname = '${appUser}'`);
if (!appRows.length) {
  await admin.query(`CREATE ROLE "${appUser}" LOGIN CREATEROLE PASSWORD '${appPassword}'`);
}
await admin.query(`GRANT "${runtimeRole}" TO "${appUser}" WITH INHERIT TRUE, SET TRUE;`);
await admin.query(`ALTER ROLE "${appUser}" PASSWORD '${appPassword}';`);
const { rows: dbRows } = await admin.query(`SELECT 1 FROM pg_database WHERE datname = '${database}'`);
if (!dbRows.length) {
  await admin.query(`CREATE DATABASE "${database}" OWNER "${appUser}"`);
}
// Runtime-role privileges: migrations apply as `wmpc`, but every request
// runs `SET LOCAL ROLE "wmpc_runtime"` — that role needs table + sequence
// grants on the public schema (fresh baselines create new sequences after
// any earlier GRANT ran, so this must also be re-asserted post-migration).
const dbAdmin = new pg.Client({ connectionString: `postgresql://postgres:postgres@127.0.0.1:${port}/${database}` });
await dbAdmin.connect();
await dbAdmin.query(`GRANT ALL ON SCHEMA public TO "${appUser}"`);
await dbAdmin.query(`GRANT ALL ON SCHEMA public TO "${runtimeRole}"`);
await dbAdmin.query(`GRANT ALL ON ALL TABLES IN SCHEMA public TO "${runtimeRole}"`);
await dbAdmin.query(`GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO "${runtimeRole}"`);
await dbAdmin.end();

await admin.end();

console.log(`[embedded-pg] roles ready: ${appUser} (LOGIN, member of ${runtimeRole} WITH INHERIT+SET), ${runtimeRole} (NOLOGIN), db ${database}`);
console.log(`[embedded-pg] DATABASE_URL=postgresql://${appUser}:${appPassword}@127.0.0.1:${port}/${database}`);
console.log('[embedded-pg] press Ctrl+C / send SIGTERM to stop the server');

const shutdown = async () => {
  console.log('\n[embedded-pg] stopping…');
  await server.stop().catch(() => undefined);
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
// Keep the node process (and thus the spawned postgres) alive.
setInterval(() => {}, 60_000);
