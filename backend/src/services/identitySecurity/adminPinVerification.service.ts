// ============================================================
// WMPC — Administrator Security PIN Verification (verification-only)
// ============================================================
// Administrators NEVER retrieve a PIN. Every check is a blind
// verification: the customer supplies their 4-digit PIN out-of-band
// (e.g. over the phone) and staff submit the candidate for a yes/no
// answer. The service compares the candidate against the keyed HMAC
// (HMAC-SHA256 over "<userId>:<pin>") — it never decrypts, never
// selects pin_ciphertext, and never returns the PIN in any payload,
// query, log or audit row.
//
// PIN storage: each PIN is stored twice, never in plaintext:
//   • pin_hmac       — HMAC-SHA256(keyed) — the ONLY value used here
//   • pin_ciphertext — AES-256-GCM sealed copy, openable only by the
//                     OWNER's viewMySecurityPin path, never by staff
//
// Lifecycle: PINs rotate every 24 h (PIN_TTL_HOURS). An expired PIN
// is never accepted — verification uses the currently active PIN and
// the previous PIN is invalid the instant rotation commits.
//
// Abuse prevention: per-admin+target rate limits, temporary lockouts
// on repeated failures, security alerts, and the existing user-side
// lockout (5 fails / 30 min). Every attempt is audited without the
// submitted PIN value.
//
// Sensitive cases (withdrawals, payout changes, recovery, holds,
// locked PINs, recent friction) require a second administrator and
// stronger re-authentication (step-up + TOTP when enabled). A
// successful PIN check alone never authorises withdrawals, payout
// changes, password resets or any other sensitive action.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withFreshTenantContext } from '../../config/database.js';
import { authIdentityContext } from '../authContext.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordSecurityAudit } from './securityAudit.service.js';
import { assertStepUp } from './stepUp.service.js';
import { locateAccountByIdentifiers } from './customerIdentity.service.js';
import { verifyPinHmac } from './crypto.js';

const prisma = new PrismaClient(prismaClientOptions());

// Minimum documented reason length — must be a real sentence paired
// with a case/ticket reference so every access can be reviewed later.
const MIN_REASON_LENGTH = 10;
const MIN_CASE_REF_LENGTH = 4;

// Abuse prevention for the admin verification path.
// A 4-digit PIN has only 10 000 values; without limits an admin could
// enumerate it. These limits make brute-force discovery infeasible and
// every burst is audited and alerted.
//  - 5 checks per 15 minutes per (admin, target)
//  - 10 checks per 60 minutes per (admin, target)
// After the threshold the service returns 429 and raises a HIGH alert.
const ADMIN_VERIFY_MAX_PER_15M = 5;
const ADMIN_VERIFY_MAX_PER_HOUR = 10;
const ADMIN_VERIFY_FAILED_ALERT_THRESHOLD = 5; // failed in last 60 m → alert
const ADMIN_VERIFY_LOCKOUT_MINUTES = 30;

function windowStartMs(minutes: number): Date {
  return new Date(Date.now() - minutes * 60 * 1000);
}

// Whether this target is "sensitive" and therefore needs a second approver.
// Sensitive = money in motion, open security cases, a locked PIN, or
// recent security friction. The check is deliberately broad so that
// withdrawals, payout account changes and recovery cases are all covered.
async function isSensitiveTarget(userId: number): Promise<{ sensitive: boolean; reasons: string[] }> {
  const reasons: string[] = [];
  const now = new Date();
  const [openHolds, openChanges, pendingWithdrawals, pinLock] = await Promise.all([
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.paymentHold.count({ where: { user_id: userId, status: { in: ['PENDING_SECURITY_REVIEW', 'ESCALATED'] } } }),
    ),
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.payoutDestinationChange.count({
        where: { user_id: userId, status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] } },
      }),
    ),
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.walletWithdrawal.count({ where: { user_id: userId, status: 'PENDING', review_status: 'PENDING' } }),
    ),
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.userSecurityPin.findUnique({ where: { user_id: userId }, select: { locked_until: true } }),
    ),
  ]);

  if (openHolds > 0) reasons.push(`OPEN_HOLDS:${openHolds}`);
  if (openChanges > 0) reasons.push(`OPEN_DESTINATION_CHANGES:${openChanges}`);
  if (pendingWithdrawals > 0) reasons.push(`PENDING_WITHDRAWALS:${pendingWithdrawals}`);
  if (pinLock?.locked_until && pinLock.locked_until.getTime() > now.getTime()) reasons.push('PIN_LOCKED');

  const frictionWindowStart = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentFailures = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.securityAuditEvent.count({
      where: {
        target_type: 'user',
        target_id: userId,
        action: { in: ['SECURITY_PIN_FAILED', 'SECURITY_PIN_LOCKED', 'ADMIN_SECURITY_PIN_VERIFY_FAILED'] },
        occurred_at: { gte: frictionWindowStart },
      },
    }),
  );
  if (recentFailures > 0) reasons.push(`RECENT_PIN_FAILURES:${recentFailures}`);

  return { sensitive: reasons.length > 0, reasons };
}

