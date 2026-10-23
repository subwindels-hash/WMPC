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

function schemaTenantBoundTables(schema: string): Set<string> {
  const tables = new Set<string>();
  const modelPattern = /^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm;
  for (const match of schema.matchAll(modelPattern)) {
    if (!/\btenant_id\b/.test(match[2])) continue;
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
  const prismaRoot = path.resolve(__dirname, '../prisma');
  const schema = fs.readFileSync(path.join(prismaRoot, 'schema.prisma'), 'utf8');
  const realTables = schemaTables(schema);
  const tenantBoundTables = schemaTenantBoundTables(schema);
  const allMigrations = migrationFiles(path.join(prismaRoot, 'migrations'));
  // numbered batches only — batch_remaining (final unbound sweep) and the
  // named module migrations are asserted separately below
  const numberedBatches = allMigrations
    .filter((file) => /_tenant_rls_batch_\d+[\\/]migration\.sql$/.test(file));

  it('every generated numbered-batch RLS target is a real Prisma database table', () => {
    const invalid: string[] = [];
    let targetCount = 0;
    for (const file of numberedBatches) {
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
    for (const file of allMigrations) {
      const sql = fs.readFileSync(file, 'utf8');
      expect(sql, file).not.toMatch(/\{(?:batch_num|count)\}/);
    }
  });

  it('protects every Nigerian Services table by its real @@map name', () => {
    const sql = numberedBatches.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
    for (const table of ['nigerian_service_catalog', 'nigerian_service_orders', 'nigerian_service_logs']) {
      expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      expect(sql).toContain(`CREATE POLICY tenant_isolation ON "${table}"`);
    }
  });

  it('every tenant_isolation policy across ALL migrations targets a real @@map table (no phantoms)', () => {
    // Regression lock for the 2026-08-12 batch_remaining repair, where 624
    // policies were generated against lowercased Prisma model names that do
    // not exist as database tables.
    const phantom: string[] = [];
    for (const file of allMigrations) {
      const sql = fs.readFileSync(file, 'utf8');
      for (const match of sql.matchAll(/CREATE POLICY\s+tenant_isolation\s+ON\s+"([^"]+)"/g)) {
        if (!realTables.has(match[1])) phantom.push(`${path.basename(path.dirname(file))}:${match[1]}`);
      }
      for (const match of sql.matchAll(/ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY/g)) {
        if (!realTables.has(match[1])) phantom.push(`${path.basename(path.dirname(file))}:${match[1]} (ENABLE)`);
      }
    }
    expect(phantom).toEqual([]);
  });

  it('forces tenant RLS on the gift-card API idempotency and webhook delivery tables', () => {
    const sql = fs.readFileSync(path.join(prismaRoot, 'migrations/20261023190000_gift_card_public_api_tenant_rls/migration.sql'), 'utf8');
    for (const table of ['api_idempotency_keys', 'webhook_deliveries']) {
      expect(sql).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      expect(sql).toContain(`ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY`);
      expect(sql).toContain(`CREATE POLICY tenant_isolation ON "${table}"`);
      expect(sql).toContain(`"tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')`);
    }
  });

  it('every tenant-bound table is covered by a tenant_isolation policy (100% RLS completeness)', () => {
    const covered = new Set<string>();
    for (const file of allMigrations) {
      const sql = fs.readFileSync(file, 'utf8');
      for (const match of sql.matchAll(/CREATE POLICY\s+tenant_isolation\s+ON\s+"([^"]+)"/g)) {
        covered.add(match[1]);
      }
    }
    const uncovered = [...tenantBoundTables].filter((t) => !covered.has(t)).sort();
    expect(uncovered).toEqual([]);
    // 724 tenant-bound Prisma models currently exist. The last additions are
    // listing_prices, oauth_identities, api_idempotency_keys and
    // webhook_deliveries; tenant-bound policy coverage is asserted above.
    expect(tenantBoundTables.size).toBe(724);
  });
});
