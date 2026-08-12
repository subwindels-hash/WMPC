import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function schemaTables(schema: string): Set<string> {
  const tables = new Set<string>();
  const modelPattern = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  for (const match of schema.matchAll(modelPattern)) {
    const mapped = match[2].match(/@@map\("([^"]+)"\)/);
    tables.add(mapped?.[1] ?? match[1]);
  }
  return tables;
}

function migrationFiles(root: string): string[] {
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(root, entry.name, 'migration.sql'))
    .filter((file) => fs.existsSync(file));
}

describe('tenant RLS migration integrity', () => {
  const prismaRoot = path.resolve('prisma');
  const schema = fs.readFileSync(path.join(prismaRoot, 'schema.prisma'), 'utf8');
  const realTables = schemaTables(schema);
  const batches = migrationFiles(path.join(prismaRoot, 'migrations'))
    .filter((file) => file.includes('_tenant_rls_batch_'));

  it('every generated RLS target is a real Prisma database table', () => {
    const invalid: string[] = [];
    let targetCount = 0;
    for (const file of batches) {
      const sql = fs.readFileSync(file, 'utf8');
      for (const match of sql.matchAll(/ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY/g)) {
        targetCount += 1;
        if (!realTables.has(match[1])) invalid.push(`${path.basename(path.dirname(file))}:${match[1]}`);
      }
    }
    expect(targetCount).toBe(520);
    expect(invalid).toEqual([]);
  });

  it('contains no unresolved generator placeholders', () => {
    for (const file of batches) {
      const sql = fs.readFileSync(file, 'utf8');
      expect(sql, file).not.toMatch(/\{(?:batch_num|count)\}/);
    }
  });

  it('protects every Nigerian Services table by its real @@map name', () => {
    const sql = batches.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
    for (const table of ['nigerian_service_catalog', 'nigerian_service_orders', 'nigerian_service_logs']) {
      expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      expect(sql).toContain(`CREATE POLICY tenant_isolation ON "${table}"`);
    }
  });
});
