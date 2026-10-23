#!/usr/bin/env node
// ============================================================
// WMPC — Legacy Backfill Classification Tool (module 11)
//
// Turns the per-module backfill-audit strategy (GAP_ANALYSIS.md
// §5/§6, PRODUCTION_READINESS.md §4) into an EXECUTABLE,
// SELECT-ONLY staging report. Safe on a copy of production data:
// it never mutates rows.
//
//   # 1) Coverage check (no DB): every RLS table appears in
//   #     exactly one audit file (9 named modules + batch file).
//   node scripts/pg-evidence/backfill-classify.mjs --check-files
//
//   # 2) Classification report against a database:
//   DATABASE_URL=postgresql://... node scripts/pg-evidence/backfill-classify.mjs
//
//   # 3) Regenerate the batch backfill-audit SQL (SELECT-only):
//   DATABASE_URL=postgresql://... node scripts/pg-evidence/backfill-classify.mjs --emit-sql
//
// Buckets (decision matrix, from the shipped audit files + docs):
//   PLATFORM_GLOBAL — the 19 intentional platform tables + known
//     platform seed rows (e.g. homepages 'WMPC Premium Marketplace',
//     resolved module 10): leave tenant_id NULL; never backfilled.
//   INHERITABLE — the audit probes document a join path through an
//     existing FK to an attributed parent (products→vendor_profiles
//     →users, etc.). Tool prints the exact probe SQL per table.
//   DEFAULT_TENANT — platform-catalog tables the product decision
//     assigns to the default tenant (documented in the audit files).
//   MANUAL_QUEUE — no documented inheritance path; owner decision
//     per row (batch 09–34 tables default here).
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '../..');
const scriptsDir = path.join(backendRoot, 'scripts');
const batchAuditPath = path.join(scriptsDir, 'tenant-rls-batch-backfill-audit.sql');

const args = process.argv.slice(2);
const doCheckFiles = args.includes('--check-files');
const doEmitSql = args.includes('--emit-sql');

// The 19 intentional platform-global tables (no tenant_id by design).
const PLATFORM_GLOBAL_19 = new Set([
  'certificate_entries', 'cities', 'countries', 'currencies', 'currency_rules',
  'encryption_keys', 'feature_flags', 'feature_rollouts', 'fx_rates', 'permissions',
  'platform_features', 'platform_feature_audits', 'platform_feature_states',
  'platform_settings', 'roles', 'rotation_policies', 'secret_entries', 'states', 'tenants',
]);

// Known platform-owned SEED rows (NULL tenant by design) — resolved by modules
// 9/10. Keyed by table; value = resolution note.
const KNOWN_PLATFORM_SEEDS = new Map([
  ['homepages', "platform seed row 'WMPC Premium Marketplace' — platform-global classification (module 10): storefront read/write paths run under homepagePlatformContext(); leave NULL"],
  ['flight_airlines', "deterministic platform reference inventory (Nigerian airline seed, 20260815040000_ng_services_completion) — platform-global reference data like countries/states; leave NULL"],
  ['flight_routes', "deterministic platform reference inventory (Nigerian route seed, 20260815040000_ng_services_completion) — platform-global reference data like countries/states; leave NULL"],
]);

