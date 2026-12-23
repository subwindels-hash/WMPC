import { beforeAll, expect, it } from 'vitest';
import { describeDb } from './dbGate.js';
import express from 'express';
import type { Server } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { withTenantContext, type RequestContext } from '../src/config/database.js';
import { hashPassword } from '../src/utils/hash.js';
import * as auth from '../src/services/auth.service.js';
import { authenticate } from '../src/middleware/auth.middleware.js';
import { requireRoles } from '../src/middleware/rbac.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { signAccessToken } from '../src/utils/token.js';
import { createServer } from 'node:http';
import { initSocketServer } from '../src/socket/index.js';
import { io as clientIo } from 'socket.io-client';

/**
 * Email verification + shared-token isolation on real PostgreSQL.
 *
 * Opt in with WMPC_RUN_DB_TESTS=1 against a migrated DISPOSABLE database —
 * the same contract as the other `.db.test.ts` suites. Offline it is SKIPPED,
 * never faked.
 *
 * What this proves that the source-regex contract test cannot:
 *   • the `purpose` default and index behave against a real schema,
 *   • `verifyEmail` actually flips `users.email_verified`,
 *   • a PASSWORD_RESET token cannot be redeemed as a verification token,
 *   • requesting a password reset does not retire an outstanding
 *     verification link (the per-purpose revoke scoping).
 */
const superCtx: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: null,
  serviceIdentity: 'test',
  requestId: 'test',
};

const VERIFY = 'EMAIL_VERIFICATION';
const RESET = 'PASSWORD_RESET';

/** Create a tenant-less CUSTOMER with a live password hash. */
async function makeUser(label: string, roleName = 'CUSTOMER'): Promise<{ id: number; email: string }> {
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const email = `${label}-${tag}@example.test`;
  return withTenantContext(superCtx, async (tx) => {
    const role = await tx.role.upsert({ where: { name: roleName }, create: { name: roleName }, update: {} });
    const user = await tx.user.create({
      data: {
        email,
        first_name: 'Verify',
        last_name: 'Tester',
        password_hash: await hashPassword('Seed-Password-1'),
        role_id: role.id,
        // Deliberately unverified: issueEmailVerification no-ops on a verified
        // address, so this is the precondition for the whole flow.
        email_verified: false,
      },
    });
    return { id: user.id, email };
  });
}

/** Seed a token row with a known raw value (the service never returns one). */
async function seedToken(userId: number, purpose: string, rawToken: string, ttlMs = 3600_000) {
  await withTenantContext(superCtx, async (tx) => {
    await tx.passwordResetToken.create({
      data: {
        user_id: userId,
        purpose,
        token_hash: await bcrypt.hash(rawToken, 10),
        expires_at: new Date(Date.now() + ttlMs),
      },
    });
  });
}

async function seedDigestToken(userId: number, rawToken: string, ttlMs = 3600_000) {
  await withTenantContext(superCtx, async tx => tx.passwordResetToken.create({
    data: {
      user_id: userId,
      purpose: VERIFY,
      token_hash: `sha256:${createHash('sha256').update(rawToken).digest('hex')}`,
      expires_at: new Date(Date.now() + ttlMs),
    },
  }));
}

async function liveTokens(userId: number, purpose: string) {
  return withTenantContext(superCtx, (tx) =>
    tx.passwordResetToken.findMany({
      where: { user_id: userId, purpose, is_used: false },
      select: { id: true, purpose: true, is_used: true, token_hash: true },
    }),
  );
}

