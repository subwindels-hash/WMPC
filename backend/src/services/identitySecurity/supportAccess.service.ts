// ============================================================
// Session 40 — Support verification & administrative account assistance.
//
//   Challenge-response : a support agent who has a Customer ID and a username
//   still cannot prove they are talking to the owner of that account. Staff
//   raise a one-time challenge; the code goes ONLY to the customer's verified
//   channel; the customer reads it back; staff submit it. Nothing reusable is
//   ever handed to staff, and ID + username alone never grant access.
//
//   Support session    : a time-boxed, scoped, fully audited administrative
//   view of a customer account. It is explicitly labelled, it cannot change a
//   password, PIN, recovery factor or payout destination, it cannot move
//   money, and it ends immediately on expiry or on demand.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withFreshTenantContext } from '../../config/database.js';
import { authIdentityContext } from '../authContext.js';
import { createError } from '../../middleware/errorHandler.js';
import { notify } from '../notification.service.js';
import { recordSecurityAudit, assertAuditRecorded } from './securityAudit.service.js';
import {
  computeSecretHmac,
  constantTimeEqualHex,
  generateSupportCode,
  randomOpaqueId,
  randomToken,
  sha256Hex,
} from './crypto.js';
import { locateAccountByIdentifiers } from './customerIdentity.service.js';
import { raiseStaffAlert } from './payoutProtection.service.js';
import { safeBankAccountMask } from '../giftCardTrading/securityCrypto.js';

const prisma = new PrismaClient(prismaClientOptions());

export const CHALLENGE_TTL_MINUTES = 5;
export const CHALLENGE_MAX_ATTEMPTS = 5;
export const SUPPORT_CHALLENGE_PURPOSE = 'ACCOUNT_VERIFICATION';
export const SUPPORT_SESSION_DEFAULT_MINUTES = 15;
export const SUPPORT_SESSION_MAX_MINUTES = 30;
export const SUPPORT_CHALLENGE_VALIDITY_MINUTES = 30;

/** Actions that are NEVER available inside an administrative support session. */
export const SUPPORT_BLOCKED_ACTIONS = [
  'CHANGE_PASSWORD',
  'CHANGE_SECURITY_PIN',
  'VIEW_SECURITY_PIN',
  'CHANGE_RECOVERY_FACTOR',
  'CHANGE_PAYOUT_DESTINATION',
  'INITIATE_WITHDRAWAL',
  'APPROVE_SECURITY_HOLD',
  'RELEASE_PAYMENT',
  'TRANSFER_FUNDS',
] as const;
export type SupportBlockedAction = (typeof SUPPORT_BLOCKED_ACTIONS)[number];

function challengeView(row: {
  challenge_uid: string;
  user_id: number;
  requested_by: number;
  case_ref: string;
  channel: string;
  destination_masked: string;
  status: string;
  attempts: number;
  max_attempts: number;
  expires_at: Date;
  verified_at: Date | null;
  created_at: Date;
}) {
  return {
    challengeUid: row.challenge_uid,
    userId: row.user_id,
    requestedBy: row.requested_by,
    caseRef: row.case_ref,
    channel: row.channel,
    // Only the masked destination is ever returned — never the deliverable code.
    destinationMasked: row.destination_masked,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    expiresAt: row.expires_at,
    verifiedAt: row.verified_at,
    createdAt: row.created_at,
  };
}

/**
 * Raise a one-time challenge for a specific account. Requires BOTH the exact
 * identifier match and an authorised staff actor (enforced by the route).
 */
