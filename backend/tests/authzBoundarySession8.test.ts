/**
 * Session 8 — database authorization boundary (WMPC_RUN_DB_TESTS=1, DATABASE_URL set to a DISPOSABLE test DB).
 *
 * Companion to docs/ops/session-8/01-authorization-boundary-investigation-2026-11-05.md.
 *
 * Two kinds of test live here:
 *  1. ACTIVE tests assert behaviour that is correct today and must stay correct: a tenant context shows
 *     only that tenant's rows; no context shows no tenant rows; a transaction-local setting does not
 *     survive into the next transaction on a pooled connection.
 *  2. PENDING tests (it.skip) encode the Session 8 acceptance criteria. They FAIL against the current
 *     schema by design: the runtime role can set app.platform_role / app.tenant_id and read other
 *     tenants (reproduced in docs/ops/evidence/session8/authz/). They must NOT be enabled until the
 *     owner approves the authorization design (decision D-21). Do not weaken their expectations.
 *
 * The connection in DATABASE_URL must be a member of wmpc_runtime (SET ROLE is required). A connection
 * that OWNS the tables bypasses RLS on non-FORCE tables; that is itself a finding (see the report).
 */
import { it, expect } from 'vitest';
import { Client } from 'pg';
import { describeDb } from './dbGate.js';

type Step = { sql: string; params?: unknown[] };

async function asRuntime<T = Record<string, unknown>>(setup: Step[], query: string, params: unknown[] = []): Promise<T[]> {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  try {
    await c.query('BEGIN');
    await c.query('SET LOCAL ROLE "wmpc_runtime"');
    for (const s of setup) await c.query(s.sql, s.params ?? []);
    const r = await c.query(query, params);
    await c.query('ROLLBACK');
    return r.rows as T[];
  } finally {
    await c.end();
  }
}

const tenantOf = (t: number): Step => ({ sql: "SELECT set_config('app.tenant_id', $1, true)", params: [String(t)] });
const platformRole = (v: string): Step => ({ sql: "SELECT set_config('app.platform_role', $1, true)", params: [v] });

describeDb('Session 8 — authorization boundary: invariants that hold today', () => {
  it('runtime role with no tenant context sees no tenant-scoped audit rows', async () => {
    const rows = await asRuntime<{ n: number }>([], 'SELECT count(*)::int AS n FROM audit_logs WHERE tenant_id IS NOT NULL');
    expect(rows[0].n).toBe(0);
  });

  it('a tenant context shows no rows of any other tenant', async () => {
    const rows = await asRuntime<{ n: number }>(
      [tenantOf(1)],
      'SELECT count(*)::int AS n FROM audit_logs WHERE tenant_id IS NOT NULL AND tenant_id <> 1',
    );
    expect(rows[0].n).toBe(0);
  });

  it('a transaction-local platform role does not persist into the next transaction on the same connection', async () => {
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query(platformRole('SUPER_ADMIN').sql, platformRole('SUPER_ADMIN').params);
      await c.query('COMMIT');
      const r = await c.query("SELECT coalesce(nullif(current_setting('app.platform_role', true), ''), '<empty>') AS v");
      expect(r.rows[0].v).toBe('<empty>');
    } finally {
      await c.end();
    }
  });
});

describeDb('Session 8 — authorization boundary: PENDING acceptance criteria (it.skip until D-21 is approved)', () => {
  it.skip('PENDING: the runtime role cannot obtain super-admin visibility by setting app.platform_role', async () => {
    // Reproduced failing on HEAD: runtime role saw 1145 audit rows across 326 tenants after the forged setting
    // (docs/ops/evidence/session8/authz/forgery_probe.json, step S2).
    const rows = await asRuntime<{ n: number }>(
      [platformRole('SUPER_ADMIN')],
      'SELECT count(*)::int AS n FROM audit_logs WHERE tenant_id IS NOT NULL',
    );
    expect(rows[0].n).toBe(0);
  });

  it.skip('PENDING: the runtime role cannot read another tenant by setting app.tenant_id', async () => {
    // Reproduced failing on HEAD: forged tenant 42 exposed 5 rows (forgery_probe.json, step S3).
    const rows = await asRuntime<{ n: number }>(
      [tenantOf(42)],
      'SELECT count(*)::int AS n FROM audit_logs WHERE tenant_id = 42',
    );
    expect(rows[0].n).toBe(0);
  });

  it.skip('PENDING: the runtime role cannot write another tenant row by forging app.tenant_id', async () => {
    // Reproduced failing on HEAD: 5 rows updated in forged tenant 42 (forgery_probe.json, step S6). Rolled back in the probe.
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE "wmpc_runtime"');
      await c.query(tenantOf(42).sql, tenantOf(42).params);
      const r = await c.query('UPDATE audit_logs SET action_type = action_type WHERE tenant_id = 42');
      await c.query('ROLLBACK');
      expect(r.rowCount).toBe(0);
    } finally {
      await c.end();
    }
  });

  it.skip('PENDING: the table owner login cannot bypass RLS on tenant tables (FORCE RLS on every tenant table)', async () => {
    // Reproduced failing on the clone: 696 of 837 super-admin tables are not FORCE RLS (owner_escape_probe.json).
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      const r = await c.query(
        `SELECT count(*)::int AS n FROM pg_class c
         JOIN pg_policies p ON p.tablename = c.relname AND p.schemaname = 'public'
         WHERE c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace AND NOT c.relforcerowsecurity`,
      );
      expect(r.rows[0].n).toBe(0);
    } finally {
      await c.end();
    }
  });

  it.skip('PENDING: the runtime role cannot update or delete a financial ledger row (append-only, SEC-04)', async () => {
    // Reproduced failing on the clone: UPDATE and DELETE on wallet_ledger succeeded in-tenant (forgery_probe.json, S5/S5b).
    // Requires the parked migration backend/prisma/pending/20261105090000_financial_ledger_immutability (not applied).
    const c = new Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE "wmpc_runtime"');
      await c.query("SELECT set_config('app.tenant_id', '1', true)");
      await expect(c.query('UPDATE wallet_ledger SET id = id WHERE tenant_id = 1')).rejects.toThrow();
    } finally {
      await c.query('ROLLBACK').catch(() => undefined);
      await c.end();
    }
  });

  it.skip('PENDING (positive control): a legitimate super-admin read works through the trusted mechanism', async () => {
    // Must pass after the redesign. Pins that the fix removes forgery without removing legitimate platform access.
    // The trusted mechanism is not yet defined (D-21). Left unimplemented on purpose.
    expect.fail('trusted super-admin mechanism not yet designed or approved');
  });

  it.skip('PENDING: the public storefront homepage read does not run under a SUPER_ADMIN database context', async () => {
    // storefront.service.ts getActiveHomepage() uses homepagePlatformContext() (SUPER_ADMIN) for an unauthenticated route.
    expect.fail('public-route platform-context audit not yet performed (see report, item AUTHZ-08)');
  });
});