// Named-module audit files: keep this in sync with
// tests/tenantRlsBackfillAuditCoverage.test.ts so the operational coverage
// check includes every dedicated module audit (not just the original nine).
const NAMED_AUDIT_FILES = [
  'tenant-rls-core-commerce-backfill-audit.sql',
  'tenant-rls-communication-backfill-audit.sql',
  'tenant-rls-analytics-bi-backfill-audit.sql',
  'tenant-rls-affiliate-commission-backfill-audit.sql',
  'tenant-rls-subscription-giftcard-payments-backfill-audit.sql',
  'tenant-rls-customer-care-ai-backfill-audit.sql',
  'tenant-rls-data-platform-mesh-content-backfill-audit.sql',
  'tenant-rls-workflow-search-governance-backfill-audit.sql',
  'tenant-rls-webhooks-integrations-finish-backfill-audit.sql',
  'tenant-rls-marketplace-rfq-backfill-audit.sql',
  'tenant-rls-seasonal-wishlists-backfill-audit.sql',
  'tenant-rls-spec-gap-tables-backfill-audit.sql',
  'tenant-rls-gift-card-first-party-backfill-audit.sql',
  'tenant-rls-gift-card-merchant-network-backfill-audit.sql',
  'tenant-rls-gift-card-wallet-redemption-backfill-audit.sql',
  'tenant-rls-ng-services-completion-backfill-audit.sql',
  'tenant-rls-gift-card-completion-backfill-audit.sql',
  'tenant-rls-product-type-engine-backfill-audit.sql',
  'tenant-rls-external-gift-card-marketplace-backfill-audit.sql',
  'tenant-rls-parts-xvi-xxi-backfill-audit.sql',
  'tenant-rls-smm-panel-backfill-audit.sql',
  'tenant-rls-visual-store-builder-backfill-audit.sql',
  'tenant-rls-smm-phase2-backfill-audit.sql',
  'tenant-rls-visual-builder-phase2-backfill-audit.sql',
  'tenant-rls-marketplace-applause-backfill-audit.sql',
  'tenant-rls-auction-backfill-audit.sql',
  'tenant-rls-gift-card-trading-backfill-audit.sql',
  'tenant-rls-professional-services-backfill-audit.sql',
  'tenant-rls-event-ticket-cleanup-backfill-audit.sql',
  'tenant-rls-realtime-event-outbox-backfill-audit.sql',
  'tenant-rls-multi-currency-listing-pricing-backfill-audit.sql',
  'tenant-rls-auth-providers-backfill-audit.sql',
  'tenant-rls-gift-card-public-api-backfill-audit.sql',
];

// Parse table names from an audit file's `SELECT 'tbl'` lines.
function tablesFromAuditFile(file) {
  const p = path.join(scriptsDir, file);
  if (!fs.existsSync(p)) return [];
  const src = fs.readFileSync(p, 'utf8');
  const out = [];
  // First line is `SELECT 'tbl' AS tbl, ...`; continuation lines are
  // `UNION ALL SELECT 'tbl', count(*) ...` — match both.
  for (const m of src.matchAll(/(?:UNION ALL\s+)?SELECT\s+'([a-z0-9_]+)'/g)) out.push(m[1]);
  return out;
}

// Parse table names from a batch migration's `ALTER TABLE "<t>" ENABLE ROW LEVEL SECURITY` lines.
function tablesFromBatchMigration(dirName) {
  const p = path.join(backendRoot, 'prisma', 'migrations', dirName, 'migration.sql');
  if (!fs.existsSync(p)) return [];
  const src = fs.readFileSync(p, 'utf8');
  const out = [];
  for (const m of src.matchAll(/ALTER TABLE\s+"([a-z0-9_]+)"\s+ENABLE ROW LEVEL SECURITY/g)) out.push(m[1]);
  return out;
}

const BATCH_MIGRATIONS = [
  '20260811011356_tenant_rls_batch_09', '20260811011356_tenant_rls_batch_10',
  '20260811011356_tenant_rls_batch_11', '20260811011356_tenant_rls_batch_12',
  '20260811011356_tenant_rls_batch_13', '20260811011356_tenant_rls_batch_14',
  '20260811011356_tenant_rls_batch_15', '20260811011356_tenant_rls_batch_16',
  '20260811011356_tenant_rls_batch_17', '20260811011356_tenant_rls_batch_18',
  '20260811011356_tenant_rls_batch_19', '20260811011356_tenant_rls_batch_20',
  '20260811011356_tenant_rls_batch_21', '20260811011356_tenant_rls_batch_22',
  '20260811011356_tenant_rls_batch_23', '20260811011356_tenant_rls_batch_24',
  '20260811011356_tenant_rls_batch_25', '20260811011356_tenant_rls_batch_26',
  '20260811011356_tenant_rls_batch_27', '20260811011356_tenant_rls_batch_28',
  '20260811011356_tenant_rls_batch_29', '20260811011356_tenant_rls_batch_30',
  '20260811011356_tenant_rls_batch_31', '20260811011356_tenant_rls_batch_32',
  '20260811011356_tenant_rls_batch_33', '20260811011356_tenant_rls_batch_34',
  '20260811000009_tenant_rls_ab_test',
  '20260811012000_animal_livestock_commerce',
  '20260811013500_announcement_bar',
];

