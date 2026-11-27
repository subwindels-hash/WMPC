#!/usr/bin/env node
/**
 * WMPC — verified-inventory gate.
 *
 * `docs/ops/production-status.json` carries a block called
 * `verifiedInventory`: nine numbers describing the size of the system. They
 * are quoted in release conversations and in the readiness docs.
 *
 * They were guarded by a test that asserted the JSON equalled a hardcoded
 * copy of the same nine numbers. That detects an *edit*; it cannot detect a
 * number being *wrong*, because nothing ever compared them to the system
 * they describe. When phase 8 added 30 frontend tests and phase 9 added a
 * docs section, `frontendTestsPassed` (90 -> 120) and `frontendStaticPages`
 * (304 -> 310) silently became false, and both guards stayed green.
 *
 * This script compares each number to its source instead.
 *
 * DERIVED values are computed from committed artifacts and are always
 * checked. MEASURED values only exist after something is executed; they are
 * checked when the corresponding run output is supplied, and in --strict
 * mode their absence is itself a failure. A number nobody measured must not
 * be presented as verified.
 *
 * Usage:
 *   node scripts/verify-inventory.mjs
 *   node scripts/verify-inventory.mjs --backend-tests <log> --frontend-tests <log> --build-log <log>
 *   node scripts/verify-inventory.mjs --strict   # release gate: evidence required
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCombinedPrismaSchema } from './prisma-schema-loader.mjs';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(backendDir, '..');

const args = process.argv.slice(2);
const strict = args.includes('--strict');
function flag(name) {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : null;
}

const read = (relative) => fs.readFileSync(path.join(repoRoot, relative), 'utf8');

/* ---------------------------------------------------------------- *
 * DERIVED — computed from committed artifacts.
 * ---------------------------------------------------------------- */

function graphQlFields(typeName) {
  const source = read('backend/docs/windels-platform.graphql');
  const block = new RegExp(`^type ${typeName} \\{(.*?)^\\}`, 'sm').exec(source);
  if (!block) throw new Error(`GraphQL type ${typeName} not found`);
  return block[1].split('\n').filter((line) => /^ {2}\w+/.test(line)).length;
}

function openApiCounts() {
  // Repository files may use CRLF on Windows checkouts. Normalize the source
  // before applying line-anchored YAML scans so the inventory gate behaves the
  // same on Windows and Unix.
  const source = read('backend/docs/windels-platform.openapi.yaml').replace(/\r\n?/g, '\n');
  const block = /^paths:\n(.*?)(?=^\w)/sm.exec(source);
  if (!block) throw new Error('OpenAPI paths block not found');
  return {
    paths: (block[1].match(/^ {2}\/\S+:/gm) ?? []).length,
    operations: (block[1].match(/^ {4}(get|post|put|patch|delete):/gm) ?? []).length,
  };
}

const schema = readCombinedPrismaSchema(backendDir);
const openApi = openApiCounts();

/**
 * Tenant tables under row-level security.
 *
 * This repeats the census logic from `force-rls-cutover.mjs` rather than
 * importing it: that module writes the cutover SQL as a side effect of being
 * loaded, and a verification gate that rewrites the repository while
 * checking it could quietly "fix" the very drift it is meant to report.
 * The regex is identical and `forceRlsCutoverScript.test.ts` pins the
 * result, so the two cannot disagree for long.
 */
function rlsEnabledTables() {
  const dir = path.join(backendDir, 'prisma', 'migrations');
  const enabled = new Set();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = path.join(dir, entry.name, 'migration.sql');
    if (!fs.existsSync(file)) continue;
    const sql = fs.readFileSync(file, 'utf8');
    for (const match of sql.matchAll(/ALTER TABLE "([a-z0-9_]+)" ENABLE ROW LEVEL SECURITY/g)) {
      enabled.add(match[1]);
    }
    // Additive verticals (vendor payout, pharmacy/healthcare, private security,
    // vendor invoicing) install ENABLE/FORCE + tenant_isolation for a list of
    // tables from a PL/pgSQL FOREACH loop instead of naming each table
    // statically. Counting only the static form understated the isolated table
    // surface by 37 (731 vs the 768 a migrated database reports) — the README
    // sentence this derives was therefore wrong while the guard called it
    // verified. Read both spellings, exactly like
    // tests/tenantRlsMigrationIntegrity.test.ts does.
    if (/ALTER TABLE %I ENABLE ROW LEVEL SECURITY/.test(sql)) {
      for (const block of sql.matchAll(/FOREACH\s+\w+\s+IN\s+ARRAY\s+ARRAY\[([\s\S]*?)\]/g)) {
        for (const name of block[1].matchAll(/'([a-z0-9_]+)'/g)) enabled.add(name[1]);
      }
    }
  }
  return enabled;
}

const DERIVED = {
  prismaModels: (schema.match(/^model /gm) ?? []).length,
  prismaEnums: (schema.match(/^enum /gm) ?? []).length,
  openApiPaths: openApi.paths,
  openApiOperations: openApi.operations,
  graphQlQueries: graphQlFields('Query'),
  graphQlMutations: graphQlFields('Mutation'),
  rlsTenantTables: rlsEnabledTables().size,
};

/* ---------------------------------------------------------------- *
 * MEASURED — only exist once something has actually been run.
 * ---------------------------------------------------------------- */

/**
 * Strip ANSI escapes before parsing.
 *
 * Locally a redirected run is not a TTY, so vitest and Next emit plain text
 * and any regex works. On GitHub Actions `CI=true` makes their colour
 * library emit escapes anyway, so the summary arrives as
 * `Tests  \x1b[1m\x1b[32m2463 passed` — and `/Tests\s+(\d+)/` no longer
 * matches, because an escape sequence is not whitespace. The parser then
 * throws on evidence that is perfectly valid.
 */
