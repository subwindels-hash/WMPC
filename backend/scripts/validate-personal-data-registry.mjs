#!/usr/bin/env node
/**
 * WMPC — personal-data registry drift gate.
 *
 * A subject access response is only complete if the platform knows where
 * personal data lives. Before this gate existed, that knowledge was a
 * seven-entry list inside one function, and the schema had grown to 120
 * tables holding personal data. Nothing noticed, because nothing could.
 *
 * This reads prisma/schema.prisma, finds every model carrying a direct
 * personal-data field, and fails if any of them is missing from
 * PERSONAL_DATA_REGISTRY. Adding a table that stores personal data now
 * breaks the build until someone states what happens to it when a person
 * asks to be forgotten — which is the moment to make that decision, rather
 * than during a regulator's deadline.
 *
 * It also fails on registry entries that no longer exist in the schema, so
 * the registry cannot rot in the other direction.
 *
 * Usage: node scripts/validate-personal-data-registry.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCombinedPrismaSchema } from './prisma-schema-loader.mjs';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Fields that make a row personal data on their own. Indirect links (a row
 * that references an order that references a user) are out of scope here:
 * they are reached through their parent, and treating every FK as personal
 * data would classify the entire schema and make the gate meaningless.
 */
const PERSONAL_FIELDS = new Set([
  'user_id',
  'email',
  'phone',
  'first_name',
  'last_name',
  'address',
  'ip_address',
  'full_name',
]);

const schema = readCombinedPrismaSchema(backendDir);

const schemaTables = new Set();
/** table -> every column the table actually has (Prisma field name + @map name). */
const tableColumns = new Map();

for (const match of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
  const [, modelName, body] = match;
  const fieldLines = body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('//') && !line.startsWith('@@'));
  const fields = fieldLines.map((line) => line.split(/\s+/)[0]);
  const columns = new Set();
  for (const line of fieldLines) {
    columns.add(line.split(/\s+/)[0]);
    const mappedColumn = line.match(/@map\("([^"]+)"\)/);
    if (mappedColumn) columns.add(mappedColumn[1]);
  }
  const mapped = body.match(/@@map\("([^"]+)"\)/);
  const table = mapped ? mapped[1] : modelName;
  tableColumns.set(table, columns);
  if (fields.some((field) => PERSONAL_FIELDS.has(field))) schemaTables.add(table);
}

// The registry is TypeScript; the table lists are read as source rather than
// imported so this gate needs no build step and can run before compilation.
const serviceSource = fs.readFileSync(
  path.join(backendDir, 'src', 'services', 'dataSubjectRights.service.ts'),
  'utf8',
);
const registered = new Set();
for (const match of serviceSource.matchAll(/tables:\s*\[([\s\S]*?)\]/g)) {
  for (const entry of match[1].matchAll(/'([a-z0-9_]+)'/g)) registered.add(entry[1]);
}

const missing = [...schemaTables].filter((table) => !registered.has(table)).sort();
const stale = [...registered].filter((table) => !schemaTables.has(table)).sort();

// Every registry table is reached from a user id through one column. That
// column is assumed to be `user_id` unless TABLE_LINKS says otherwise — and an
// assumption nobody checks is how `auction_bids` shipped with a link column the
// table does not have, turning every subject-access export into a 42703 error.
// Here the links are checked against the schema, so a rename or a new table
// fails the gate instead of the export.
const tableLinksSource = serviceSource.slice(
  serviceSource.indexOf('export const TABLE_LINKS'),
  serviceSource.indexOf('export const SENSITIVE_EXPORT_COLUMNS'),
);
const tableLinks = new Map();
for (const entry of tableLinksSource.matchAll(/^\s*([a-z0-9_]+):\s*(null|'([a-z0-9_]+)'),/gm)) {
  tableLinks.set(entry[1], entry[2] === 'null' ? null : entry[3]);
}
const invalidLinks = [];
for (const table of registered) {
  const link = tableLinks.has(table) ? tableLinks.get(table) : 'user_id';
  if (link === null) continue;
  const columns = tableColumns.get(table);
  if (!columns) continue; // reported as stale above
  if (!columns.has(link)) {
    invalidLinks.push(`    • ${table} → ${link} (no such column)`);
  }
}

// Every group must state a legal basis; a disposition without a reason is an
// assertion, not a decision.
const groupsWithoutBasis = (serviceSource.match(/disposition:\s*'(ERASE|ANONYMISE|RETAIN)'/g) ?? []).length -
  (serviceSource.match(/\n\s*basis:/g) ?? []).length;

if (invalidLinks.length) {
  console.error('\n❌ PERSONAL DATA LINK COLUMNS INVALID\n');
  console.error('  A rights request is reached through these columns; a wrong one');
  console.error('  fails the export with a database error. Fix TABLE_LINKS in');
  console.error('  backend/src/services/dataSubjectRights.service.ts:\n');
  for (const line of invalidLinks) console.error(line);
  console.error('');
  process.exitCode = 1;
}

if (missing.length || stale.length || groupsWithoutBasis > 0) {
  console.error('\n❌ PERSONAL DATA REGISTRY OUT OF DATE\n');
  if (missing.length) {
    console.error(`  ${missing.length} table(s) hold personal data but are not classified.`);
    console.error('  Decide what happens to each when a person asks to be forgotten,');
    console.error('  then add it to PERSONAL_DATA_REGISTRY in');
    console.error('  backend/src/services/dataSubjectRights.service.ts:\n');
    for (const table of missing) console.error(`    • ${table}`);
    console.error('');
  }
  if (stale.length) {
    console.error(`  ${stale.length} registry entr(ies) no longer exist in the schema:\n`);
    for (const table of stale) console.error(`    • ${table}`);
    console.error('');
  }
  if (groupsWithoutBasis > 0) {
    console.error(`  ${groupsWithoutBasis} disposition group(s) state no legal basis.\n`);
  }
  process.exit(1);
}

if (!process.exitCode) {
  console.log(
    `✅ Personal data registry current — ${schemaTables.size} tables holding personal data, ` +
      'all classified with a stated legal basis.',
  );
}