function namedModuleTables() {
  const map = new Map();
  for (const f of NAMED_AUDIT_FILES) for (const t of tablesFromAuditFile(f)) map.set(t, f);
  return map;
}

function namedModuleDuplicates() {
  const owners = new Map();
  for (const file of NAMED_AUDIT_FILES) {
    for (const table of new Set(tablesFromAuditFile(file))) {
      const files = owners.get(table) ?? new Set();
      files.add(file);
      owners.set(table, files);
    }
  }
  return [...owners.entries()].filter(([, files]) => files.size > 1);
}

function batchTables() {
  const map = new Map();
  for (const dir of BATCH_MIGRATIONS) {
    for (const t of tablesFromBatchMigration(dir)) {
      if (!map.has(t)) map.set(t, dir);
    }
  }
  return map;
}

// ---------------- 1) Coverage check (no DB) ----------------
if (doCheckFiles) {
  const named = namedModuleTables();
  const foundation = new Set(tablesFromBatchMigration('20260811000000_tenant_rls_foundation'));
  const remaining = new Set(tablesFromBatchMigration('20260811050000_tenant_rls_batch_remaining'));

  if (!fs.existsSync(batchAuditPath)) {
    console.log(`generated batch audit file MISSING (run --emit-sql)`);
    process.exit(1);
  }
  const fileSrc = fs.readFileSync(batchAuditPath, 'utf8');
  const fileTables = [...fileSrc.matchAll(/SELECT '([a-z0-9_]+)' AS tbl/g)].map((m) => m[1]);
  const fileSet = new Set(fileTables);

  // Expected generated-file coverage = (batch migrations ∪ foundation) −
  // named-module audits − batch_remaining (finish file covers those 9).
  const excluded = new Set([...named.keys(), ...remaining]);
  const expected = [...new Set([...batchTables().keys(), ...foundation])].filter((t) => !excluded.has(t));

  const dupes = fileTables.length !== fileSet.size;
  const namedDupes = namedModuleDuplicates();
  const missing = expected.filter((t) => !fileSet.has(t));
  const extra = fileTables.filter((t) => !expected.includes(t));
  const allRls = new Set();
  const migrationsDir = path.join(backendRoot, 'prisma', 'migrations');
  for (const dir of fs.readdirSync(migrationsDir)) {
    const migration = path.join(migrationsDir, dir, 'migration.sql');
    if (!fs.existsSync(migration)) continue;
    const sql = fs.readFileSync(migration, 'utf8');
    for (const match of sql.matchAll(/ALTER TABLE\s+"([a-z0-9_]+)"\s+ENABLE ROW LEVEL SECURITY/g)) allRls.add(match[1]);
  }
  const combined = new Set([...named.keys(), ...fileTables]);
  const uncovered = [...allRls].filter((t) => !combined.has(t));
  const phantom = [...combined].filter((t) => !allRls.has(t));
  console.log(`Audit coverage check:`);
  console.log(`  named-module audit files: ${named.size} tables / ${NAMED_AUDIT_FILES.length} files`);
  console.log(`  batch migrations: ${batchTables().size} tables / ${BATCH_MIGRATIONS.length} migrations (incl. ${[...new Set([...batchTables().keys()].filter((t) => foundation.has(t)))].length} foundation overlaps)`);
  console.log(`  generated audit file: ${fileSet.size} tables (expected ${expected.length} = batch ∪ foundation − named − finish)`);
  console.log(`  generated-file dupes: ${dupes ? 'YES (FAIL)' : '0'}`);
  console.log(`  named-audit cross-file duplicate tables: ${namedDupes.length}`);
  console.log(`  generated-file missing: ${missing.length}  extra: ${extra.length}`);
  console.log(`  combined coverage: ${combined.size}/${allRls.size} RLS tables; uncovered: ${uncovered.length}; phantom: ${phantom.length}`);
  if (dupes || namedDupes.length || missing.length || extra.length || uncovered.length || phantom.length || combined.size !== allRls.size) process.exit(1);
  console.log('CHECK-FILES OK');
  process.exit(0);
}

