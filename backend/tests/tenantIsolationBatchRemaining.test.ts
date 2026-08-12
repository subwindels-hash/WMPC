import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const backendRoot = path.resolve(__dirname, '..');
const migrationPath = path.join(backendRoot, 'prisma/migrations/20260811050000_tenant_rls_batch_remaining/migration.sql');
const rollbackPath = path.join(backendRoot, 'scripts/rollback-batch-remaining-rls.sql');

const FINAL_TABLES = [
  'bank_transfer_instructions',
  'external_chargebacks',
  'kill_switches',
  'merchant_settlements',
  'reconciliation_records',
  'routing_decisions',
  'settlement_holds',
  'settlement_schedule_configs',
  'webhook_inbound_events',
];

describe('batch remaining module (repaired 2026-08-12)', () => {
  it('migration covers exactly the 9 final tenant-bound tables once each', () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    const targets = [...sql.matchAll(/ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY/g)].map(m => m[1]);
    expect(targets.sort()).toEqual([...FINAL_TABLES].sort());
    for (const t of FINAL_TABLES) {
      expect(sql).toContain(`CREATE POLICY tenant_isolation ON "${t}"`);
      expect(sql).toContain(`DROP POLICY IF EXISTS tenant_isolation ON "${t}"`);
    }
  });

  it('migration targets real @@map table names only (no phantom model-name targets)', () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    // the pre-repair generator bug: lowercased Prisma model names such as
    // "affiliatelink" instead of "affiliate_links" — match STATEMENT targets
    // only, since the repair-note comment mentions the phantom names in prose
    const statementTargets = [
      ...sql.matchAll(/ALTER TABLE "([^"]+)" ENABLE ROW LEVEL SECURITY/g),
      ...sql.matchAll(/CREATE POLICY tenant_isolation ON "([^"]+)"/g),
    ].map(m => m[1]);
    for (const phantom of ['affiliatelink', 'abacpolicy', 'webhookinboundevent']) {
      expect(statementTargets).not.toContain(phantom);
    }
  });

  it('rollback script matches the migration table-for-table', () => {
    const rollback = fs.readFileSync(rollbackPath, 'utf8');
    const disabled = [...rollback.matchAll(/ALTER TABLE "([^"]+)" DISABLE ROW LEVEL SECURITY/g)].map(m => m[1]);
    expect(disabled.sort()).toEqual([...FINAL_TABLES].sort());
    for (const t of FINAL_TABLES) {
      expect(rollback).toContain(`DROP POLICY IF EXISTS tenant_isolation ON "${t}"`);
    }
  });

  it('backfill audit script exists and is read-only', () => {
    const audit = fs.readFileSync(
      path.join(backendRoot, 'scripts/tenant-rls-webhooks-integrations-finish-backfill-audit.sql'),
      'utf8',
    );
    for (const t of FINAL_TABLES) {
      expect(audit).toContain(`'${t}'`);
    }
    expect(audit).not.toMatch(/\bUPDATE\b|\bINSERT\b|\bDELETE\b/i);
  });
});