async function resolveTarget(input: { targetUserId?: number; customerId?: string; username?: string }) {
  if (input.targetUserId) {
    const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.user.findUnique({
        where: { id: input.targetUserId },
        select: { id: true, tenant_id: true, customer_id: true, username: true, role: { select: { name: true } }, account_status: true, created_at: true },
      }),
    );
    if (!user) throw createError(404, 'ACCOUNT_NOT_FOUND', 'Target account not found');
    return user;
  }
  const located = await locateAccountByIdentifiers({ customerId: input.customerId, username: input.username });
  if (!located) throw createError(404, 'ACCOUNT_NOT_FOUND', 'No account matches those identifiers');
  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: located.userId },
      select: { id: true, tenant_id: true, customer_id: true, username: true, role: { select: { name: true } }, account_status: true, created_at: true },
    }),
  );
  if (!user) throw createError(404, 'ACCOUNT_NOT_FOUND', 'Target account not found');
  return user;
}

function validateReasonAndCase(input: { reason: string; caseRef: string }) {
  const reason = String(input.reason ?? '').trim();
  const caseRef = String(input.caseRef ?? '').trim();
  if (reason.length < MIN_REASON_LENGTH) {
    throw createError(400, 'REASON_REQUIRED', `A documented reason (at least ${MIN_REASON_LENGTH} characters) is required`);
  }
  if (caseRef.length < MIN_CASE_REF_LENGTH) {
    throw createError(400, 'CASE_REFERENCE_REQUIRED', 'A case or ticket reference is required');
  }
  return { reason, caseRef };
}

async function validateSecondApprover(adminId: number, approvedBy: number | null | undefined, sensitive: boolean, adminRole: string) {
  if (!sensitive && adminRole !== 'CONTROL_ADMIN') {
    if (approvedBy != null) {
      await assertApproverValid(adminId, approvedBy);
    }
    return { required: false, approvedBy: approvedBy ?? null };
  }

  if (approvedBy == null) {
    throw createError(428, 'SECOND_APPROVAL_REQUIRED', 'This account has money in motion or an open security case, so a second administrator must approve this verification');
  }
  await assertApproverValid(adminId, approvedBy);
  return { required: true, approvedBy };
}

async function assertApproverValid(adminId: number, approvedBy: number) {
  if (approvedBy === adminId) {
    throw createError(403, 'SEGREGATION_OF_DUTIES', 'A second, different administrator must approve this sensitive access');
  }
  const approver = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: approvedBy },
      select: { id: true, account_status: true, role: { select: { name: true } } },
    }),
  );
  if (!approver || approver.account_status !== 'ACTIVE') {
    throw createError(403, 'INVALID_APPROVER', 'The approving administrator is not found or not active');
  }
  if (!['SUPER_ADMIN', 'ADMIN'].includes(approver.role.name)) {
    throw createError(403, 'INVALID_APPROVER', 'The approving administrator is not authorised for this action');
  }
}

function pinStatusOf(row: { expires_at: Date; locked_until: Date | null } | null, now = new Date()): 'ACTIVE' | 'EXPIRED' | 'LOCKED' | 'MISSING' {
  if (!row) return 'MISSING';
  if (row.locked_until && row.locked_until.getTime() > now.getTime()) return 'LOCKED';
  if (row.expires_at.getTime() <= now.getTime()) return 'EXPIRED';
  return 'ACTIVE';
}

