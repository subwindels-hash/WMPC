// The historical baseline is a migration, not a schema snapshot. Never regenerate it.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseRawBlocks, scalarTypeSql, type DmmfModel, type DmmfEnum } from '../src/utils/baselineDdl.js';

export const digest = (content: Buffer | string) => createHash('sha256').update(content).digest('hex');
const baseline = '000000000000_baseline';
// Original bytes at 193464353c5362f001ebcb0af390e35e72b8b5b1.
const baselineHash = 'e63540a478813d42b832e5e4093f7bea53ed33a8828648cc27f578507033d39b';
export type Migration = { name: string; sha256: string };
export type Contract = {
  version: 1;
  migrations: Migration[];
  providerLock: string;
  schema: string;
  projection: string;
};

export function contract(root: string, schema: string, projection: string): Contract {
  const dir = join(root, 'prisma', 'migrations');
  const migrations = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .map((name) => ({ name, sha256: digest(readFileSync(join(dir, name, 'migration.sql'))) }));
  if (migrations[0]?.name !== baseline || migrations[0].sha256 !== baselineHash)
    throw Error('Historical baseline missing or changed');
  return {
    version: 1,
    migrations,
    providerLock: digest(readFileSync(join(dir, 'migration_lock.toml'))),
    schema: digest(schema),
    projection: digest(projection),
  };
}

export function verifyContract(saved: Contract, actual: Contract, append = false) {
  if (saved.version !== 1 || saved.providerLock !== actual.providerLock || !saved.migrations.length)
    throw Error('Invalid history or provider lock');
  for (const [index, previous] of saved.migrations.entries()) {
    const current = actual.migrations[index];
    if (current?.name !== previous.name || current.sha256 !== previous.sha256)
      throw Error(`Historical migration changed, removed or reordered: ${previous.name}`);
  }
  const added = actual.migrations.length - saved.migrations.length;
  if (append) {
    if (!added) throw Error('Cannot update the contract without a new migration');
    return;
  }
  if (added) throw Error(`${added} unrecorded migration(s); verify replay before appending`);
  if (saved.schema !== actual.schema || saved.projection !== actual.projection)
    throw Error('Current schema or generated DDL projection drift');
}

export type Column = { name: string; type: string; required: boolean };
export function expectedColumns(datamodel: { models: DmmfModel[]; enums: DmmfEnum[] }, schema: string): Column[] {
  const blocks = parseRawBlocks(schema);
  const enums = new Map(datamodel.enums.map((e) => [e.name, e.dbName ?? e.name]));
  const columns: Column[] = [];
  for (const model of datamodel.models) {
    for (const f of model.fields) {
      if (f.kind === 'object') continue;
      const name = `${model.dbName ?? model.name}.${f.dbName ?? f.name}`;
      const sql = scalarTypeSql(f, blocks.get(model.name)?.fieldNative[f.name], enums);
      // Match pg_catalog.format_type, preserving the case of quoted enum names.
      const type =
        f.kind === 'enum'
          ? sql
          : sql
              .toLowerCase()
              .replace(/,\s+/g, ',')
              .replace(/^decimal/, 'numeric')
              .replace(/^varchar/, 'character varying')
              .replace(/^char\(/, 'character(')
              .replace(/^timestamp(\(\d+\))/, 'timestamp$1 without time zone')
              .replace(/^timestamptz(\(\d+\))/, 'timestamp$1 with time zone');
      columns.push({ name, type, required: f.isRequired });
    }
  }
  // Physical columns from 20260811015000 and 20260811020500, distinct from order_id.
  for (const name of ['gift_card_redemptions.order', 'promotion_usages.order'])
    columns.push({ name, type: 'integer', required: false });
  return columns;
}

export function compareCatalog(expected: Column[], actual: Column[]) {
  const remaining = new Map(actual.map((c) => [c.name, c]));
  if (remaining.size !== actual.length) throw Error('Duplicate catalog column');
  const drift: string[] = [];
  for (const column of expected) {
    const found = remaining.get(column.name);
    if (!found || found.required !== column.required || found.type !== column.type) drift.push(column.name);
    remaining.delete(column.name);
  }
  if (drift.length || remaining.size)
    throw Error(`Column drift: ${[...drift, ...remaining.keys()].slice(0, 10).join(', ')}`);
}

export function compareHistory(expected: Migration[], actual: Migration[]) {
  const entries = new Map(actual.map((m) => [m.name, m.sha256]));
  if (
    entries.size !== actual.length ||
    entries.size !== expected.length ||
    expected.some((m) => entries.get(m.name) !== m.sha256)
  )
    throw Error('Database migration history mismatch');
}
