import { beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import { apiKeyRoutes } from '../src/routes/apiKey.routes.js';
import { assessmentResultRoutes } from '../src/routes/assessmentResult.routes.js';
import { assetRoutes } from '../src/routes/asset.routes.js';
import { attackPredictionRoutes } from '../src/routes/attackPrediction.routes.js';
import { b2bAccountRoutes } from '../src/routes/b2bAccount.routes.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { signAccessToken } from '../src/utils/token.js';
import { withTenantContext, type RequestContext } from '../src/config/database.js';

// F-03 negative authorization tests for the 27 generated "public read-only"
// CRUD surfaces remediated to administrators-only (representative sample).
// Opt in with WMPC_RUN_DB_TESTS=1 against a migrated disposable database.
const enabled = process.env.WMPC_RUN_DB_TESTS === '1';
const superCtx: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'test' };

let customerId: number;
let adminId: number;

const SURFACES: Array<[string, express.Router]> = [
  ['/api-keys', apiKeyRoutes],
  ['/assessment-results', assessmentResultRoutes],
  ['/assets', assetRoutes],
  ['/attack-predictions', attackPredictionRoutes],
  ['/b2b-accounts', b2bAccountRoutes],
];

describe.skipIf(!enabled)('platform authorization for internal CRUD surfaces (F-03)', () => {
  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await withTenantContext(superCtx, async (tx) => {
      for (const name of ['CUSTOMER', 'ADMIN'] as const) await tx.role.upsert({ where: { name }, create: { name, ...(name === 'CUSTOMER' ? { id: 9001 } : { id: 9003 }) }, update: {} });
      const roles = await tx.role.findMany({ where: { name: { in: ['CUSTOMER', 'ADMIN'] } } });
      const mk = async (role: string) => (await tx.user.create({ data: { email: `f03-${role}-${tag}@example.test`, first_name: 'F03', last_name: 'Probe', password_hash: 'x', role_id: roles.find((r) => r.name === role)!.id, email_verified: true } })).id;
      customerId = await mk('CUSTOMER');
      adminId = await mk('ADMIN');
    });
  });

  it('anonymous and non-admin callers are rejected; administrators pass the guard', async () => {
    const app = express();
    app.use(express.json());
    app.use(databaseContextMiddleware);
    for (const [mount, routes] of SURFACES) app.use(mount, routes);
    app.use(globalErrorHandler);
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test address');
    const base = `http://127.0.0.1:${address.port}`;
    const tok = (id: number, role: string) => ({ Authorization: `Bearer ${signAccessToken({ userId: id, roleId: 0, roleName: role, email: 'test@example.test', tokenVersion: 0 })}` });
    try {
      for (const [mount] of SURFACES) {
        expect((await fetch(`${base}${mount}`)).status, `${mount} anonymous`).toBe(401);
        expect((await fetch(`${base}${mount}`, { headers: tok(customerId, 'CUSTOMER') })).status, `${mount} customer read`).toBe(403);
        expect((await fetch(`${base}${mount}/1`, { method: 'DELETE', headers: tok(customerId, 'CUSTOMER') })).status, `${mount} customer delete`).toBe(403);
        expect((await fetch(`${base}${mount}`, { method: 'POST', headers: { ...tok(customerId, 'CUSTOMER'), 'Content-Type': 'application/json' }, body: '{}' })).status, `${mount} customer create`).toBe(403);
        // Admin passes authorization (response may be 200 or a domain 4xx,
        // but never 401/403).
        const adminRes = await fetch(`${base}${mount}`, { headers: tok(adminId, 'ADMIN') });
        expect([200, 400, 404, 422], `${mount} admin read (${adminRes.status})`).toContain(adminRes.status);
      }
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });
});