// ---------------- DB connection ----------------
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL required (or --check-files / --emit-sql needs DATABASE_URL too)');
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

// RLS tables with a tenant_id column
const { rows: tables } = await client.query(`
  SELECT c.relname AS t
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN information_schema.columns col
    ON col.table_schema = 'public' AND col.table_name = c.relname AND col.column_name = 'tenant_id'
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
  ORDER BY 1
`);
const rlsTables = tables.map((r) => r.t);
console.log(`Scanning ${rlsTables.length} RLS tables for NULL-tenant rows (SELECT-only)…\n`);

const nullRows = [];
for (const t of rlsTables) {
  const q = await client.query(`SELECT count(*)::int AS c FROM "${t}" WHERE tenant_id IS NULL`);
  if (q.rows[0].c > 0) nullRows.push({ table: t, count: q.rows[0].c });
}

// FK-derived inheritance probes: FKs from table T to table U where U has tenant_id
async function inheritanceProbes(t) {
  const { rows } = await client.query(`
    SELECT kcu.column_name AS child_col, ccu.table_name AS parent_table
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public' AND tc.table_name = $1
  `, [t]);
  const out = [];
  for (const { child_col, parent_table } of rows) {
    const { rows: hasTenant } = await client.query(
      `SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name='tenant_id'`,
      [parent_table],
    );
    if (hasTenant.length) out.push(`"${t}"."${child_col}" → "${parent_table}".tenant_id`);
  }
  return out;
}

/**
 * Classify a table's NULL-tenant rows into a backfill bucket.
 *
 * `probeCount` is the number of FK paths from this table to a parent that
 * carries `tenant_id` (from `inheritanceProbes`). It matters because the
 * earlier version classified purely from static lists: any table not named in
 * a module audit file fell to MANUAL_QUEUE *even when a perfectly good FK path
 * existed*. That inflated the owner's decision queue with rows the tooling can
 * resolve mechanically — and MANUAL_QUEUE is the bucket that blocks release,
 * so over-reporting it is not a harmless default.
 *
 * A batch table with at least one FK to a tenant-bound parent is now
 * INHERITABLE(fk): the backfill follows the join. Genuine MANUAL_QUEUE is
 * reserved for tables with no documented decision AND no inheritance path,
 * which is the only case that truly needs a human.
 */
function classify(t, probeCount = 0) {
  if (PLATFORM_GLOBAL_19.has(t)) return 'PLATFORM_GLOBAL';
  if (KNOWN_PLATFORM_SEEDS.has(t)) return 'PLATFORM_GLOBAL(seed)';
  if (namedModuleTables().has(t)) return 'INHERITABLE_OR_DECISION'; // per audit file probes
  if (probeCount > 0) return 'INHERITABLE(fk)'; // FK path to a tenant-bound parent
  return 'MANUAL_QUEUE'; // no documented decision and no inheritance path
}

// Tables already audited by the named files / finish module.
// (Foundation tables are NOT here — the generated file covers them.)
function alreadyAudited() {
  const set = new Set(namedModuleTables().keys());
  for (const t of tablesFromBatchMigration('20260811050000_tenant_rls_batch_remaining')) set.add(t);
  return set;
}