export async function createVerificationChallenge(input: {
  staffId: number;
  staffRole: string;
  customerId?: string;
  username?: string;
  caseRef: string;
  channel?: 'EMAIL' | 'SMS';
  purpose?: string;
  ipAddress?: string | null;
}) {
  const caseRef = String(input.caseRef ?? '').trim();
  if (caseRef.length < 4) {
    throw createError(400, 'CASE_REFERENCE_REQUIRED', 'A support case or ticket reference is required');
  }
  const account = await locateAccountByIdentifiers({ customerId: input.customerId, username: input.username });
  if (!account) {
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.staffId,
      actorRole: input.staffRole,
      targetType: 'user_lookup',
      action: 'SUPPORT_ACCOUNT_LOOKUP_MISSED',
      outcome: 'FAILED',
      reason: `no account matched the supplied identifiers for case ${caseRef}`,
      caseRef,
      ipAddress: input.ipAddress ?? null,
      metadata: { customerIdProvided: Boolean(input.customerId), usernameProvided: Boolean(input.username) },
    });
    throw createError(404, 'ACCOUNT_NOT_FOUND', 'No account matches those identifiers');
  }

  const channel: 'EMAIL' | 'SMS' = input.channel === 'SMS' && account.phoneMasked ? 'SMS' : 'EMAIL';
  const code = generateSupportCode();
  const challengeUid = randomOpaqueId('SVC');
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MINUTES * 60 * 1000);
  const destinationMasked = channel === 'SMS' ? account.phoneMasked ?? 'the verified phone' : account.emailMasked;

  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportVerificationChallenge.create({
      data: {
        challenge_uid: challengeUid,
        tenant_id: account.tenantId,
        user_id: account.userId,
        requested_by: input.staffId,
        case_ref: caseRef,
        purpose: input.purpose ?? SUPPORT_CHALLENGE_PURPOSE,
        channel,
        destination_masked: destinationMasked,
        code_hmac: computeSecretHmac('support-challenge', `${challengeUid}:${code}`),
        expires_at: expiresAt,
      },
    }),
  );

  // The code is delivered only to the customer's own verified channel. It is
  // never returned in the API response, so the agent cannot read it back.
  await notify(account.userId, {
    type: 'SECURITY',
    title: 'WMPC support verification code',
    body:
      `A WMPC support agent is verifying your account (case ${caseRef}). Your one-time code is ${code}. ` +
      `It expires in ${CHALLENGE_TTL_MINUTES} minutes. Only read it to the WMPC agent you contacted — never share it by email, chat or social media, and WMPC staff will never ask for your password or Security PIN.`,
    data: { kind: 'support_verification_challenge', challengeUid, caseRef, expiresAt: expiresAt.toISOString() },
    channels: channel === 'SMS' ? ['IN_APP', 'SMS'] : ['IN_APP', 'EMAIL'],
  });

  await recordSecurityAudit({
    actorType: 'STAFF',
    actorId: input.staffId,
    actorRole: input.staffRole,
    targetType: 'user',
    targetId: account.userId,
    targetCustomerId: account.customerId,
    targetUsername: account.username,
    action: 'SUPPORT_VERIFICATION_CHALLENGE_ISSUED',
    outcome: 'ALLOWED',
    reason: `case ${caseRef}`,
    caseRef,
    ipAddress: input.ipAddress ?? null,
    metadata: { channel, destinationMasked },
    tenantId: account.tenantId,
  });

  return { ...challengeView(row), requiresCustomerConfirmation: true as const };
}

async function throwChallengeConflict(challengeId: number): Promise<never> {
  const current = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportVerificationChallenge.findUnique({
      where: { id: challengeId },
      select: { status: true },
    }),
  );
  if (current && ['VERIFIED', 'CONSUMED'].includes(current.status)) {
    throw createError(409, 'CHALLENGE_ALREADY_USED', 'This verification code has already been used');
  }
  throw createError(409, 'CHALLENGE_CONFLICT', 'This verification challenge changed while the code was being checked');
}

type SupportChallengeRow = Prisma.SupportVerificationChallengeGetPayload<Record<string, never>>;
type VerifyChallengeTransactionResult = {
  challenge: SupportChallengeRow;
  outcome: 'used' | 'expired' | 'blocked' | 'incorrect' | 'verified';
};

