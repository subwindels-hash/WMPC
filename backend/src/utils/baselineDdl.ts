// ============================================================
// Session 32 — Baseline migration DDL builder (build tooling)
// Deterministic DMMF + raw-schema hybrid → PostgreSQL DDL for the
// full WMPC schema (additive-only project policy; the baseline is
// the `000000000000_baseline` migration consumed by
// `prisma migrate deploy` in CI/staging/prod).
//
// Why a hybrid: getDMMF exposes types/defaults/relations/PK/
// uniques and dbName mappings, but NOT non-unique @@index blocks
// or @db.* native type attributes — those are recovered from the
// raw datamodel text (the schema has no custom constraint names,
// no (sort:) indexes, no composite @@id — verified Session 32).
// ============================================================

export interface DmmfField {
  name: string;
  dbName?: string | null;
  kind: string;
  isList: boolean;
  isRequired: boolean;
  isUnique: boolean;
  isId: boolean;
  hasDefaultValue: boolean;
  default?: unknown;
  type: string;
  isUpdatedAt: boolean;
  relationName?: string;
  relationFromFields?: string[];
  relationToFields?: string[];
  relationOnDelete?: string;
  relationOnUpdate?: string;
}

export interface DmmfModel {
  name: string;
  dbName?: string | null;
  fields: DmmfField[];
  primaryKey: { name?: string | null; fields: string[] } | null;
  uniqueFields: string[][];
  uniqueIndexes: { name?: string | null; fields: string[] }[];
}

export interface DmmfEnum {
  name: string;
  dbName?: string | null;
  values: { name: string; dbName?: string | null }[];
}

export interface RawModelBlock {
  name: string;
  /** field name → native type e.g. 'Decimal(12,2)' */
  fieldNative: Record<string, string>;
  /** @@index entries (model-field names) */
  indexes: string[][];
}

export interface BaselineResult {
  sql: string;
  stats: { enums: number; tables: number; columns: number; plainIndexes: number; uniqueIndexes: number; foreignKeys: number; partialIndexes: number };
}

/**
 * Database objects that Prisma's schema DSL cannot express, and which are
 * therefore not derivable from `schema.prisma`.
 *
 * Today that is exactly one class: PARTIAL unique indexes (an index with a
 * `WHERE` predicate). The "one live winner per auction" invariant needs one —
 * `auction_winners` deliberately keeps a row per winner *attempt*, so the
 * uniqueness has to apply only while the attempt is live.
 *
 * Keeping the list here (rather than only in the hand-written migration) is
 * what makes a database bootstrapped from the baseline alone equally safe.
 * Every entry is emitted with IF NOT EXISTS, so applying the module migration
 * on top of the baseline remains a no-op.
 *
 * Tests assert that each entry appears verbatim in the generated baseline.
 */
export interface ExtraDdl {
  /** Schema model the object belongs to; skipped if the model is absent. */
  model: string;
  /** SQL object name (index/constraint). */
  name: string;
  sql: string;
}

export const BASELINE_EXTRA_DDL: ExtraDdl[] = [
  {
    model: 'AuctionWinner',
    name: 'auction_winners_one_live',
    sql: [
      'CREATE UNIQUE INDEX IF NOT EXISTS "auction_winners_one_live"',
      '  ON "auction_winners"("auction_id")',
      "  WHERE \"status\" IN ('PENDING_PAYMENT', 'PAID');",
    ].join('\n'),
  },
];

/** Prisma native (@db.*) attribute → PostgreSQL type name (args passthrough). */
export const NATIVE_TYPE_SQL: Record<string, string> = {
  VarChar: 'VARCHAR', Char: 'CHAR', Text: 'TEXT', Decimal: 'DECIMAL', Numeric: 'NUMERIC',
  Integer: 'INTEGER', SmallInt: 'SMALLINT', BigInt: 'BIGINT', Real: 'REAL', DoublePrecision: 'DOUBLE PRECISION',
  Date: 'DATE', Time: 'TIME', Timestamp: 'TIMESTAMP', Timestamptz: 'TIMESTAMPTZ',
  Uuid: 'UUID', JsonB: 'JSONB', Json: 'JSON', ByteA: 'BYTEA', Xml: 'XML', Money: 'MONEY', Inet: 'INET', Citext: 'CITEXT',
};

/** Prisma scalar → PostgreSQL base type (SingleStore/etc irrelevant — provider is postgresql). */
export const SCALAR_TYPE_SQL: Record<string, string> = {
  Int: 'INTEGER',
  BigInt: 'BIGINT',
  String: 'TEXT',
  Boolean: 'BOOLEAN',
  Float: 'DOUBLE PRECISION',
  Decimal: 'DECIMAL(65,30)',
  DateTime: 'TIMESTAMP(3)',
  Json: 'JSONB',
  Bytes: 'BYTEA',
};