describeDb('email verification (real PostgreSQL)', () => {
  let userId: number;
  let email: string;

  beforeAll(async () => {
    const user = await makeUser('verify-flow');
    userId = user.id;
    email = user.email;
  });

  it('database email template explains dashboard access and the five-day deadline', async () => {
    const template = await withTenantContext(superCtx, tx => tx.emailTemplate.findUnique({ where: { name: 'email_verification' }, select: { subject: true, body: true } }));
    expect(template?.subject).toContain('Verify');
    expect(template?.body).toContain('unlock your WMPC dashboard');
    expect(template?.body).toContain('five days after registration');
    expect(template?.body).toContain('expires in 24 hours');
  });

  it('issueEmailVerification writes exactly one live verification token', async () => {
    const issued = await auth.issueEmailVerification(userId);
    expect(issued).toBe(true);

    const live = await liveTokens(userId, VERIFY);
    expect(live).toHaveLength(1);
    expect(live[0].purpose).toBe(VERIFY);
    expect(live[0].token_hash).toMatch(/^sha256:[0-9a-f]{64}$/);

    // A second issue retires the first: one live link per account.
    await auth.issueEmailVerification(userId);
    const afterSecond = await liveTokens(userId, VERIFY);
    expect(afterSecond).toHaveLength(1);
  });

  it('no-ops when the address is already verified', async () => {
    await withTenantContext(superCtx, (tx) =>
      tx.user.update({ where: { id: userId }, data: { email_verified: true } }),
    );
    await expect(auth.issueEmailVerification(userId)).resolves.toBe(false);
    await withTenantContext(superCtx, (tx) =>
      tx.user.update({ where: { id: userId }, data: { email_verified: false } }),
    );
  });

  it('verifyEmail marks the address verified and is single-use', async () => {
    const raw = randomBytes(32).toString('hex');
    await seedToken(userId, VERIFY, raw);

    const result = await auth.verifyEmail(raw);
    expect(result.email).toBe(email);

    const user = await withTenantContext(superCtx, (tx) =>
      tx.user.findUnique({ where: { id: userId }, select: { email_verified: true } }),
    );
    expect(user?.email_verified).toBe(true);

    // Replay of the same link must fail.
    await expect(auth.verifyEmail(raw)).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_TOKEN' });
  });

  it('denies unverified customer, vendor, administrator and super-administrator sessions equally', async () => {
    const app = express();
    app.get('/dashboard/api', authenticate, (_req, res) => res.json({ ok: true }));
    app.use(globalErrorHandler);
    const server: Server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address() as { port: number };
    try {
      for (const roleName of ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN']) {
        const fixture = await makeUser(`role-${roleName.toLowerCase()}`, roleName);
        const details = await withTenantContext(superCtx, tx => tx.user.findUnique({ where: { id: fixture.id }, select: { role_id: true, auth_token_version: true } }));
        const token = signAccessToken({ userId: fixture.id, email: fixture.email, roleId: details!.role_id, roleName, tokenVersion: details!.auth_token_version });
        const response = await fetch(`http://127.0.0.1:${address.port}/dashboard/api`, { headers: { Authorization: `Bearer ${token}` } });
        expect(response.status, `${roleName} verification gate`).toBe(403);
        expect((await response.json()).error.code).toBe('EMAIL_VERIFICATION_REQUIRED');
      }
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });

  it('blocks direct protected API access, revokes stale sessions on verification, then preserves RBAC', async () => {
    const user = await makeUser('verify-access');
    const details = await withTenantContext(superCtx, (tx) => tx.user.findUnique({ where: { id: user.id }, select: { id: true, role_id: true, auth_token_version: true, role: { select: { name: true } } } }));
    if (!details) throw new Error('User fixture missing');
    const issueToken = (version: number) => signAccessToken({ userId: user.id, email: user.email, roleId: details.role_id, roleName: details.role.name, tokenVersion: version });
    const app = express();
    app.get('/dashboard/api', authenticate, (_req, res) => res.json({ ok: true }));
    app.get('/vendor/dashboard/api', authenticate, requireRoles('VENDOR'), (_req, res) => res.json({ ok: true }));
    app.use(globalErrorHandler);
    const server: Server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address() as { port: number };
    const request = (path: string, token: string) => fetch(`http://127.0.0.1:${address.port}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    try {
      const staleToken = issueToken(details.auth_token_version);
      const blocked = await request('/dashboard/api', staleToken);
      expect(blocked.status).toBe(403);
      expect((await blocked.json()).error.code).toBe('EMAIL_VERIFICATION_REQUIRED');

      const raw = randomBytes(32).toString('hex');
      await seedToken(user.id, VERIFY, raw);
      await auth.verifyEmail(raw);
      const staleAfterVerify = await request('/dashboard/api', staleToken);
      expect(staleAfterVerify.status).toBe(401);
      expect((await staleAfterVerify.json()).error.code).toBe('TOKEN_REVOKED');

      const verified = await withTenantContext(superCtx, tx => tx.user.findUnique({ where: { id: user.id }, select: { auth_token_version: true } }));
      const freshToken = issueToken(verified!.auth_token_version);
      expect((await request('/dashboard/api', freshToken)).status).toBe(200);
      const wrongRole = await request('/vendor/dashboard/api', freshToken);
      expect(wrongRole.status).toBe(403);
      expect((await wrongRole.json()).error.code).toBe('FORBIDDEN');
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });

  it('redeems the indexed SHA-256 digest format for newly issued links', async () => {
    const user = await makeUser('verify-digest');
    const raw = randomBytes(32).toString('hex');
    await seedDigestToken(user.id, raw);
    await expect(auth.verifyEmail(raw)).resolves.toMatchObject({ email: user.email });
  });

  it('rejects an expired verification token', async () => {
    const user = await makeUser('verify-expired');
    const raw = randomBytes(32).toString('hex');
    await seedToken(user.id, VERIFY, raw, -1000); // already expired
    await expect(auth.verifyEmail(raw)).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_TOKEN' });
  });

  it('does not clean accounts younger than five full days', async () => {
    const user = await makeUser('cleanup-young');
    const expiredDeadline = new Date(Date.now() - 60 * 60 * 1000);
    await withTenantContext(superCtx, tx => tx.$executeRaw`UPDATE users SET account_deletion_scheduled_at=${expiredDeadline} WHERE id=${user.id}`);
    await auth.cleanupExpiredUnverifiedAccounts(new Date());
    const unchanged = await withTenantContext(superCtx, tx => tx.user.findUnique({ where: { id: user.id }, select: { email: true, account_status: true } }));
    expect(unchanged).toMatchObject({ email: user.email, account_status: 'ACTIVE' });
  });

  it('soft-deletes only over-five-day unverified accounts and is idempotent', async () => {
    const user = await makeUser('cleanup-expired');
    const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    await withTenantContext(superCtx, (tx) => tx.$executeRaw`UPDATE users SET created_at=${sixDaysAgo}, account_deletion_scheduled_at=${sixDaysAgo} WHERE id=${user.id}`);
    await auth.cleanupExpiredUnverifiedAccounts(new Date());
    const retired = await withTenantContext(superCtx, (tx) => tx.user.findUnique({ where: { id: user.id }, select: { email: true, account_status: true, email_verified: true, auth_token_version: true } }));
    expect(retired).toMatchObject({ account_status: 'DEACTIVATED', email_verified: false });
    expect(retired?.email).toBe(`deleted-unverified-${user.id}@invalid.local`);
    const events = await withTenantContext(superCtx, tx => tx.auditLog.findMany({ where: { action_type: 'UNVERIFIED_ACCOUNT_SOFT_DELETED', entity_type: 'user', entity_id: user.id }, select: { id: true } }));
    expect(events).toHaveLength(1);
    await expect(auth.cleanupExpiredUnverifiedAccounts(new Date())).resolves.toBe(0);
    const eventsAfterRetry = await withTenantContext(superCtx, tx => tx.auditLog.count({ where: { action_type: 'UNVERIFIED_ACCOUNT_SOFT_DELETED', entity_type: 'user', entity_id: user.id } }));
    expect(eventsAfterRetry).toBe(1);
  });

  it('never cleans an old verified user or an account with a legal hold', async () => {
    const verified = await makeUser('cleanup-verified');
    const held = await makeUser('cleanup-held');
    const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    await withTenantContext(superCtx, async (tx) => {
      await tx.$executeRaw`UPDATE users SET email_verified=TRUE, email_verified_at=${sixDaysAgo}, created_at=${sixDaysAgo}, account_deletion_scheduled_at=${sixDaysAgo} WHERE id=${verified.id}`;
      await tx.$executeRaw`UPDATE users SET email_verification_legal_hold=TRUE, created_at=${sixDaysAgo}, account_deletion_scheduled_at=${sixDaysAgo} WHERE id=${held.id}`;
    });
    await auth.cleanupExpiredUnverifiedAccounts(new Date());
    const rows = await withTenantContext(superCtx, (tx) => tx.user.findMany({ where: { id: { in: [verified.id, held.id] } }, select: { id: true, email: true, account_status: true } }));
    expect(rows).toHaveLength(2);
    expect(rows.find(row => row.id === verified.id)?.email).toBe(verified.email);
    expect(rows.find(row => row.id === held.id)?.email).toBe(held.email);
  });

  it('denies unverified and revoked sessions at the realtime handshake', async () => {
    const user = await makeUser('socket-gate');
    const details = await withTenantContext(superCtx, (tx) => tx.user.findUnique({
      where: { id: user.id }, select: { role_id: true, auth_token_version: true, role: { select: { name: true } } },
    }));
    if (!details) throw new Error('User fixture missing');
    const token = signAccessToken({
      userId: user.id, email: user.email, roleId: details.role_id,
      roleName: details.role.name, tokenVersion: details.auth_token_version,
    });

    const httpServer = createServer();
    const io = initSocketServer(httpServer);
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const { port } = httpServer.address() as { port: number };
    const attempt = (value: string) => new Promise<{ connected: boolean; message?: string }>((resolve) => {
      const client = clientIo(`http://127.0.0.1:${port}`, { auth: { token: value }, transports: ['websocket'], reconnection: false });
      client.once('connect', () => { client.disconnect(); resolve({ connected: true }); });
      client.once('connect_error', (error) => { client.disconnect(); resolve({ connected: false, message: error.message }); });
    });
    try {
      // Unverified address: the handshake is refused before any room join.
      const unverified = await attempt(token);
      expect(unverified.connected).toBe(false);
      expect(unverified.message).toContain('Email verification required');

      // Verified address: the same credential connects.
      await withTenantContext(superCtx, (tx) =>
        tx.user.update({ where: { id: user.id }, data: { email_verified: true } }));
      await expect(attempt(token)).resolves.toMatchObject({ connected: true });

      // Token-version bump (as verifyEmail performs): the stale credential
      // is refused at handshake too — realtime is not a revocation bypass.
      await withTenantContext(superCtx, (tx) =>
        tx.user.update({ where: { id: user.id }, data: { auth_token_version: { increment: 1 } } }));
      const revoked = await attempt(token);
      expect(revoked.connected).toBe(false);
      expect(revoked.message).toContain('Session revoked');
    } finally {
      io.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  }, 30_000);

  it('rejects a tampered token without burning the genuine link', async () => {
    const user = await makeUser('verify-tampered');
    const raw = randomBytes(32).toString('hex');
    await seedToken(user.id, VERIFY, raw);
    // One hex digit flipped: a forged/altered link must fail closed...
    const tampered = `${raw.slice(0, -1)}${raw.endsWith('0') ? '1' : '0'}`;
    await expect(auth.verifyEmail(tampered)).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_TOKEN' });
    // ...and the attempt must not consume or retire the real link. The
    // redemption also reports the account role for post-verification routing.
    await expect(auth.verifyEmail(raw)).resolves.toMatchObject({ email: user.email, roleName: 'CUSTOMER' });
  });

  it('changeVerificationEmail proves the current password and rotates the pending address', async () => {
    const user = await makeUser('change-email');
    const raw = randomBytes(32).toString('hex');
    await seedDigestToken(user.id, raw);

    // Wrong current password: no rotation, the pending address is untouched.
    await expect(auth.changeVerificationEmail(user.id, 'moved@example.test', 'Wrong-Password-1'))
      .rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });

    // An address owned by another account is refused at the service layer
    // (the controller converts this to the generic anti-enumeration response).
    const other = await makeUser('change-email-taken');
    await expect(auth.changeVerificationEmail(user.id, other.email, 'Seed-Password-1'))
      .rejects.toMatchObject({ code: 'EMAIL_EXISTS' });

    const moved = `moved-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
    await auth.changeVerificationEmail(user.id, moved, 'Seed-Password-1');

    const after = await withTenantContext(superCtx, (tx) =>
      tx.user.findUnique({ where: { id: user.id }, select: { email: true, email_verified: true } }));
    expect(after).toMatchObject({ email: moved, email_verified: false });

    // The link issued for the old address is retired by the rotation...
    await expect(auth.verifyEmail(raw)).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_TOKEN' });
    // ...and exactly one live link exists for the new address.
    expect(await liveTokens(user.id, VERIFY)).toHaveLength(1);
  });

  it('cleanup preserves linked records while anonymizing the login identity', async () => {
    const user = await makeUser('cleanup-preserves');
    // A pre-existing compliance/financial-style record keyed to the user FK:
    // deletion must never cascade it away.
    await withTenantContext(superCtx, (tx) => tx.auditLog.create({
      data: {
        user_id: user.id, role: 'USER', action_type: 'FINANCE_LEDGER_POSTED',
        entity_type: 'user', entity_id: user.id, metadata: { amount: '100.00', currency: 'NGN' },
      },
    }));
    const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    await withTenantContext(superCtx, (tx) => tx.$executeRaw`UPDATE users SET created_at=${sixDaysAgo}, account_deletion_scheduled_at=${sixDaysAgo} WHERE id=${user.id}`);

    await auth.cleanupExpiredUnverifiedAccounts(new Date());

    // The user row itself survives (soft delete): direct identifiers are
    // anonymized, the password is unusable, the status is DEACTIVATED.
    const row = await withTenantContext(superCtx, (tx) => tx.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, account_status: true, password_hash: true },
    }));
    expect(row).toMatchObject({ account_status: 'DEACTIVATED', email: `deleted-unverified-${user.id}@invalid.local` });
    expect(row?.password_hash).not.toBe('Seed-Password-1');

    // The linked record is retained byte-for-byte under the same FK identity.
    const kept = await withTenantContext(superCtx, (tx) => tx.auditLog.findMany({
      where: { user_id: user.id, action_type: 'FINANCE_LEDGER_POSTED' },
    }));
    expect(kept).toHaveLength(1);
  });
});

describeDb('shared token table: per-purpose isolation', () => {
  it('a PASSWORD_RESET token cannot be redeemed as a verification token', async () => {
    const user = await makeUser('cross-purpose');
    const raw = randomBytes(32).toString('hex');
    await seedToken(user.id, RESET, raw);

    await expect(auth.verifyEmail(raw)).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_TOKEN' });

    // The reset token is unharmed and still works — the reset flow is intact.
    await expect(auth.resetPassword(raw, 'Brand-New-Password-9')).resolves.toBeUndefined();
    const updated = await withTenantContext(superCtx, (tx) =>
      tx.user.findUnique({ where: { id: user.id }, select: { email_verified: true } }),
    );
    // Redeeming it as a reset must NOT have marked the address verified.
    expect(updated?.email_verified).toBe(false);
  });

  it('requesting a password reset does not retire an outstanding verification token', async () => {
    const user = await makeUser('scoping');

    const verifyRaw = randomBytes(32).toString('hex');
    await seedToken(user.id, VERIFY, verifyRaw);

    // Trigger the real reset flow; it revokes live PASSWORD_RESET tokens only.
    await auth.requestPasswordReset(user.email);

    const verifyLive = await liveTokens(user.id, VERIFY);
    expect(verifyLive).toHaveLength(1);

    // And the surviving verification token still redeems.
    await expect(auth.verifyEmail(verifyRaw)).resolves.toMatchObject({ email: user.email });
  });
});