/** Submit the code the customer read back. One-time, short-lived, attempt-capped. */
export async function verifyChallenge(input: {
  staffId: number;
  staffRole: string;
  challengeUid: string;
  code: string;
  ipAddress?: string | null;
}) {
  let challengeId: number | null = null;
  let result: VerifyChallengeTransactionResult;
  try {
    result = await withFreshTenantContext(authIdentityContext(), async (tx): Promise<VerifyChallengeTransactionResult> => {
      // All service transitions for a challenge use this lock. Re-read after
      // acquiring it so concurrent wrong attempts are counted sequentially,
      // and only one correct submission can move PENDING to VERIFIED.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`support-challenge:${input.challengeUid}`}))::text`;
      const challenge = await tx.supportVerificationChallenge.findUnique({ where: { challenge_uid: input.challengeUid } });
      if (!challenge) throw createError(404, 'CHALLENGE_NOT_FOUND', 'Verification challenge not found');
      challengeId = challenge.id;
      if (challenge.requested_by !== input.staffId) {
        throw createError(403, 'CHALLENGE_NOT_YOURS', 'This verification challenge was raised by a different agent');
      }

      const now = new Date();
      if (['VERIFIED', 'CONSUMED', 'CANCELLED'].includes(challenge.status)) {
        return { challenge, outcome: 'used' };
      }
      if (challenge.status === 'EXPIRED' || challenge.expires_at.getTime() <= now.getTime()) {
        let current = challenge;
        if (challenge.status !== 'EXPIRED') {
          current = await tx.supportVerificationChallenge.update({
            where: { id: challenge.id, status: challenge.status, expires_at: { lte: now } },
            data: { status: 'EXPIRED' },
          });
        }
        return { challenge: current, outcome: 'expired' };
      }
      if (challenge.status !== 'PENDING' || challenge.attempts >= challenge.max_attempts) {
        return { challenge, outcome: 'blocked' };
      }

      const presented = String(input.code ?? '').trim();
      const expected = computeSecretHmac('support-challenge', `${challenge.challenge_uid}:${presented}`);
      const ok = /^\d{6}$/.test(presented) && constantTimeEqualHex(expected, challenge.code_hmac);
      if (!ok) {
        const attempts = challenge.attempts + 1;
        const exhausted = attempts >= challenge.max_attempts;
        const updated = await tx.supportVerificationChallenge.update({
          where: { id: challenge.id, status: 'PENDING', attempts: challenge.attempts },
          data: { attempts, status: exhausted ? 'FAILED' : 'PENDING' },
        });
        return { challenge: updated, outcome: 'incorrect' };
      }

      const verifiedAt = new Date();
      const updated = await tx.supportVerificationChallenge.update({
        where: {
          id: challenge.id,
          status: 'PENDING',
          attempts: challenge.attempts,
          expires_at: { gt: verifiedAt },
        },
        data: { status: 'VERIFIED', verified_at: verifiedAt },
      });
      return { challenge: updated, outcome: 'verified' };
    });
  } catch (error) {
    if (challengeId != null && (error as { code?: string } | null)?.code === 'P2025') {
      return throwChallengeConflict(challengeId);
    }
    throw error;
  }

  const { challenge } = result;
  const auditBase = {
    actorType: 'STAFF' as const,
    actorId: input.staffId,
    actorRole: input.staffRole,
    targetType: 'user' as const,
    targetId: challenge.user_id,
    caseRef: challenge.case_ref,
    ipAddress: input.ipAddress ?? null,
    tenantId: challenge.tenant_id,
  };
  if (result.outcome === 'used') {
    throw createError(409, 'CHALLENGE_ALREADY_USED', 'This verification code has already been used');
  }
  if (result.outcome === 'expired') {
    await recordSecurityAudit({ ...auditBase, action: 'SUPPORT_VERIFICATION_EXPIRED', outcome: 'FAILED', reason: 'expired challenge presented' });
    throw createError(410, 'CHALLENGE_EXPIRED', 'This verification code has expired; raise a new challenge');
  }
  if (result.outcome === 'blocked') {
    await recordSecurityAudit({ ...auditBase, action: 'SUPPORT_VERIFICATION_BLOCKED', outcome: 'BLOCKED', reason: 'attempt limit reached' });
    throw createError(429, 'CHALLENGE_ATTEMPTS_EXHAUSTED', 'Too many incorrect attempts on this challenge');
  }
  if (result.outcome === 'incorrect') {
    await recordSecurityAudit({
      ...auditBase,
      action: 'SUPPORT_VERIFICATION_FAILED',
      outcome: 'FAILED',
      reason: `incorrect code (attempt ${challenge.attempts}/${challenge.max_attempts})`,
    });
    return {
      verified: false,
      remainingAttempts: Math.max(0, challenge.max_attempts - challenge.attempts),
      message: 'Incorrect verification code',
    };
  }

  assertAuditRecorded(
    await recordSecurityAudit({
      ...auditBase,
      action: 'SUPPORT_VERIFICATION_VERIFIED',
      outcome: 'ALLOWED',
      reason: `case ${challenge.case_ref} identity confirmed by the account owner`,
      approvalStatus: 'VERIFIED',
      metadata: { channel: challenge.channel, destinationMasked: challenge.destination_masked },
    }),
    'SUPPORT_VERIFICATION_VERIFIED',
  );
  return { verified: true, challenge: challengeView(challenge) };
}

