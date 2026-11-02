import { readPrismaSchema } from './helpers/prismaSchema.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';

/**
 * Schema-drift guard — `prisma/schema.prisma` vs the real database.
 *
 * Why this exists: a Prisma model that maps a column no migration ever created
 * breaks every INSERT on that table with the opaque error
 * "The column `(not available)` does not exist in the current database."
 * That is exactly what happened to `vendor_profiles.cover_image_url`, which
 * silently broke vendor-profile writes on any database built from migrations
 * (reproduced by tests/windelsPaymentLifecycleAuditRlsDb.test.ts). This test
 * turns that class of failure into a named, actionable assertion.
 *
 * Gated behind WMPC_RUN_DB_TESTS=1 (see tests/dbGate.ts) — it needs a database
 * to compare against, and when there is none it SKIPS instead of pretending.
 */
const db = tenantPrisma();
let client: pg.Client | null = null;
const dbColumns = new Map<string, Set<string>>();
const schemaTables = new Set<string>();
const missingTables: string[] = [];
const missingColumns: string[] = [];

interface MappedColumn { field: string; col: string; type: string }
interface ParsedModel { name: string; table: string; cols: MappedColumn[] }

const SCALAR_TYPES = new Set(['String', 'Int', 'BigInt', 'Boolean', 'DateTime', 'Float', 'Decimal', 'Json', 'Bytes']);

/**
 * Minimal `model` block reader: extracts the target table name (@@map) and the
 * scalar columns (@map-aware). Relation fields (type = another model, or a
 * list) are skipped because they are not columns.
 */
function parseModels(schema: string): ParsedModel[] {
  const models: ParsedModel[] = [];
  const blockRe = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  let block: RegExpExecArray | null;
  while ((block = blockRe.exec(schema))) {
    const name = block[1];
    const body = block[2];
    const table = /@@map\("([^"]+)"\)/.exec(body)?.[1] ?? name;
    const cols: MappedColumn[] = [];
    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('//') || line.startsWith('@@')) continue;
      const field = /^(\w+)\s+([A-Za-z_][\w.]*)\??(\[\])?/.exec(line);
      if (!field) continue;
      const [, fieldName, type, list] = field;
      if (list) continue; // relation list, e.g. `orders Order[]`
      if (!SCALAR_TYPES.has(type)) continue; // relation to another model
      const col = /@map\("([^"]+)"\)/.exec(line)?.[1] ?? fieldName;
      cols.push({ field: fieldName, col, type });
    }
    models.push({ name, table, cols });
  }
  return models;
}

beforeAllDb(async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for the schema-drift guard');
  client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const result = await client.query(
    `SELECT table_name, column_name
       FROM information_schema.columns
      WHERE table_schema = 'public'`,
  );
  for (const row of result.rows as Array<{ table_name: string; column_name: string }>) {
    if (!dbColumns.has(row.table_name)) dbColumns.set(row.table_name, new Set());
    dbColumns.get(row.table_name)!.add(row.column_name);
  }

  const schema = readPrismaSchema();
  for (const model of parseModels(schema)) {
    schemaTables.add(model.table);
    const have = dbColumns.get(model.table);
    if (!have) {
      missingTables.push(`${model.table} (Prisma model ${model.name})`);
      continue;
    }
    for (const col of model.cols) {
      if (!have.has(col.col)) {
        const mapped = col.col === col.field ? col.field : `${col.field} @map("${col.col}")`;
        missingColumns.push(`${model.table}.${col.col} ← ${model.name}.${mapped}: ${col.type}`);
      }
    }
  }
}, 120_000);

afterAllDb(async () => {
  await client?.end();
  client = null;
});

describeDb('prisma schema ↔ database drift', () => {
  itDb('every mapped table exists in the database', () => {
    expect(schemaTables.size).toBeGreaterThan(100);
    expect(missingTables, `tables mapped in schema.prisma but absent from the database:\n${missingTables.join('\n')}`).toEqual([]);
  });

  itDb('every mapped column exists in the database (no "column (not available)" writes)', () => {
    expect(
      missingColumns,
      `columns mapped in schema.prisma but absent from the database — Prisma fails every INSERT/UPDATE on these tables:\n${missingColumns.join('\n')}`,
    ).toEqual([]);
  });

  itDb('writes to the table that previously drifted', async () => {
    // Regression proof for the vendor_profiles.cover_image_url drift: a real
    // INSERT through Prisma must succeed. Cleaned up in the same test.
    const tag = uniq();
    const role = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.role.upsert({ where: { name: 'CUSTOMER' }, update: {}, create: { name: 'CUSTOMER', description: 'Customer' } }));
    const created = await db.user.create({
      data: {
        tenant_id: 1, email: `schema-drift-${tag}@example.test`, password_hash: 'x',
        first_name: 'Drift', last_name: 'Guard', role_id: role.id, account_status: 'ACTIVE',
      },
    });
    try {
      const profile = await db.vendorProfile.create({
        data: {
          tenant_id: 1, user_id: created.id, vendor_type: 'GENERAL', business_name: `Drift Guard Vendor ${tag}`,
          what_are_you_selling: 'Nothing — schema drift regression fixture', cover_image_url: '/uploads/cover.jpg',
        },
      });
      expect(profile.cover_image_url).toBe('/uploads/cover.jpg');
    } finally {
      await db.vendorProfile.deleteMany({ where: { user_id: created.id } });
      await db.user.delete({ where: { id: created.id } }).catch(() => undefined);
    }
  }, 60_000);
});
