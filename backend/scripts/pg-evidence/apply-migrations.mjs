#!/usr/bin/env node
// ============================================================
// WMPC — Embedded/Staging PostgreSQL Migration Runner
//
// Faithful `prisma migrate deploy` equivalent for environments
// where the Prisma native engines cannot be downloaded
// (sandboxes/CI with allowlisted egress). Reads every migration
// directory in prisma/migrations (lexicographic = chronological),
// applies each unapplied migration inside a transaction, and
// records it in the standard `_prisma_migrations` table — the
// same bookkeeping `prisma migrate deploy` writes — so a later
// real `prisma migrate deploy` on staging sees the same state.
//
// Usage:
//   DATABASE_URL=postgresql://user:pass@host:5432/db node scripts/pg-evidence/apply-migrations.mjs
//
// Exit codes: 0 = all migrations applied/skipped, 1 = failure.
// ============================================================

import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsRoot = path.resolve(__dirname, '../../prisma/migrations');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

await client.query(`
  CREATE TABLE IF NOT EXISTS _prisma_migrations (
    id VARCHAR(36) PRIMARY KEY,
    checksum VARCHAR(64) NOT NULL,
    finished_at TIMESTAMPTZ,
    migration_name VARCHAR(255) NOT NULL,
    logs TEXT,
    rolled_back_at TIMESTAMPTZ,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    applied_steps_count INTEGER NOT NULL DEFAULT 0
  );
`);

const { rows: appliedRows } = await client.query(
  `SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL`,
);
const applied = new Set(appliedRows.map((r) => r.migration_name));

const dirs = fs
  .readdirSync(migrationsRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

let appliedCount = 0;
let skippedCount = 0;

console.log(`WMPC migration runner — ${dirs.length} migration(s) found in ${migrationsRoot}`);
console.log(`Connected: ${process.env.DATABASE_URL.replace(/:[^:@/]+@/, ':***@')}`);

for (const dir of dirs) {
  const sqlPath = path.join(migrationsRoot, dir, 'migration.sql');
  if (!fs.existsSync(sqlPath)) {
    console.error(`SKIP  ${dir} (no migration.sql)`);
    continue;
  }
  if (applied.has(dir)) {
    console.log(`SKIP  ${dir} (already applied)`);
    skippedCount += 1;
    continue;
  }
  const sql = fs.readFileSync(sqlPath, 'utf8');
  const checksum = createHash('sha256').update(sql).digest('hex');
  const id = randomUUID();
  const startedAt = new Date().toISOString();
  console.log(`APPLY ${dir} …`);
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query(
      `INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, started_at, applied_steps_count)
       VALUES ($1, $2, now(), $3, $4, 1)`,
      [id, checksum, dir, startedAt],
    );
    await client.query('COMMIT');
    appliedCount += 1;
    console.log(`  ✅ ${dir}`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error(`  ❌ ${dir} FAILED: ${err.message}`);
    await client.end();
    process.exit(1);
  }
}

const { rows: policyRows } = await client.query(
  `SELECT count(*)::int AS policies FROM pg_policies WHERE policyname = 'tenant_isolation'`,
);
const { rows: rlsRows } = await client.query(
  `SELECT count(*)::int AS rls FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relrowsecurity`,
);
const { rows: forceRows } = await client.query(
  `SELECT count(*)::int AS forced FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relforcerowsecurity`,
);
const { rows: tableRows } = await client.query(
  `SELECT count(*)::int AS tables FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'`,
);

console.log('---');
console.log(`Applied: ${appliedCount}  Skipped (already applied): ${skippedCount}`);
console.log(`RLS state: ${rlsRows[0].rls} tables ENABLE RLS, ${forceRows[0].forced} FORCE RLS, ${policyRows[0].policies} tenant_isolation policies, ${tableRows[0].tables} public tables`);

// Runtime-role privileges (idempotent, post-migration): fresh baselines create
// new tables/sequences after any earlier GRANT ran, and every request executes
// under SET LOCAL ROLE wmpc_runtime — without these grants the first query
// against a new table fails with `permission denied`.
const grantClient = new pg.Client({ connectionString: process.env.DATABASE_URL });
await grantClient.connect();
await grantClient.query(`REVOKE ALL ON SCHEMA public FROM wmpc_runtime`);
await grantClient.query(`GRANT USAGE ON SCHEMA public TO wmpc_runtime`);
await grantClient.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM wmpc_runtime`);
await grantClient.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime`);
await grantClient.query(`REVOKE ALL ON TABLE "_prisma_migrations" FROM wmpc_runtime`);
// Preserve the registry's least-privilege exceptions after the blanket grant.
// Trigger guards in its migration also protect invariants if privileges drift.
await grantClient.query(`REVOKE ALL ON "global_logistics_country_grants", "global_logistics_agents", "global_logistics_agent_rates", "global_logistics_audit" FROM wmpc_runtime`);
await grantClient.query(`GRANT SELECT, INSERT, UPDATE ON "global_logistics_country_grants" TO wmpc_runtime`);
await grantClient.query(`GRANT SELECT, INSERT ON "global_logistics_agents", "global_logistics_agent_rates", "global_logistics_audit" TO wmpc_runtime`);
await grantClient.query(`GRANT UPDATE ("active") ON "global_logistics_agent_rates" TO wmpc_runtime`);
// F-04: audit_logs stays append-only for the runtime role (trigger also guards).
await grantClient.query(`REVOKE UPDATE, DELETE ON "audit_logs" FROM wmpc_runtime`);

await grantClient.query(`REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM wmpc_runtime`);
await grantClient.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime`);
await grantClient.end();

await client.end();
console.log('MIGRATION RUN COMPLETE');