export async function getChallenge(challengeUid: string) {
  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportVerificationChallenge.findUnique({ where: { challenge_uid: challengeUid } }),
  );
  if (!row) throw createError(404, 'CHALLENGE_NOT_FOUND', 'Verification challenge not found');
  return challengeView(row);
}

async function requireVerifiedChallenge(staffId: number, targetUserId: number, caseRef: string) {
  const since = new Date(Date.now() - SUPPORT_CHALLENGE_VALIDITY_MINUTES * 60 * 1000);
  const challenge = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportVerificationChallenge.findFirst({
      where: {
        user_id: targetUserId,
        requested_by: staffId,
        case_ref: caseRef,
        purpose: SUPPORT_CHALLENGE_PURPOSE,
        status: 'VERIFIED',
        consumed_at: null,
        verified_at: { gte: since },
      },
      orderBy: { verified_at: 'desc' },
    }),
  );
  if (!challenge) {
    throw createError(403, 'SUPPORT_CHALLENGE_REQUIRED', 'A passed one-time verification challenge is required before accessing this account');
  }
  return challenge;
}

export async function startSupportSession(input: {
  adminId: number;
  adminRole: string;
  targetUserId: number;
  caseRef: string;
  reason: string;
  scope?: string[];
  durationMinutes?: number;
  approvedBy?: number | null;
  ipAddress?: string | null;
}) {
  const reason = String(input.reason ?? '').trim();
  if (reason.length < 20) {
    throw createError(400, 'REASON_REQUIRED', 'A documented reason (at least 20 characters) is required for administrative access');
  }
  const caseRef = String(input.caseRef ?? '').trim();
  if (!caseRef) throw createError(400, 'CASE_REFERENCE_REQUIRED', 'A case or ticket reference is required');
  if (input.adminId === input.targetUserId) {
    throw createError(400, 'INVALID_TARGET', 'You cannot open an administrative session on your own account');
  }

  const target = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: input.targetUserId },
      select: { id: true, tenant_id: true, customer_id: true, username: true, role: { select: { name: true } } },
    }),
  );
  if (!target) throw createError(404, 'ACCOUNT_NOT_FOUND', 'Target account not found');
  // No unrestricted "log in as any user": staff and administrator accounts are
  // never accessible through account assistance.
  if (['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN'].includes(target.role.name)) {
    throw createError(403, 'STAFF_ACCOUNT_PROTECTED', 'Administrative accounts cannot be accessed through account assistance');
  }

  const challenge = await requireVerifiedChallenge(input.adminId, target.id, caseRef);

  const minutes = Math.min(SUPPORT_SESSION_MAX_MINUTES, Math.max(5, input.durationMinutes ?? SUPPORT_SESSION_DEFAULT_MINUTES));

  // High-risk targets need a second administrator: an account with money in
  // motion, an open destination-verification case or a live security hold.
  const [openHolds, openChanges, pendingWithdrawals] = await Promise.all([
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.paymentHold.count({ where: { user_id: target.id, status: { in: ['PENDING_SECURITY_REVIEW', 'ESCALATED'] } } }),
    ),
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.payoutDestinationChange.count({
        where: { user_id: target.id, status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] } },
      }),
    ),
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.walletWithdrawal.count({ where: { user_id: target.id, status: 'PENDING' } }),
    ),
  ]);
  const requiresSecondApproval = openHolds + openChanges + pendingWithdrawals > 0;
  const approvedBy = requiresSecondApproval ? (input.approvedBy ?? null) : (input.approvedBy ?? null);
  if (requiresSecondApproval && approvedBy == null) {
    throw createError(428, 'SECOND_APPROVAL_REQUIRED', 'This account has money in motion or an open security case, so a second administrator must approve the session');
  }
  if (approvedBy != null && approvedBy === input.adminId) {
    throw createError(403, 'SEGREGATION_OF_DUTIES', 'A second, different administrator must approve the session');
  }
  if (approvedBy != null) {
    const approver = await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.user.findUnique({ where: { id: approvedBy }, select: { id: true, role: { select: { name: true } } } }),
    );
    if (!approver || !['SUPER_ADMIN', 'ADMIN'].includes(approver.role.name)) {
      throw createError(403, 'INVALID_APPROVER', 'The approving administrator is not authorised');
    }
  }

  const token = randomToken(24);
  const sessionUid = randomOpaqueId('SAS');
  const expiresAt = new Date(Date.now() + minutes * 60 * 1000);
  const row = await withFreshTenantContext(authIdentityContext(), async (tx) => {
    // Serialize session creation for this challenge as well as using the
    // conditional update below. The challenge and its session commit or roll
    // back together; a failed session write cannot consume the challenge.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`support-challenge:${challenge.challenge_uid}`}))::text`;
    const consumedAt = new Date();
    const since = new Date(consumedAt.getTime() - SUPPORT_CHALLENGE_VALIDITY_MINUTES * 60 * 1000);
    const consumed = await tx.supportVerificationChallenge.updateMany({
      where: {
        id: challenge.id,
        status: 'VERIFIED',
        consumed_at: null,
        purpose: SUPPORT_CHALLENGE_PURPOSE,
        requested_by: input.adminId,
        user_id: target.id,
        case_ref: caseRef,
        verified_at: { gte: since },
      },
      data: { status: 'CONSUMED', consumed_at: consumedAt },
    });
    if (consumed.count !== 1) {
      throw createError(403, 'SUPPORT_CHALLENGE_REQUIRED', 'A passed one-time verification challenge is required before accessing this account');
    }
    return tx.supportAccessSession.create({
      data: {
        session_uid: sessionUid,
        tenant_id: target.tenant_id,
        admin_id: input.adminId,
        admin_role: input.adminRole,
        target_user_id: target.id,
        verification_challenge_id: challenge.id,
        case_ref: caseRef,
        reason,
        scope: (input.scope?.length ? input.scope : ['PROFILE', 'ORDERS', 'TRANSACTIONS', 'PAYOUTS', 'SECURITY_EVENTS']) as Prisma.InputJsonValue,
        status: 'ACTIVE',
        requires_second_approval: requiresSecondApproval,
        approved_by: approvedBy,
        approved_at: approvedBy != null ? new Date() : null,
        token_hash: sha256Hex(token),
        expires_at: expiresAt,
      },
    });
  });

  assertAuditRecorded(
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.adminId,
      actorRole: input.adminRole,
      actorSessionId: sessionUid,
      targetType: 'user',
      targetId: target.id,
      targetCustomerId: target.customer_id?.trim() ?? null,
      targetUsername: target.username,
      action: 'SUPPORT_SESSION_STARTED',
      outcome: 'ALLOWED',
      reason,
      caseRef,
      requestRef: challenge.challenge_uid,
      ipAddress: input.ipAddress ?? null,
      metadata: { scope: row.scope, expiresAt: expiresAt.toISOString(), approvedBy, durationMinutes: minutes },
      tenantId: target.tenant_id,
    }),
    'SUPPORT_SESSION_STARTED',
  );
  await raiseStaffAlert({
    severity: 'MEDIUM',
    domain: 'IDENTITY',
    title: 'Administrative account session started',
    description: `${input.adminRole} ${input.adminId} opened a ${minutes}-minute support session on account ${target.customer_id?.trim() ?? target.id} (case ${caseRef}).`,
    entityType: 'support_session',
    entityId: row.id,
    tenantId: target.tenant_id,
    metadata: { sessionUid, caseRef },
  });
  await notify(target.id, {
    type: 'SECURITY',
    title: 'WMPC support accessed your account',
    body:
      `A WMPC support agent opened a supervised, time-limited session on your account for case ${caseRef}. ` +
      'They cannot see your password or Security PIN and cannot change your payout destination or move money. ' +
      'If you did not request support, contact WMPC immediately.',
    data: { kind: 'support_session_started', caseRef },
    channels: ['IN_APP', 'EMAIL'],
  });

  return {
    sessionUid,
    // The raw token is returned exactly once, to the administrator who started
    // the session. Only its hash is stored.
    token,
    expiresAt,
    scope: row.scope,
    caseRef,
    status: row.status,
    approvedBy,
    requiresSecondApproval,
  };
}

