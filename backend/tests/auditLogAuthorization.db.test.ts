import { beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import { auditLogRoutes } from '../src/routes/auditLog.routes.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { signAccessToken } from '../src/utils/token.js';
import { withTenantContext, type RequestContext } from '../src/config/database.js';
import { recordSecurityAudit } from '../src/services/identitySecurity/securityAudit.service.js';

// Audit-log authorization + audit-store immutability evidence (real PG).
// Opt in with WMPC_RUN_DB_TESTS=1 against a migrated disposable database.
const enabled = process.env.WMPC_RUN_DB_TESTS === '1';
const superCtx: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'test' };

let customerId: number;
let adminId: number;
let auditId: number;

describe.skipIf(!enabled)('audit log authorization and immutability', () => {
  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await withTenantContext(superCtx, async (tx) => {
      for (const name of ['CUSTOMER', 'ADMIN'] as const) await tx.role.upsert({ where: { name }, create: { name, ...(name === 'CUSTOMER' ? { id: 9001 } : { id: 9003 }) }, update: {} });
      const roles = await tx.role.findMany({ where: { name: { in: ['CUSTOMER', 'ADMIN'] } } });
      const mk = async (role: string) => (await tx.user.create({ data: { email: `audit-${role}-${tag}@example.test`, first_name: 'Audit', last_name: 'Test', password_hash: 'x', role_id: roles.find((r) => r.name === role)!.id, email_verified: true } })).id;
      customerId = await mk('CUSTOMER');
      adminId = await mk('ADMIN');
      const row = await tx.auditLog.create({ data: { user_id: adminId, action_type: 'test.probe', entity_type: 'probe', entity_id: 1 } });
      auditId = row.id;
    });
  });

  it('requires an authenticated administrator for every audit-log route', async () => {
    const app = express();
    app.use(express.json());
    app.use(databaseContextMiddleware);
    app.use('/audit-logs', auditLogRoutes);
    app.use(globalErrorHandler);
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test address');
    const base = `http://127.0.0.1:${address.port}/audit-logs`;
    const customer = { Authorization: `Bearer ${signAccessToken({ userId: customerId, roleId: 0, roleName: 'CUSTOMER', email: 'test@example.test', tokenVersion: 0 })}` };
    const admin = { Authorization: `Bearer ${signAccessToken({ userId: adminId, roleId: 0, roleName: 'ADMIN', email: 'test@example.test', tokenVersion: 0 })}` };
    try {
      expect((await fetch(base)).status).toBe(401);
      expect((await fetch(`${base}/${auditId}`)).status).toBe(401);
      expect((await fetch(`${base}/recent`)).status).toBe(401);
      expect((await fetch(base, { headers: customer })).status).toBe(403);
      expect((await fetch(`${base}/${auditId}`, { headers: customer })).status).toBe(403);
      expect((await fetch(base, { headers: admin })).status).toBe(200);
      // No API path may delete audit evidence, whoever asks.
      expect((await fetch(`${base}/${auditId}`, { method: 'DELETE', headers: admin })).status).toBe(404);
      expect((await fetch(`${base}/${auditId}`, { method: 'DELETE', headers: customer })).status).toBe(403);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });

  it('audit stores: global, security and generic trails all reject mutation', async () => {
    // Append-only at DB level (trigger) — even in a SUPER_ADMIN app context.
    await expect(withTenantContext(superCtx, (tx) => tx.globalLogisticsAudit.updateMany({ data: { action: 'forged' } }))).rejects.toThrow();
    await expect(withTenantContext(superCtx, (tx) => tx.globalLogisticsAudit.deleteMany({}))).rejects.toThrow();
    // Append through the chained service (not a raw insert with a fake hash):
    // a raw probe row would permanently break verifySecurityAuditChain for
    // every later suite (securityIdentityDb AC-06), while the immutability
    // assertions below still target a real, trigger-protected row.
    const probe = await recordSecurityAudit({
      actorType: 'SYSTEM',
      actorRole: 'TEST',
      targetType: 'probe',
      action: 'test.probe',
      outcome: 'COMPLETED',
      metadata: { probe: true },
    });
    expect(probe).not.toBeNull();
    const secId = await withTenantContext(superCtx, async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: number }>>`SELECT id FROM security_audit_events WHERE event_uid = ${probe!.eventUid}`;
      return rows[0].id;
    });
    await expect(withTenantContext(superCtx, (tx) => tx.$executeRaw`DELETE FROM security_audit_events WHERE id = ${secId}`)).rejects.toThrow();
    await expect(withTenantContext(superCtx, (tx) => tx.$executeRaw`UPDATE security_audit_events SET action = 'forged' WHERE id = ${secId}`)).rejects.toThrow();

    // F-04 (fixed): the generic audit_logs table is now append-only for the
    // runtime role — evidence updates and deletions are rejected at both the
    // privilege and trigger level (see auditImmutability.db.test.ts).
    await expect(withTenantContext(superCtx, (tx) => tx.auditLog.update({ where: { id: auditId }, data: { action_type: 'forged' } }))).rejects.toThrow();
    await expect(withTenantContext(superCtx, (tx) => tx.auditLog.delete({ where: { id: auditId } }))).rejects.toThrow();
  });
});
