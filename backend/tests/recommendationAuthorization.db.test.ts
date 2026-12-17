import { beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import { aiRecommendationRoutes } from '../src/routes/aiRecommendation.routes.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { signAccessToken } from '../src/utils/token.js';
import { withTenantContext, type RequestContext } from '../src/config/database.js';

// F-03 follow-up: personalised recommendations are self-or-admin only.
// Opt in with WMPC_RUN_DB_TESTS=1 against a migrated disposable database.
const enabled = process.env.WMPC_RUN_DB_TESTS === '1';
const superCtx: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'test' };

let userA: number;
let userB: number;
let adminId: number;

describe.skipIf(!enabled)('recommendation authorization (F-03)', () => {
  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await withTenantContext(superCtx, async (tx) => {
      for (const name of ['CUSTOMER', 'ADMIN'] as const) await tx.role.upsert({ where: { name }, create: { name, ...(name === 'CUSTOMER' ? { id: 9001 } : { id: 9003 }) }, update: {} });
      const roles = await tx.role.findMany({ where: { name: { in: ['CUSTOMER', 'ADMIN'] } } });
      const mk = async (role: string, label: string) => (await tx.user.create({ data: { email: `rec-${label}-${tag}@example.test`, first_name: 'Rec', last_name: label, password_hash: 'x', role_id: roles.find((r) => r.name === role)!.id, email_verified: true } })).id;
      userA = await mk('CUSTOMER', 'a');
      userB = await mk('CUSTOMER', 'b');
      adminId = await mk('ADMIN', 'admin');
    });
  });

  it('for-you requires authentication and self-or-admin ownership', async () => {
    const app = express();
    app.use(express.json());
    app.use(databaseContextMiddleware);
    app.use('/recommendations', aiRecommendationRoutes);
    app.use(globalErrorHandler);
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test address');
    const base = `http://127.0.0.1:${address.port}/recommendations`;
    const tok = (id: number, role: string) => ({ Authorization: `Bearer ${signAccessToken({ userId: id, roleId: 0, roleName: role, email: 'test@example.test', tokenVersion: 0 })}` });
    try {
      expect((await fetch(`${base}/for-you/${userA}`)).status).toBe(401);
      expect((await fetch(`${base}/for-you/${userA}`, { headers: tok(userB, 'CUSTOMER') })).status).toBe(403);
      expect((await fetch(`${base}/for-you/${userA}`, { headers: tok(userA, 'CUSTOMER') })).status).toBe(200);
      expect((await fetch(`${base}/for-you/${userA}`, { headers: tok(adminId, 'ADMIN') })).status).toBe(200);
      // Public product-based endpoints remain public.
      expect((await fetch(`${base}/similar/1`)).status).toBe(200);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });
});
