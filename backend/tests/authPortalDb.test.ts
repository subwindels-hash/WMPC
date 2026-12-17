import http from 'node:http';
import express from 'express';
import jwt from 'jsonwebtoken';
import { generateSync } from 'otplib';
import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { login, loginWithTwoFactor, refreshTokens, logout } from '../src/services/auth.service.js';
import { generateSecret } from '../src/services/twoFactor.service.js';
import { hashPassword } from '../src/utils/hash.js';
import { signAccessToken } from '../src/utils/token.js';
import { env } from '../src/config/env.js';
import { authenticate } from '../src/middleware/auth.middleware.js';
import { requireRoles } from '../src/middleware/rbac.middleware.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import type { AuthPortal } from '../src/services/authPortal.service.js';

/**
 * Live portal-separation integration: real users, real passwords, real
 * sessions against PostgreSQL (WMPC_RUN_DB_TESTS=1). Complements the pure
 * matrix in authPortal.test.ts.
 */
const db = tenantPrisma();
const tag = `portal-${uniq()}`;
const PASSWORD = 'PortalTest@2024';
const userIds: number[] = [];
const byRole: Record<string, number> = {};
const emailsById = new Map<number, string>();
let server: http.Server, base: string;
let suspendedId: number, profilelessVendorId: number, twoFactorId: number, twoFactorSecret: string;

async function makeUser(roleName: string, overrides: Record<string, unknown> = {}) {
  await db.tenant.upsert({ where: { id: 1 }, update: {}, create: { id: 1, name: 'Default', slug: 'default' } });
  const role = await db.role.upsert({ where: { name: roleName }, update: {}, create: { name: roleName, description: roleName } });
  const user = await db.user.create({
    data: {
      tenant_id: 1,
      email: `${tag}-${roleName.toLowerCase()}-${userIds.length}@example.test`,
      password_hash: await hashPassword(PASSWORD),
      first_name: 'Portal',
      last_name: roleName,
      role_id: role.id,
      account_status: 'ACTIVE',
      email_verified: true,
      ...overrides,
    },
  });
  userIds.push(user.id);
  emailsById.set(user.id, user.email);
  return user.id;
}

async function request(path: string, token?: string) {
  const response = await fetch(`${base}${path}`, { headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'x-tenant-id': '1' } });
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