export interface AuthenticatedSupportSession {
  sessionUid: string;
  adminId: number;
  adminRole: string;
  targetUserId: number;
  caseRef: string;
  scope: string[];
  expiresAt: Date;
}

export async function authenticateSupportSession(token: string): Promise<AuthenticatedSupportSession> {
  if (!token) throw createError(401, 'SUPPORT_SESSION_REQUIRED', 'A support session token is required');
  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportAccessSession.findUnique({ where: { token_hash: sha256Hex(token) } }),
  );
  if (!row) throw createError(401, 'SUPPORT_SESSION_INVALID', 'The support session token is not valid');
  if (row.status !== 'ACTIVE') {
    throw createError(403, 'SUPPORT_SESSION_CLOSED', `This support session is ${row.status.toLowerCase()}`);
  }
  if (row.expires_at.getTime() <= Date.now()) {
    await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.supportAccessSession.update({ where: { id: row.id }, data: { status: 'EXPIRED', ended_at: new Date() } }),
    );
    throw createError(403, 'SUPPORT_SESSION_EXPIRED', 'This support session has expired');
  }
  return {
    sessionUid: row.session_uid,
    adminId: row.admin_id,
    adminRole: row.admin_role,
    targetUserId: row.target_user_id,
    caseRef: row.case_ref,
    scope: Array.isArray(row.scope) ? (row.scope as string[]) : [],
    expiresAt: row.expires_at,
  };
}

