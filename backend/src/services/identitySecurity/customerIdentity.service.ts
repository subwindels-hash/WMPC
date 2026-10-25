// ============================================================
// Session 40 — Customer ID & username.
//
//   Customer ID : exactly six digits, unique platform-wide, never reused.
//                 Allocated from a single `identity_sequences` row inside the
//                 same transaction that creates the account. The row lock makes
//                 the allocation serial, so concurrent registrations cannot
//                 receive the same number (the unique index is the second line
//                 of defence, and the caller retries once if it ever fires).
//   Username    : unique, case-insensitive (functional unique index on
//                 lower(username)), chosen at registration or assigned from the
//                 registrant's name. Changes are rate-limited, audited and
//                 announced to the owner.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withFreshTenantContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { authIdentityContext } from '../authContext.js';
import { notify } from '../notification.service.js';
import { recordSecurityAudit } from './securityAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export const CUSTOMER_ID_LENGTH = 6;
export const CUSTOMER_ID_SEQUENCE_KEY = 'customer_id';
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const USERNAME_CHANGE_COOLDOWN_DAYS = 30;

const USERNAME_PATTERN = /^[a-z][a-z0-9._]{2,19}$/;

/**
 * Names that must never belong to a customer: they would let a customer pose
 * as staff or as the platform itself in support conversations.
 */
const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'admins', 'root', 'system', 'support', 'help',
  'wmpc', 'windels', 'official', 'security', 'moderator', 'staff', 'owner',
  'api', 'wallet', 'payouts', 'payout', 'bank', 'settlement', 'finance',
  'billing', 'verification', 'compliance', 'audit', 'customer', 'vendor',
]);

/** Registration path: refuse a taken name before the unique index has to. */
export async function assertUsernameAvailable(
  tx: Prisma.TransactionClient | PrismaClient,
  username: string,
): Promise<void> {
  if (await usernameTaken(tx, username)) {
    throw createError(409, 'USERNAME_TAKEN', 'That username is already in use');
  }
}

export function normalizeUsername(raw: string): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function validateUsername(raw: string): string {
  const username = normalizeUsername(raw);
  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    throw createError(400, 'INVALID_USERNAME', `Username must be ${USERNAME_MIN_LENGTH}–${USERNAME_MAX_LENGTH} characters`);
  }
  if (!USERNAME_PATTERN.test(username)) {
    throw createError(400, 'INVALID_USERNAME', 'Username must start with a letter and contain only letters, digits, dots or underscores');
  }
  if (RESERVED_USERNAMES.has(username)) {
    throw createError(409, 'USERNAME_RESERVED', 'That username is reserved for WMPC use');
  }
  return username;
}

function usernameBaseFromHints(hints: { email?: string | null; firstName?: string | null; lastName?: string | null }): string {
  const fromName = `${hints.firstName ?? ''}${hints.lastName ?? ''}`.replace(/[^a-zA-Z0-9]/g, '');
  const fromEmail = (hints.email ?? '').split('@')[0]?.replace(/[^a-zA-Z0-9]/g, '') ?? '';
  const candidate = (fromName || fromEmail || 'user').toLowerCase();
  return candidate.slice(0, 14) || 'user';
}

export async function usernameTaken(tx: Prisma.TransactionClient | PrismaClient, username: string): Promise<boolean> {
  const existing = await tx.user.findFirst({
    where: { username: { equals: username, mode: 'insensitive' } },
    select: { id: true },
  });
  return Boolean(existing);
}

/**
 * Allocate the next Customer ID. Serialised by the row lock in
 * `identity_sequences`; the value returned is the one this caller owns.
 */
export async function allocateCustomerId(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ allocated: number }>>`
    UPDATE "identity_sequences"
       SET "next_value" = "next_value" + 1, "updated_at" = CURRENT_TIMESTAMP
     WHERE "key" = ${CUSTOMER_ID_SEQUENCE_KEY}
     RETURNING ("next_value" - 1) AS allocated
  `;
  if (!rows.length) {
    await tx.$executeRaw`
      INSERT INTO "identity_sequences" ("key", "next_value") VALUES (${CUSTOMER_ID_SEQUENCE_KEY}, 100000)
      ON CONFLICT ("key") DO NOTHING
    `;
    return allocateCustomerId(tx);
  }
  const value = Number(rows[0]!.allocated);
  if (!Number.isSafeInteger(value) || value < 100000 || value > 999999) {
    throw createError(503, 'CUSTOMER_ID_EXHAUSTED', 'The six-digit Customer ID space is exhausted; contact platform engineering');
  }
  return String(value).padStart(CUSTOMER_ID_LENGTH, '0');
}

