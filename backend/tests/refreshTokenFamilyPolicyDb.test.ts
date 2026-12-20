/**
 * Refresh-token family policy — invariants and pending specification (WMPC_RUN_DB_TESTS=1).
 *
 * Companion to docs/ops/refresh-token-implementation-proposal-2026-11-05.md.
 *
 * Two kinds of test live here:
 *  1. ACTIVE tests pin invariants that must hold both today and under the
 *     family policy: a legitimate concurrent refresh race yields exactly one
 *     winner; the race loser does not disturb the winner; a reuse in one login
 *     does not touch a sibling login (each login is its own family).
 *  2. Family-policy behaviour tests (owner-approved 2026-12-20; proposal §9
 *     decisions recorded in docs/ops/refresh-token-implementation-proposal-2026-11-05.md §9)
 *     exercise reuse detection, the 10 s grace window, family revocation and
 *     the single audit event under REFRESH_FAMILY_REVOCATION=true. The change
 *     that removed each it.skip IS the §9.7 approval record.
 */
import { expect } from 'vitest';
import { createHash } from 'node:crypto';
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
// APPROVED 2026-12-20 — the owner directive "continue completing the unfinished
// modules" approved proposal §9 as proposed (family revocation, 10 s grace,
// REFRESH_RACE, test activation). Removing each it.skip IS the §9.7 approval
// record. Decisions are recorded in
// docs/ops/refresh-token-implementation-proposal-2026-11-05.md §9.
// These cases run with REFRESH_FAMILY_REVOCATION=true (proposal §9.6).
// ---------------------------------------------------------------------------
describeDb('refresh-token family policy: approved behaviour (owner-approved 2026-12-20)', () => {
  let priorFlag: string | undefined;

  beforeAllDb(async () => {
    priorFlag = process.env.REFRESH_FAMILY_REVOCATION;
    process.env.REFRESH_FAMILY_REVOCATION = 'true';
  });

  afterAllDb(async () => {
    if (priorFlag === undefined) delete process.env.REFRESH_FAMILY_REVOCATION;
    else process.env.REFRESH_FAMILY_REVOCATION = priorFlag;
    // audit_logs is deliberately append-only for the runtime role (INSERT +
    // SELECT grants only) — audit rows are never deleted, in tests or at run
    // time. Only the session rows and synthetic users are cleaned up.
    await db.refreshToken.deleteMany({ where: { user_id: { in: createdUserIds } } });
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  });

  itDb('§4: reuse of a rotated token outside the grace window revokes the whole family, including the winner', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const rotated = await refreshTokens(session.refreshToken);
    // Simulate the rotation having happened outside the grace window.
    await db.refreshToken.updateMany({
      where: { user_id: user.id, is_revoked: true },
      data: { rotated_at: new Date(Date.now() - 60_000) },
    });
    await expect(refreshTokens(session.refreshToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });
    // The whole family is revoked — including the winner's live token.
    await expect(refreshTokens(rotated.refreshToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });
    const rows = await db.refreshToken.findMany({ where: { user_id: user.id } });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.is_revoked)).toBe(true);
    expect(rows.some((r) => r.revoked_reason === 'REUSE_DETECTED')).toBe(true);
  });

  itDb('§4: reuse of a rotated token inside the grace window is refused but revokes nothing', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const rotated = await refreshTokens(session.refreshToken);
    // Immediately re-present the rotated token (inside the 10 s grace window).
    await expect(refreshTokens(session.refreshToken)).rejects.toMatchObject({ statusCode: 401, code: 'REFRESH_RACE' });
    // Nothing was revoked: the winner's token keeps working.
    await expect(refreshTokens(rotated.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
    const reuseStamps = await db.refreshToken.count({ where: { user_id: user.id, revoked_reason: 'REUSE_DETECTED' } });
    expect(reuseStamps).toBe(0);
    const audits = await db.auditLog.count({
      where: { user_id: user.id, action_type: { in: ['REFRESH_FAMILY_REVOKED', 'REFRESH_REUSE_DETECTED'] } },
    });
    expect(audits).toBe(0);
  });

  itDb('§5: concurrent refresh inside the grace window returns a retryable code and keeps the session', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const results = await Promise.allSettled([refreshTokens(session.refreshToken), refreshTokens(session.refreshToken)]);
    const winner = results.find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<{ refreshToken: string }>;
    expect(winner).toBeDefined();
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toMatchObject({ statusCode: 401, code: 'REFRESH_RACE' });
    // The winner's session survives: no family revocation, no reuse audit.
    await expect(refreshTokens(winner.value.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
    const reuseStamps = await db.refreshToken.count({ where: { user_id: user.id, revoked_reason: 'REUSE_DETECTED' } });
    expect(reuseStamps).toBe(0);
    const audits = await db.auditLog.count({
      where: { user_id: user.id, action_type: { in: ['REFRESH_FAMILY_REVOKED', 'REFRESH_REUSE_DETECTED'] } },
    });
    expect(audits).toBe(0);
  });

  itDb('§6: legacy rows with NULL family_id are revoked individually on reuse, never as a family', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    // Simulate a pre-migration login: no family lineage is known.
    await db.refreshToken.updateMany({ where: { user_id: user.id }, data: { family_id: null } });
    const rotated = await refreshTokens(session.refreshToken);
    // Backdate the rotation so the reuse sits outside the grace window.
    await db.refreshToken.updateMany({
      where: { user_id: user.id, is_revoked: true },
      data: { rotated_at: new Date(Date.now() - 60_000) },
    });
    await expect(refreshTokens(session.refreshToken)).rejects.toMatchObject({ statusCode: 401, code: 'INVALID_REFRESH_TOKEN' });
    // Only the reused row is stamped; the successor keeps working — there is
    // no family to revoke.
    await expect(refreshTokens(rotated.refreshToken)).resolves.toMatchObject({ accessToken: expect.any(String) });
    const stamped = await db.refreshToken.findMany({ where: { user_id: user.id, revoked_reason: 'REUSE_DETECTED' } });
    expect(stamped).toHaveLength(1);
    const audits = await db.auditLog.findMany({ where: { user_id: user.id, action_type: 'REFRESH_REUSE_DETECTED' } });
    expect(audits).toHaveLength(1);
    expect((audits[0].metadata as Record<string, unknown>).legacyRow).toBe(true);
  });

  itDb('§7: a family revocation writes exactly one audit event and no secret or token value', async () => {
    const user = await makeCustomer();
    const session = await sessionFor(user);
    const rotated = await refreshTokens(session.refreshToken);
    const familyRows = await db.refreshToken.findMany({ where: { user_id: user.id }, select: { family_id: true } });
    const familyId = familyRows.find((r) => r.family_id)?.family_id ?? null;
    expect(familyId).toBeTruthy();
    await db.refreshToken.updateMany({
      where: { user_id: user.id, is_revoked: true },
      data: { rotated_at: new Date(Date.now() - 60_000) },
    });
    await expect(refreshTokens(session.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
    const audits = await db.auditLog.findMany({ where: { user_id: user.id, action_type: 'REFRESH_FAMILY_REVOKED' } });
    expect(audits).toHaveLength(1);
    const row = audits[0];
    const metadata = row.metadata as Record<string, unknown>;
    expect(metadata.familyId).toBe(familyId);
    expect(metadata.reason).toBe('REUSE_DETECTED');
    expect(row.user_id).toBe(user.id);
    // No credential material of any kind on the audit row: neither the
    // presented token, its successor, nor any SHA-256 digest may appear.
    const raw = JSON.stringify(row);
    expect(raw).not.toContain(session.refreshToken);
    expect(raw).not.toContain(rotated.refreshToken);
    expect(raw).not.toContain(createHash('sha256').update(session.refreshToken, 'utf8').digest('hex'));
    expect(raw).not.toContain(createHash('sha256').update(rotated.refreshToken, 'utf8').digest('hex'));
    // The winner's token is revoked as part of the family.
    await expect(refreshTokens(rotated.refreshToken)).rejects.toMatchObject({ statusCode: 401 });
  });
});
