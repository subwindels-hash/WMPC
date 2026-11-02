#!/usr/bin/env node
// Apply all Prisma migration SQL files in order, using the pg driver directly.
// The embedded PostgreSQL is already running at the configured DATABASE_URL.
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import pg from 'pg';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../prisma/migrations');
const databaseUrl = process.env.DATABASE_URL || 'postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc?schema=public';

// Parse the connection string manually
const url = new URL(databaseUrl);
const client = new pg.Client({
  host: url.hostname || '127.0.0.1',
  port: parseInt(url.port || '5432'),
  user: decodeURIComponent(url.username || 'wmpc'),
  password: decodeURIComponent(url.password || 'wmpc_dev'),
  database: url.pathname.replace(/^\//, '').replace(/\?.*$/, '') || 'wmpc',
  ssl: url.searchParams.get('sslmode') === 'require' ? { rejectUnauthorized: false } : undefined,
});

async function main() {
  await client.connect();

  // Create the _prisma_migrations table if it doesn't exist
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

  // Get all migration directories sorted by name
  const dirs = fs.readdirSync(migrationsDir, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(migrationsDir, d.name, 'migration.sql')))
    .map(d => d.name)
    .sort();

  // Get already applied migrations
  const { rows: applied } = await client.query('SELECT migration_name, checksum FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name');
  const appliedChecksums = new Map(applied.map(r => [r.migration_name, r.checksum]));

  let appliedCount = 0;
  for (const dir of dirs) {
    const sqlPath = path.join(migrationsDir, dir, 'migration.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    const checksum = crypto.createHash('sha256').update(sql).digest('hex');
    if (appliedChecksums.has(dir)) {
      if (appliedChecksums.get(dir) !== checksum) {
        throw new Error(`Migration checksum mismatch for ${dir}; an applied migration was modified`);
      }
      console.log(`  ✓ ${dir} (already applied, checksum verified)`);
      continue;
    }

    const migrationId = crypto.randomUUID();
    console.log(`  → ${dir} ...`);

    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO _prisma_migrations (id, checksum, migration_name, started_at) VALUES ($1, $2, $3, NOW())`, [
        migrationId,
        checksum,
        dir,
      ]);
      await client.query(sql);
      await client.query(`UPDATE _prisma_migrations SET finished_at = NOW(), applied_steps_count = 1 WHERE id = $1`, [migrationId]);
      await client.query('COMMIT');
      appliedCount++;
      console.log(`    ✓ done`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(`    ✗ FAILED: ${err.message}`);
      throw err;
    }
  }

  // Requests execute under SET LOCAL ROLE wmpc_runtime. Enforce strict
  // least-privilege DML after every deployment: never GRANT ALL (which would
  // grant CREATE on schema public, RLS-bypassing TRUNCATE on tables, and
  // setval UPDATE on sequences), and keep _prisma_migrations inaccessible to
  // runtime requests.
  await client.query('REVOKE ALL ON SCHEMA public FROM wmpc_runtime');
  await client.query('GRANT USAGE ON SCHEMA public TO wmpc_runtime');
  await client.query('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM wmpc_runtime');
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime');
  await client.query('REVOKE ALL ON TABLE "_prisma_migrations" FROM wmpc_runtime');
  await client.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime');
  await client.query('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM wmpc_runtime');
  await client.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime');
  await client.query('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime');

  console.log(`\n✅ Applied ${appliedCount} new migration(s). Total: ${dirs.length}; runtime grants refreshed`);
  await client.end();
}

main().catch(err => {
  console.error('Migration script failed:', err);
  process.exit(1);
});