// ============================================================
// Session 40 — 4-digit Security PIN.
//
// Rules enforced here (and tested):
//   • generated from the CSPRNG, exactly 4 digits, never sequential/guessable
//   • stored as a keyed HMAC (verification) plus an AES-256-GCM sealed copy —
//     never plaintext, never reversible from a database dump without the key
//   • rotates automatically every 24 hours; the previous PIN is invalid from
//     the instant of rotation (validity is `now < expires_at`, not a client
//     flag), so web, mobile, background jobs and an offline-reconnected client
//     all agree after a single read
//   • viewing requires a purpose-bound step-up token (password + TOTP)
//   • verification is rate-limited with a temporary lockout, and every failure,
//     lockout and view is written to the immutable security audit trail
//   • rotation is announced to the owner on a secure channel — the PIN itself
//     is NEVER sent in a notification, email, URL, log or analytics payload
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext } from '../../config/database.js';
import { authIdentityContext } from '../authContext.js';
import { createError } from '../../middleware/errorHandler.js';
import { notify } from '../notification.service.js';
import { recordSecurityAudit } from './securityAudit.service.js';
import { assertStepUp } from './stepUp.service.js';
import {
  computePinHmac,
  generateSecurityPin,
  openSecurityPin,
  sealSecurityPin,
  verifyPinHmac,
} from './crypto.js';

const prisma = new PrismaClient(prismaClientOptions());

export const PIN_TTL_HOURS = 24;
export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_LOCKOUT_MINUTES = 30;
export const PIN_MAX_VIEWS_PER_HOUR = 10;

const PIN_TTL_MS = PIN_TTL_HOURS * 60 * 60 * 1000;

export type PinStatus = 'ACTIVE' | 'EXPIRED' | 'LOCKED' | 'MISSING';

export interface PinStatusView {
  status: PinStatus;
  issuedAt: Date | null;
  expiresAt: Date | null;
  rotationCount: number;
  failedAttempts: number;
  lockedUntil: Date | null;
  lastViewedAt: Date | null;
  rotationDue: boolean;
  /** The PIN is never returned by any status endpoint. */
  requiresReauthentication: true;
}

interface PinRow {
  user_id: number;
  tenant_id: number | null;
  pin_hmac: string;
  pin_ciphertext: string;
  issued_at: Date;
  expires_at: Date;
  rotation_count: number;
  failed_attempts: number;
  locked_until: Date | null;
  last_viewed_at: Date | null;
}

async function loadPinRow(userId: number): Promise<PinRow | null> {
  const row = await withTenantContext(authIdentityContext(), (tx) =>
    tx.userSecurityPin.findUnique({ where: { user_id: userId } }),
  );
  return (row as PinRow | null) ?? null;
}

function statusOf(row: PinRow | null, now = new Date()): PinStatusView {
  if (!row) {
    return {
      status: 'MISSING',
      issuedAt: null,
      expiresAt: null,
      rotationCount: 0,
      failedAttempts: 0,
      lockedUntil: null,
      lastViewedAt: null,
      rotationDue: true,
      requiresReauthentication: true,
    };
  }
  const locked = row.locked_until != null && row.locked_until.getTime() > now.getTime();
  const expired = row.expires_at.getTime() <= now.getTime();
  return {
    status: locked ? 'LOCKED' : expired ? 'EXPIRED' : 'ACTIVE',
    issuedAt: row.issued_at,
    expiresAt: row.expires_at,
    rotationCount: row.rotation_count,
    failedAttempts: row.failed_attempts,
    lockedUntil: locked ? row.locked_until : null,
    lastViewedAt: row.last_viewed_at,
    rotationDue: expired,
    requiresReauthentication: true,
  };
}

async function userHeader(userId: number) {
  const user = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: userId },
      select: { id: true, tenant_id: true, customer_id: true, username: true, last_login_at: true, created_at: true },
    }),
  );
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'Account not found');
  return user;
}

/**
 * Mint a fresh PIN and replace the old one. The previous PIN stops working the
 * moment this commits — there is no grace window, because a grace window is
 * exactly what an attacker with the old PIN needs.
 */