// Rate-limit and abuse detection for the admin verification path.
// Every check is counted in the immutable audit trail so the window
// survives restarts and scales across instances.
async function checkAdminVerifyRateLimit(adminId: number, targetUserId: number) {
  const [per15m, perHour] = await Promise.all([
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.securityAuditEvent.count({
        where: {
          actor_id: adminId,
          target_id: targetUserId,
          action: { in: ['ADMIN_SECURITY_PIN_VERIFIED', 'ADMIN_SECURITY_PIN_VERIFY_FAILED', 'ADMIN_SECURITY_PIN_VERIFY_BLOCKED', 'ADMIN_SECURITY_PIN_EXPIRED_ATTEMPT'] },
          occurred_at: { gte: windowStartMs(15) },
        },
      }),
    ),
    withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.securityAuditEvent.count({
        where: {
          actor_id: adminId,
          target_id: targetUserId,
          action: { in: ['ADMIN_SECURITY_PIN_VERIFIED', 'ADMIN_SECURITY_PIN_VERIFY_FAILED', 'ADMIN_SECURITY_PIN_VERIFY_BLOCKED', 'ADMIN_SECURITY_PIN_EXPIRED_ATTEMPT'] },
          occurred_at: { gte: windowStartMs(60) },
        },
      }),
    ),
  ]);
  if (per15m >= ADMIN_VERIFY_MAX_PER_15M || perHour >= ADMIN_VERIFY_MAX_PER_HOUR) {
    // Raise a security alert for the burst — this is the anti-enumeration tripwire.
    try {
      const { raiseStaffAlert } = await import('./payoutProtection.service.js');
      await raiseStaffAlert({
        severity: 'HIGH',
        domain: 'IDENTITY',
        title: 'PIN verification abuse — rate limit exceeded',
        description: `Admin ${adminId} exceeded PIN verification rate limits for target ${targetUserId} (${per15m} in 15m, ${perHour} in 60m). Possible enumeration attempt.`,
        entityType: 'user',
        entityId: targetUserId,
        metadata: { adminId, targetUserId, per15m, perHour },
      });
    } catch {}
    throw createError(429, 'ADMIN_PIN_VERIFY_LIMIT', 'Too many PIN verification attempts for this account. Please wait before retrying.');
  }
}

async function maybeRaiseFailedAlert(adminId: number, targetUserId: number, caseRef: string) {
  const recentFailed = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.securityAuditEvent.count({
      where: {
        actor_id: adminId,
        target_id: targetUserId,
        action: 'ADMIN_SECURITY_PIN_VERIFY_FAILED',
        occurred_at: { gte: windowStartMs(60) },
      },
    }),
  );
  if (recentFailed >= ADMIN_VERIFY_FAILED_ALERT_THRESHOLD) {
    try {
      const { raiseStaffAlert } = await import('./payoutProtection.service.js');
      await raiseStaffAlert({
        severity: 'MEDIUM',
        domain: 'IDENTITY',
        title: 'Repeated PIN verification failures',
        description: `Admin ${adminId} had ${recentFailed} failed PIN verifications for target ${targetUserId} in the last hour (case ${caseRef}).`,
        entityType: 'user',
        entityId: targetUserId,
        metadata: { adminId, targetUserId, recentFailed, caseRef },
      });
    } catch {}
  }
}

// ---------------------------------------------------------------
// Public API — verification only, no reveal
// ---------------------------------------------------------------

/**
 * Verify a candidate PIN without retrieving or revealing the real PIN.
 * The customer supplies their PIN out-of-band and staff submit the
 * candidate for a yes/no answer. Never decrypts; uses the HMAC only.
 */
