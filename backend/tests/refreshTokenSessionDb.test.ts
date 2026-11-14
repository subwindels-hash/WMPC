/**
 * Refresh-token session security against real PostgreSQL (WMPC_RUN_DB_TESTS=1).
 *
 * Regression for the bcrypt 72-byte truncation defect: refresh JWTs were stored
 * as bcrypt hashes and matched by scanning, but bcrypt reads only the first 72
 * bytes and, for user ids of five or more digits, those bytes contain no
 * tokenId. Distinct sessions of one user therefore matched each other, so logout
 * could revoke the wrong session and a logged-out token could still rotate.
 *
 * The oracle for "the stored value" is an independent SHA-256 computed here, not
 * a production helper, so the tests pin the storage contract.
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { login, logout, refreshTokens } from '../src/services/auth.service.js';
import { hashPassword } from '../src/utils/hash.js';
import { signRefreshToken } from '../src/utils/token.js';

const db = tenantPrisma();
const tag = `rtok-${uniq()}`;
const PASSWORD = 'RefreshToken@2026';
const createdUserIds: number[] = [];

/**
 * `db.$transaction` binds to the raw client (the proxy only wraps model
 * methods), so FORCE-RLS GUCs never reach the transaction connection. The
 * migration tests must run at owner level (the migration SQL ALTERs and
 * GRANTs), so each raw transaction starts by binding a local SUPER_ADMIN +
 * tenant-1 session itself — SET LOCAL, so it dies with the rollback.
 */
async function bindTxGucs(tx: { $executeRawUnsafe: (sql: string) => Promise<unknown> }): Promise<void> {
  await tx.$executeRawUnsafe(
    `SELECT set_config('app.platform_role', 'SUPER_ADMIN', true),
            set_config('app.tenant_id', '1', true),
            set_config('app.user_id', '', true),
            set_config('app.tenant_role', '', true),
            set_config('app.service_identity', '', true)`,
  );
}
const MIGRATION_SQL = readFileSync(
  new URL('../prisma/migrations/20261105100000_refresh_token_sha256_lookup/migration.sql', import.meta.url),
  'utf8',
);

// The migration re-runs over the whole table. On a populated table it can exceed Prisma's
// 5 s default interactive-transaction timeout (P2028), which fails the test for a reason that is
// about data size, not behaviour. The timeout only lengthens the rollback-only transaction;
// every assertion is unchanged.
const MIGRATION_TX_OPTIONS = { timeout: 120_000, maxWait: 10_000 };

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function makeCustomer(options: { id?: number } = {}) {
  await db.tenant.upsert({ where: { id: 1 }, update: {}, create: { id: 1, name: 'Default', slug: 'default' } });
  const role = await db.role.upsert({ where: { name: 'CUSTOMER' }, update: {}, create: { name: 'CUSTOMER', description: 'CUSTOMER' } });
  const user = await db.user.create({
    data: {
      ...(options.id ? { id: options.id } : {}),
      tenant_id: 1,
      email: `${tag}-${createdUserIds.length}@example.test`,
      password_hash: await hashPassword(PASSWORD),
      first_name: 'Refresh',
      last_name: 'Session',
      role_id: role.id,
      account_status: 'ACTIVE',
    },
  });
  createdUserIds.push(user.id);
  return user;
}

async function sessionFor(user: { id: number; email: string }) {
  return login({ email: user.email, password: PASSWORD, portal: 'CUSTOMER' });
}

/** A valid, server-signed refresh JWT for a user that was never stored. */
function unstoredRefreshToken(userId: number): string {
  return signRefreshToken({ userId, tokenId: randomUUID() });
}