// ---------------- 3) Emit the consolidated batch audit SQL ----------------
if (doEmitSql) {
  // The generated file covers every RLS table that has NO other audit file:
  // batch migrations (511 after excluding named/finish overlaps) + the 29
  // foundation tables (which never had a backfill audit shipped).
  const excluded = alreadyAudited(); // named-module files + finish module
  const batch = new Map(
    [...batchTables(), ...tablesFromBatchMigration('20260811000000_tenant_rls_foundation').map((t) => [t, '20260811000000_tenant_rls_foundation'])].filter(([t]) => !excluded.has(t)),
  );
  const lines = [];
  lines.push('-- ============================================================');
  lines.push('-- WMPC Operational SQL — Batch Backfill Audit (GENERATED)');
  lines.push('-- Generated 2026-08-12 by scripts/pg-evidence/backfill-classify.mjs --emit-sql');
  lines.push('-- Covers the 29 foundation tables + numbered-batch tables (09–34) +');
  lines.push('-- ab_test + animal + announcement that had NO shipped audit file');
  lines.push('-- (documentation drift found 2026-08-12 — GAP_ANALYSIS claimed');
  lines.push('-- "batches 09–34" audits shipped, but only the 9 named-module files');
  lines.push('-- existed; foundation tables had none either).')
  lines.push('-- SELECT-only. Run on a COPY of production data before any tenant');
  lines.push('-- holds real revenue. Classification decision per bucket:');
  lines.push('--   PLATFORM_GLOBAL  → leave NULL (never backfilled)');
  lines.push('--   INHERITABLE      → follow the FK probe to the parent tenant_id');
  lines.push('--   DEFAULT_TENANT   → assign the product-chosen default tenant');
  lines.push('--   MANUAL_QUEUE     → per-row owner decision required');
  lines.push('-- ============================================================');
  lines.push('');
  lines.push('-- 1) Per-table count of legacy (unattributed) rows vs total.');
  for (const [i, [t, dir]] of [...batch.entries()].sort((a, b) => a[0].localeCompare(b[0])).entries()) {
    lines.push(`SELECT '${t}' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM "${t}"${i < batch.size - 1 ? '\nUNION ALL' : ''}`);
  }
  lines.push('ORDER BY tbl;');
  lines.push('');
  lines.push('-- 2) Suggested backfill probes (read-only). For each table the FK');
  lines.push('--    chain to an attributed parent is derived from the live schema:');
  for (const [t] of [...batch.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const probes = await inheritanceProbes(t);
    if (probes.length) lines.push(`--    ${t} → ${probes.join('; ')}`);
  }
  lines.push('--');
  lines.push('-- 3) Execute per-bucket backfill only after the product owner signs');
  lines.push('--    the classification report (PRODUCTION_READINESS.md §4).');
  fs.writeFileSync(batchAuditPath, lines.join('\n') + '\n');
  console.log(`Generated ${path.relative(backendRoot, batchAuditPath)} (${lines.length} lines, ${batch.size} tables)`);
  await client.end();
  process.exit(0);
}

// ---------------- 2) Classification report ----------------
console.log('=== NULL-tenant row census ===');
if (nullRows.length === 0) {
  console.log('No RLS table has NULL-tenant rows — nothing to classify on this database.');
} else {
  const buckets = {};
  for (const { table, count } of nullRows) {
    // Probe FIRST so the classifier can use the FK evidence instead of
    // defaulting an inheritable table into the owner's manual queue.
    const probes = KNOWN_PLATFORM_SEEDS.has(table) || PLATFORM_GLOBAL_19.has(table)
      ? []
      : await inheritanceProbes(table);
    const bucket = classify(table, probes.length);
    buckets[bucket] = (buckets[bucket] ?? 0) + count;
    const probe = bucket.startsWith('INHERITABLE')
      ? ` probes: ${probes.join('; ') || 'none documented'}`
      : '';
    const seedNote = KNOWN_PLATFORM_SEEDS.get(table) ? ` — ${KNOWN_PLATFORM_SEEDS.get(table)}` : '';
    console.log(`  ${count.toString().padStart(6)}  ${table.padEnd(40)} ${bucket}${seedNote}${probe}`);
  }
  console.log('\n=== Bucket totals ===');
  for (const [b, c] of Object.entries(buckets)) console.log(`  ${b.padEnd(24)} ${c}`);
}

// Named-module coverage note
const named = namedModuleTables();
const batchOnly = new Map([...batchTables(), ...tablesFromBatchMigration('20260811000000_tenant_rls_foundation').map((t) => [t, 'foundation'])].filter(([t]) => !alreadyAudited().has(t)));
console.log(`\nNamed-module audit files cover ${named.size} tables; consolidated audit file covers ${batchOnly.size} tables (batch ∪ foundation minus named/finish overlaps).`);
await client.end();
console.log('\nCLASSIFICATION REPORT COMPLETE (read-only — no rows mutated)');