export async function verifyPinCandidateForAdmin(input: {
  adminId: number;
  adminRole: string;
  targetUserId?: number;
  customerId?: string;
  username?: string;
  candidatePin: string;
  reason: string;
  caseRef: string;
  approvedBy?: number | null;
  stepUpToken?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{
  verified: boolean;
  status: string;
  expiresAt: Date | null;
  target: { userId: number; customerId: string | null; username: string | null };
  caseRef: string;
}> {
  const { reason, caseRef } = validateReasonAndCase({ reason: input.reason, caseRef: input.caseRef });
  assertStepUp(input.stepUpToken, input.adminId, 'ADMIN_PIN_VERIFY');

  const target = await resolveTarget({ targetUserId: input.targetUserId, customerId: input.customerId, username: input.username });
  if (['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN'].includes(target.role.name)) {
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.adminId,
      actorRole: input.adminRole,
      targetType: 'user',
      targetId: target.id,
      targetCustomerId: target.customer_id?.trim() ?? null,
      targetUsername: target.username,
      action: 'ADMIN_SECURITY_PIN_VERIFY_BLOCKED',
      outcome: 'BLOCKED',
      reason: 'attempt to verify PIN for staff account',
      caseRef,
      ipAddress: input.ipAddress ?? null,
      tenantId: target.tenant_id,
    });
    throw createError(403, 'STAFF_ACCOUNT_PROTECTED', 'Staff accounts cannot be accessed through PIN verification');
  }

  const candidate = String(input.candidatePin ?? '').trim();
  if (!/^\d{4}$/.test(candidate)) {
    throw createError(400, 'INVALID_PIN_FORMAT', 'PIN must be exactly four digits');
  }

  const targetUserId = target.id;

  // Enforce per-admin+target rate limits before any crypto work.
  await checkAdminVerifyRateLimit(input.adminId, targetUserId);

  // Sensitive cases need a second approver (withdrawals, payout changes, holds, locked PINs...)
  const sensitivity = await isSensitiveTarget(targetUserId);
  const approval = await validateSecondApprover(input.adminId, input.approvedBy ?? null, sensitivity.sensitive, input.adminRole).catch(async (err) => {
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.adminId,
      actorRole: input.adminRole,
      targetType: 'user',
      targetId: targetUserId,
      targetCustomerId: target.customer_id?.trim() ?? null,
      targetUsername: target.username,
      action: 'ADMIN_SECURITY_PIN_VERIFY_BLOCKED',
      outcome: 'BLOCKED',
      reason: (err as Error).message,
      caseRef,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      metadata: { sensitivity: sensitivity.reasons },
      tenantId: target.tenant_id,
    });
    throw err;
  });

  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.userSecurityPin.findUnique({ where: { user_id: targetUserId }, select: { pin_hmac: true, locked_until: true, expires_at: true } }),
  );
  if (!row) {
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.adminId,
      actorRole: input.adminRole,
      targetType: 'user',
      targetId: targetUserId,
      targetCustomerId: target.customer_id?.trim() ?? null,
      targetUsername: target.username,
      action: 'ADMIN_SECURITY_PIN_VERIFY_FAILED',
      outcome: 'FAILED',
      reason: 'PIN not issued',
      caseRef,
      approvalStatus: approval.required ? 'SECOND_APPROVAL' : 'SINGLE_APPROVAL',
      requestRef: approval.approvedBy ? String(approval.approvedBy) : null,
      ipAddress: input.ipAddress ?? null,
      metadata: { reason, caseRef },
      tenantId: target.tenant_id,
    });
    throw createError(400, 'PIN_NOT_ISSUED', 'A Security PIN has not been issued for this account yet');
  }

  // Expired PINs are never verifiable — rotate first, then reject the stale attempt.
  // The verification service always uses the currently active PIN.
  const statusBefore = pinStatusOf(row);
  if (statusBefore === 'EXPIRED') {
    const { rotatePinIfDue } = await import('./securityPin.service.js');
    await rotatePinIfDue(targetUserId);
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.adminId,
      actorRole: input.adminRole,
      targetType: 'user',
      targetId: targetUserId,
      targetCustomerId: target.customer_id?.trim() ?? null,
      targetUsername: target.username,
      action: 'ADMIN_SECURITY_PIN_EXPIRED_ATTEMPT',
      outcome: 'FAILED',
      reason: 'presented PIN had expired',
      caseRef,
      approvalStatus: approval.required ? 'SECOND_APPROVAL' : 'SINGLE_APPROVAL',
      ipAddress: input.ipAddress ?? null,
      tenantId: target.tenant_id,
    });
    throw createError(401, 'PIN_EXPIRED', 'The Security PIN has rotated. The previous PIN is no longer valid.');
  }

  // Locked PINs cannot be verified even by staff — they must use the one-time challenge alternative.
  if (row.locked_until && row.locked_until.getTime() > Date.now()) {
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.adminId,
      actorRole: input.adminRole,
      targetType: 'user',
      targetId: targetUserId,
      targetCustomerId: target.customer_id?.trim() ?? null,
      targetUsername: target.username,
      action: 'ADMIN_SECURITY_PIN_VERIFY_BLOCKED',
      outcome: 'BLOCKED',
      reason: 'PIN verification is temporarily locked',
      caseRef,
      ipAddress: input.ipAddress ?? null,
      tenantId: target.tenant_id,
    });
    throw createError(423, 'PIN_LOCKED', 'PIN verification is temporarily locked. Use the one-time challenge alternative.', {
      lockedUntil: row.locked_until,
    });
  }

  // Constant-time HMAC comparison — never includes the candidate PIN in any audit/log payload.
  const ok = verifyPinHmac(targetUserId, candidate, row.pin_hmac);

  if (!ok) {
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.adminId,
      actorRole: input.adminRole,
      targetType: 'user',
      targetId: targetUserId,
      targetCustomerId: target.customer_id?.trim() ?? null,
      targetUsername: target.username,
      action: 'ADMIN_SECURITY_PIN_VERIFY_FAILED',
      outcome: 'FAILED',
      reason: 'incorrect PIN presented for verification',
      caseRef,
      approvalStatus: approval.required ? 'SECOND_APPROVAL' : 'SINGLE_APPROVAL',
      requestRef: approval.approvedBy ? String(approval.approvedBy) : null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      // Never log the submitted PIN — reason/caseRef only.
      metadata: { reason, caseRef },
      tenantId: target.tenant_id,
    });
    await maybeRaiseFailedAlert(input.adminId, targetUserId, caseRef);
    return {
      verified: false,
      status: statusBefore,
      expiresAt: row.expires_at,
      target: { userId: targetUserId, customerId: target.customer_id?.trim() ?? null, username: target.username },
      caseRef,
    };
  }

  await recordSecurityAudit({
    actorType: 'STAFF',
    actorId: input.adminId,
    actorRole: input.adminRole,
    targetType: 'user',
    targetId: targetUserId,
    targetCustomerId: target.customer_id?.trim() ?? null,
    targetUsername: target.username,
    action: 'ADMIN_SECURITY_PIN_VERIFIED',
    outcome: 'ALLOWED',
    reason,
    caseRef,
    approvalStatus: approval.required ? 'SECOND_APPROVAL' : 'SINGLE_APPROVAL',
    requestRef: approval.approvedBy ? String(approval.approvedBy) : null,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    metadata: { reason, caseRef },
    tenantId: target.tenant_id,
  });

  // This verification never authorises another action: withdrawals, payout
  // destination changes, password resets and recovery each require their
  // own step-up and capability check on their own routes.

  return {
    verified: true,
    status: statusBefore,
    expiresAt: row.expires_at,
    target: { userId: targetUserId, customerId: target.customer_id?.trim() ?? null, username: target.username },
    caseRef,
  };
}