export async function recordSupportSessionAccess(session: AuthenticatedSupportSession, area: string, detail?: Record<string, unknown>) {
  await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportAccessSession.update({
      where: { session_uid: session.sessionUid },
      data: { action_count: { increment: 1 } },
    }),
  );
  await recordSecurityAudit({
    actorType: 'STAFF',
    actorId: session.adminId,
    actorRole: session.adminRole,
    actorSessionId: session.sessionUid,
    targetType: 'support_session',
    targetId: null,
    action: 'SUPPORT_SESSION_ACCESS',
    outcome: 'ALLOWED',
    reason: `read ${area} under administrative assistance`,
    caseRef: session.caseRef,
    metadata: detail ?? { area },
  });
}

/** Refuse an action that must never be possible inside administrative assistance. */
export function assertSupportSessionAllows(action: SupportBlockedAction): void {
  if (SUPPORT_BLOCKED_ACTIONS.includes(action)) {
    throw createError(
      403,
      'BLOCKED_DURING_SUPPORT_SESSION',
      `"${action.replace(/_/g, ' ').toLowerCase()}" is not permitted while acting inside an administrative support session`,
      { blockedAction: action },
    );
  }
}

export async function endSupportSession(input: {
  sessionUid: string;
  actorId: number;
  actorRole: string;
  reason?: string;
  revoked?: boolean;
}) {
  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportAccessSession.findUnique({ where: { session_uid: input.sessionUid } }),
  );
  if (!row) throw createError(404, 'SUPPORT_SESSION_NOT_FOUND', 'Support session not found');
  if (row.status !== 'ACTIVE') return supportSessionView(row);
  const now = new Date();
  const updated = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportAccessSession.update({
      where: { id: row.id },
      data: {
        status: input.revoked ? 'REVOKED' : 'ENDED',
        ended_at: now,
        ended_by: input.actorId,
        end_reason: input.reason?.trim() || (input.revoked ? 'Revoked by administrator' : 'Ended by administrator'),
      },
    }),
  );
  await recordSecurityAudit({
    actorType: 'STAFF',
    actorId: input.actorId,
    actorRole: input.actorRole,
    actorSessionId: row.session_uid,
    targetType: 'support_session',
    targetId: row.id,
    action: input.revoked ? 'SUPPORT_SESSION_REVOKED' : 'SUPPORT_SESSION_ENDED',
    outcome: 'COMPLETED',
    reason: updated.end_reason ?? undefined,
    caseRef: row.case_ref,
    metadata: { durationSeconds: Math.round((now.getTime() - row.started_at.getTime()) / 1000), actionCount: row.action_count },
    tenantId: row.tenant_id,
  });
  return supportSessionView(updated);
}

