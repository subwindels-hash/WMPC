/**
 * Refresh-token family policy — invariants and pending specification (WMPC_RUN_DB_TESTS=1).
 *
 * Companion to docs/ops/refresh-token-implementation-proposal-2026-11-05.md.
 *
 * Two kinds of test live here:
 *  1. ACTIVE tests pin invariants that must hold both today and under the proposed
 *     family policy: a legitimate concurrent refresh race yields exactly one winner;
 *     the race loser does not disturb the winner; a reuse in one login does not touch a
 *     sibling login (each login is its own family).
 *  2. PENDING tests (it.skip) specify the behaviour the proposal would introduce. They
 *     must NOT be enabled until the owner approves the security policy and the
 *     migration. Enabling them before implementation makes the suite fail on purpose.
 */
import { it, expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { login, refreshTokens } from '../src/services/auth.service.js';
import { hashPassword } from '../src/utils/hash.js';

const db = tenantPrisma();
const tag = `rfam-${uniq()}`;
const PASSWORD = 'RefreshFamily@2026';
const createdUserIds: number[] = [];

async function makeCustomer() {
  await db.tenant.upsert({ where: { id: 1 }, update: {}, create: { id: 1, name: 'Default', slug: 'default' } });
  const role = await db.role.upsert({ where: { name: 'CUSTOMER' }, update: {}, create: { name: 'CUSTOMER', description: 'CUSTOMER' } });
  const user = await db.user.create({
    data: {
      tenant_id: 1,
      email: `${tag}-${createdUserIds.length}@example.test`,
      password_hash: await hashPassword(PASSWORD),
      first_name: 'Family',
      last_name: 'Policy',
      role_id: role.id,
      account_status: 'ACTIVE',
    },
  });
  createdUserIds.push(user.id);
  return user;
}

function sessionFor(user: { email: string }) {
  return login({ email: user.email, password: PASSWORD, portal: 'CUSTOMER' });
}

describeDb('refresh-token family policy: invariants that hold before and after the change', () => {
  beforeAllDb(async () => {});

  afterAllDb(async () => {
    await db.refreshToken.deleteMany({ where: { user_id: { in: createdUserIds } } });
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  });

  itDb('five simultaneous refreshes of one token: exactly one succeeds, the rest are 401', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => refreshTokens(session.refreshToken)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rejected).toHaveLength(4);
    for (const r of rejected) expect(r.reason).toMatchObject({ statusCode: 401 });
  });

  itDb('a race loser does not disturb the winner: the winning token keeps rotating', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const results = await Promise.allSettled([refreshTokens(session.refreshToken), refreshTokens(session.refreshToken)]);
    const winner = results.find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<{ refreshToken: string }>;
    expect(winner).toBeDefined();
    const next = await refreshTokens(winner.value.refreshToken);
    expect(next).toMatchObject({ accessToken: expect.any(String) });
  });

  itDb('reuse of a rotated token in one login does not affect a sibling login (separate families)', async () => {
    const user = await makeCustomer();
    const loginA = await sessionFor(user);
    const loginB = await sessionFor(user);
    await refreshTokens(loginA.refreshToken);
    await expect(refreshTokens(loginA.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
    await expect(refreshTokens(loginB.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
  });

  itDb('only SHA-256 digests are stored for every session row this test creates', async () => {
    const user = await makeCustomer();
    await sessionFor(user);
    const rows = await db.refreshToken.findMany({ where: { user_id: user.id }, select: { token_hash: true } });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.token_hash))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// PENDING — enable only after owner approval of the policy and the migration.
// Each case names the proposal section it implements. Do not remove the skip
// without the approval record referenced in docs/ops/refresh-token-implementation-proposal-2026-11-05.md §9.
// ---------------------------------------------------------------------------
describeDb('refresh-token family policy: PENDING specification (skipped until approved)', () => {
  it.skip('PENDING §4: reuse of a rotated token outside the grace window revokes the whole family, including the winner', async () => {
    // Given a login whose token was rotated more than GRACE_SECONDS ago,
    // when the old token is presented again, then every token of that family is refused.
  });

  it.skip('PENDING §4: reuse of a rotated token inside the grace window is refused but revokes nothing', async () => {
    // Given a token rotated less than GRACE_SECONDS ago, when it is presented again,
    // then the request is refused and the current family token still works.
  });

  it.skip('PENDING §5: concurrent refresh inside the grace window returns a retryable code and keeps the session', async () => {
    // Given two simultaneous refreshes of one token, the loser receives REFRESH_RACE (401),
    // the winner's token works, and no family revocation or audit "reuse" event is written.
  });

  it.skip('PENDING §6: legacy rows with NULL family_id are revoked individually on reuse, never as a family', async () => {
    // Given a legacy row (family_id IS NULL) that is reused, only that row is revoked and an audit event is written.
  });

  it.skip('PENDING §7: a family revocation writes exactly one audit event and no secret or token value', async () => {
    // Given a family revocation, the audit row contains family_id, user_id and reason, and no token hash or token.
  });
});
