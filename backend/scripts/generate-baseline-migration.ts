// Offline drift check and read-only post-replay verification. The only writable
// artifact is prisma/migration-contract.json, never SQL in prisma/migrations.
import fs from 'node:fs';
import path from 'node:path';
import { getDMMF } from '@prisma/internals';
import { Client } from 'pg';
import { buildBaselineSql, baselineStatsLabel } from '../src/utils/baselineDdl.js';
import {
  compareCatalog,
  compareHistory,
  contract,
  expectedColumns,
  verifyContract,
  type Contract,
} from './migration-contract.js';
// @ts-expect-error — shared ESM schema loader
import { loadPrismaSchemaEntries, readCombinedPrismaSchema } from './prisma-schema-loader.mjs';

const root = path.resolve(__dirname, '..');
const file = path.join(root, 'prisma', 'migration-contract.json');
async function verifyDatabase() {
  if (!process.env.DATABASE_URL) throw Error('DATABASE_URL required for replay verification');
  const db = new Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  });
  try {
    await db.connect();
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await db.query('SET LOCAL search_path = pg_catalog, public');
    const applied = await db.query(
      `SELECT migration_name AS name, checksum AS sha256, finished_at FROM public._prisma_migrations WHERE rolled_back_at IS NULL`,
    );
    const catalog = await db.query(`SELECT c.relname||'.'||a.attname AS name, a.attnotnull AS required,
      format_type(a.atttypid,a.atttypmod) AS type FROM pg_class c JOIN pg_attribute a ON c.oid=a.attrelid
      WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p') AND c.relname<>'_prisma_migrations'
      AND a.attnum>0 AND NOT a.attisdropped`);
    return { applied: applied.rows, catalog: catalog.rows };
  } catch {
    throw Error('Database metadata unavailable');
  } finally {
    await db.end();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0] ?? '--check';
  if (args.length > 1 || !['--check', '--database', '--append'].includes(mode))
    throw Error('Expected --check, --database or --append');
  const saved: Contract = JSON.parse(fs.readFileSync(file, 'utf8'));
  const datamodel = readCombinedPrismaSchema(root);
  const dmmf = (await getDMMF({ datamodel: loadPrismaSchemaEntries(root) })) as unknown as Parameters<
    typeof buildBaselineSql
  >[0]['dmmf'];
  const { sql, stats } = buildBaselineSql({ datamodel, dmmf });
  const current = contract(root, datamodel, sql);
  verifyContract(saved, current, mode === '--append');
  console.log(
    `History: ${current.migrations.length} migrations. Current projection: ${baselineStatsLabel(stats)}`,
  );
  if (mode === '--check') return;
  const columns = expectedColumns(dmmf.datamodel, datamodel);
  const { applied, catalog } = await verifyDatabase();
  if (applied.some((row) => !row.finished_at)) throw Error('Unfinished database migration');
  compareHistory(current.migrations, applied);
  compareCatalog(columns, catalog);
  console.log(`Database matches migration checksums and ${columns.length} physical columns`);
  if (mode === '--append') {
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(current, null, 2) + '\n', { flag: 'wx' });
    fs.renameSync(temp, file);
    console.log('Updated the contract only. Review the diff before committing.');
  }
}
main().catch((error) => {
  console.error('Migration contract check failed:', error.message);
  process.exitCode = 1;
});