/** Sweep: expire sessions whose time-box elapsed even if nobody used them. */
export async function expireStaleSupportSessions(limit = 100): Promise<{ expired: number }> {
  const now = new Date();
  const stale = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportAccessSession.findMany({
      where: { status: 'ACTIVE', expires_at: { lte: now } },
      take: limit,
      select: { id: true, session_uid: true, admin_id: true, admin_role: true, case_ref: true, tenant_id: true },
    }),
  );
  for (const row of stale) {
    await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.supportAccessSession.update({ where: { id: row.id }, data: { status: 'EXPIRED', ended_at: now, end_reason: 'Time limit reached' } }),
    );
    await recordSecurityAudit({
      actorType: 'SYSTEM',
      actorId: null,
      targetType: 'support_session',
      targetId: row.id,
      action: 'SUPPORT_SESSION_EXPIRED',
      outcome: 'COMPLETED',
      reason: 'time-box elapsed',
      caseRef: row.case_ref,
      actorSessionId: row.session_uid,
      tenantId: row.tenant_id,
    });
  }
  return { expired: stale.length };
}

export function supportSessionView(row: {
  session_uid: string;
  admin_id: number;
  admin_role: string;
  target_user_id: number;
  case_ref: string;
  reason: string;
  scope: Prisma.JsonValue;
  status: string;
  requires_second_approval: boolean;
  approved_by: number | null;
  approved_at: Date | null;
  started_at: Date;
  expires_at: Date;
  ended_at: Date | null;
  end_reason: string | null;
  action_count: number;
}) {
  return {
    sessionUid: row.session_uid,
    adminId: row.admin_id,
    adminRole: row.admin_role,
    targetUserId: row.target_user_id,
    caseRef: row.case_ref,
    reason: row.reason,
    scope: Array.isArray(row.scope) ? row.scope : [],
    status: row.status,
    requiresSecondApproval: row.requires_second_approval,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    startedAt: row.started_at,
    expiresAt: row.expires_at,
    endedAt: row.ended_at,
    endReason: row.end_reason,
    actionCount: row.action_count,
    labelled: true as const,
    restrictedActions: SUPPORT_BLOCKED_ACTIONS,
  };
}

export async function listSupportSessions(filters: { status?: string; adminId?: number; targetUserId?: number; limit?: number } = {}) {
  const rows = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.supportAccessSession.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.adminId ? { admin_id: filters.adminId } : {}),
        ...(filters.targetUserId ? { target_user_id: filters.targetUserId } : {}),
      },
      orderBy: { id: 'desc' },
      take: Math.min(200, filters.limit ?? 50),
    }),
  );
  return rows.map(supportSessionView);
}