/**
 * Retrieve the current PIN lifecycle status without revealing the PIN.
 * Useful for triage before deciding whether a one-time challenge is more
 * appropriate. No secret is ever included in the response.
 */
export async function getPinStatusForAdmin(input: {
  adminId: number;
  adminRole: string;
  targetUserId?: number;
  customerId?: string;
  username?: string;
  reason: string;
  caseRef: string;
  stepUpToken?: string | null;
  ipAddress?: string | null;
}): Promise<{
  status: string;
  issuedAt: Date | null;
  expiresAt: Date | null;
  rotationCount: number;
  failedAttempts: number;
  lockedUntil: Date | null;
  lastViewedAt: Date | null;
  rotationDue: boolean;
  target: { userId: number; customerId: string | null; username: string | null };
}> {
  const { reason, caseRef } = validateReasonAndCase({ reason: input.reason, caseRef: input.caseRef });
  assertStepUp(input.stepUpToken, input.adminId, 'ADMIN_PIN_VERIFY');

  const target = await resolveTarget({ targetUserId: input.targetUserId, customerId: input.customerId, username: input.username });
  if (['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN'].includes(target.role.name)) {
    throw createError(403, 'STAFF_ACCOUNT_PROTECTED', 'Staff accounts cannot be accessed through PIN verification');
  }

  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.userSecurityPin.findUnique({ where: { user_id: target.id }, select: { issued_at: true, expires_at: true, rotation_count: true, failed_attempts: true, locked_until: true, last_viewed_at: true } }),
  );

  await recordSecurityAudit({
    actorType: 'STAFF',
    actorId: input.adminId,
    actorRole: input.adminRole,
    targetType: 'user',
    targetId: target.id,
    targetCustomerId: target.customer_id?.trim() ?? null,
    targetUsername: target.username,
    action: 'ADMIN_SECURITY_PIN_STATUS_VIEWED',
    outcome: 'ALLOWED',
    reason,
    caseRef,
    ipAddress: input.ipAddress ?? null,
    tenantId: target.tenant_id,
  });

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
      target: { userId: target.id, customerId: target.customer_id?.trim() ?? null, username: target.username },
    };
  }

  const status = pinStatusOf(row);

  return {
    status,
    issuedAt: row.issued_at,
    expiresAt: row.expires_at,
    rotationCount: row.rotation_count,
    failedAttempts: row.failed_attempts,
    lockedUntil: row.locked_until && row.locked_until.getTime() > Date.now() ? row.locked_until : null,
    lastViewedAt: row.last_viewed_at,
    rotationDue: status === 'EXPIRED',
    target: { userId: target.id, customerId: target.customer_id?.trim() ?? null, username: target.username },
  };
}
