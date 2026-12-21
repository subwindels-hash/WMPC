import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { withTenantContext, type RequestContext } from '../src/config/database.js';
import { acquireDbSuiteLock } from './dbGate.js';
const pg = createRequire(import.meta.url)('pg') as typeof import('pg');

// Migration privilege-restoration regression (Task 6).
// Simulates the historical failure mode — a blanket DML grant to
// wmpc_runtime after migrations — and verifies that (a) invariant triggers
// still fail closed while privileges are drifted, and (b) re-applying the
// hardening migration's privilege statements restores least privilege.
// Opt in with WMPC_RUN_DB_TESTS=1 against a disposable database only.
const enabled = process.env.WMPC_RUN_DB_TESTS === '1';
const superCtx: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'test' };

const TABLES = ['global_logistics_country_grants', 'global_logistics_agents', 'global_logistics_agent_rates', 'global_logistics_audit'] as const;

describe.skipIf(!enabled)('registry privilege drift and restoration', () => {
  it('triggers fail closed under a blanket grant, and hardening grants restore least privilege', async () => {
    // Serialize against suites sharing these tables (globalLogisticsRegistry):
    // vitest forks run files in parallel workers against one DB, and the
    // REVOKE/GRANT dance below must never overlap another suite's queries.
    const releaseSuiteLock = await acquireDbSuiteLock();
    const owner = new pg.Client(process.env.DATABASE_URL);
    await owner.connect();
    try {
      const toMap = (rows: Array<{ t: string; p: string }>) => { const m: Record<string, string[]> = {}; for (const r of rows) (m[r.t] ??= []).push(r.p); for (const k of Object.keys(m)) m[k].sort(); return m; };
      const readPrivs = async () => toMap((await owner.query(`SELECT table_name AS t, privilege_type AS p FROM information_schema.role_table_grants WHERE grantee='wmpc_runtime' AND table_name LIKE 'global_logistics%'`)).rows);
      const restore = async () => {
        await owner.query(`REVOKE ALL ON "global_logistics_country_grants", "global_logistics_agents", "global_logistics_agent_rates", "global_logistics_audit" FROM PUBLIC, wmpc_runtime`);
        await owner.query(`GRANT SELECT, INSERT, UPDATE ON "global_logistics_country_grants" TO wmpc_runtime`);
        await owner.query(`GRANT SELECT, INSERT ON "global_logistics_agents" TO wmpc_runtime`);
        await owner.query(`GRANT SELECT, INSERT ON "global_logistics_agent_rates" TO wmpc_runtime`);
        await owner.query(`GRANT UPDATE ("active") ON "global_logistics_agent_rates" TO wmpc_runtime`);
        await owner.query(`GRANT SELECT, INSERT ON "global_logistics_audit" TO wmpc_runtime`);
      };
      // Normalize first: the disposable DB may carry drift from earlier runs.
      await restore();
      const base = await readPrivs();
      expect(base['global_logistics_audit']).toEqual(['INSERT', 'SELECT']);
      expect(base['global_logistics_agents']).toEqual(['INSERT', 'SELECT']);
      expect(base['global_logistics_country_grants']).toEqual(['INSERT', 'SELECT', 'UPDATE']);

      // Simulate drift: the old runner behaviour (owner-level blanket grant).
      for (const t of TABLES) await owner.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON "${t}" TO wmpc_runtime`);
      const drifted = await readPrivs();
      expect(drifted['global_logistics_audit']).toContain('DELETE');

      // Even with DELETE/UPDATE granted, triggers must refuse tampering
      // when acting through the runtime role.
      // Reuse any audit row visible to SUPER_ADMIN. On a fresh DB — or when
      // this suite runs before the registry suite in a parallel worker — the
      // table may be empty, so seed a dedicated probe row instead of
      // dereferencing null. The INSERT policy requires actor_id to match the
      // app.user_id GUC, so create a throwaway actor first and act as them.
      let probeId = await withTenantContext(superCtx, async (tx) => (await tx.globalLogisticsAudit.findFirst({ orderBy: { id: 'asc' } }))?.id);
      if (probeId == null) {
        const probeActor = await withTenantContext(superCtx, async (tx) => {
          const role = (await tx.role.findFirst({ where: { name: 'SUPER_ADMIN' } })) ?? (await tx.role.create({ data: { name: 'SUPER_ADMIN' } }));
          return tx.user.create({ data: { email: `privilege-probe-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, first_name: 'Privilege', last_name: 'Probe', password_hash: 'test', role_id: role.id, email_verified: true } });
        });
        probeId = await withTenantContext({ ...superCtx, userId: probeActor.id }, async (tx) => (await tx.globalLogisticsAudit.create({ data: { country: 'NG', actor_id: probeActor.id, action: 'PRIVILEGE_PROBE', entity_id: probeActor.id } })).id);
      }
      // RLS may hide the row from DELETE/UPDATE entirely (count 0) or the
      // trigger may reject; either outcome is acceptable — the invariant
      // is that the row survives unchanged.
      await withTenantContext(superCtx, (tx) => tx.globalLogisticsAudit.deleteMany({ where: { id: probeId } })).catch(() => undefined);
      await withTenantContext(superCtx, (tx) => tx.globalLogisticsAudit.updateMany({ where: { id: probeId }, data: { action: 'forged' } })).catch(() => undefined);
      const survivor = await withTenantContext(superCtx, (tx) => tx.globalLogisticsAudit.findFirst({ where: { id: probeId } }));
      expect(survivor).not.toBeNull();
      expect(survivor!.action).not.toBe('forged');
      const agentCount = await withTenantContext(superCtx, (tx) => tx.globalLogisticsAgent.count());
      if (agentCount > 0) {
        await expect(withTenantContext(superCtx, (tx) => tx.globalLogisticsAgent.updateMany({ data: { available: true } }))).rejects.toThrow();
      }

      await restore();
      const restored = await readPrivs();
      expect(restored).toEqual(base);
    } finally {
      // Always leave the disposable DB at least privilege.
      await owner.query(`REVOKE ALL ON "global_logistics_country_grants", "global_logistics_agents", "global_logistics_agent_rates", "global_logistics_audit" FROM PUBLIC, wmpc_runtime`).catch(() => undefined);
      await owner.query(`GRANT SELECT, INSERT, UPDATE ON "global_logistics_country_grants" TO wmpc_runtime`).catch(() => undefined);
      await owner.query(`GRANT SELECT, INSERT ON "global_logistics_agents", "global_logistics_agent_rates", "global_logistics_audit" TO wmpc_runtime`).catch(() => undefined);
      await owner.query(`GRANT UPDATE ("active") ON "global_logistics_agent_rates" TO wmpc_runtime`).catch(() => undefined);
      await owner.end();
      await releaseSuiteLock();
    }
  }, 120000);
});