export async function issueSecurityPin(input: {
  userId: number;
  reason: 'INITIAL' | 'ROTATION' | 'RECOVERY' | 'ADMIN_RESET';
  tenantId?: number | null;
  tx?: Prisma.TransactionClient;
}): Promise<{ pin: string; expiresAt: Date; rotationCount: number; tenantId: number | null }> {
  // Inside a caller transaction (registration) the user row is not committed
  // yet, so the tenant is supplied rather than read back.
  const user = input.tx && input.tenantId !== undefined
    ? { tenant_id: input.tenantId, customer_id: null, username: null, last_login_at: null }
    : await userHeader(input.userId);
  const pin = generateSecurityPin();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PIN_TTL_MS);
  const tenantId = input.tenantId ?? user.tenant_id ?? null;

  const run = async (tx: Prisma.TransactionClient) => {
    const existing = await tx.userSecurityPin.findUnique({ where: { user_id: input.userId }, select: { rotation_count: true } });
    const nextCount = (existing?.rotation_count ?? 0) + 1;
    await tx.userSecurityPin.upsert({
      where: { user_id: input.userId },
      update: {
        pin_hmac: computePinHmac(input.userId, pin),
        pin_ciphertext: sealSecurityPin(pin),
        issued_at: now,
        expires_at: expiresAt,
        rotation_count: nextCount,
        failed_attempts: 0,
        locked_until: null,
        last_failed_at: null,
      },
      create: {
        tenant_id: tenantId,
        user_id: input.userId,
        pin_hmac: computePinHmac(input.userId, pin),
        pin_ciphertext: sealSecurityPin(pin),
        issued_at: now,
        expires_at: expiresAt,
        rotation_count: nextCount,
      },
    });
    return nextCount;
  };

  const rotationCount = input.tx
    ? await run(input.tx)
    : await withTenantContext(authIdentityContext(), run);

  return { pin, expiresAt, rotationCount, tenantId };
}

/**
 * Announce a rotation without ever including the PIN. In-app for routine
 * 24-hour rotation (an email every day would train people to ignore it);
 * email as well when the rotation is security-triggered.
 */
export async function announcePinRotation(input: {
  userId: number;
  tenantId: number | null;
  reason: 'INITIAL' | 'ROTATION' | 'RECOVERY' | 'ADMIN_RESET';
  expiresAt: Date;
}) {
  const channels: Array<'IN_APP' | 'EMAIL'> = input.reason === 'ROTATION' ? ['IN_APP'] : ['IN_APP', 'EMAIL'];
  await notify(input.userId, {
    type: 'SECURITY',
    title: 'Your WMPC Security PIN has been updated',
    body:
      'A new 4-digit Security PIN is now active and the previous PIN no longer works. ' +
      'Sign in and re-authenticate to view it. WMPC will never send your PIN by email, SMS or chat.',
    data: {
      kind: 'security_pin_rotated',
      reason: input.reason,
      expiresAt: input.expiresAt.toISOString(),
    },
    channels,
  });
  await recordSecurityAudit({
    actorType: 'SYSTEM',
    targetType: 'user',
    targetId: input.userId,
    action: 'SECURITY_PIN_ROTATED',
    outcome: 'COMPLETED',
    reason: input.reason,
    metadata: { expiresAt: input.expiresAt.toISOString() },
    tenantId: input.tenantId,
  });
}

/** Rotate if the current PIN is missing or older than 24 hours. */
export async function rotatePinIfDue(userId: number): Promise<{ rotated: boolean; status: PinStatusView }> {
  const row = await loadPinRow(userId);
  const status = statusOf(row);
  if (!status.rotationDue) return { rotated: false, status };
  const issued = await issueSecurityPin({ userId, reason: row ? 'ROTATION' : 'INITIAL' });
  await announcePinRotation({ userId, tenantId: issued.tenantId, reason: row ? 'ROTATION' : 'INITIAL', expiresAt: issued.expiresAt });
  return { rotated: true, status: statusOf(await loadPinRow(userId)) };
}

export async function getMyPinStatus(userId: number): Promise<PinStatusView> {
  const { status } = await rotatePinIfDue(userId);
  return status;
}

/**
 * Reveal the current PIN to its OWNER after re-authentication. No staff or
 * admin code path calls this function.
 */