describeDb('strict role-based portal separation (live auth service)', () => {
  beforeAllDb(async () => {
    for (const roleName of ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'DELIVERY']) {
      byRole[roleName] = await makeUser(roleName);
      if (roleName === 'VENDOR') {
        await db.vendorProfile.create({ data: { tenant_id: 1, user_id: byRole[roleName], business_name: `${tag} Store`, vendor_type: 'GENERAL', what_are_you_selling: 'Fixtures' } });
      }
    }
    suspendedId = await makeUser('CUSTOMER', { account_status: 'SUSPENDED' });
    profilelessVendorId = await makeUser('VENDOR');
    const secret = generateSecret(`${tag}-2fa@example.test`);
    twoFactorSecret = secret.secret;
    twoFactorId = await makeUser('CUSTOMER', { two_factor_enabled: true, two_factor_secret: secret.secret });

    const app = express();
    app.use(express.json()); app.use(tenantMiddleware); app.use(databaseContextMiddleware);
    app.get('/customer-only', authenticate, requireRoles('CUSTOMER'), (_req, res) => res.json({ ok: true }));
    app.get('/vendor-only', authenticate, requireRoles('VENDOR'), (_req, res) => res.json({ ok: true }));
    app.get('/super-only', authenticate, requireRoles('SUPER_ADMIN'), (_req, res) => res.json({ ok: true }));
    app.use(globalErrorHandler);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });

  afterAllDb(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await db.refreshToken.deleteMany({ where: { user_id: { in: userIds } } });
    await db.loginActivity.deleteMany({ where: { user_id: { in: userIds } } });
    await db.vendorProfile.deleteMany({ where: { user_id: { in: userIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  });

  itDb('allows every role through its own portal with a real session', async () => {
    for (const roleName of Object.keys(byRole)) {
      const email = emailsById.get(byRole[roleName]) as string;
      const result = await login({ email, password: PASSWORD, portal: roleName as AuthPortal });
      expect(result.user.roleName, roleName).toBe(roleName);
      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
    }
  });

  itDb('denies the full off-diagonal matrix with PORTAL_ROLE_MISMATCH and no tokens', async () => {
    const portals: AuthPortal[] = ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'DELIVERY'];
    for (const roleName of Object.keys(byRole)) {
      const email = emailsById.get(byRole[roleName]) as string;
      for (const portal of portals) {
        if (portal === roleName) continue;
        await expect(login({ email, password: PASSWORD, portal }), `${roleName} via ${portal}`)
          .rejects.toMatchObject({ statusCode: 403, code: 'PORTAL_ROLE_MISMATCH' });
      }
    }
  });

  itDb('wrong password and unknown email stay generic (no portal or existence leak)', async () => {
    const email = emailsById.get(byRole.CUSTOMER) as string;
    await expect(login({ email, password: 'WrongPassword@1', portal: 'CUSTOMER' })).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
    await expect(login({ email: `${tag}-nobody@example.test`, password: PASSWORD, portal: 'VENDOR' })).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
    // Even on the wrong portal, a bad password reveals nothing about portals.
    await expect(login({ email, password: 'WrongPassword@1', portal: 'ADMIN' })).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
  });

  itDb('suspended accounts are denied even on their correct portal', async () => {
    const email = emailsById.get(suspendedId) as string;
    await expect(login({ email, password: PASSWORD, portal: 'CUSTOMER' })).rejects.toMatchObject({ statusCode: 403, code: 'ACCOUNT_INACTIVE' });
    expect(suspendedId).toBeGreaterThan(0);
  });

  itDb('vendor portal requires an actual vendor profile, not just the role', async () => {
    const email = emailsById.get(profilelessVendorId) as string;
    expect(profilelessVendorId).toBeGreaterThan(0);
    await expect(login({ email, password: PASSWORD, portal: 'VENDOR' })).rejects.toMatchObject({ statusCode: 403, code: 'VENDOR_PROFILE_REQUIRED' });
  });

  itDb('2FA completion re-checks the portal (wrong portal cannot finish login)', async () => {
    const email = emailsById.get(twoFactorId) as string;
    const challenge = await login({ email, password: PASSWORD, portal: 'CUSTOMER' }) as unknown as { twoFactorRequired: boolean };
    expect(challenge.twoFactorRequired).toBe(true);
    const code = generateSync({ secret: twoFactorSecret });
    await expect(loginWithTwoFactor({ userId: twoFactorId, token: code, portal: 'ADMIN' })).rejects.toMatchObject({ statusCode: 403, code: 'PORTAL_ROLE_MISMATCH' });
    const completed = await loginWithTwoFactor({ userId: twoFactorId, token: code, portal: 'CUSTOMER' });
    expect(completed.accessToken).toBeTruthy();
  });

  itDb('wrong-portal password login issues no 2FA challenge either', async () => {
    const email = emailsById.get(twoFactorId) as string;
    await expect(login({ email, password: PASSWORD, portal: 'VENDOR' })).rejects.toMatchObject({ code: 'PORTAL_ROLE_MISMATCH' });
  });

  itDb('forged JWT role claims are ignored — the database role governs routes', async () => {
    // A customer token CLAIMING SUPER_ADMIN (signed with the real secret,
    // as if leaked/edited) must not open staff routes, and must still work
    // as what the account actually is.
    const forged = signAccessToken({ tokenVersion: 0, userId: byRole.CUSTOMER, email: 'forged@example.test', roleId: 9999, roleName: 'SUPER_ADMIN' });
    expect((await request('/super-only', forged)).status).toBe(403);
    expect((await request('/customer-only', forged)).status).toBe(200);
    // No token and garbage tokens are rejected outright.
    expect((await request('/customer-only')).status).toBe(401);
    expect((await request('/customer-only', 'not-a-token')).status).toBe(401);
  });

  itDb('expired access tokens are rejected', async () => {
    const expired = jwt.sign({ userId: byRole.CUSTOMER, email: 'x@example.test', roleId: 1, roleName: 'CUSTOMER', aud: 'wmpc-api', iss: 'wmpc' }, env.JWT_ACCESS_SECRET, { expiresIn: -10 });
    expect((await request('/customer-only', expired)).status).toBe(401);
  });

  itDb('role changes after issuance take effect on existing tokens', async () => {
    const email = emailsById.get(byRole.CUSTOMER) as string;
    const session = await login({ email, password: PASSWORD, portal: 'CUSTOMER' });
    expect((await request('/customer-only', session.accessToken)).status).toBe(200);
    const vendorRole = await db.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
    const customerRole = await db.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    await db.user.update({ where: { id: byRole.CUSTOMER }, data: { role_id: vendorRole.id } });
    try {
      expect((await request('/customer-only', session.accessToken)).status).toBe(403);
      expect((await request('/vendor-only', session.accessToken)).status).toBe(200);
    } finally {
      await db.user.update({ where: { id: byRole.CUSTOMER }, data: { role_id: customerRole.id } });
    }
  });

  itDb('suspension revokes access for refresh and existing routes', async () => {
    const email = emailsById.get(byRole.DELIVERY) as string;
    const session = await login({ email, password: PASSWORD, portal: 'DELIVERY' });
    await db.user.update({ where: { id: byRole.DELIVERY }, data: { account_status: 'SUSPENDED' } });
    try {
      await expect(refreshTokens(session.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
      expect((await request('/customer-only', session.accessToken)).status).toBe(401);
    } finally {
      await db.user.update({ where: { id: byRole.DELIVERY }, data: { account_status: 'ACTIVE' } });
    }
  });

  itDb('logout revokes the refresh token (revoked sessions cannot rotate)', async () => {
    const email = emailsById.get(byRole.VENDOR) as string;
    const session = await login({ email, password: PASSWORD, portal: 'VENDOR' });
    await logout(byRole.VENDOR, session.refreshToken);
    await expect(refreshTokens(session.refreshToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });
  });

  itDb('public registration schema still cannot mint staff roles', async () => {
    const { registerSchema, bootstrapSuperAdminSchema } = await import('../src/controllers/auth.controller.js');
    const base = { email: 'x@example.test', password: 'password123', firstName: 'X', lastName: 'Y' };
    for (const roleName of ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN']) {
      expect(registerSchema.safeParse({ ...base, roleName }).success).toBe(false);
    }
    expect(bootstrapSuperAdminSchema.safeParse({ ...base, bootstrapFirstSuperAdmin: true }).success).toBe(true);
  });
});
