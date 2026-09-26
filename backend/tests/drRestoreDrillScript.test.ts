import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards for scripts/pg-evidence/dr-restore-drill.mjs.
 *
 * The script connects to PostgreSQL at module load, so it cannot simply be
 * imported here. These tests pin the properties that would otherwise regress
 * silently and produce a *confidently wrong* DR result — the failure mode that
 * matters most for a recovery drill, because nobody re-checks a green report.
 */
const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(
  path.join(root, 'scripts', 'pg-evidence', 'dr-restore-drill.mjs'),
  'utf8',
);

describe('DR restore drill — script contract', () => {
  it('supports a full-catalog mode', () => {
    expect(src).toContain("--all-tables");
    expect(src).toMatch(/discoverTablesInFkOrder/);
  });

  it('derives the admin database from DATABASE_URL instead of hardcoding one', () => {
    // Regression guard. This previously read `.replace(/\/postgres$/, '/wmpc')`,
    // so any source database not named `wmpc` was backed up from the WRONG
    // database — silently, if that database happened to have a schema.
    expect(src).not.toMatch(/replace\(\/\\\/postgres\$\/,\s*'\/wmpc'\)/);
    expect(src).toContain('const sourceDbName = new URL(sourceUrl)');
  });

  it('takes a transactionally consistent snapshot and verifies content', () => {
    // Independent COPY statements without a shared snapshot can capture a
    // database state that never existed.
    expect(src).toContain('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    expect(src).toContain('sha256File');
    expect(src).toMatch(/checksum match/);
  });

  it('emits measured machine-readable evidence outside the repository in CI', () => {
    expect(src).toContain('DR_EVIDENCE_DIR');
    expect(src).toContain('recoveryDurationMs');
    expect(src).toContain('backupDurationMs');
    expect(src).toContain('JSON.stringify(evidence');
    expect(src).toContain("'none-local-ephemeral'");
    expect(src).toContain('fs.rmSync(path.dirname(backupDir)');
  });

  it('excludes the migration bookkeeping table from the catalog sweep', () => {
    expect(src).toContain("startsWith('_prisma')");
  });

  it('keeps FK-cycle tables instead of dropping them from the drill', () => {
    // Dropping them would shrink coverage while still reporting success.
    expect(src).toMatch(/cyclic/i);
    expect(src).toContain('ordered.push(...cyclic)');
  });

  it('loads with FK triggers deferred and tears down in reverse order', () => {
    expect(src).toContain('session_replication_role');
    expect(src).toMatch(/\[\.\.\.TABLES\]\.reverse\(\)/);
  });
});

describe('DR restore drill — FK topological ordering', () => {
  /**
   * Reimplementation of the script's ordering contract, exercised against a
   * synthetic graph. This asserts the *algorithmic properties* the drill
   * depends on; the real ordering was separately confirmed against the live
   * 667-table catalog (roles/tenants → users → products → digital_products).
   */
  function order(tables: string[], fks: Array<[string, string]>) {
    const present = new Set(tables);
    const parents = new Map(tables.map((t) => [t, new Set<string>()]));
    const children = new Map(tables.map((t) => [t, new Set<string>()]));
    for (const [child, parent] of fks) {
      if (child === parent) continue;
      if (!present.has(child) || !present.has(parent)) continue;
      if (!parents.get(child)!.has(parent)) {
        parents.get(child)!.add(parent);
        children.get(parent)!.add(child);
      }
    }
    const ordered: string[] = [];
    const ready = tables.filter((t) => parents.get(t)!.size === 0).sort();
    while (ready.length) {
      const t = ready.shift()!;
      ordered.push(t);
      for (const c of [...children.get(t)!].sort()) {
        parents.get(c)!.delete(t);
        if (parents.get(c)!.size === 0) ready.push(c);
      }
    }
    const cyclic = tables.filter((t) => !ordered.includes(t));
    ordered.push(...cyclic);
    return ordered;
  }

  it('places parents before children', () => {
    const out = order(
      ['products', 'users', 'roles', 'tenants'],
      [['users', 'roles'], ['users', 'tenants'], ['products', 'users']],
    );
    expect(out.indexOf('roles')).toBeLessThan(out.indexOf('users'));
    expect(out.indexOf('tenants')).toBeLessThan(out.indexOf('users'));
    expect(out.indexOf('users')).toBeLessThan(out.indexOf('products'));
  });

  it('never loses a table', () => {
    const tables = ['a', 'b', 'c', 'd'];
    expect(order(tables, [['b', 'a'], ['c', 'b'], ['d', 'c']]).sort()).toEqual(tables);
  });

  it('does not strand a self-referencing table', () => {
    // categories.parent_id → categories must not look like a cycle.
    const out = order(['categories', 'products'], [['categories', 'categories'], ['products', 'categories']]);
    expect(out).toEqual(['categories', 'products']);
  });

  it('retains tables caught in a genuine cycle', () => {
    const out = order(['x', 'y', 'z'], [['x', 'y'], ['y', 'x'], ['z', 'x']]);
    expect(out).toContain('x');
    expect(out).toContain('y');
    expect(out).toContain('z');
    expect(out).toHaveLength(3);
  });

  it('is deterministic across runs', () => {
    const tables = ['products', 'users', 'roles', 'tenants', 'orders'];
    const fks: Array<[string, string]> = [
      ['users', 'roles'], ['users', 'tenants'], ['products', 'users'], ['orders', 'users'],
    ];
    expect(order(tables, fks)).toEqual(order(tables, fks));
  });
});
