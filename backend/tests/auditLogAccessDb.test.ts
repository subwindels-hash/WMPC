import http from 'node:http';
import express from 'express';
import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { auditLogRoutes } from '../src/routes/auditLog.routes.js';
import { signAccessToken } from '../src/utils/token.js';

// HTTP access matrix for /audit-logs. Before this change GET routes were open
// to anonymous callers and DELETE /audit-logs/:id was open to any logged-in user.
const db = tenantPrisma();
const tag = `auditlog-access-${uniq()}`;
let server: http.Server;
let base: string;
let tenant: number;
const users: Record<'ADMIN' | 'CUSTOMER' | 'VENDOR', number> = { ADMIN: 0, CUSTOMER: 0, VENDOR: 0 };
const auditIds: number[] = [];

async function call(method: string, path: string, roleName?: keyof typeof users) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (roleName) {
    const token = signAccessToken({ tokenVersion: 0,
      userId: users[roleName],
      email: `${tag}-${roleName}@example.test`,
      roleId: 0,
      roleName,
    });
    headers.authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${base}${path}`, { method, headers, body: method === 'POST' ? JSON.stringify({}) : undefined });
  return response.status;
}

describeDb('audit log HTTP access control', () => {
  beforeAllDb(async () => {
    tenant = (await db.tenant.create({ data: { name: tag, slug: tag } })).id;
    for (const roleName of ['ADMIN', 'CUSTOMER', 'VENDOR'] as const) {
      const role = await db.role.findUniqueOrThrow({ where: { name: roleName } });
      const user = await db.user.create({
        data: {
          tenant_id: tenant,
          email: `${tag}-${roleName}@example.test`,
          password_hash: 'not-a-login-hash',
          first_name: 'Audit',
          last_name: roleName,
          role_id: role.id,
          account_status: 'ACTIVE',
          email_verified: true,
        },
        select: { id: true },
      });
      users[roleName] = user.id;
    }
    const entry = await db.auditLog.create({
      data: {
        tenant_id: tenant,
        user_id: users.ADMIN,
        role: 'ADMIN',
        action_type: 'CREATE',
        entity_type: tag,
        entity_id: 1,
        metadata: {},
      },
      select: { id: true },
    });
    auditIds.push(entry.id);

    const app = express();
    app.use(express.json());
    app.use(tenantMiddleware);
    app.use(databaseContextMiddleware);
    app.use('/audit-logs', auditLogRoutes);
    app.use(globalErrorHandler);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });

  afterAllDb(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => (error ? reject(error) : resolve())));
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */
    await db.user.deleteMany({ where: { id: { in: Object.values(users) } } });
    await db.tenant.deleteMany({ where: { id: tenant } });
  });

  itDb('rejects anonymous reads with 401', async () => {
    expect(await call('GET', '/audit-logs')).toBe(401);
    expect(await call('GET', `/audit-logs/${auditIds[0]}`)).toBe(401);
  });

  itDb('rejects customers and vendors with 403', async () => {
    expect(await call('GET', '/audit-logs', 'CUSTOMER')).toBe(403);
    expect(await call('GET', '/audit-logs', 'VENDOR')).toBe(403);
  });

  itDb('allows ADMIN to read audit logs', async () => {
    expect(await call('GET', '/audit-logs', 'ADMIN')).toBe(200);
    expect(await call('GET', `/audit-logs/${auditIds[0]}`, 'ADMIN')).toBe(200);
  });

  itDb('has no DELETE route: admins cannot remove audit entries over HTTP', async () => {
    // No route matches for an ADMIN (404); the role gate rejects other callers first (403).
    expect(await call('DELETE', `/audit-logs/${auditIds[0]}`, 'ADMIN')).toBe(404);
    expect(await call('DELETE', `/audit-logs/${auditIds[0]}`, 'CUSTOMER')).toBe(403);
    const stillThere = await db.auditLog.findUnique({ where: { id: auditIds[0] }, select: { id: true } });
    expect(stillThere).not.toBeNull();
  });
});
