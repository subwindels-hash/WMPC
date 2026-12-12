import { beforeAll, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { withTenantContext, type RequestContext } from '../src/config/database.js';
import { hashPassword } from '../src/utils/hash.js';
import * as auth from '../src/services/auth.service.js';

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
const enabled = process.env.WMPC_RUN_DB_TESTS === '1';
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
async function makeUser(label: string): Promise<{ id: number; email: string }> {
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const email = `${label}-${tag}@example.test`;
  return withTenantContext(superCtx, async (tx) => {
    const role = await tx.role.upsert({ where: { name: 'CUSTOMER' }, create: { name: 'CUSTOMER' }, update: {} });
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

async function liveTokens(userId: number, purpose: string) {
  return withTenantContext(superCtx, (tx) =>
    tx.passwordResetToken.findMany({
      where: { user_id: userId, purpose, is_used: false },
      select: { id: true, purpose: true, is_used: true },
    }),
  );
}

describe.skipIf(!enabled)('email verification (real PostgreSQL)', () => {
  let userId: number;
  let email: string;

  beforeAll(async () => {
    const user = await makeUser('verify-flow');
    userId = user.id;
    email = user.email;
  });

  it('issueEmailVerification writes exactly one live verification token', async () => {
    const issued = await auth.issueEmailVerification(userId);
    expect(issued).toBe(true);

    const live = await liveTokens(userId, VERIFY);
    expect(live).toHaveLength(1);
    expect(live[0].purpose).toBe(VERIFY);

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

  it('rejects an expired verification token', async () => {
    const user = await makeUser('verify-expired');
    const raw = randomBytes(32).toString('hex');
    await seedToken(user.id, VERIFY, raw, -1000); // already expired
    await expect(auth.verifyEmail(raw)).rejects.toMatchObject({ code: 'INVALID_VERIFICATION_TOKEN' });
  });
});

describe.skipIf(!enabled)('shared token table: per-purpose isolation', () => {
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
