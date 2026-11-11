import { beforeAll, describe, expect, it } from 'vitest';
import { withTenantContext, type RequestContext } from '../src/config/database.js';

// F-04: audit_logs immutability + GDPR anonymisation exception (real PG).
// Opt in with WMPC_RUN_DB_TESTS=1 against a migrated disposable database.
const enabled = process.env.WMPC_RUN_DB_TESTS === '1';
const superCtx: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'test' };

let auditId: number;
let actorId: number;

describe.skipIf(!enabled)('audit_logs immutability (F-04)', () => {
  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await withTenantContext(superCtx, async (tx) => {
      const role = await tx.role.upsert({ where: { name: 'ADMIN' }, create: { id: 9003, name: 'ADMIN' }, update: {} });
      const user = await tx.user.create({ data: { email: `f04-${tag}@example.test`, first_name: 'F04', last_name: 'Probe', password_hash: 'x', role_id: role.id } });
      actorId = user.id;
      const row = await tx.auditLog.create({
        data: { user_id: actorId, action_type: 'f04.probe', entity_type: 'probe', entity_id: 42, ip_address: '192.0.2.10', device_info: 'probe-agent' },
      });
      auditId = row.id;
    });
  });

  it('runtime role has no UPDATE/DELETE privilege on audit_logs', async () => {
    const priv = await withTenantContext(superCtx, async (tx) => tx.$queryRaw<Array<{ u: boolean; d: boolean }>>`
      SELECT has_table_privilege('wmpc_runtime','audit_logs','UPDATE') AS u,
             has_table_privilege('wmpc_runtime','audit_logs','DELETE') AS d`);
    expect(priv[0]).toEqual({ u: false, d: false });
  });

  it('anonymisation function is executable by runtime but not PUBLIC, and is the only update path', async () => {
    const priv = await withTenantContext(superCtx, async (tx) => tx.$queryRaw<Array<{ runtime_exec: boolean; public_exec: boolean }>>`
      SELECT has_function_privilege('wmpc_runtime','anonymise_audit_log_personal_data(integer)','EXECUTE') AS runtime_exec,
             has_function_privilege('public','anonymise_audit_log_personal_data(integer)','EXECUTE') AS public_exec`);
    expect(priv[0]).toEqual({ runtime_exec: true, public_exec: false });
  });

  it('evidence mutation and deletion are rejected, inserts still work', async () => {
    await expect(withTenantContext(superCtx, (tx) => tx.auditLog.update({ where: { id: auditId }, data: { action_type: 'forged' } }))).rejects.toThrow();
    await expect(withTenantContext(superCtx, (tx) => tx.auditLog.delete({ where: { id: auditId } }))).rejects.toThrow();
    await expect(withTenantContext(superCtx, (tx) => tx.auditLog.update({ where: { id: auditId }, data: { ip_address: null } }))).rejects.toThrow();
    const inserted = await withTenantContext(superCtx, (tx) => tx.auditLog.create({ data: { user_id: actorId, action_type: 'f04.insert-ok', entity_type: 'probe', entity_id: 43 } }));
    expect(inserted.id).toBeGreaterThan(0);
  });

  it('anonymisation function scrubs only personal-data columns, evidence survives', async () => {
    const affected = await withTenantContext(superCtx, async (tx) => {
      const rows = await tx.$queryRaw<Array<{ anonymise_audit_log_personal_data: number }>>`SELECT anonymise_audit_log_personal_data(${actorId}) AS anonymise_audit_log_personal_data`;
      return rows[0].anonymise_audit_log_personal_data;
    });
    expect(affected).toBeGreaterThanOrEqual(1);
    const row = await withTenantContext(superCtx, (tx) => tx.auditLog.findUnique({ where: { id: auditId } }));
    expect(row).not.toBeNull();
    expect(row!.ip_address).toBeNull();
    expect(row!.device_info).toBeNull();
    // Evidence + accountability preserved
    expect(row!.action_type).toBe('f04.probe');
    expect(row!.entity_id).toBe(42);
    expect(row!.user_id).toBe(actorId);
  });

  it('even with the anonymise GUC set, evidence changes are rejected', async () => {
    await expect(withTenantContext(superCtx, async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.audit_anonymise','on',true)`;
      await tx.auditLog.update({ where: { id: auditId }, data: { action_type: 'forged', ip_address: null, device_info: null } });
    })).rejects.toThrow();
  });
});