/** Pick a free username for a new account (assigned at registration). */
export async function suggestUsername(
  tx: Prisma.TransactionClient | PrismaClient,
  hints: { email?: string | null; firstName?: string | null; lastName?: string | null },
): Promise<string> {
  const base = usernameBaseFromHints(hints);
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}${Math.floor(10 + Math.random() * 990)}`.slice(0, USERNAME_MAX_LENGTH);
    if (RESERVED_USERNAMES.has(candidate)) continue;
    if (!USERNAME_PATTERN.test(candidate)) continue;
    if (!(await usernameTaken(tx, candidate))) return candidate;
  }
  // Deterministic fallback: a random 6-char suffix is free with overwhelming
  // probability, and the unique index still has the final word.
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `${base.slice(0, 10)}_${Math.random().toString(36).slice(2, 8)}`;
    if (!(await usernameTaken(tx, candidate))) return candidate;
  }
  throw createError(503, 'USERNAME_ALLOCATION_FAILED', 'Unable to assign a username right now; please retry');
}

export interface IdentityView {
  customerId: string | null;
  username: string | null;
  usernameChangedAt: Date | null;
  canChangeUsername: boolean;
  nextUsernameChangeAt: Date | null;
}

function identityView(row: {
  customer_id: string | null;
  username: string | null;
  username_changed_at: Date | null;
}): IdentityView {
  const cooldownUntil = row.username_changed_at
    ? new Date(row.username_changed_at.getTime() + USERNAME_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000)
    : null;
  const canChange = !cooldownUntil || cooldownUntil.getTime() <= Date.now();
  return {
    customerId: row.customer_id ? row.customer_id.trim() : null,
    username: row.username,
    usernameChangedAt: row.username_changed_at,
    canChangeUsername: canChange,
    nextUsernameChangeAt: canChange ? null : cooldownUntil,
  };
}

/**
 * Backfill-on-read: an account created before Session 40 (or by a code path
 * that predates it) is given identifiers the first time it needs them, so no
 * eligible account can exist without a Customer ID.
 */
export async function ensureUserIdentity(
  userId: number,
  hints: { email?: string | null; firstName?: string | null; lastName?: string | null } = {},
  /**
   * The caller's transaction, when there is one.
   *
   * Passing it is not an optimisation: this function writes to `users`, so
   * calling it through a NEW transaction while the caller holds an uncommitted
   * update on the same row makes the inner transaction wait for the outer one
   * until Prisma's 15 s interactive-transaction timeout kills it — a
   * self-deadlock that hung every first OAuth/code sign-in for a legacy
   * account (found by the auth-provider suite in Session 40).
   */
  tx?: Prisma.TransactionClient,
): Promise<IdentityView> {
  const run = tx
    ? (fn: (client: Prisma.TransactionClient) => Promise<IdentityView>) => fn(tx)
    : (fn: (client: Prisma.TransactionClient) => Promise<IdentityView>) =>
        withFreshTenantContext(authIdentityContext(), fn);
  return run(async (tx) => {
    const current = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, tenant_id: true, customer_id: true, username: true, username_changed_at: true, email: true, first_name: true, last_name: true },
    });
    if (!current) throw createError(404, 'USER_NOT_FOUND', 'Account not found');
    if (current.customer_id && current.username) return identityView(current);

    const customerId = current.customer_id ?? (await allocateCustomerId(tx));
    const username = current.username ?? (await suggestUsername(tx, {
      email: hints.email ?? current.email,
      firstName: hints.firstName ?? current.first_name,
      lastName: hints.lastName ?? current.last_name,
    }));
    const updated = await tx.user.update({
      where: { id: userId },
      data: { customer_id: customerId, username },
      select: { customer_id: true, username: true, username_changed_at: true },
    });
    return identityView(updated);
  });
}

/** Allocation for the registration transaction (same tx as the user row). */
export async function allocateIdentityForNewUser(
  tx: Prisma.TransactionClient,
  hints: { email?: string | null; firstName?: string | null; lastName?: string | null },
): Promise<{ customerId: string; username: string }> {
  return { customerId: await allocateCustomerId(tx), username: await suggestUsername(tx, hints) };
}

export async function getMyIdentity(userId: number): Promise<IdentityView> {
  return ensureUserIdentity(userId);
}

export async function changeMyUsername(input: { userId: number; username: string; ipAddress?: string | null; userAgent?: string | null }) {
  const username = validateUsername(input.username);
  const outcome = await withFreshTenantContext(authIdentityContext(), async (tx) => {
    const current = await tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, tenant_id: true, customer_id: true, username: true, username_changed_at: true },
    });
    if (!current) throw createError(404, 'USER_NOT_FOUND', 'Account not found');
    if (current.username === username) {
      return { changed: false, identity: identityView(current), reason: 'SAME_USERNAME' as const };
    }
    const view = identityView(current);
    if (!view.canChangeUsername) {
      throw createError(429, 'USERNAME_CHANGE_COOLDOWN', `Usernames can be changed once every ${USERNAME_CHANGE_COOLDOWN_DAYS} days`, {
        nextUsernameChangeAt: view.nextUsernameChangeAt,
      });
    }
    if (await usernameTaken(tx, username)) {
      throw createError(409, 'USERNAME_TAKEN', 'That username is already in use');
    }
    const updated = await tx.user.update({
      where: { id: input.userId },
      data: { username, username_changed_at: new Date() },
      select: { customer_id: true, username: true, username_changed_at: true },
    });
    return { changed: true, identity: identityView(updated), previous: current.username, tenantId: current.tenant_id, customerId: current.customer_id };
  });

  if (outcome.changed) {
    await recordSecurityAudit({
      actorType: 'USER',
      actorId: input.userId,
      actorRole: 'CUSTOMER',
      targetType: 'user',
      targetId: input.userId,
      targetCustomerId: outcome.customerId,
      targetUsername: outcome.identity.username,
      action: 'USERNAME_CHANGED',
      outcome: 'COMPLETED',
      reason: 'Customer-initiated username change',
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      metadata: { previousUsername: outcome.previous, newUsername: outcome.identity.username },
      tenantId: outcome.tenantId ?? null,
    });
    await notify(input.userId, {
      type: 'SECURITY',
      title: 'Your WMPC username changed',
      body: `Your username is now ${outcome.identity.username}. If you did not make this change, contact WMPC support immediately.`,
      data: { kind: 'username_changed' },
      channels: ['IN_APP', 'EMAIL'],
    });
  }
  return { changed: outcome.changed, identity: outcome.identity, reason: 'reason' in outcome ? outcome.reason : null };
}

/**
 * Staff lookup by Customer ID and/or username. Returns only what support needs
 * to *start* a verification — never enough to take over an account.
 */
export async function locateAccountByIdentifiers(input: { customerId?: string; username?: string }) {
  const customerId = input.customerId ? String(input.customerId).trim() : null;
  const username = input.username ? normalizeUsername(input.username) : null;
  if (!customerId && !username) {
    throw createError(400, 'IDENTIFIER_REQUIRED', 'Provide a Customer ID or a username');
  }
  if (customerId && !/^\d{6}$/.test(customerId)) {
    throw createError(400, 'INVALID_CUSTOMER_ID', 'Customer ID must be exactly six digits');
  }
  return withFreshTenantContext(authIdentityContext(), async (tx) => {
    const row = await tx.user.findFirst({
      where: {
        ...(customerId ? { customer_id: customerId } : {}),
        ...(username ? { username: { equals: username, mode: 'insensitive' } } : {}),
      },
      select: {
        id: true,
        tenant_id: true,
        customer_id: true,
        username: true,
        first_name: true,
        last_name: true,
        email: true,
        phone: true,
        account_status: true,
        email_verified: true,
        two_factor_enabled: true,
        created_at: true,
        role: { select: { name: true } },
      },
    });
    if (!row) return null;
    // Identifier match is NOT authorization: only a masked summary is exposed
    // before a one-time challenge has been passed.
    return {
      userId: row.id,
      tenantId: row.tenant_id,
      customerId: row.customer_id?.trim() ?? null,
      username: row.username,
      accountType: row.role?.name ?? 'CUSTOMER',
      displayName: `${row.first_name} ${row.last_name}`.trim(),
      emailMasked: maskEmailForLookup(row.email),
      phoneMasked: row.phone ? maskPhoneForLookup(row.phone) : null,
      accountStatus: row.account_status,
      emailVerified: row.email_verified,
      twoFactorEnabled: row.two_factor_enabled,
      memberSince: row.created_at,
      requiresChallenge: true as const,
    };
  });
}

function maskEmailForLookup(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const head = (local ?? '').slice(0, 2);
  return `${head}${'*'.repeat(Math.max(2, (local ?? '').length - 2))}@${domain}`;
}

function maskPhoneForLookup(phone: string): string {
  const digits = phone.replace(/\D+/g, '');
  return digits.length >= 4 ? `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}` : '****';
}