/** Read-only account summary surfaced inside a support session (never secrets). */
export async function readAccountAsSupport(input: { session: AuthenticatedSupportSession; area: string }) {
  const userId = input.session.targetUserId;
  const allowed = input.session.scope.length ? input.session.scope : ['PROFILE'];
  if (!allowed.includes(input.area)) {
    throw createError(403, 'SCOPE_DENIED', `This session is not scoped for ${input.area.toLowerCase()}`);
  }
  const summary = await withTenantContext(authIdentityContext(), async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        customer_id: true,
        username: true,
        first_name: true,
        last_name: true,
        email: true,
        phone: true,
        account_status: true,
        email_verified: true,
        two_factor_enabled: true,
        country_code: true,
        created_at: true,
        last_login_at: true,
        role: { select: { name: true } },
      },
    });
    if (!user) throw createError(404, 'ACCOUNT_NOT_FOUND', 'Target account not found');
    const [wallet, withdrawals, redemptions, destinations, securityEvents] = await Promise.all([
      tx.wallet.findUnique({ where: { user_id: userId }, select: { balance: true, pending_balance: true, frozen_balance: true, currency: true } }),
      tx.walletWithdrawal.findMany({
        where: { user_id: userId },
        orderBy: { id: 'desc' },
        take: 10,
        select: { withdrawal_uid: true, amount_ngn: true, status: true, provider_status: true, review_status: true, created_at: true },
      }),
      tx.giftCardTradeRedemption.findMany({
        where: { user_id: userId },
        orderBy: { id: 'desc' },
        take: 10,
        select: { redemption_uid: true, status: true, settlement_amount_ngn: true, created_at: true },
      }),
      tx.customerBankAccount.findMany({
        where: { user_id: userId },
        select: { bank_name: true, masked_account_number: true, payout_status: true, is_default: true },
      }),
      tx.securityAuditEvent.findMany({
        where: { target_type: 'user', target_id: userId },
        orderBy: { id: 'desc' },
        take: 10,
        select: { occurred_at: true, action: true, outcome: true, reason: true },
      }),
    ]);
    return {
      profile: {
        customerId: user.customer_id?.trim() ?? null,
        username: user.username,
        displayName: `${user.first_name} ${user.last_name}`.trim(),
        emailMasked: maskEmail(user.email),
        phoneMasked: user.phone ? maskPhone(user.phone) : null,
        accountType: user.role?.name ?? 'CUSTOMER',
        accountStatus: user.account_status,
        emailVerified: user.email_verified,
        twoFactorEnabled: user.two_factor_enabled,
        countryCode: user.country_code?.trim() ?? null,
        createdAt: user.created_at,
        lastLoginAt: user.last_login_at,
      },
      wallet: wallet
        ? {
            balance: wallet.balance.toString(),
            pendingBalance: wallet.pending_balance.toString(),
            frozenBalance: wallet.frozen_balance.toString(),
            currency: wallet.currency,
          }
        : null,
      withdrawals,
      redemptions,
      payoutDestinations: destinations.map((destination) => ({
        ...destination,
        masked_account_number: safeBankAccountMask(destination.masked_account_number) ?? '••••',
      })),
      recentSecurityEvents: securityEvents,
      // Explicitly absent: password_hash, two_factor_secret, PIN (hmac, sealed
      // copy or plaintext), tokens, full bank account numbers.
    };
  });
  await recordSupportSessionAccess(input.session, input.area);
  return { ...summary, administrativeSession: { labelled: true, sessionUid: input.session.sessionUid, caseRef: input.session.caseRef } };
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  return `${(local ?? '').slice(0, 2)}${'*'.repeat(Math.max(2, (local ?? '').length - 2))}@${domain}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D+/g, '');
  return digits.length >= 4 ? `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}` : '****';
}