describeDb('refresh-token sessions: exact-token identity (live auth service)', () => {
  beforeAllDb(async () => {});

  afterAllDb(async () => {
    await db.refreshToken.deleteMany({ where: { user_id: { in: createdUserIds } } });
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  });

  itDb('stores only a SHA-256 digest per session, never the refresh token itself', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const rows = await db.refreshToken.findMany({ where: { user_id: user.id }, select: { token_hash: true } });
    expect(rows.map((r) => r.token_hash)).toContain(sha256(session.refreshToken));
    expect(rows.map((r) => r.token_hash)).not.toContain(session.refreshToken);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.token_hash))).toBe(true);
  });

  itDb('logout revokes exactly the presented session while sibling sessions keep rotating', async () => {
    const user = await makeCustomer();
    const first = await sessionFor(user);
    const second = await sessionFor(user);
    const third = await sessionFor(user);

    await logout(user.id, second.refreshToken);

    await expect(refreshTokens(second.refreshToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });
    await expect(refreshTokens(first.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
    await expect(refreshTokens(third.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  itDb('a large user id cannot make logout revoke a sibling session (truncation regression)', async () => {
    // A 6-digit id pushes `tokenId` past bcrypt's 72-byte window, which is the
    // exact condition under which the old scan revoked the wrong session.
    const user = await makeCustomer({ id: 910000 + Math.floor(Math.random() * 80000) });
    expect(String(user.id).length).toBeGreaterThanOrEqual(5);
    const loggedOut = await sessionFor(user);
    const sibling = await sessionFor(user);

    await logout(user.id, loggedOut.refreshToken);

    await expect(refreshTokens(loggedOut.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
    await expect(refreshTokens(sibling.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  itDb('a rotated (already-used) refresh token cannot be used again', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const rotated = await refreshTokens(session.refreshToken);
    await expect(refreshTokens(session.refreshToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });
    await expect(refreshTokens(rotated.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  itDb('concurrent refreshes of one token: exactly one succeeds', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const results = await Promise.allSettled([refreshTokens(session.refreshToken), refreshTokens(session.refreshToken)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ statusCode: 401 });
  });

  itDb('legacy bcrypt-hashed rows are never accepted for refresh, even when bcrypt matches', async () => {
    const user = await makeCustomer();
    const legacyToken = unstoredRefreshToken(user.id);
    await db.refreshToken.create({
      data: { user_id: user.id, tenant_id: 1, token_hash: await bcrypt.hash(legacyToken, 10), expires_at: new Date(Date.now() + 86_400_000) },
    });
    await expect(refreshTokens(legacyToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });
  });

  itDb('an unstored token of the same large-id user cannot redeem a legacy row or a sibling session', async () => {
    const user = await makeCustomer({ id: 920000 + Math.floor(Math.random() * 80000) });
    const legacyIssued = unstoredRefreshToken(user.id);
    await db.refreshToken.create({
      data: { user_id: user.id, tenant_id: 1, token_hash: await bcrypt.hash(legacyIssued, 10), expires_at: new Date(Date.now() + 86_400_000) },
    });
    const sibling = await sessionFor(user);
    const neverIssued = unstoredRefreshToken(user.id);
    await expect(refreshTokens(neverIssued)).rejects.toMatchObject({ statusCode: 401 });
    await expect(refreshTokens(sibling.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  itDb('the migration is idempotent: a second run changes nothing and passes', async () => {
    const user = await makeCustomer();
    class Rollback extends Error {}
    let secondRunRevoked = -1;
    await db.$transaction(async (tx) => {
      await bindTxGucs(tx);
      await tx.refreshToken.create({ data: { user_id: user.id, tenant_id: 1, token_hash: await bcrypt.hash(unstoredRefreshToken(user.id), 10), expires_at: new Date(Date.now() + 86_400_000) } });
      // This test pins idempotency on a table the owner can see. The migration
      // deliberately fails on a FORCE table (row_security=off + FORCE — the
      // next test pins exactly that), so lift FORCE for the duration of this
      // rollback-only transaction; the DDL rolls back with everything else.
      await tx.$executeRawUnsafe('ALTER TABLE "refresh_tokens" NO FORCE ROW LEVEL SECURITY');
      await tx.$executeRawUnsafe(MIGRATION_SQL);
      await tx.$executeRawUnsafe(MIGRATION_SQL);
      secondRunRevoked = await tx.refreshToken.count({ where: { user_id: user.id, is_revoked: false } });
      throw new Rollback('rolled back');
    }, MIGRATION_TX_OPTIONS).catch((error) => { if (!(error instanceof Rollback)) throw error; });
    expect(secondRunRevoked).toBe(0);
  }, 120_000); // two full runs over a populated table; see MIGRATION_TX_OPTIONS

  itDb('one-time re-login: a legacy-only session is refused, a fresh sign-in restores rotation', async () => {
    const user = await makeCustomer();
    // What a pre-migration session looks like after the migration: a bcrypt row. The migration
    // revokes it; here it is live, which is the stricter case (the code must refuse it either way).
    const legacyToken = unstoredRefreshToken(user.id);
    await db.refreshToken.create({
      data: { user_id: user.id, tenant_id: 1, token_hash: await bcrypt.hash(legacyToken, 10), expires_at: new Date(Date.now() + 86_400_000) },
    });
    await expect(refreshTokens(legacyToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });

    // The user signs in again (the one-time re-login). The new session rotates normally, and the
    // old token stays refused afterwards.
    const fresh = await sessionFor(user);
    const rotated = await refreshTokens(fresh.refreshToken);
    expect(rotated.refreshToken).toBeTruthy();
    expect(rotated.refreshToken).not.toBe(fresh.refreshToken);
    await expect(refreshTokens(fresh.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
    await expect(refreshTokens(legacyToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });
  });

  itDb('the migration fails loudly, and does not report success, when refresh_tokens is FORCE RLS', async () => {
    const user = await makeCustomer();
    class Rollback extends Error {}
    let outcome: 'failed' | 'succeeded' = 'succeeded';
    await db.$transaction(async (tx) => {
      await bindTxGucs(tx);
      await tx.refreshToken.create({ data: { user_id: user.id, tenant_id: 1, token_hash: await bcrypt.hash(unstoredRefreshToken(user.id), 10), expires_at: new Date(Date.now() + 86_400_000) } });
      await tx.$executeRawUnsafe('ALTER TABLE "refresh_tokens" FORCE ROW LEVEL SECURITY');
      try {
        await tx.$executeRawUnsafe(MIGRATION_SQL);
      } catch {
        outcome = 'failed';
      }
      throw new Rollback('rolled back');
    }).catch((error) => { if (!(error instanceof Rollback)) throw error; });
    expect(outcome).toBe('failed');
  });

  itDb('each token digest maps to exactly one session row (unique constraint)', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    await expect(
      db.refreshToken.create({ data: { user_id: user.id, tenant_id: 1, token_hash: sha256(session.refreshToken), expires_at: new Date(Date.now() + 86_400_000) } }),
    ).rejects.toThrow();
  });

  itDb('a non-token string cannot revoke anything on logout', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    await expect(logout(user.id, 'not-a-jwt')).resolves.toBeUndefined();
    await expect(refreshTokens(session.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  itDb('the migration revokes only legacy bcrypt rows and leaves digest sessions untouched', async () => {
    const user = await makeCustomer();
    const legacy = unstoredRefreshToken(user.id);
    const digestToken = unstoredRefreshToken(user.id);
    class Rollback extends Error {}
    let observed: { legacyRevoked: boolean; digestRevoked: boolean } | null = null;
    await db.$transaction(async (tx) => {
      await bindTxGucs(tx);
      await tx.refreshToken.create({ data: { user_id: user.id, tenant_id: 1, token_hash: await bcrypt.hash(legacy, 10), expires_at: new Date(Date.now() + 86_400_000) } });
      await tx.refreshToken.create({ data: { user_id: user.id, tenant_id: 1, token_hash: sha256(digestToken), expires_at: new Date(Date.now() + 86_400_000) } });
      // Same as the idempotency test: the revoke-the-legacy-rows assertion
      // needs owner visibility, so FORCE is lifted inside this rollback-only
      // transaction (it restores itself on rollback).
      await tx.$executeRawUnsafe('ALTER TABLE "refresh_tokens" NO FORCE ROW LEVEL SECURITY');
      await tx.$executeRawUnsafe(MIGRATION_SQL);
      const rows = await tx.refreshToken.findMany({ where: { user_id: user.id }, select: { token_hash: true, is_revoked: true } });
      observed = {
        legacyRevoked: rows.find((r) => r.token_hash.startsWith('$2'))?.is_revoked === true,
        digestRevoked: rows.find((r) => r.token_hash === sha256(digestToken))?.is_revoked === true,
      };
      throw new Rollback('rolled back: migration check must not change shared data');
    }, MIGRATION_TX_OPTIONS).catch((error) => { if (!(error instanceof Rollback)) throw error; });
    expect(observed).toEqual({ legacyRevoked: true, digestRevoked: false });
  });
});