export async function viewMySecurityPin(input: {
  userId: number;
  stepUpToken?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ pin: string; expiresAt: Date; rotationCount: number }> {
  assertStepUp(input.stepUpToken, input.userId, 'VIEW_SECURITY_PIN');
  const user = await userHeader(input.userId);

  // The rate limit counts views IN THE LAST HOUR BY THIS ACCOUNT. The window
  // therefore also starts at the account's creation: the audit trail is
  // append-only and outlives the row it describes, so a numeric id that is
  // later reused must not inherit its predecessor's view budget.
  const viewWindowStart = new Date(Math.max(Date.now() - 60 * 60 * 1000, user.created_at?.getTime() ?? 0));
  const viewsLastHour = await withTenantContext(authIdentityContext(), (tx) =>
    tx.securityAuditEvent.count({
      where: {
        actor_id: input.userId,
        action: 'SECURITY_PIN_VIEWED',
        occurred_at: { gte: viewWindowStart },
      },
    }),
  );
  if (viewsLastHour >= PIN_MAX_VIEWS_PER_HOUR) {
    await recordSecurityAudit({
      actorType: 'USER',
      actorId: input.userId,
      actorRole: 'ACCOUNT_OWNER',
      targetType: 'user',
      targetId: input.userId,
      targetCustomerId: user.customer_id?.trim() ?? null,
      targetUsername: user.username,
      action: 'SECURITY_PIN_VIEW_BLOCKED',
      outcome: 'BLOCKED',
      reason: 'view rate limit reached',
      tenantId: user.tenant_id,
    });
    throw createError(429, 'PIN_VIEW_LIMIT', 'Too many PIN views. Please try again later.');
  }

  await rotatePinIfDue(input.userId);
  const row = await loadPinRow(input.userId);
  if (!row) throw createError(503, 'PIN_UNAVAILABLE', 'Security PIN is not available yet; please retry');
  const pin = openSecurityPin(row.pin_ciphertext);

  await withTenantContext(authIdentityContext(), (tx) =>
    tx.userSecurityPin.update({ where: { user_id: input.userId }, data: { last_viewed_at: new Date() } }),
  );
  await recordSecurityAudit({
    actorType: 'USER',
    actorId: input.userId,
    actorRole: 'ACCOUNT_OWNER',
    targetType: 'user',
    targetId: input.userId,
    targetCustomerId: user.customer_id?.trim() ?? null,
    targetUsername: user.username,
    action: 'SECURITY_PIN_VIEWED',
    outcome: 'ALLOWED',
    reason: 'owner viewed PIN after re-authentication',
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    tenantId: user.tenant_id,
  });
  return { pin, expiresAt: row.expires_at, rotationCount: row.rotation_count };
}

/**
 * Verify a PIN. Failures are counted and produce a temporary lockout; the
 * caller must treat the PIN as ONE factor and still require session + step-up
 * for anything that moves money.
 */
export async function verifySecurityPin(input: {
  userId: number;
  pin: string;
  purpose?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ verified: true; expiresAt: Date }> {
  const user = await userHeader(input.userId);
  const row = await loadPinRow(input.userId);
  const auditBase = {
    actorType: 'USER' as const,
    actorId: input.userId,
    actorRole: 'ACCOUNT_OWNER',
    targetType: 'user',
    targetId: input.userId,
    targetCustomerId: user.customer_id?.trim() ?? null,
    targetUsername: user.username,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    tenantId: user.tenant_id,
  };
  if (!row) {
    throw createError(400, 'PIN_NOT_ISSUED', 'A Security PIN has not been issued for this account yet');
  }
  if (row.locked_until && row.locked_until.getTime() > Date.now()) {
    await recordSecurityAudit({
      ...auditBase,
      action: 'SECURITY_PIN_VERIFY_BLOCKED',
      outcome: 'BLOCKED',
      reason: 'PIN verification is temporarily locked',
    });
    throw createError(423, 'PIN_LOCKED', 'PIN verification is temporarily locked. Try again later or recover your PIN.', {
      lockedUntil: row.locked_until,
    });
  }
  if (row.expires_at.getTime() <= Date.now()) {
    // An expired PIN is not a valid credential — rotate, then reject the stale
    // attempt rather than silently accepting the new value.
    await rotatePinIfDue(input.userId);
    await recordSecurityAudit({ ...auditBase, action: 'SECURITY_PIN_EXPIRED_ATTEMPT', outcome: 'FAILED', reason: 'presented PIN had expired' });
    throw createError(401, 'PIN_EXPIRED', 'Your Security PIN has rotated. Open your security settings to view the current PIN.');
  }

  const candidate = String(input.pin ?? '').trim();
  if (!/^\d{4}$/.test(candidate) || !verifyPinHmac(input.userId, candidate, row.pin_hmac)) {
    const attempts = row.failed_attempts + 1;
    const lock = attempts >= PIN_MAX_FAILED_ATTEMPTS;
    await withTenantContext(authIdentityContext(), (tx) =>
      tx.userSecurityPin.update({
        where: { user_id: input.userId },
        data: {
          failed_attempts: lock ? 0 : attempts,
          last_failed_at: new Date(),
          locked_until: lock ? new Date(Date.now() + PIN_LOCKOUT_MINUTES * 60 * 1000) : null,
        },
      }),
    );
    await recordSecurityAudit({
      ...auditBase,
      action: lock ? 'SECURITY_PIN_LOCKED' : 'SECURITY_PIN_FAILED',
      outcome: 'FAILED',
      reason: lock ? `lockout after ${PIN_MAX_FAILED_ATTEMPTS} failed attempts` : 'incorrect PIN',
      metadata: { purpose: input.purpose ?? null, attempt: attempts },
    });
    if (lock) {
      await notify(input.userId, {
        type: 'SECURITY',
        title: 'Security PIN temporarily locked',
        body: `There were ${PIN_MAX_FAILED_ATTEMPTS} incorrect Security PIN attempts on your account. PIN verification is locked for ${PIN_LOCKOUT_MINUTES} minutes. If this was not you, contact WMPC support.`,
        data: { kind: 'security_pin_locked' },
        channels: ['IN_APP', 'EMAIL'],
      });
    }
    throw createError(
      lock ? 423 : 401,
      lock ? 'PIN_LOCKED' : 'INVALID_PIN',
      lock
        ? `Too many incorrect attempts. PIN verification is locked for ${PIN_LOCKOUT_MINUTES} minutes.`
        : 'Incorrect Security PIN',
      { remainingAttempts: lock ? 0 : PIN_MAX_FAILED_ATTEMPTS - attempts },
    );
  }

  await withTenantContext(authIdentityContext(), (tx) =>
    tx.userSecurityPin.update({
      where: { user_id: input.userId },
      data: { failed_attempts: 0, locked_until: null, last_verified_at: new Date() },
    }),
  );
  await recordSecurityAudit({
    ...auditBase,
    action: 'SECURITY_PIN_VERIFIED',
    outcome: 'ALLOWED',
    metadata: { purpose: input.purpose ?? null },
  });
  return { verified: true, expiresAt: row.expires_at };
}

/** Background sweep: rotate every expired PIN, so rotation does not depend on
 *  a user visiting the app. Runs with the platform identity context. */
export async function sweepPinRotations(limit = 200): Promise<{ scanned: number; rotated: number }> {
  const due = await withTenantContext(authIdentityContext(), (tx) =>
    tx.userSecurityPin.findMany({
      where: { expires_at: { lte: new Date() } },
      orderBy: { expires_at: 'asc' },
      take: limit,
      select: { user_id: true, tenant_id: true },
    }),
  );
  let rotated = 0;
  for (const row of due) {
    try {
      const issued = await issueSecurityPin({ userId: row.user_id, reason: 'ROTATION', tenantId: row.tenant_id });
      await announcePinRotation({ userId: row.user_id, tenantId: row.tenant_id, reason: 'ROTATION', expiresAt: issued.expiresAt });
      rotated += 1;
    } catch (err) {
      console.error('[security-pin] rotation failed', row.user_id, (err as Error).message);
    }
  }
  return { scanned: due.length, rotated };
}

/** Issue PINs for accounts that predate the feature (bounded batch). */
export async function backfillMissingPins(limit = 200): Promise<{ issued: number }> {
  const missing = await withTenantContext(authIdentityContext(), async (tx) => {
    const pinned = await tx.userSecurityPin.findMany({ select: { user_id: true } });
    const hasPin = new Set(pinned.map((r) => r.user_id));
    const candidates = await tx.user.findMany({
      where: { account_status: 'ACTIVE' },
      select: { id: true, tenant_id: true },
      orderBy: { id: 'asc' },
      take: limit * 4,
    });
    return candidates.filter((u) => !hasPin.has(u.id)).slice(0, limit);
  });
  let issued = 0;
  for (const row of missing) {
    const existing = await loadPinRow(row.id);
    if (existing) continue;
    const created = await issueSecurityPin({ userId: row.id, reason: 'INITIAL', tenantId: row.tenant_id });
    await announcePinRotation({ userId: row.id, tenantId: row.tenant_id, reason: 'INITIAL', expiresAt: created.expiresAt });
    issued += 1;
  }
  return { issued };
}