/** Parse the raw datamodel for what DMMF does not expose: @@index blocks + @db native types. */
export function parseRawBlocks(datamodel: string): Map<string, RawModelBlock> {
  const blocks = new Map<string, RawModelBlock>();
  let current: RawModelBlock | null = null;
  for (const rawLine of datamodel.split('\n')) {
    const line = rawLine.replace(/\/\/.*$/, '').trimEnd();
    const open = line.match(/^\s*model\s+(\w+)\s*\{/);
    if (open) { current = { name: open[1], fieldNative: {}, indexes: [] }; blocks.set(open[1], current); continue; }
    if (current && /^\s*\}/.test(line)) { current = null; continue; }
    if (!current) continue;
    const idx = line.match(/^\s*@@index\s*\(\s*\[([^\]]+)\]/);
    if (idx) { current.indexes.push(idx[1].split(',').map((f) => f.trim().replace(/\(.+\)/, '')).filter(Boolean)); continue; }
    const field = line.match(/^\s*(\w+)\s+\w+[?]?(?:\[\])?\s+(.*)$/);
    if (field && !line.trimStart().startsWith('@@')) {
      const nat = field[2].match(/@db\.(\w+)(?:\(([^)]*)\))?/);
      if (nat) current.fieldNative[field[1]] = nat[2] ? `${nat[1]}(${nat[2]})` : nat[1];
    }
  }
  return blocks;
}

/** Render the SQL type for one scalar/enum column. */
export function scalarTypeSql(field: Pick<DmmfField, 'type' | 'kind' | 'isList'>, nativeType: string | undefined, enumDbNames: Map<string, string>): string {
  let base: string;
  if (nativeType) {
    const m = nativeType.match(/^(\w+)(?:\((.*)\))?$/);
    const sqlName = NATIVE_TYPE_SQL[m?.[1] ?? ''] ?? (m?.[1] ?? '').toUpperCase();
    base = m?.[2] !== undefined ? `${sqlName}(${m[2]})` : sqlName;
  } else if (field.kind === 'enum') {
    base = `"${enumDbNames.get(field.type) ?? field.type}"`;
  } else {
    base = SCALAR_TYPE_SQL[field.type] ?? 'TEXT';
  }
  return field.isList ? `${base}[]` : base;
}