function stripAnsi(text) {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\u001B\[[0-9;]*[A-Za-z]/g, '');
}

/** Last "Tests  N passed" line of a vitest run, text or JSON report. */
function vitestPassed(logPath) {
  const raw = stripAnsi(fs.readFileSync(logPath, 'utf8'));
  if (logPath.endsWith('.json')) {
    const report = JSON.parse(raw);
    if (typeof report.numPassedTests === 'number') return report.numPassedTests;
    throw new Error(`${logPath}: JSON report has no numPassedTests`);
  }
  const matches = [...raw.matchAll(/Tests\s+(\d+) passed/g)];
  if (!matches.length) throw new Error(`${logPath}: no vitest summary line found`);
  return Number(matches[matches.length - 1][1]);
}

/** Next.js prints the final page total as "Generating static pages (N/N)". */
function nextStaticPages(logPath) {
  const raw = stripAnsi(fs.readFileSync(logPath, 'utf8'));
  const matches = [...raw.matchAll(/Generating static pages \((\d+)\/(\d+)\)/g)];
  if (!matches.length) throw new Error(`${logPath}: no "Generating static pages" line found`);
  return Number(matches[matches.length - 1][2]);
}

const MEASURED_SOURCES = {
  backendTestsPassed: { flag: '--backend-tests', how: 'backend vitest run', read: vitestPassed },
  frontendTestsPassed: { flag: '--frontend-tests', how: 'frontend vitest run', read: vitestPassed },
  frontendStaticPages: { flag: '--build-log', how: 'next build', read: nextStaticPages },
};

/* ---------------------------------------------------------------- *
 * Compare
 * ---------------------------------------------------------------- */

const status = JSON.parse(read('docs/ops/production-status.json'));
const claimed = status.verifiedInventory ?? {};

const failures = [];
const unverified = [];
const checked = [];

for (const [key, actual] of Object.entries(DERIVED)) {
  if (!(key in claimed)) {
    failures.push(`${key}: missing from verifiedInventory (actual ${actual})`);
    continue;
  }
  if (claimed[key] !== actual) {
    failures.push(`${key}: claims ${claimed[key]}, source says ${actual}`);
  } else {
    checked.push(`${key} = ${actual}`);
  }
}

for (const [key, spec] of Object.entries(MEASURED_SOURCES)) {
  const logPath = flag(spec.flag);
  if (!logPath) {
    unverified.push(`${key} (needs ${spec.flag} <${spec.how} output>)`);
    continue;
  }
  let actual;
  try {
    actual = spec.read(path.resolve(logPath));
  } catch (error) {
    // A stack trace here reads as "the gate is broken" when the real
    // message is "this evidence file is not what I expected".
    failures.push(`${key}: could not read ${spec.how} output from ${logPath} — ${error.message}`);
    continue;
  }
  if (claimed[key] !== actual) {
    failures.push(`${key}: claims ${claimed[key]}, ${spec.how} produced ${actual}`);
  } else {
    checked.push(`${key} = ${actual} (measured)`);
  }
}

const unknownKeys = Object.keys(claimed).filter(
  (key) => !(key in DERIVED) && !(key in MEASURED_SOURCES),
);
for (const key of unknownKeys) {
  failures.push(`${key}: no verification source — either derive it or remove it from verifiedInventory`);
}

/* ---------------------------------------------------------------- *
 * Prose claims
 *
 * production-status.json is machine-readable and therefore easy to guard.
 * The same numbers get restated in prose, where they rot unwatched. These
 * are the live-fact sentences in the living docs -- not the dated session
 * logs, which are history and are correctly frozen.
 * ---------------------------------------------------------------- */

const PROSE_CLAIMS = [
  {
    file: 'README.md',
    pattern: /Tenant context\. (\d+) tables enforce row-level security/,
    expected: () => DERIVED.rlsTenantTables,
    label: 'README tenant-context RLS table count',
  },
];

for (const claim of PROSE_CLAIMS) {
  const source = read(claim.file);
  const found = claim.pattern.exec(source);
  if (!found) {
    failures.push(`${claim.label}: sentence not found in ${claim.file} — the claim moved or was reworded, so it is no longer guarded`);
    continue;
  }
  const expected = claim.expected();
  if (Number(found[1]) !== expected) {
    failures.push(`${claim.label}: ${claim.file} says ${found[1]}, census says ${expected}`);
  } else {
    checked.push(`${claim.label} = ${expected}`);
  }
}

/* ---------------------------------------------------------------- *
 * Report
 * ---------------------------------------------------------------- */

if (failures.length) {
  console.error('\n❌ VERIFIED INVENTORY IS NOT VERIFIED\n');
  for (const failure of failures) console.error(`  • ${failure}`);
  console.error('\n  Fix the number in docs/ops/production-status.json, or fix the system.');
  console.error('  Do not "re-pin" a number without first checking which one is wrong.\n');
  process.exit(1);
}

if (strict && unverified.length) {
  console.error('\n❌ MEASURED VALUES PRESENTED AS VERIFIED WITHOUT A RUN\n');
  for (const item of unverified) console.error(`  • ${item}`);
  console.error('\n  --strict is used by the release gate: every number must come from');
  console.error('  an execution in this pipeline, not from the last person to edit JSON.\n');
  process.exit(1);
}

console.log(`✅ verifiedInventory checked against source — ${checked.length} values confirmed.`);
for (const item of checked) console.log(`   • ${item}`);
if (unverified.length) {
  console.log('\n   Not checked in this run (supply the run output to verify):');
  for (const item of unverified) console.log(`   • ${item}`);
}
