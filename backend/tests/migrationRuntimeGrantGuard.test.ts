// ============================================================
// WMPC — migration privilege guard (runtime-role ledger remediation §4).
//
// The RLS migrations grant `wmpc_runtime` DML via
//   GRANT ... ON ALL TABLES IN SCHEMA public TO wmpc_runtime
// which — running after Prisma has created `_prisma_migrations` — also
// grants the runtime role access to the migration ledger. The remediation
// migration `20261220130000_runtime_role_ledger_revoke` (Option A,
// owner-approved 2026-12-20; docs/ops/runtime-role-ledger-remediation-2026-11-05.md)
// revokes that access and must remain the LAST migration that touches
// runtime grants on the ledger.
//
// This guard enforces the §4 rule statically, without a database:
//   1. the revoke migration exists and contains the ledger REVOKE;
//   2. no migration sorted after it re-grants blanket table/sequence
//      access to wmpc_runtime (which would silently re-open the ledger);
//   3. the revoke migration itself never re-grants.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migrationsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../prisma/migrations',
);

const REVOKE_MIGRATION = '20261220130000_runtime_role_ledger_revoke';

/** Blanket grants that would re-open the ledger to the runtime role. */
const BLANKET_GRANT = /GRANT[^;]*ON ALL (TABLES|SEQUENCES)[^;]*TO[^;]*"?wmpc_runtime"?/i;

/** Remove -- comment lines so documentation quoting a pattern never trips a scan. */
function stripSqlComments(sql: string): string {
  return sql.replace(/--.*$/gm, '');
}

function migrationFiles(): Array<{ name: string; sql: string }> {
  return fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()
    .map((name) => ({
      name,
      sql: fs.readFileSync(path.join(migrationsDir, name, 'migration.sql'), 'utf8'),
    }));
}

describe('runtime-role ledger remediation — no-re-grant guard (§4)', () => {
  const migrations = migrationFiles();

  it('ships the ledger REVOKE migration exactly once, with the approved statement', () => {
    const matches = migrations.filter((m) => m.name === REVOKE_MIGRATION);
    expect(matches).toHaveLength(1);
    expect(stripSqlComments(matches[0].sql)).toMatch(
      /REVOKE ALL ON TABLE "_prisma_migrations" FROM "wmpc_runtime";/,
    );
    expect(stripSqlComments(matches[0].sql)).not.toMatch(BLANKET_GRANT);
  });

  it('has no migration after the revoke that re-grants blanket access to wmpc_runtime', () => {
    const idx = migrations.findIndex((m) => m.name === REVOKE_MIGRATION);
    expect(idx).toBeGreaterThanOrEqual(0);
    const offenders = migrations
      .slice(idx + 1)
      .filter((m) => BLANKET_GRANT.test(stripSqlComments(m.sql)))
      .map((m) => m.name);
    expect(
      offenders,
      `These migrations re-grant _prisma_migrations access to wmpc_runtime. ` +
        `Extend them with a re-revoke (or drop the blanket grant): ${offenders.join(', ')}`,
    ).toEqual([]);
  });

  it('keeps the revoke statement idempotent and single-purpose', () => {
    const revoke = migrations.find((m) => m.name === REVOKE_MIGRATION)!;
    const statements = revoke.sql
      .split(';')
      .map((s) => s.replace(/--.*$/gm, '').trim())
      .filter(Boolean);
    // Exactly one executable statement: the REVOKE.
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(/^REVOKE ALL ON TABLE "_prisma_migrations" FROM "wmpc_runtime"$/);
  });
});