function escapeSqlLiteral(v: string): string {
  return v.replace(/'/g, "''");
}

/** Render a column DEFAULT clause from a DMMF default value (null → no default). */
export function defaultSql(field: Pick<DmmfField, 'type' | 'kind' | 'isList' | 'default' | 'isUpdatedAt'>, sqlType: string, enumDbValues: Map<string, Map<string, string>>): string | null {
  const d = field.default;
  if (d === undefined || d === null) {
    if (field.isList) return `DEFAULT ARRAY[]::${sqlType}`;
    // Prisma supplies @updatedAt application-side, but the checked-in baseline
    // must also bootstrap databases that later replay idempotent module
    // migrations whose seeds omit updated_at. A DB default keeps those seeds
    // valid without changing the Prisma write contract.
    if (field.isUpdatedAt && field.type === 'DateTime') return 'DEFAULT CURRENT_TIMESTAMP';
    return null;
  }
  if (typeof d === 'object' && !Array.isArray(d)) {
    const def = d as { name?: string; args?: unknown[] };
    switch (def.name) {
      case 'now': return 'DEFAULT CURRENT_TIMESTAMP';
      case 'autoincrement': return null; // handled by SERIAL column type
      case 'dbgenerated': return `DEFAULT ${def.args?.[0]}`;
      case 'uuid': case 'cuid': case 'ulid': case 'nanoid':
        return null; // Prisma generates these application-side — no DB default
      default: return null;
    }
  }
  if (Array.isArray(d)) {
    if (d.length === 0) return `DEFAULT ARRAY[]::${sqlType}`;
    const cast = sqlType;
    const vals = d.map((v) => `'${escapeSqlLiteral(String(v))}'`).join(', ');
    return `DEFAULT ARRAY[${vals}]::${cast}`;
  }
  if (field.kind === 'enum') {
    const mapped = enumDbValues.get(field.type)?.get(String(d)) ?? String(d);
    return `DEFAULT '${escapeSqlLiteral(mapped)}'`;
  }
  switch (field.type) {
    case 'Boolean': return `DEFAULT ${d ? 'true' : 'false'}`;
    case 'Int': case 'BigInt': case 'Float': case 'Decimal': return `DEFAULT ${d}`;
    case 'Json': return `DEFAULT '${escapeSqlLiteral(String(d))}'`;
    case 'Bytes': return null;
    default: return `DEFAULT '${escapeSqlLiteral(String(d))}'`;
  }
}

/** Prisma referential action name → SQL action. */
export function referentialActionSql(action: string | undefined, kind: 'delete' | 'update', required: boolean): string {
  if (action) {
    const map: Record<string, string> = { Cascade: 'CASCADE', Restrict: 'RESTRICT', NoAction: 'NO ACTION', SetNull: 'SET NULL', SetDefault: 'SET DEFAULT' };
    return map[action] ?? action.toUpperCase();
  }
  // Prisma migration defaults (postgres): required relations RESTRICT, optional SET NULL; updates CASCADE.
  return kind === 'update' ? 'CASCADE' : required ? 'RESTRICT' : 'SET NULL';
}

interface Ctx {
  enumDbNames: Map<string, string>;
  enumDbValues: Map<string, Map<string, string>>;
  modelByName: Map<string, DmmfModel>;
  raw: Map<string, RawModelBlock>;
}

function colName(model: DmmfModel, fieldName: string): string {
  const f = model.fields.find((x) => x.name === fieldName);
  return (f?.dbName ?? null) || fieldName;
}

function columnSql(field: DmmfField, nativeType: string | undefined, ctx: Ctx): string | null {
  if (field.kind === 'object' || field.kind === 'unsupported') return null;
  const isAuto = field.hasDefaultValue && typeof field.default === 'object' && field.default !== null && (field.default as { name?: string }).name === 'autoincrement';
  let type = scalarTypeSql(field, nativeType, ctx.enumDbNames);
  if (isAuto) type = field.type === 'BigInt' ? 'BIGSERIAL' : 'SERIAL';
  const parts = [`  "${(field.dbName ?? null) || field.name}" ${type}`];
  const listNotNull = field.isList; // Prisma list columns are always NOT NULL
  if (field.isRequired || listNotNull || field.isId) parts.push('NOT NULL');
  if (!isAuto) {
    const def = defaultSql(field, type, ctx.enumDbValues);
    if (def) parts.push(def);
  }
  return parts.join(' ');
}

/** Full baseline SQL: enums → tables → indexes/uniques → foreign keys. */
export function buildBaselineSql(input: { datamodel: string; dmmf: { datamodel: { models: DmmfModel[]; enums: DmmfEnum[] } } }): BaselineResult {
  const { datamodel, dmmf } = input;
  const raw = parseRawBlocks(datamodel);
  const ctx: Ctx = {
    enumDbNames: new Map(dmmf.datamodel.enums.map((e) => [e.name, (e.dbName ?? null) || e.name])),
    enumDbValues: new Map(dmmf.datamodel.enums.map((e) => [e.name, new Map(e.values.map((v) => [v.name, (v.dbName ?? null) || v.name]))])),
    modelByName: new Map(dmmf.datamodel.models.map((m) => [m.name, m])),
    raw,
  };

  const out: string[] = [];
  const stats: BaselineResult['stats'] = { enums: 0, tables: 0, columns: 0, plainIndexes: 0, uniqueIndexes: 0, foreignKeys: 0, partialIndexes: 0 };

  // ---- 1. CREATE TYPE (enums) ----
  for (const e of dmmf.datamodel.enums) {
    const name = ctx.enumDbNames.get(e.name) ?? e.name;
    const vals = e.values.map((v) => `'${escapeSqlLiteral((v.dbName ?? null) || v.name)}'`).join(', ');
    out.push(`-- Enum: ${e.name}\nCREATE TYPE "${name}" AS ENUM (${vals});`);
    stats.enums++;
  }

  // ---- 2. CREATE TABLE ----
  for (const m of dmmf.datamodel.models) {
    const table = (m.dbName ?? null) || m.name;
    const block = raw.get(m.name);
    const cols: string[] = [];
    for (const f of m.fields) {
      const col = columnSql(f, block?.fieldNative[f.name], ctx);
      if (col) { cols.push(col); stats.columns++; }
    }
    const pkFields = m.primaryKey?.fields ?? m.fields.filter((f) => f.isId).map((f) => f.name);
    if (pkFields.length) {
      cols.push(`  CONSTRAINT "${table}_pkey" PRIMARY KEY (${pkFields.map((f) => `"${colName(m, f)}"`).join(', ')})`);
    }
    out.push(`-- Table: ${m.name}\nCREATE TABLE "${table}" (\n${cols.join(',\n')}\n);`);
    stats.tables++;
  }

  // ---- 3. Indexes + uniques ----
  for (const m of dmmf.datamodel.models) {
    const table = (m.dbName ?? null) || m.name;
    const block = raw.get(m.name);
    const seen = new Set<string>();
    // field-level @unique
    for (const f of m.fields) {
      if (!f.isUnique || f.kind === 'object') continue;
      const c = colName(m, f.name);
      if (seen.has(c)) continue;
      seen.add(c);
      out.push(`CREATE UNIQUE INDEX "${table}_${c}_key" ON "${table}" ("${c}");`);
      stats.uniqueIndexes++;
    }
    // compound uniques
    const compounds = [...m.uniqueFields, ...m.uniqueIndexes.map((u) => u.fields)];
    for (const fields of compounds) {
      const cols = fields.map((f) => colName(m, f));
      const key = cols.join('|');
      if (cols.length === 0 || seen.has(key) || (cols.length === 1 && seen.has(cols[0]))) continue;
      seen.add(key);
      out.push(`CREATE UNIQUE INDEX "${table}_${cols.join('_')}_key" ON "${table}" (${cols.map((c) => `"${c}"`).join(', ')});`);
      stats.uniqueIndexes++;
    }
    // plain @@index (from raw parse — DMMF omits non-unique indexes)
    for (const fields of block?.indexes ?? []) {
      const cols = fields.map((f) => colName(m, f));
      const key = cols.join('|');
      if (cols.length === 0 || seen.has(key)) continue;
      seen.add(key);
      out.push(`CREATE INDEX "${table}_${cols.join('_')}_idx" ON "${table}" (${cols.map((c) => `"${c}"`).join(', ')});`);
      stats.plainIndexes++;
    }
  }

  // ---- 4. Foreign keys ----
  for (const m of dmmf.datamodel.models) {
    const table = (m.dbName ?? null) || m.name;
    const emitted = new Set<string>();
    for (const f of m.fields) {
      if (f.kind !== 'object' || !f.relationFromFields?.length || !f.relationToFields?.length) continue;
      const target = ctx.modelByName.get(f.type);
      if (!target) continue;
      const targetTable = (target.dbName ?? null) || target.name;
      const cols = f.relationFromFields.map((x) => colName(m, x));
      const refCols = f.relationToFields.map((x) => colName(target, x));
      const cName = `${table}_${cols.join('_')}_fkey`;
      if (emitted.has(cName)) continue;
      emitted.add(cName);
      const onDelete = referentialActionSql(f.relationOnDelete, 'delete', f.isRequired);
      const onUpdate = referentialActionSql(f.relationOnUpdate, 'update', f.isRequired);
      out.push(`ALTER TABLE "${table}" ADD CONSTRAINT "${cName}" FOREIGN KEY (${cols.map((c) => `"${c}"`).join(', ')}) REFERENCES "${targetTable}" (${refCols.map((c) => `"${c}"`).join(', ')}) ON DELETE ${onDelete} ON UPDATE ${onUpdate};`);
      stats.foreignKeys++;
    }
  }

  // ---- 5. Objects Prisma cannot express (partial indexes) ----
  const extras = BASELINE_EXTRA_DDL.filter((e) => ctx.modelByName.has(e.model));
  if (extras.length) {
    out.push(
      [
        '-- ------------------------------------------------------------',
        '-- Objects the Prisma DSL cannot express (declared in',
        '-- src/utils/baselineDdl.ts BASELINE_EXTRA_DDL). Without these the',
        '-- baseline alone would be missing real database invariants.',
        '-- ------------------------------------------------------------',
      ].join('\n')
    );
    for (const e of extras) {
      out.push(`-- ${e.model}: ${e.name}\n${e.sql}`);
      stats.partialIndexes++;
    }
  }

  const header = [
    '-- ============================================================',
    '-- WMPC baseline migration — generated by scripts/generate-baseline-migration.ts',
    '-- Session 32 (Production Hardening Pack). Deterministic output;',
    '-- regenerate with: npm --prefix backend run db:migrate:baseline',
    '-- Policy: additive-only migrations from this baseline forward.',
    '-- ============================================================',
    '',
  ].join('\n');

  return { sql: `${header}${out.join('\n\n')}\n`, stats };
}

/** Convenience: statement counts for the release gate + docs. */
export function baselineStatsLabel(stats: BaselineResult['stats']): string {
  const partial = stats.partialIndexes ? ` · ${stats.partialIndexes} partial unique indexes` : '';
  return `${stats.enums} enums · ${stats.tables} tables · ${stats.columns} columns · ${stats.uniqueIndexes} unique indexes · ${stats.plainIndexes} indexes · ${stats.foreignKeys} foreign keys${partial}`;
}
