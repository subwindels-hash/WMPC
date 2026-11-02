import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Contract guards for migration 20260814000000_spec_gap_tables.
 *
 * These are the six tables named in the Enterprise Specification (Parts XIV &
 * XV) that had no counterpart in the schema. The migration was verified against
 * real PostgreSQL 17.10 (apply -> isolation proof -> rollback -> re-apply);
 * these tests pin the properties that would otherwise regress silently.
 *
 * Source-grep contracts rather than DB calls, so they run offline in the
 * default suite -- the migration itself cannot be imported without a live
 * server, and a DB-gated test would simply be skipped here.
 */
const root = path.resolve(__dirname, '..');
const migration = fs.readFileSync(
  path.join(root, 'prisma', 'migrations', '20260814000000_spec_gap_tables', 'migration.sql'),
  'utf8',
);
const rollback = fs.readFileSync(
  path.join(root, 'scripts', 'spec-gap-tables-rollback.sql'),
  'utf8',
);
const schema = readPrismaSchema();

const TABLES = [
  'search_queries',
  'search_merchandising_rules',
  'workflow_forms',
  'meetings',
  'meeting_recordings',
  'shared_documents',
];

describe('spec-gap tables migration', () => {
  it('creates every table named in the specification gap', () => {
    for (const t of TABLES) {
      expect(migration).toContain(`CREATE TABLE IF NOT EXISTS "${t}"`);
    }
  });

  it('maps each table to a Prisma model', () => {
    for (const t of TABLES) {
      expect(schema).toContain(`@@map("${t}")`);
    }
  });

  it('is additive only — no destructive DDL', () => {
    // The specification mandates backward-compatible, additive-only migrations.
    expect(migration).not.toMatch(/\bDROP\s+TABLE\b/i);
    expect(migration).not.toMatch(/\bDROP\s+COLUMN\b/i);
    expect(migration).not.toMatch(/\bALTER\s+COLUMN\b/i);
    expect(migration).not.toMatch(/\bTRUNCATE\b/i);
  });

  it('is idempotent so re-running is safe', () => {
    const creates = migration.match(/CREATE TABLE/g) ?? [];
    const guarded = migration.match(/CREATE TABLE IF NOT EXISTS/g) ?? [];
    expect(guarded.length).toBe(creates.length);

    const idx = migration.match(/CREATE (UNIQUE )?INDEX/g) ?? [];
    const idxGuarded = migration.match(/CREATE (UNIQUE )?INDEX IF NOT EXISTS/g) ?? [];
    expect(idxGuarded.length).toBe(idx.length);
  });

  it('puts every new table under tenant-isolation RLS', () => {
    // All six are tenant-bound, so each must carry tenant_id, RLS and a policy.
    for (const t of TABLES) {
      expect(migration).toMatch(new RegExp(`"${t}"[\\s\\S]*?"tenant_id" INTEGER`));
    }
    // Policies are written as literal per-table statements rather than a
    // dynamic DO/EXECUTE loop, because tenantRlsMigrationIntegrity.test.ts
    // statically greps migrations to prove 100% RLS coverage and cannot see
    // inside a loop. Assert the literal form so that stays true.
    for (const t of TABLES) {
      expect(migration).toContain(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY`);
      expect(migration).toContain(`CREATE POLICY tenant_isolation ON "${t}"`);
      expect(migration).toContain(`GRANT SELECT, INSERT, UPDATE, DELETE ON "${t}" TO wmpc_runtime`);
    }
  });

  it('never weakens row-level security', () => {
    // Guard against the tempting shortcut of disabling RLS to make writes pass.
    expect(migration).not.toMatch(/DISABLE ROW LEVEL SECURITY/i);
    expect(migration).not.toMatch(/NO FORCE ROW LEVEL SECURITY/i);
    expect(migration).not.toMatch(/ALTER DATABASE[\s\S]*SET app\./i);
  });

  it('uses the standard runtime role and GUC, not a bespoke one', () => {
    expect(migration).toContain('wmpc_runtime');
    expect(migration).toContain("current_setting('app.tenant_id', true)");
    expect(migration).toContain('app_is_super_admin()');
  });

  it('ships a rollback that drops children before parents', () => {
    for (const t of TABLES) {
      expect(rollback).toContain(`DROP TABLE IF EXISTS "${t}"`);
    }
    // meeting_recordings FKs to meetings; workflow_forms FKs to dynamic_forms.
    expect(rollback.indexOf('meeting_recordings')).toBeLessThan(rollback.indexOf('"meetings"'));
  });

  it('declares foreign keys for the relational tables', () => {
    expect(migration).toContain('workflow_forms_form_id_fkey');
    expect(migration).toContain('meeting_recordings_meeting_id_fkey');
    // FK creation must be guarded so re-running does not error.
    expect(migration).toMatch(/information_schema\.table_constraints/);
  });

  it('wires the WorkflowForm back-relation on DynamicForm', () => {
    // Prisma validation fails without it; this pins the fix.
    expect(schema).toMatch(/workflows\s+WorkflowForm\[\]/);
  });
});
