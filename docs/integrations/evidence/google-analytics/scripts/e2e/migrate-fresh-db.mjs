// Builds the schema on a fresh local database when the repository's own runner cannot.
//
// backend/scripts/pg-evidence/apply-migrations.mjs (`npm run db:local:migrate`) stops on a fresh
// database at 20261105100000_global_logistics_registry: the baseline migration already contains the
// tables that migration creates. That is so on `main` as well and is not caused by the Google
// Analytics change (see docs/integrations/google-analytics-baseline-failures.md, section 8).
//
// This is the same runner with one difference. A migration is first applied whole, in one
// transaction, exactly as the repository's runner does. Only if that fails is it applied statement
// by statement, and a statement is skipped — and reported — only when it fails with one of
// PostgreSQL's "already exists" codes. Any other error stops the run. Bookkeeping in
// `_prisma_migrations` is the same.
//
// Local development databases only. Usage, from backend/, after `npm run db:local` and after
// `npm run db:local:migrate` has stopped:
//   node --env-file=.env.local ../docs/integrations/evidence/google-analytics/scripts/e2e/migrate-fresh-db.mjs
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..', '..');
const require = createRequire(path.join(REPO, 'backend', 'package.json'));
const pg = require('pg');
const root = path.join(REPO, 'backend', 'prisma', 'migrations');

if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required'); process.exit(1); }
const target = new URL(process.env.DATABASE_URL);
if (!['127.0.0.1', 'localhost'].includes(target.hostname)) { console.error('refusing: not a local database'); process.exit(1); }

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(`CREATE TABLE IF NOT EXISTS _prisma_migrations (
  id VARCHAR(36) PRIMARY KEY, checksum VARCHAR(64) NOT NULL, finished_at TIMESTAMPTZ, migration_name VARCHAR(255) NOT NULL,
  logs TEXT, rolled_back_at TIMESTAMPTZ, started_at TIMESTAMPTZ NOT NULL DEFAULT now(), applied_steps_count INTEGER NOT NULL DEFAULT 0)`);
const applied = new Set((await client.query('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL')).rows.map((row) => row.migration_name));
// duplicate table or index, duplicate object, duplicate column, duplicate schema, duplicate function
const ALREADY_EXISTS = new Set(['42P07', '42710', '42701', '42P06', '42723']);

/** Split a migration into statements: semicolons outside strings, quoted names, dollar-quoted bodies and comments. */
function statementsOf(sql) {
  const out = []; let current = ''; let i = 0; let tag = null; let quote = null;
  while (i < sql.length) {
    const ch = sql[i];
    if (tag) { if (sql.startsWith(tag, i)) { current += tag; i += tag.length; tag = null; } else { current += ch; i += 1; } continue; }
    if (quote) { current += ch; if (ch === quote) { if (sql[i + 1] === quote) { current += sql[i + 1]; i += 1; } else quote = null; } i += 1; continue; }
    if (ch === '-' && sql[i + 1] === '-') { const end = sql.indexOf('\n', i); const stop = end === -1 ? sql.length : end; current += sql.slice(i, stop); i = stop; continue; }
    if (ch === '/' && sql[i + 1] === '*') { const end = sql.indexOf('*/', i + 2); const stop = end === -1 ? sql.length : end + 2; current += sql.slice(i, stop); i = stop; continue; }
    if (ch === "'" || ch === '"') { quote = ch; current += ch; i += 1; continue; }
    if (ch === '$') { const match = /^\$[A-Za-z_]*\$/.exec(sql.slice(i)); if (match) { tag = match[0]; current += tag; i += tag.length; continue; } }
    if (ch === ';') { out.push(current); current = ''; i += 1; continue; }
    current += ch; i += 1;
  }
  if (current.trim()) out.push(current);
  return out.filter((statement) => statement.replace(/--[^\n]*/g, '').trim());
}

const skipped = [];
let whole = 0; let piecewise = 0;
const names = fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
for (const name of names) {
  if (applied.has(name)) continue;
  const file = path.join(root, name, 'migration.sql');
  if (!fs.existsSync(file)) continue;
  const sql = fs.readFileSync(file, 'utf8');
  const record = () => client.query(
    'INSERT INTO _prisma_migrations (id, checksum, finished_at, migration_name, started_at, applied_steps_count) VALUES ($1, $2, now(), $3, now(), 1)',
    [randomUUID(), createHash('sha256').update(sql).digest('hex'), name]);
  try {
    await client.query('BEGIN'); await client.query(sql); await record(); await client.query('COMMIT');
    whole += 1; console.log(`applied   ${name}`); continue;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.log(`failed    ${name}: ${error.message} — applying it statement by statement`);
  }
  const statements = statementsOf(sql); let skippedHere = 0;
  await client.query('BEGIN');
  try {
    for (const [index, statement] of statements.entries()) {
      await client.query('SAVEPOINT one');
      try { await client.query(statement); await client.query('RELEASE SAVEPOINT one'); }
      catch (error) {
        await client.query('ROLLBACK TO SAVEPOINT one');
        if (!ALREADY_EXISTS.has(error.code)) throw new Error(`statement ${index + 1} of ${statements.length} (${error.code}): ${error.message}`);
        skippedHere += 1;
        skipped.push({ migration: name, code: error.code, message: error.message, statement: statement.replace(/--[^\n]*/g, '').trim().split('\n')[0].slice(0, 160) });
      }
    }
    await record(); await client.query('COMMIT');
    piecewise += 1; console.log(`piecewise ${name}: ${statements.length} statements, ${skippedHere} skipped because the object already exists`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error(`STOPPED   ${name}: ${error.message}`); await client.end(); process.exit(1);
  }
}
const recorded = (await client.query('SELECT count(*)::int n FROM _prisma_migrations WHERE finished_at IS NOT NULL')).rows[0].n;
const tables = (await client.query("SELECT count(*)::int n FROM information_schema.tables WHERE table_schema = 'public'")).rows[0].n;
console.log(`\nthis run: ${whole} applied whole, ${piecewise} statement by statement; migrations recorded in total: ${recorded}; tables: ${tables}`);
for (const item of skipped) console.log(`skipped   [${item.migration}] ${item.statement}  (${item.code})`);
await client.end();
