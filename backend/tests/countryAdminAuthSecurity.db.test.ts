import { beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import bcrypt from 'bcryptjs';
import { globalLogisticsRoutes } from '../src/routes/globalLogistics.routes.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { withTenantContext, type RequestContext } from '../src/config/database.js';
import { hashPassword } from '../src/utils/hash.js';
import * as auth from '../src/services/auth.service.js';

// Country-admin authentication lifecycle on real PostgreSQL.
// Opt in with WMPC_RUN_DB_TESTS=1 against a migrated disposable database.
// Provisioning stays disabled: the account and grant are seeded directly
// as fixtures, exactly as the registry suite does.
const enabled = process.env.WMPC_RUN_DB_TESTS === '1';
const superCtx: RequestContext = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'test', requestId: 'test' };

let adminId: number;
let email: string;
const OLD_PASSWORD = 'old-country-admin-password-1';
const NEW_PASSWORD = 'new-country-admin-password-2';

describe.skipIf(!enabled)('country-admin authentication and session revocation', () => {
  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    email = `country-admin-auth-${tag}@example.test`;
    await withTenantContext(superCtx, async (tx) => {
      const role = await tx.role.upsert({ where: { name: 'LOGISTICS_COUNTRY_ADMIN' }, create: { name: 'LOGISTICS_COUNTRY_ADMIN' }, update: {} });
      const user = await tx.user.create({
        data: { email, first_name: 'Country', last_name: 'Admin', password_hash: await hashPassword(OLD_PASSWORD), role_id: role.id, email_verified: true },
      });
      adminId = user.id;
      await tx.globalLogisticsCountryGrant.create({ data: { user_id: adminId, country: 'NG' } });
    });
  });

  it('logs in only through the logistics portal and rejects wrong portals/passwords', async () => {
    const session = await auth.login({ email, password: OLD_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' });
    expect(session.accessToken).toBeTruthy();
    expect(session.refreshToken).toBeTruthy();
    expect(session.user.roleName).toBe('LOGISTICS_COUNTRY_ADMIN');
    await expect(auth.login({ email, password: OLD_PASSWORD, portal: 'ADMIN' })).rejects.toMatchObject({ statusCode: 403 });
    await expect(auth.login({ email, password: OLD_PASSWORD, portal: 'CUSTOMER' })).rejects.toMatchObject({ statusCode: 403 });
    await expect(auth.login({ email, password: 'wrong-password', portal: 'LOGISTICS_COUNTRY_ADMIN' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('password reset revokes refresh sessions and rotates the credential', async () => {
    const before = await auth.login({ email, password: OLD_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' });

    // requestPasswordReset only emails the raw token; seed an equivalent
    // token row with a known raw value to exercise resetPassword itself.
    const rawToken = `test-reset-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await withTenantContext(superCtx, async (tx) => {
      await tx.passwordResetToken.create({
        data: { user_id: adminId, token_hash: await bcrypt.hash(rawToken, 10), expires_at: new Date(Date.now() + 3600_000) },
      });
    });

    await expect(auth.resetPassword('not-a-real-token', NEW_PASSWORD)).rejects.toMatchObject({ code: 'INVALID_RESET_TOKEN' });
    await auth.resetPassword(rawToken, NEW_PASSWORD);
    // Token is single-use.
    await expect(auth.resetPassword(rawToken, NEW_PASSWORD)).rejects.toMatchObject({ code: 'INVALID_RESET_TOKEN' });

    // Pre-reset refresh token must no longer rotate.
    await expect(auth.refreshTokens(before.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
    // Old password is dead, new password works on the correct portal.
    await expect(auth.login({ email, password: OLD_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    const after = await auth.login({ email, password: NEW_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' });
    expect(after.user.id).toBe(adminId);
  });

  it('F-02: a pre-reset access token is revoked immediately by password reset', async () => {
    // resetPassword bumps users.auth_token_version; the middleware rejects
    // any access token whose version claim no longer matches (no fallback).
    const before = await auth.login({ email, password: NEW_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' });
    const rawToken = `test-reset-access-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await withTenantContext(superCtx, async (tx) => {
      await tx.passwordResetToken.create({
        data: { user_id: adminId, token_hash: await bcrypt.hash(rawToken, 10), expires_at: new Date(Date.now() + 3600_000) },
      });
    });
    await auth.resetPassword(rawToken, NEW_PASSWORD);
    const app = express();
    app.use(express.json());
    app.use(databaseContextMiddleware);
    app.use('/global', globalLogisticsRoutes);
    app.use(globalErrorHandler);
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test address');
    try {
      const res = await fetch(`http://127.0.0.1:${address.port}/global/NG/agents`, { headers: { Authorization: `Bearer ${before.accessToken}` } });
      expect(res.status).toBe(401);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });

  it('expired reset tokens are rejected', async () => {
    const rawToken = `test-reset-expired-${Date.now()}`;
    await withTenantContext(superCtx, async (tx) => {
      await tx.passwordResetToken.create({
        data: { user_id: adminId, token_hash: await bcrypt.hash(rawToken, 10), expires_at: new Date(Date.now() - 1000) },
      });
    });
    await expect(auth.resetPassword(rawToken, 'another-password-3')).rejects.toMatchObject({ code: 'INVALID_RESET_TOKEN' });
  });

  it('requesting a reset is enumeration-safe and supersedes earlier tokens', async () => {
    const msg = await auth.requestPasswordReset(email);
    expect(msg).toMatch(/If an account with that email exists/);
    const ghost = await auth.requestPasswordReset(`ghost-${Date.now()}@example.test`);
    expect(ghost).toBe(msg);
    const live = await withTenantContext(superCtx, (tx) => tx.passwordResetToken.count({ where: { user_id: adminId, is_used: false, expires_at: { gt: new Date() } } }));
    expect(live).toBe(1);
  });

  it('suspension immediately blocks existing access tokens, refresh and login', async () => {
    const session = await auth.login({ email, password: NEW_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' });
    await withTenantContext(superCtx, (tx) => tx.user.update({ where: { id: adminId }, data: { account_status: 'SUSPENDED' } }));
    try {
      await expect(auth.login({ email, password: NEW_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' })).rejects.toMatchObject({ code: 'ACCOUNT_INACTIVE' });
      await expect(auth.refreshTokens(session.refreshToken)).rejects.toMatchObject({ statusCode: 401 });

      const app = express();
      app.use(express.json());
      app.use(databaseContextMiddleware);
      app.use('/global', globalLogisticsRoutes);
      app.use(globalErrorHandler);
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No test address');
      try {
        const res = await fetch(`http://127.0.0.1:${address.port}/global/NG/agents`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
        expect(res.status).toBe(401);
      } finally {
        await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
      }
    } finally {
      await withTenantContext(superCtx, (tx) => tx.user.update({ where: { id: adminId }, data: { account_status: 'ACTIVE' } }));
    }
  });

  it('F-02: revocation is consistent across application instances (no token cache)', async () => {
    const session = await auth.login({ email, password: NEW_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' });
    const start = async () => {
      const app = express();
      app.use(express.json());
      app.use(databaseContextMiddleware);
      app.use('/global', globalLogisticsRoutes);
      app.use(globalErrorHandler);
      const server = app.listen(0, '127.0.0.1');
      await new Promise<void>((resolve) => server.once('listening', resolve));
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No test address');
      return { server, base: `http://127.0.0.1:${address.port}` };
    };
    const a = await start();
    const b = await start();
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    try {
      expect((await fetch(`${a.base}/global/NG/agents`, { headers })).status).toBe(200);
      expect((await fetch(`${b.base}/global/NG/agents`, { headers })).status).toBe(200);
      const rawToken = `test-reset-multi-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await withTenantContext(superCtx, async (tx) => {
        await tx.passwordResetToken.create({
          data: { user_id: adminId, token_hash: await bcrypt.hash(rawToken, 10), expires_at: new Date(Date.now() + 3600_000) },
        });
      });
      await auth.resetPassword(rawToken, NEW_PASSWORD);
      // Both independent instances reject the old token immediately.
      expect((await fetch(`${a.base}/global/NG/agents`, { headers })).status).toBe(401);
      expect((await fetch(`${b.base}/global/NG/agents`, { headers })).status).toBe(401);
      // A legacy token with no version claim is also rejected everywhere.
      const { signAccessToken } = await import('../src/utils/token.js');
      const legacy = signAccessToken({ tokenVersion: 0, userId: adminId, roleId: 0, roleName: 'LOGISTICS_COUNTRY_ADMIN', email });
      expect((await fetch(`${b.base}/global/NG/agents`, { headers: { Authorization: `Bearer ${legacy}` } })).status).toBe(401);
    } finally {
      for (const inst of [a, b]) await new Promise<void>((resolve, reject) => inst.server.close((err) => (err ? reject(err) : resolve())));
    }
  });

  it('role demotion takes effect on the next request (DB role wins over token claim)', async () => {
    const session = await auth.login({ email, password: NEW_PASSWORD, portal: 'LOGISTICS_COUNTRY_ADMIN' });
    const app = express();
    app.use(express.json());
    app.use(databaseContextMiddleware);
    app.use('/global', globalLogisticsRoutes);
    app.use(globalErrorHandler);
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test address');
    const base = `http://127.0.0.1:${address.port}`;
    const headers = { Authorization: `Bearer ${session.accessToken}` };
    try {
      expect((await fetch(`${base}/global/NG/agents`, { headers })).status).toBe(200);
      await withTenantContext(superCtx, async (tx) => {
        const customer = await tx.role.upsert({ where: { name: 'CUSTOMER' }, create: { id: 9001, name: 'CUSTOMER' }, update: {} });
        await tx.user.update({ where: { id: adminId }, data: { role_id: customer.id } });
      });
      // Same token, demoted DB role: registry access must disappear.
      expect((await fetch(`${base}/global/NG/agents`, { headers })).status).toBe(403);
    } finally {
      await withTenantContext(superCtx, async (tx) => {
        const role = await tx.role.findUnique({ where: { name: 'LOGISTICS_COUNTRY_ADMIN' } });
        await tx.user.update({ where: { id: adminId }, data: { role_id: role!.id } });
      });
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });
});
