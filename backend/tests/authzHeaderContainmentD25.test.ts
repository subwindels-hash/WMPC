// ============================================================
// D-25 regression tests — request-header containment (AUTHZ-16, AUTHZ-18).
//
// Session 8/9 findings:
//   AUTHZ-16  request header `x-service-identity` was copied into the
//             request DB context, so an unauthenticated caller could set
//             `app.service_identity = 'realtime.outbox'` and widen reads of
//             realtime_events (52 -> 1,525 rows on the disposable clone).
//   AUTHZ-18  request header `x-tenant-role` was copied into `app.tenant_role`.
//
// Commit scope: header containment only. API-key routes are covered by
// apiKeyExposureD25.test.ts.
//
// These tests run WITHOUT a database. The Prisma client and the identity-lookup
// transaction are replaced; the real Express app, the real databaseContext and
// authenticate middleware, the real AsyncLocalStorage and the real GUC builders
// are exercised.
//
// Limit: this is application-level containment. It does NOT change the
// realtime_events policy, which still trusts app.service_identity when SQL
// sets it. That database fix needs separate approval (D-25 boundary).
// ============================================================

import express, { type Request, type Response } from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  role: 'CUSTOMER',
  emailVerified: true,
}));

vi.mock('@prisma/client', () => ({ PrismaClient: class {}, Prisma: {} }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));

// Keep the real AsyncLocalStorage, GUC builders and getTenantContext; replace only
// the database transaction used for the identity lookup inside authenticate.
vi.mock('../src/config/database.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/config/database.js')>();
  return {
    ...actual,
    withTenantContext: async (_context: unknown, run: (db: unknown) => unknown) => run({
      user: {
        findUnique: async () => ({
          id: 1,
          account_status: 'ACTIVE',
          tenant_id: 2,
          role_id: 3,
          // F-02: the identity lookup returns the live token version.
          auth_token_version: 0,
          email_verified: state.emailVerified,
          role: { name: state.role },
        }),
      },
    }),
  };
});

import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { authenticate } from '../src/middleware/auth.middleware.js';
import { getTenantContext, buildGucBindings } from '../src/config/database.js';
import { signAccessToken } from '../src/utils/token.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';

const FORGED_HEADERS = {
  'x-service-identity': 'realtime.outbox',
  'x-tenant-role': 'SUPER_ADMIN',
};

let server: Server;
let base: string;

async function call(method: string, path: string, opts: { token?: boolean; headers?: Record<string, string>; body?: unknown } = {}) {
  const token = opts.token ? signAccessToken({ tokenVersion: 0, userId: 1, email: 'd25@example.test', roleId: 3, roleName: 'CUSTOMER' }) : undefined;
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(opts.headers ?? {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, text, body: text ? JSON.parse(text) : null };
}

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(databaseContextMiddleware);

  // Probe route: reports the DB context the handler actually sees after the real
  // authenticate middleware has run.
  app.get('/probe/context', authenticate, (_req: Request, res: Response) => {
    const ctx = getTenantContext() ?? null;
    res.json({
      ctx,
      guc: Object.fromEntries(buildGucBindings(ctx ?? { tenantId: null, userId: null, platformRole: null, tenantRole: null, serviceIdentity: null }).map((b) => [b.params[0], b.params[1]])),
    });
  });
  // Public route with NO authentication: observes the context that
  // databaseContextMiddleware alone builds. This is the AUTHZ-16 vector
  // (an unauthenticated request setting app.service_identity).
  app.get('/probe/public', (_req: Request, res: Response) => {
    const ctx = getTenantContext() ?? null;
    res.json({ ctx, guc: Object.fromEntries(buildGucBindings(ctx ?? { tenantId: null, userId: null, platformRole: null, tenantRole: null, serviceIdentity: null }).map((b) => [b.params[0], b.params[1]])) });
  });
  app.use(globalErrorHandler);

  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('D-25 header containment (AUTHZ-16, AUTHZ-18)', () => {
  it('unauthenticated request: forged service-identity and tenant-role headers do not reach the DB context', async () => {
    const result = await call('GET', '/probe/context', { headers: FORGED_HEADERS, token: false });
    // Without a token, authenticate rejects the request before any context is re-entered.
    expect(result.status).toBe(401);
  });

  it('unauthenticated public route: forged headers never reach the DB context (AUTHZ-16 vector)', async () => {
    // Added after a mutation check showed the 401 test above cannot fail:
    // reintroducing the header reads in databaseContextMiddleware left it green.
    const result = await call('GET', '/probe/public', { headers: FORGED_HEADERS, token: false });
    expect(result.status).toBe(200);
    expect(result.body.ctx.serviceIdentity).toBeNull();
    expect(result.body.ctx.tenantRole).toBeNull();
    expect(result.body.guc['app.service_identity']).toBe('');
    expect(result.body.guc['app.tenant_role']).toBe('');
  });

  it('authenticated request: forged headers are ignored; serviceIdentity and tenantRole stay null', async () => {
    state.role = 'CUSTOMER';
    const result = await call('GET', '/probe/context', { headers: FORGED_HEADERS, token: true });
    expect(result.status).toBe(200);
    expect(result.body.ctx.serviceIdentity).toBeNull();
    expect(result.body.ctx.tenantRole).toBeNull();
    expect(result.body.ctx.platformRole).toBe('CUSTOMER');
    expect(result.body.guc['app.service_identity']).toBe('');
    expect(result.body.guc['app.tenant_role']).toBe('');
  });

  it('authoritatively denies an authenticated user whose current database email is unverified', async () => {
    state.emailVerified = false;
    const result = await call('GET', '/probe/context', { token: true });
    expect(result.status).toBe(403);
    expect(result.body.error.code).toBe('EMAIL_VERIFICATION_REQUIRED');
    state.emailVerified = true;
  });

  it('authenticated request: legitimate identity (tenant, user, role) still reaches the DB context', async () => {
    state.role = 'VENDOR';
    const result = await call('GET', '/probe/context', { headers: { 'x-request-id': 'd25-req-1' }, token: true });
    expect(result.status).toBe(200);
    expect(result.body.ctx).toMatchObject({ tenantId: 2, userId: 1, platformRole: 'VENDOR', requestId: 'd25-req-1' });
    expect(result.body.guc['app.tenant_id']).toBe('2');
    expect(result.body.guc['app.user_id']).toBe('1');
    expect(result.body.guc['app.platform_role']).toBe('VENDOR');
    state.role = 'CUSTOMER';
  });
});
