import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Tenant-stamp coverage for writes to tenant-bound tables.
 *
 * RLS `tenant_isolation` policies check the ROW's `tenant_id` column against
 * the `app.tenant_id` GUC. Setting the GUC via `withTenantContext` is only
 * half the job — `withTenantId()` (or an explicit `tenant_id:` in the payload)
 * is what actually puts the value on the row. A create that sets the context
 * but not the column is rejected the moment the table is under FORCE RLS.
 *
 * Proven on real PostgreSQL 17.10 against `settlement_audit_entries` (a FORCE
 * table):
 *
 *   UNSTAMPED insert REJECTED -> new row violates row-level security policy
 *   STAMPED   insert: ACCEPTED
 *
 * Current posture: 685 tables are ENABLE RLS, only 29 are FORCE. Under ENABLE
 * the owner role bypasses the policy, so an unstamped write silently succeeds
 * and writes a NULL-tenant row. Under FORCE it fails outright.
 *
 * That gives two distinct obligations, and this file encodes both:
 *
 *  1. HARD GATE — zero unstamped writes to tables that are FORCE today.
 *     These are live failures, not theory.
 *  2. RATCHET — the remaining unstamped writes to ENABLE-only tables are a
 *     documented backlog that must shrink, never grow. Completing the
 *     FORCE-RLS cutover (the documented go-live step) converts every one of
 *     them into a production failure, so the count is a release blocker, not
 *     a style nit.
 */

const SRC = path.resolve('src');
const SCHEMA = path.resolve('prisma/schema.prisma');

/**
 * Tables under FORCE RLS in the shipped migrations. Derived from the
 * phase-5b/6 cutover and verified against `pg_class.relforcerowsecurity` on a
 * freshly migrated database (29 tables).
 */
const FORCE_TABLES = new Set([
  'connector_installations', 'agent_installations', 'data_catalog_sharings',
  'tenant_billings', 'customer_revenue_profiles', 'tenant_usages',
  'revenue_recovery_cases', 'payment_promises', 'revenue_leakage_alerts',
  'revenue_guardian_activities', 'app_installations', 'tenant_subscriptions',
  'revenue_collection_forecasts', 'revenue_guardian_configs',
  'revenue_recommendations', 'settlement_funds_checks', 'vendor_settlements',
  'settlement_audit_entries', 'payment_disputes', 'financial_domain_events',
  'settlement_batches', 'provider_accounts', 'geo_billing_rules',
  'reconciliation_cases', 'payment_intents', 'vendor_settlement_accounts',
  'vendor_settlement_rules', 'revenue_aging_snapshots',
  'revenue_executive_summaries',
]);

/**
 * Known unstamped writes to ENABLE-only (not yet FORCE) tables.
 *
 * MUST ONLY EVER DECREASE. Lower it as services are stamped; if you are
 * raising it, you are adding a write that will break the FORCE cutover.
 *
 * 2026-08-16 (session 52): driven to ZERO. All 334 remaining unstamped
 * creates across 115 files were wrapped in `withTenantId()` using a
 * brace-matching transformer (not a regex — a regex sweep corrupted three
 * files in session 50). `withTenantId` is a documented pass-through when no
 * tenant is in context, so the change is inert for platform-level writes and
 * correct for tenant-scoped ones. The budget now doubles as a hard gate: any
 * NEW unstamped write to a tenant-bound table fails CI immediately.
 */
const LATENT_UNSTAMPED_BUDGET = 0;

interface Write { file: string; line: number; table: string }

function tenantBoundModels(): { acc2table: Map<string, string> } {
  const schema = fs.readFileSync(SCHEMA, 'utf8');
  const acc2table = new Map<string, string>();
  for (const m of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const [, name, body] = m;
    if (!/^\s*tenant_id\s/m.test(body)) continue;
    const mapped = body.match(/@@map\("([^"]+)"\)/);
    acc2table.set(name[0].toLowerCase() + name.slice(1), mapped ? mapped[1] : name);
  }
  return { acc2table };
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (e.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

function unstampedWrites(): Write[] {
  const { acc2table } = tenantBoundModels();
  const found: Write[] = [];
  for (const file of walk(SRC)) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\b(?:prisma|dbtx|tx|db)\.(\w+)\.create\(\{\s*\n?\s*data:\s*(\w*)/g)) {
      const [, acc, wrapper] = m;
      const table = acc2table.get(acc);
      if (!table || wrapper === 'withTenantId') continue;
      // An explicit `tenant_id:` in the payload is equally valid.
      if (/\btenant_id\s*:/.test(src.slice(m.index! + m[0].length, m.index! + m[0].length + 700))) continue;
      found.push({ file: path.relative(SRC, file), line: src.slice(0, m.index).split('\n').length, table });
    }
  }
  return found;
}

describe('writes to tenant-bound tables are tenant-stamped', () => {
  const writes = unstampedWrites();

  it('parses the schema and sources (guards the guard)', () => {
    const { acc2table } = tenantBoundModels();
    expect(acc2table.size).toBeGreaterThan(600);
    expect(walk(SRC).length).toBeGreaterThan(300);
  });

  it('has ZERO unstamped writes to tables already under FORCE RLS', () => {
    // These fail against real PostgreSQL today — not a latent risk.
    const live = writes
      .filter((w) => FORCE_TABLES.has(w.table))
      .map((w) => `${w.file}:${w.line} -> ${w.table}`);
    expect(live).toEqual([]);
  });

  it('does not grow the latent backlog on ENABLE-only tables', () => {
    // Under ENABLE the owner bypasses the policy, so these silently write
    // NULL-tenant rows instead of failing. Completing the FORCE cutover turns
    // every one into a hard failure, so this must ratchet down.
    const latent = writes.filter((w) => !FORCE_TABLES.has(w.table));
    expect(latent.length).toBeLessThanOrEqual(LATENT_UNSTAMPED_BUDGET);
  });

  it('keeps the budget honest — lower it when the backlog shrinks', () => {
    const latent = writes.filter((w) => !FORCE_TABLES.has(w.table));
    // If this fails, the backlog shrank: lower LATENT_UNSTAMPED_BUDGET to the
    // reported number so the ratchet cannot silently slip back.
    expect(
      LATENT_UNSTAMPED_BUDGET - latent.length,
      `budget is ${LATENT_UNSTAMPED_BUDGET} but only ${latent.length} remain — lower the budget`,
    ).toBeLessThan(10);
  });

  it('has no unstamped writes to ANY tenant-bound table', () => {
    // The backlog reached zero, so this is now an absolute gate rather than a
    // ratchet: every create on a tenant-bound model must carry tenant_id,
    // whether the table is FORCE today or flips later.
    const all = writes.map((w) => `${w.file}:${w.line} -> ${w.table}`);
    expect(all).toEqual([]);
  });
});
