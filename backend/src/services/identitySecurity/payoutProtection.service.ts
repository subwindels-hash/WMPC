// ============================================================
// Session 40 — Payout destination protection, payment holds and the
// provider-execution-layer guard.
//
// The customer payout destination is the single most valuable thing an attacker
// can change on an account, because changing it redirects real money. This
// module therefore treats a destination change as a security event, not a
// profile edit:
//
//   1. Provider verification of an account NUMBER is not proof of OWNERSHIP.
//      A newly added or changed destination is UNVERIFIED — Payout Restricted
//      until identity re-authentication + ownership verification + (for a
//      change) an authorised reviewer's decision are all on record.
//   2. Re-submitting the same new account never bypasses the workflow; it
//      returns the same open case.
//   3. The dispatch guard runs in a FRESH read immediately before the provider
//      transfer instruction is created. A destination that became restricted
//      between request time and dispatch time is still blocked, and the
//      provider adapter is never called.
//   4. Every step writes to the immutable security audit trail, and holds can
//      only be released when their conditions are actually met.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withFreshTenantContext, onPostCommit } from '../../config/database.js';
import { authIdentityContext } from '../authContext.js';
import { createError } from '../../middleware/errorHandler.js';
import { notify } from '../notification.service.js';
import { recordSecurityAudit, assertAuditRecorded } from './securityAudit.service.js';
import { assertStepUp } from './stepUp.service.js';
import { randomOpaqueId, stripSecrets } from './crypto.js';
import { PAYOUT_CHANGE_PENDING_MESSAGE } from './payoutAccountChange.service.js';
import { resolveVendorAccountNumber, vendorAccountMask, vendorBankCode } from '../vendorAccount.service.js';
import { computeBankAccountHash, safeBankAccountMask } from '../giftCardTrading/securityCrypto.js';
import { redact, redactText } from '../../utils/redact.js';

const prisma = new PrismaClient(prismaClientOptions());

/**
 * Run an effect only after the managed transaction that created its subject
 * commits. Inside an outer transaction this queues the effect; otherwise the
 * caller's own transaction has already committed and the effect runs directly.
 */
async function runAfterCommit(effect: () => Promise<unknown>): Promise<void> {
  if (!onPostCommit(async () => { await effect(); })) {
    await effect();
  }
}

export const PAYOUT_STATUSES = [
  'UNVERIFIED',
  'VERIFICATION_REQUIRED',
  'PENDING_SECURITY_REVIEW',
  'PENDING_REVIEW',
  'VERIFIED',
  'RESTRICTED',
] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const DESTINATION_CHANGE_STATUSES = [
  'VERIFICATION_REQUIRED',
  'PENDING_SECURITY_REVIEW',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'ESCALATED',
  'EXPIRED',
] as const;

export const HOLD_REASON_CODES = [
  'DESTINATION_CHANGE',
  'SUSPICIOUS_LOGIN',
  'IDENTITY_FAILURE',
  'FRAUD_ALERT',
  'COMPLIANCE',
  'DISPUTE',
  'UNUSUAL_ACTIVITY',
] as const;
export type HoldReasonCode = (typeof HOLD_REASON_CODES)[number];

export const HOLD_STATUSES = [
  'PENDING_SECURITY_REVIEW',
  'APPROVED',
  'REJECTED',
  'ESCALATED',
  'RELEASED',
] as const;

// Oversight-only roles (CONTROL_ADMIN) can read the review center and the
// audit trail but can never decide a payout destination or release a hold.
const STAFF_APPROVER_ROLES = ['ADMIN', 'SUPER_ADMIN'];

function normalizeName(value: string | null | undefined): string {
  return String(value ?? '').toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function namesOverlap(accountName: string | null | undefined, profileName: string): boolean {
  const a = new Set(normalizeName(accountName).split(' ').filter((t) => t.length > 2));
  const b = new Set(normalizeName(profileName).split(' ').filter((t) => t.length > 2));
  if (!a.size || !b.size) return false;
  for (const token of a) if (b.has(token)) return true;
  return false;
}

/** Platform-level security alert. Uses the existing SecurityEvent stream. */
export async function raiseStaffAlert(input: {
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  domain: 'IDENTITY' | 'AUTHENTICATION' | 'FRAUD' | 'WALLET' | 'PAYMENT';
  title: string;
  description: string;
  entityType: string;
  entityId?: number | null;
  tenantId?: number | null;
  metadata?: Record<string, unknown> | null;
}) {
  try {
    await withFreshTenantContext(
      { tenantId: input.tenantId ?? null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'security.alerts', requestId: undefined },
      (tx) =>
        tx.securityEvent.create({
          data: {
            tenant_id: input.tenantId ?? null,
            domain: input.domain,
            severity: input.severity,
            entity_type: input.entityType,
            entity_id: input.entityId ?? null,
            title: input.title,
            description: redactText(input.description),
            source: 'system',
            metadata: (input.metadata ? stripSecrets(redact(input.metadata)) : undefined) as Prisma.InputJsonValue | undefined,
          },
        }),
    );
  } catch (err) {
    console.error('[security-alert] failed to record', input.title, (err as Error).message);
  }
}

interface DestinationAccountRow {
  id: number;
  user_id: number;
  tenant_id: number | null;
  bank_code: string;
  bank_name: string;
  masked_account_number: string | null;
  account_name: string | null;
  country: string;
  verification_status: string;
  payout_status: string;
  payout_verified_at: Date | null;
  is_default: boolean;
}

async function loadAccount(accountId: number): Promise<DestinationAccountRow | null> {
  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.customerBankAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        user_id: true,
        tenant_id: true,
        bank_code: true,
        bank_name: true,
        masked_account_number: true,
        account_name: true,
        country: true,
        verification_status: true,
        payout_status: true,
        payout_verified_at: true,
        is_default: true,
      },
    }),
  );
  return (row as DestinationAccountRow | null) ?? null;
}

// ------------------------------------------------------------------
// Risk assessment for a destination change
// ------------------------------------------------------------------

export interface DestinationRisk {
  level: 'LOW' | 'MEDIUM' | 'HIGH';
  flags: string[];
  requiresSecondApproval: boolean;
}

export async function assessDestinationRisk(input: {
  userId: number;
  accountName: string | null;
  accountCountry: string;
  changeType: 'FIRST_DESTINATION' | 'DESTINATION_CHANGE';
}): Promise<DestinationRisk> {
  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: input.userId },
      select: { first_name: true, last_name: true, country_code: true, created_at: true },
    }),
  );
  const flags: string[] = [];
  let level: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';

  const profileName = `${user?.first_name ?? ''} ${user?.last_name ?? ''}`.trim();
  if (input.accountName && profileName && !namesOverlap(input.accountName, profileName)) {
    flags.push('ACCOUNT_NAME_MISMATCH');
    level = 'MEDIUM';
  }
  if (user?.country_code && input.accountCountry && user.country_code.toUpperCase() !== input.accountCountry.toUpperCase()) {
    flags.push('COUNTRY_MISMATCH');
    if (level === 'LOW') level = 'MEDIUM';
  }
  if (user?.created_at && Date.now() - user.created_at.getTime() < 24 * 60 * 60 * 1000) {
    flags.push('NEW_ACCOUNT');
    if (level === 'LOW') level = 'MEDIUM';
  }

  // Recent security friction on the account makes a destination change a
  // high-risk action even when the details themselves look ordinary.
  //
  // The window starts at the account's creation time, not just 24 h ago: the
  // audit trail is append-only and outlives the account, and a numeric id can
  // later belong to a different account (restored data, an id-reusing import,
  // or repeated test fixtures). Counting a predecessor's failed logins or PIN
  // lockouts against a brand-new customer would hold up their first payout for
  // no reason.
  const since = new Date(Math.max(Date.now() - 24 * 60 * 60 * 1000, user?.created_at?.getTime() ?? 0));
  const recentFriction = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.securityAuditEvent.count({
      where: {
        target_id: input.userId,
        target_type: 'user',
        occurred_at: { gte: since },
        action: { in: ['SECURITY_PIN_LOCKED', 'SUSPICIOUS_LOGIN', 'STEP_UP_FAILED'] },
      },
    }),
  );
  if (recentFriction >= 2) {
    flags.push('RECENT_SECURITY_FRICTION');
    level = 'HIGH';
  }

  if (input.changeType === 'DESTINATION_CHANGE') {
    const recentChanges = await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.payoutDestinationChange.count({
        where: { user_id: input.userId, created_at: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
      }),
    );
    if (recentChanges >= 2) {
      flags.push('REPEATED_DESTINATION_CHANGES');
      level = 'HIGH';
    }
  }

  return { level, flags, requiresSecondApproval: level === 'HIGH' };
}

// ------------------------------------------------------------------
// Destination change workflow
// ------------------------------------------------------------------

export interface RecordDestinationInput {
  userId: number;
  tenantId: number | null;
  accountId: number;
  gateway: string;
  bankCode: string;
  bankName: string;
  accountName: string | null;
  accountCountry: string;
  /** Set by the secure add/change path after the single-use grant is consumed. */
  previousAccountVerificationId?: number | null;
  /** Secure API callers set this so a concurrent first registration cannot bypass change verification. */
  requirePreviousAccountVerification?: boolean;
  identityReauthenticatedAt?: Date | null;
  pendingReview?: boolean;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Called by the payout-destination service AFTER the provider resolved the
 * account. Returns the account's new payout state and the open case (if any).
 */
export async function recordDestinationChange(input: RecordDestinationInput) {
  // Serialise destination workflow creation per owner. The lock is transaction
  // scoped and is reused by the caller's outer destination transaction when
  // this function is invoked from the secure add/change path.
  return withTenantContext(authIdentityContext(), async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout-customer:${input.userId}`}))::text`;
    return recordDestinationChangeInTransaction(input);
  });
}

async function recordDestinationChangeInTransaction(input: RecordDestinationInput) {
  const user = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, tenant_id: true, customer_id: true, username: true, first_name: true, last_name: true },
    }),
  );
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'Account not found');
  const destination = await withTenantContext(authIdentityContext(), (tx) =>
    tx.customerBankAccount.findFirst({
      where: { id: input.accountId, user_id: input.userId },
      select: { id: true, masked_account_number: true },
    }),
  );
  if (!destination) throw createError(404, 'DESTINATION_NOT_FOUND', 'Payout destination not found for this owner');

  const previous = await withTenantContext(authIdentityContext(), (tx) =>
    tx.customerBankAccount.findFirst({
      where: {
        user_id: input.userId,
        id: { not: input.accountId },
      },
      orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
      select: { id: true, bank_name: true, masked_account_number: true, is_default: true, payout_status: true },
    }),
  );

  // There is one open customer destination workflow per owner. Re-submitting
  // the same destination reuses it; a different destination cannot race in a
  // second review case or replace the pending one.
  const open = await withTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findFirst({
      where: {
        user_id: input.userId,
        account_type: 'CUSTOMER',
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
      },
      orderBy: { id: 'desc' },
    }),
  );
  if (open) {
    if (open.account_id !== input.accountId) {
      throw createError(409, 'PAYOUT_CHANGE_IN_PROGRESS', 'A different payout destination is already pending security review');
    }
    return {
      change: open,
      changeUid: open.change_uid,
      payoutStatus: ['PENDING_SECURITY_REVIEW', 'PENDING_REVIEW'].includes(open.status) ? open.status : 'VERIFICATION_REQUIRED',
      changeType: open.change_type,
      reused: true,
      requiresIdentityVerification: open.identity_reauthenticated_at == null,
      requiresOwnershipVerification: open.ownership_verified_at == null,
      requiresReviewer: true,
      risk: { level: open.risk_level as 'LOW' | 'MEDIUM' | 'HIGH', flags: (open.risk_flags as string[] | null) ?? [], requiresSecondApproval: open.requires_second_approval },
    };
  }

  const changeType: 'FIRST_DESTINATION' | 'DESTINATION_CHANGE' = previous ? 'DESTINATION_CHANGE' : 'FIRST_DESTINATION';
  if (changeType === 'DESTINATION_CHANGE' && input.requirePreviousAccountVerification) {
    // Re-check the destination and consumed grant in the same locked
    // transaction. A destination added concurrently must not turn this request
    // into an unverified change merely because the initial context was empty.
    const verificationId = input.previousAccountVerificationId;
    if (!verificationId) {
      throw createError(403, 'PREVIOUS_ACCOUNT_VERIFICATION_REQUIRED', 'Previous payout account verification is required');
    }
    const grant = await withTenantContext(authIdentityContext(), (tx) =>
      tx.payoutAccountChangeVerification.findFirst({
        where: {
          id: verificationId,
          user_id: input.userId,
          account_type: 'CUSTOMER',
          previous_account_id: previous!.id,
          status: 'CONSUMED',
          verified_at: { not: null },
          consumed_at: { not: null },
        },
        select: { id: true },
      }),
    );
    if (!grant) {
      throw createError(403, 'PREVIOUS_ACCOUNT_VERIFICATION_REQUIRED', 'Previous payout account verification is required');
    }
  }
  const risk = await assessDestinationRisk({
    userId: input.userId,
    accountName: input.accountName,
    accountCountry: input.accountCountry,
    changeType,
  });

  // A first destination for an account with no prior payee is provider-verified
  // and released immediately unless the risk scan is HIGH. Every CHANGE starts
  // unverified and needs identity + ownership + a reviewer.
  const autoApprove = changeType === 'FIRST_DESTINATION' && risk.level !== 'HIGH' && !input.pendingReview;
  const status = autoApprove ? 'APPROVED' : input.pendingReview ? 'PENDING_REVIEW' : 'VERIFICATION_REQUIRED';
  // Only the masked value ever leaves the destination service.
  const newMasked = safeBankAccountMask(destination.masked_account_number);

  const changeUid = randomOpaqueId('PDC');
  const caseRef = randomOpaqueId('CASE-PDC');
  const now = new Date();
  const change = await withTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.create({
      data: {
        change_uid: changeUid,
        tenant_id: input.tenantId ?? user.tenant_id ?? null,
        user_id: input.userId,
        account_id: input.accountId,
        account_type: 'CUSTOMER',
        change_type: changeType,
        previous_account_id: previous?.id ?? null,
        previous_account_verification_id: input.previousAccountVerificationId ?? null,
        previous_bank_name: previous?.bank_name ?? null,
        previous_masked_account: safeBankAccountMask(previous?.masked_account_number),
        new_bank_code: input.bankCode,
        new_bank_name: input.bankName,
        new_masked_account: newMasked ?? 'unknown',
        new_account_name: input.accountName ?? null,
        status,
        provider_verification_status: 'VERIFIED',
        identity_reauthenticated_at: input.identityReauthenticatedAt ?? (autoApprove ? now : null),
        ownership_verified_at: autoApprove ? now : null,
        ownership_evidence: autoApprove
          ? ({ method: 'provider_account_resolution', provider: input.gateway, resolvedAt: now.toISOString() } as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        risk_level: risk.level,
        risk_flags: risk.flags as unknown as Prisma.InputJsonValue,
        requires_second_approval: risk.requiresSecondApproval,
        requested_by: input.userId,
        case_ref: caseRef,
        reviewed_at: autoApprove ? now : null,
        decision_reason: autoApprove ? 'First payout destination, provider-verified, no elevated risk signals' : null,
      },
    }),
  );

  const payoutStatus: PayoutStatus = autoApprove ? 'VERIFIED' : status as PayoutStatus;
  const destinationUpdate = await withTenantContext(authIdentityContext(), (tx) =>
    tx.customerBankAccount.updateMany({
      where: { id: input.accountId, user_id: input.userId },
      data: {
        payout_status: payoutStatus,
        payout_restricted_reason: autoApprove ? null : 'Destination unverified — payouts to this account are restricted',
        payout_verified_at: autoApprove ? now : null,
        last_destination_change_id: change.id,
        // A new destination only becomes the default once it can actually be
        // paid to; the existing verified destination keeps working meanwhile.
        is_default: autoApprove ? true : false,
      },
    }),
  );
  if (destinationUpdate.count !== 1) {
    throw createError(409, 'DESTINATION_OWNER_INVALID', 'The destination no longer belongs to this owner');
  }
  if (autoApprove) {
    await withTenantContext(authIdentityContext(), (tx) =>
      tx.customerBankAccount.updateMany({
        where: { user_id: input.userId, id: { not: input.accountId } },
        data: { is_default: false },
      }),
    );
  }

  await runAfterCommit(() => recordSecurityAudit({
    actorType: 'USER',
    actorId: input.userId,
    actorRole: 'ACCOUNT_OWNER',
    targetType: 'user',
    targetId: input.userId,
    targetCustomerId: user.customer_id?.trim() ?? null,
    targetUsername: user.username,
    action: changeType === 'DESTINATION_CHANGE' ? 'PAYOUT_DESTINATION_CHANGE_REQUESTED' : 'PAYOUT_DESTINATION_ADDED',
    outcome: 'COMPLETED',
    reason: changeType === 'DESTINATION_CHANGE' ? 'Customer added a new payout destination' : 'Customer added their first payout destination',
    caseRef,
    approvalStatus: status,
    destinationChangeId: change.id,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    metadata: {
      changeType,
      previousAccountVerificationId: input.previousAccountVerificationId ?? null,
      provider: input.gateway,
      previousMasked: safeBankAccountMask(previous?.masked_account_number),
      newMasked: newMasked,
      riskLevel: risk.level,
      riskFlags: risk.flags,
      autoApproved: autoApprove,
    },
    tenantId: input.tenantId ?? user.tenant_id ?? null,
  }));

  if (!autoApprove) {
    await createSecurityHold({
      userId: input.userId,
      tenantId: input.tenantId ?? user.tenant_id ?? null,
      subjectType: 'DESTINATION',
      subjectId: change.id,
      reasonCode: 'DESTINATION_CHANGE',
      riskLevel: risk.level,
      reviewReason: 'Payout destination changed — payouts to the new destination are restricted pending verification',
      destinationChangeId: change.id,
      notifyOwner: false,
    });
    await runAfterCommit(() => raiseStaffAlert({
      severity: risk.level === 'HIGH' ? 'CRITICAL' : 'HIGH',
      domain: 'IDENTITY',
      title: 'Payout destination changed — review required',
      description: `Customer ${user.customer_id?.trim() ?? input.userId} changed their payout destination to ${newMasked}. Payouts to the new account are restricted until identity and ownership are verified and a reviewer approves.`,
      entityType: 'payout_destination_change',
      entityId: change.id,
      tenantId: input.tenantId ?? user.tenant_id ?? null,
      metadata: { caseRef, riskLevel: risk.level, riskFlags: risk.flags },
    }));
  }

  await runAfterCommit(() => notify(input.userId, {
    type: 'SECURITY',
    title: changeType === 'DESTINATION_CHANGE'
      ? 'Payout destination change received'
      : 'Payout destination added',
    body: autoApprove
      ? `A payout destination ending ${String(newMasked).slice(-4)} is now active on your WMPC account. If you did not add this account, contact WMPC support immediately.`
      : `${PAYOUT_CHANGE_PENDING_MESSAGE} Destination ${newMasked ?? 'unknown'} is held until security review.`,
    data: {
      kind: 'payout_destination_change',
      caseRef,
      changeType,
      status,
      maskedAccount: newMasked,
    },
    channels: ['IN_APP', 'EMAIL'],
  }));

  return {
    change,
    changeUid,
    payoutStatus,
    changeType,
    reused: false,
    requiresIdentityVerification: !autoApprove,
    requiresOwnershipVerification: !autoApprove,
    requiresReviewer: !autoApprove,
    risk,
    caseRef,
  };
}

/**
 * Record a vendor destination change against a separate pending row. The
 * active VendorSettlementAccount is deliberately not read for writing here:
 * it remains the payout rail's current destination until decideDestinationChange
 * explicitly promotes the pending row.
 */
export async function recordVendorDestinationChange(input: {
  vendorId: number;
  tenantId: number | null;
  pendingAccountId: number;
  gateway: string;
  legalBusinessName: string;
  previousAccountVerificationId?: number | null;
  identityReauthenticatedAt?: Date | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  const result = await withTenantContext(authIdentityContext(), async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`payout-vendor:${input.vendorId}`}))::text`;
    const pending = await tx.vendorPayoutAccount.findUnique({ where: { id: input.pendingAccountId } });
    if (!pending || pending.vendor_id !== input.vendorId || pending.payout_status !== 'PENDING_REVIEW') {
      throw createError(409, 'VENDOR_PENDING_ACCOUNT_INVALID', 'The pending vendor payout account is not eligible for review');
    }
    const active = await tx.vendorSettlementAccount.findUnique({ where: { vendor_id: input.vendorId } });
    // A first registration may have a protected, inactive draft but no prior
    // payable destination. Later changes must always prove ownership of the
    // currently active destination; an inactive/rejected draft is not a bypass.
    const firstDestination = !active
      || (!active.is_active && active.verification_status !== 'VERIFIED');
    if (!firstDestination && (!active?.is_active || active.verification_status !== 'VERIFIED')) {
      throw createError(409, 'VENDOR_PENDING_ACCOUNT_INVALID', 'The current vendor destination is not active and provider-verified');
    }
    const verificationId = input.previousAccountVerificationId;
    const grant = firstDestination || !verificationId ? null : await tx.payoutAccountChangeVerification.findFirst({
      where: {
        id: verificationId,
        user_id: input.vendorId,
        account_type: 'VENDOR',
        previous_account_id: active!.id,
        status: 'CONSUMED',
        verified_at: { not: null },
      },
      select: { id: true, verified_at: true },
    });
    if (!firstDestination && (!input.previousAccountVerificationId || !grant)) {
      throw createError(403, 'PREVIOUS_ACCOUNT_VERIFICATION_REQUIRED', 'Previous vendor payout account verification is required');
    }
    if (!input.legalBusinessName.trim() || !pending.account_holder_name?.trim()) {
      throw createError(400, 'BUSINESS_IDENTITY_REQUIRED', 'A legal business name and account holder name are required');
    }
    const profile = await tx.vendorProfile.findUnique({
      where: { user_id: input.vendorId },
      select: { business_name: true, is_verified: true },
    });
    if (!profile?.business_name.trim()) {
      throw createError(409, 'VENDOR_KYC_INCOMPLETE', 'Complete the verified vendor business profile before changing settlement details');
    }
    const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (normalize(profile.business_name) !== normalize(input.legalBusinessName)) {
      throw createError(400, 'BUSINESS_NAME_MISMATCH', 'The settlement legal business name must match the verified vendor business profile');
    }
    const open = await tx.payoutDestinationChange.findFirst({
      where: {
        user_id: input.vendorId,
        account_type: 'VENDOR',
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
      },
      orderBy: { id: 'desc' },
    });
    if (open) {
      if (open.account_id !== pending.id) {
        throw createError(409, 'VENDOR_REVIEW_IN_PROGRESS', 'A different vendor payout destination is already pending security review');
      }
      return { change: open, reused: true, firstDestination };
    }

    const now = new Date();
    const changeUid = randomOpaqueId('PDC');
    const caseRef = randomOpaqueId('CASE-PDC');
    const change = await tx.payoutDestinationChange.create({
      data: {
        change_uid: changeUid,
        tenant_id: input.tenantId ?? active?.tenant_id ?? null,
        user_id: input.vendorId,
        account_id: pending.id,
        account_type: 'VENDOR',
        change_type: firstDestination ? 'FIRST_DESTINATION' : 'DESTINATION_CHANGE',
        previous_account_id: firstDestination ? null : active!.id,
        previous_account_verification_id: firstDestination ? null : grant!.id,
        previous_bank_name: firstDestination ? null : active!.bank_name,
        previous_masked_account: firstDestination ? null : vendorAccountMask(active!),
        new_bank_code: pending.bank_code ?? 'VENDOR',
        new_bank_name: pending.bank_name,
        new_masked_account: vendorAccountMask(pending) ?? 'unknown',
        new_account_name: pending.account_holder_name,
        status: 'PENDING_REVIEW',
        provider_verification_status: pending.verification_status === 'VERIFIED' ? 'VERIFIED' : 'PENDING',
        identity_reauthenticated_at: firstDestination
          ? input.identityReauthenticatedAt ?? null
          : input.identityReauthenticatedAt ?? grant!.verified_at,
        ownership_verified_at: null,
        risk_level: 'MEDIUM',
        risk_flags: firstDestination ? ['VENDOR_FIRST_DESTINATION'] : ['VENDOR_DESTINATION_CHANGE'],
        requires_second_approval: false,
        requested_by: input.vendorId,
        case_ref: caseRef,
      },
    });
    await tx.vendorPayoutAccount.update({
      where: { id: pending.id },
      data: { payout_status: 'PENDING_REVIEW', is_active: false },
    });
    await tx.paymentHold.create({
      data: {
        hold_uid: randomOpaqueId('HOLD'),
        tenant_id: change.tenant_id,
        user_id: input.vendorId,
        subject_type: 'DESTINATION',
        subject_id: change.id,
        reason_code: 'DESTINATION_CHANGE',
        status: 'PENDING_SECURITY_REVIEW',
        destination_change_id: change.id,
        case_ref: randomOpaqueId('CASE-HOLD'),
        risk_level: 'MEDIUM',
        review_reason: 'Vendor payout destination change pending security review',
        created_by: input.vendorId,
      },
    });
    return { change, reused: false, firstDestination };
  });

  const change = result.change;
  const firstDestination = result.firstDestination;
  if (!result.reused) {
    await runAfterCommit(async () => {
      await recordSecurityAudit({
        actorType: 'USER', actorId: input.vendorId, actorRole: 'VENDOR',
        targetType: 'payout_destination_change', targetId: change.id,
        action: firstDestination ? 'PAYOUT_DESTINATION_ADDED' : 'PAYOUT_DESTINATION_CHANGE_REQUESTED', outcome: 'COMPLETED',
        reason: firstDestination ? 'Vendor registered their first settlement destination' : 'Vendor requested a new settlement destination', caseRef: change.case_ref,
        approvalStatus: change.status, destinationChangeId: change.id,
        ipAddress: input.ipAddress ?? null, userAgent: input.userAgent ?? null,
        metadata: {
          accountType: 'VENDOR', previousAccountVerificationId: input.previousAccountVerificationId,
          previousMasked: change.previous_masked_account, newMasked: change.new_masked_account,
        },
        tenantId: change.tenant_id,
      });
      await raiseStaffAlert({
        severity: 'HIGH', domain: 'PAYMENT', title: firstDestination ? 'Vendor first payout destination — review required' : 'Vendor payout destination change — review required',
        description: firstDestination
          ? `Vendor ${input.vendorId} registered a first settlement destination ending ${String(change.new_masked_account).slice(-4)}. It remains inactive pending reviewer approval.`
          : `Vendor ${input.vendorId} requested a settlement destination ending ${String(change.new_masked_account).slice(-4)}. The active destination remains unchanged pending reviewer approval.`,
        entityType: 'payout_destination_change', entityId: change.id, tenantId: change.tenant_id,
        metadata: { caseRef: change.case_ref },
      });
      await notify(input.vendorId, {
        type: 'SECURITY', title: firstDestination ? 'Vendor first payout destination received' : 'Vendor payout destination change received',
        body: firstDestination
          ? `${PAYOUT_CHANGE_PENDING_MESSAGE} The first destination remains inactive while this request is reviewed.`
          : `${PAYOUT_CHANGE_PENDING_MESSAGE} The current settlement destination remains active while this request is reviewed.`,
        data: { kind: 'payout_destination_change', caseRef: change.case_ref, status: change.status, maskedAccount: change.new_masked_account },
        channels: ['IN_APP', 'EMAIL'],
      });
    });
  }
  return {
    change,
    changeUid: change.change_uid,
    payoutStatus: 'PENDING_REVIEW',
    changeType: firstDestination ? 'FIRST_DESTINATION' : 'DESTINATION_CHANGE',
    reused: result.reused,
    requiresIdentityVerification: change.identity_reauthenticated_at == null,
    requiresOwnershipVerification: change.ownership_verified_at == null,
    requiresReviewer: true,
    risk: { level: 'MEDIUM' as const, flags: firstDestination ? ['VENDOR_FIRST_DESTINATION'] : ['VENDOR_DESTINATION_CHANGE'], requiresSecondApproval: false },
    caseRef: change.case_ref,
  };
}

/** Owner re-authenticates for a destination change (step-up token). */
export async function verifyChangeIdentity(input: {
  userId: number;
  changeUid: string;
  stepUpToken?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  assertStepUp(input.stepUpToken, input.userId, 'PAYOUT_DESTINATION_CHANGE');
  const change = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findUnique({ where: { change_uid: input.changeUid } }),
  );
  if (!change || change.user_id !== input.userId) {
    throw createError(404, 'DESTINATION_CHANGE_NOT_FOUND', 'Destination change case not found');
  }
  if (!['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW'].includes(change.status)) {
    throw createError(409, 'DESTINATION_CHANGE_CLOSED', `This destination change is already ${change.status.toLowerCase()}`);
  }
  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: input.userId }, select: { customer_id: true, username: true, tenant_id: true } }),
  );
  const now = new Date();
  const nextStatus = change.status === 'PENDING_REVIEW'
    ? 'PENDING_REVIEW'
    : change.ownership_verified_at ? 'PENDING_SECURITY_REVIEW' : 'VERIFICATION_REQUIRED';
  const updated = await withFreshTenantContext(authIdentityContext(), async (tx) => {
    // Optimistic concurrency: do not overwrite a decision or another
    // verification that changed the case after it was read above.
    const result = await tx.payoutDestinationChange.updateMany({
      where: {
        id: change.id,
        user_id: input.userId,
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW'] },
        identity_reauthenticated_at: change.identity_reauthenticated_at,
        ownership_verified_at: change.ownership_verified_at,
      },
      data: { identity_reauthenticated_at: now, status: nextStatus },
    });
    if (result.count !== 1) {
      throw createError(409, 'DESTINATION_CHANGE_CONFLICT', 'The destination change changed while identity was being verified');
    }
    return tx.payoutDestinationChange.findUniqueOrThrow({ where: { id: change.id } });
  });
  await recordSecurityAudit({
    actorType: 'USER',
    actorId: input.userId,
    actorRole: 'ACCOUNT_OWNER',
    targetType: 'payout_destination_change',
    targetId: change.id,
    targetCustomerId: user?.customer_id?.trim() ?? null,
    targetUsername: user?.username ?? null,
    action: 'PAYOUT_DESTINATION_IDENTITY_VERIFIED',
    outcome: 'ALLOWED',
    reason: 'owner re-authenticated for destination change',
    caseRef: change.case_ref,
    approvalStatus: nextStatus,
    destinationChangeId: change.id,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    tenantId: change.tenant_id,
  });
  return destinationChangeView(updated);
}

/** Ownership evidence (provider resolution / statement upload / callback). */
export async function verifyChangeOwnership(input: {
  changeUid: string;
  actorId: number | null;
  actorRole: string;
  method: 'PROVIDER_ACCOUNT_RESOLUTION' | 'BANK_STATEMENT' | 'CALLBACK_VERIFICATION' | 'MANUAL_EVIDENCE';
  reference?: string | null;
  notes?: string | null;
  tenantId?: number | null;
}) {
  const change = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findUnique({ where: { change_uid: input.changeUid } }),
  );
  if (!change) throw createError(404, 'DESTINATION_CHANGE_NOT_FOUND', 'Destination change case not found');
  if (input.actorRole === 'ACCOUNT_OWNER') {
    if (!input.actorId || change.user_id !== input.actorId) {
      throw createError(404, 'DESTINATION_CHANGE_NOT_FOUND', 'Destination change case not found');
    }
  } else {
    if (!input.actorId || !STAFF_APPROVER_ROLES.includes(input.actorRole)) {
      throw createError(403, 'FORBIDDEN', 'Ownership evidence requires the account owner or an authorised reviewer');
    }
    if (change.user_id === input.actorId) {
      throw createError(403, 'SELF_REVIEW_FORBIDDEN', 'The account owner cannot verify ownership as a reviewer');
    }
  }
  if (!['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'].includes(change.status)) {
    throw createError(409, 'DESTINATION_CHANGE_CLOSED', `This destination change is already ${change.status.toLowerCase()}`);
  }
  const now = new Date();
  const nextStatus = change.status === 'PENDING_REVIEW'
    ? 'PENDING_REVIEW'
    : change.identity_reauthenticated_at ? 'PENDING_SECURITY_REVIEW' : 'VERIFICATION_REQUIRED';
  const updated = await withFreshTenantContext(authIdentityContext(), async (tx) => {
    const result = await tx.payoutDestinationChange.updateMany({
      where: {
        id: change.id,
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
        identity_reauthenticated_at: change.identity_reauthenticated_at,
        ownership_verified_at: change.ownership_verified_at,
      },
      data: {
        ownership_verified_at: now,
        ownership_evidence: stripSecrets(redact({
          method: input.method,
          reference: input.reference ?? null,
          notes: input.notes ?? null,
          verifiedBy: input.actorId,
          verifiedAt: now.toISOString(),
        })) as Prisma.InputJsonValue,
        status: nextStatus,
      },
    });
    if (result.count !== 1) {
      throw createError(409, 'DESTINATION_CHANGE_CONFLICT', 'The destination change changed while ownership evidence was being recorded');
    }
    return tx.payoutDestinationChange.findUniqueOrThrow({ where: { id: change.id } });
  });
  await recordSecurityAudit({
    actorType: input.actorRole === 'ACCOUNT_OWNER' ? 'USER' : 'STAFF',
    actorId: input.actorId,
    actorRole: input.actorRole,
    targetType: 'payout_destination_change',
    targetId: change.id,
    action: 'PAYOUT_DESTINATION_OWNERSHIP_VERIFIED',
    outcome: 'ALLOWED',
    reason: input.method,
    caseRef: change.case_ref,
    approvalStatus: nextStatus,
    destinationChangeId: change.id,
    metadata: { method: input.method, reference: input.reference ?? null },
    tenantId: change.tenant_id,
  });
  return destinationChangeView(updated);
}

function destinationChangeView(row: {
  change_uid: string;
  user_id: number | null;
  status: string;
  change_type: string;
  risk_level: string;
  risk_flags: Prisma.JsonValue;
  requires_second_approval: boolean;
  identity_reauthenticated_at: Date | null;
  ownership_verified_at: Date | null;
  previous_bank_name: string | null;
  previous_masked_account: string | null;
  new_bank_name: string;
  new_masked_account: string;
  new_account_name: string | null;
  case_ref: string;
  provider_verification_status: string | null;
  decision_reason: string | null;
  reviewed_by: number | null;
  reviewed_at: Date | null;
  second_approver_id: number | null;
  second_approved_at: Date | null;
  created_at: Date;
}) {
  const previousMask = safeBankAccountMask(row.previous_masked_account);
  const newMask = safeBankAccountMask(row.new_masked_account) ?? 'unknown';
  return {
    changeUid: row.change_uid,
    userId: row.user_id,
    status: row.status,
    changeType: row.change_type,
    riskLevel: row.risk_level,
    riskFlags: (row.risk_flags as string[] | null) ?? [],
    requiresSecondApproval: row.requires_second_approval,
    identityReauthenticatedAt: row.identity_reauthenticated_at,
    ownershipVerifiedAt: row.ownership_verified_at,
    previousDestination: previousMask
      ? { bankName: row.previous_bank_name, maskedAccount: previousMask }
      : null,
    newDestination: { bankName: row.new_bank_name, maskedAccount: newMask, accountName: row.new_account_name },
    caseRef: row.case_ref,
    providerVerificationStatus: row.provider_verification_status,
    decisionReason: row.decision_reason,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    secondApproverId: row.second_approver_id,
    secondApprovedAt: row.second_approved_at,
    createdAt: row.created_at,
  };
}

export async function getDestinationChange(changeUid: string, userId?: number) {
  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findUnique({ where: { change_uid: changeUid } }),
  );
  if (!row || (userId !== undefined && row.user_id !== userId)) {
    throw createError(404, 'DESTINATION_CHANGE_NOT_FOUND', 'Destination change case not found');
  }
  return destinationChangeView(row);
}

export async function listMyDestinationChanges(userId: number) {
  const rows = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findMany({
      where: { user_id: userId },
      orderBy: { id: 'desc' },
      take: 50,
    }),
  );
  return rows.map(destinationChangeView);
}

/**
 * Authorised reviewer decision on a destination change.
 *
 *  • approval requires identity + ownership evidence to be on record
 *  • high-risk cases require a SECOND, different approver
 *  • the reviewer can never be the account owner
 *  • release happens only here, never on the strength of a login or of the
 *    provider confirming that the account number exists
 */
export async function decideDestinationChange(input: {
  changeUid: string;
  actorId: number;
  actorRole: string;
  decision: 'APPROVE' | 'REJECT' | 'ESCALATE';
  reason: string;
  secondApproverId?: number | null;
  ipAddress?: string | null;
}) {
  if (!STAFF_APPROVER_ROLES.includes(input.actorRole)) {
    throw createError(403, 'FORBIDDEN', 'This action requires an authorised security reviewer');
  }
  const submittedReason = String(input.reason ?? '').trim();
  if (submittedReason.length < 10) {
    throw createError(400, 'REASON_REQUIRED', 'A documented reason (at least 10 characters) is required');
  }
  // The reason is copied into several operational records. Redact it once at
  // the boundary so a bank number typed into a reviewer note cannot leak into
  // a hold, withdrawal, alert, notification, or review response later.
  const reason = redactText(submittedReason);
  const change = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findUnique({ where: { change_uid: input.changeUid } }),
  );
  if (!change) throw createError(404, 'DESTINATION_CHANGE_NOT_FOUND', 'Destination change case not found');
  if (change.user_id === input.actorId) {
    throw createError(403, 'SELF_REVIEW_FORBIDDEN', 'You cannot review your own destination change');
  }

  const now = new Date();
  if (input.decision === 'ESCALATE') {
    const updated = await withFreshTenantContext(authIdentityContext(), async (tx) => {
      const result = await tx.payoutDestinationChange.updateMany({
        where: {
          id: change.id,
          status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
          reviewed_at: change.reviewed_at,
        },
        data: {
          status: 'ESCALATED',
          requires_second_approval: true,
          reviewed_by: input.actorId,
          reviewed_at: now,
          decision_reason: reason,
        },
      });
      if (result.count !== 1) {
        throw createError(409, 'DESTINATION_CHANGE_CONFLICT', 'The destination change was decided by another reviewer');
      }
      return tx.payoutDestinationChange.findUniqueOrThrow({ where: { id: change.id } });
    });
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.actorId,
      actorRole: input.actorRole,
      targetType: 'payout_destination_change',
      targetId: change.id,
      action: 'PAYOUT_DESTINATION_ESCALATED',
      outcome: 'BLOCKED',
      reason,
      caseRef: change.case_ref,
      approvalStatus: 'ESCALATED',
      destinationChangeId: change.id,
      ipAddress: input.ipAddress ?? null,
      tenantId: change.tenant_id,
    });
    await raiseStaffAlert({
      severity: 'HIGH',
      domain: 'IDENTITY',
      title: 'Destination change escalated',
      description: `Destination change ${change.change_uid} was escalated by ${input.actorRole} ${input.actorId}: ${reason}`,
      entityType: 'payout_destination_change',
      entityId: change.id,
      tenantId: change.tenant_id,
    });
    return destinationChangeView(updated);
  }

  if (input.decision === 'REJECT') {
    const updated = await withFreshTenantContext(authIdentityContext(), async (tx) => {
      const claimed = await tx.payoutDestinationChange.updateMany({
        where: {
          id: change.id,
          status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
          reviewed_at: change.reviewed_at,
        },
        data: {
          status: 'REJECTED',
          reviewed_by: input.actorId,
          reviewed_at: now,
          decision_reason: reason,
        },
      });
      if (claimed.count !== 1) {
        throw createError(409, 'DESTINATION_CHANGE_CONFLICT', 'The destination change was decided by another reviewer');
      }
      const row = await tx.payoutDestinationChange.findUniqueOrThrow({ where: { id: change.id } });
      if (change.account_id && change.account_type === 'VENDOR') {
        if (!change.user_id) {
          throw createError(409, 'DESTINATION_OWNER_INVALID', 'The vendor destination review case has no owner');
        }
        const rejected = await tx.vendorPayoutAccount.updateMany({
          where: { id: change.account_id, vendor_id: change.user_id },
          data: {
            payout_status: 'RESTRICTED',
            verification_status: 'REJECTED',
            payout_verified_at: null,
            is_active: false,
          },
        });
        if (rejected.count !== 1) {
          throw createError(409, 'VENDOR_PENDING_ACCOUNT_INVALID', 'The vendor destination does not belong to this review case');
        }
        if (change.change_type === 'FIRST_DESTINATION') {
          // The legacy row is only an inactive draft for a first registration.
          // Mark it rejected so a corrected first registration can reuse it;
          // never mark an active destination rejected by a later-change case.
          await tx.vendorSettlementAccount.updateMany({
            where: { vendor_id: change.user_id, is_active: false },
            data: { verification_status: 'REJECTED' },
          });
        }
      } else if (change.account_id) {
        if (!change.user_id) {
          throw createError(409, 'DESTINATION_OWNER_INVALID', 'The destination review case has no owner');
        }
        const rejected = await tx.customerBankAccount.updateMany({
          where: { id: change.account_id, user_id: change.user_id },
          data: {
            payout_status: 'RESTRICTED',
            payout_restricted_reason: `Payout destination rejected by security review: ${reason}`,
            payout_verified_at: null,
            is_default: false,
          },
        });
        if (rejected.count !== 1) {
          throw createError(409, 'DESTINATION_OWNER_INVALID', 'The customer destination does not belong to this review case');
        }
      }
      // Close the review artifacts with the same decision. Leaving a hold or
      // withdrawal review pending after rejection would make the queue state
      // contradict the destination decision.
      await tx.paymentHold.updateMany({
        where: { destination_change_id: change.id, status: { in: ['PENDING_SECURITY_REVIEW', 'ESCALATED'] } },
        data: {
          status: 'REJECTED',
          decided_by: input.actorId,
          decided_at: now,
          release_reason: `Destination change rejected: ${reason}`,
        },
      });
      await tx.walletWithdrawal.updateMany({
        where: { destination_change_id: change.id, review_status: 'PENDING' },
        data: {
          review_status: 'REJECTED',
          reviewed_by: input.actorId,
          reviewed_at: now,
          review_reason: `Destination change rejected: ${reason}`,
        },
      });
      return row;
    });
    assertAuditRecorded(
      await recordSecurityAudit({
        actorType: 'STAFF',
        actorId: input.actorId,
        actorRole: input.actorRole,
        targetType: 'payout_destination_change',
        targetId: change.id,
        action: 'PAYOUT_DESTINATION_REJECTED',
        outcome: 'BLOCKED',
        reason,
        caseRef: change.case_ref,
        approvalStatus: 'REJECTED',
        destinationChangeId: change.id,
        ipAddress: input.ipAddress ?? null,
        tenantId: change.tenant_id,
      }),
      'PAYOUT_DESTINATION_REJECTED',
    );
    if (change.user_id) {
      await notify(change.user_id, {
        type: 'SECURITY',
        title: 'Payout destination could not be verified',
        body:
          `The payout destination ${change.new_masked_account} could not be verified, so payouts to it stay blocked. ` +
          'Your previous verified destination is unaffected. You can add a destination and re-verify, or contact WMPC support to appeal.',
        data: { kind: 'payout_destination_rejected', caseRef: change.case_ref },
        channels: ['IN_APP', 'EMAIL'],
      });
    }
    return destinationChangeView(updated);
  }

  // APPROVE
  if (change.status === 'APPROVED') {
    return destinationChangeView(change);
  }
  if (!['PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'].includes(change.status)) {
    throw createError(409, 'DESTINATION_CHANGE_NOT_READY', 'Identity and ownership verification must be completed before this destination can be approved');
  }
  if (!change.identity_reauthenticated_at || !change.ownership_verified_at) {
    throw createError(409, 'DESTINATION_CHANGE_NOT_READY', 'Identity and ownership verification must be completed before this destination can be approved');
  }
  if (change.requires_second_approval) {
    if (!input.secondApproverId) {
      throw createError(428, 'SECOND_APPROVAL_REQUIRED', 'This is a high-risk destination change and requires a second, different approver');
    }
    if (input.secondApproverId === input.actorId) {
      throw createError(403, 'SEGREGATION_OF_DUTIES', 'The second approver must be a different authorised person');
    }
    if (input.secondApproverId === change.user_id) {
      throw createError(403, 'SEGREGATION_OF_DUTIES', 'The account owner cannot approve their own destination change');
    }
  }
  const updated = await withFreshTenantContext(authIdentityContext(), async (tx) => {
    if (change.requires_second_approval) {
      // Re-read the approver inside the decision transaction so a role/status
      // change cannot make a stale pre-check authorize a payout release.
      const secondApprover = await tx.user.findUnique({
        where: { id: input.secondApproverId! },
        select: { account_status: true, role: { select: { name: true } } },
      });
      if (
        !secondApprover
        || secondApprover.account_status !== 'ACTIVE'
        || !STAFF_APPROVER_ROLES.includes(secondApprover.role.name)
      ) {
        throw createError(403, 'SECOND_APPROVER_NOT_AUTHORISED', 'The second approver must be an active authorised security reviewer');
      }
    }
    const claimed = await tx.payoutDestinationChange.updateMany({
      where: {
        id: change.id,
        status: { in: ['PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
        reviewed_at: change.reviewed_at,
        identity_reauthenticated_at: change.identity_reauthenticated_at,
        ownership_verified_at: change.ownership_verified_at,
        requires_second_approval: change.requires_second_approval,
      },
      data: {
        status: 'APPROVED',
        reviewed_by: input.actorId,
        reviewed_at: now,
        decision_reason: reason,
        second_approver_id: input.secondApproverId ?? null,
        second_approved_at: input.secondApproverId ? now : null,
      },
    });
    if (claimed.count !== 1) {
      throw createError(409, 'DESTINATION_CHANGE_CONFLICT', 'The destination change was decided or updated by another request');
    }
    const row = await tx.payoutDestinationChange.findUniqueOrThrow({ where: { id: change.id } });
    if (change.account_id && change.account_type === 'VENDOR') {
      const pending = await tx.vendorPayoutAccount.findUnique({ where: { id: change.account_id } });
      const pendingNumber = pending ? resolveVendorAccountNumber(pending) : null;
      const pendingFingerprint = pendingNumber && pending
        ? computeBankAccountHash(vendorBankCode(null, pending.bank_code), pendingNumber)
        : null;
      if (
        !pending
        || pending.vendor_id !== change.user_id
        || pending.payout_status !== 'PENDING_REVIEW'
        || pending.is_active
        || pending.verification_status !== 'VERIFIED'
        || !['PAYSTACK', 'FLUTTERWAVE'].includes(pending.verification_provider ?? '')
        || !pending.verified_at
        || !pending.encrypted_account_number
        || !pendingNumber
        || !pendingFingerprint
        || pending.account_number_hash !== pendingFingerprint
        || !pending.account_holder_name?.trim()
      ) {
        throw createError(409, 'VENDOR_PENDING_ACCOUNT_INVALID', 'The approved vendor destination is incomplete, inconsistent, or not provider-verified and pending review');
      }
      const active = await tx.vendorSettlementAccount.findUnique({ where: { vendor_id: pending.vendor_id } });
      const activeData = {
        legal_business_name: active?.legal_business_name ?? pending.account_holder_name,
        bank_country: pending.bank_country,
        bank_name: pending.bank_name,
        bank_code: pending.bank_code,
        // Keep the approved destination encrypted. The payout rail decrypts it
        // only inside the provider boundary; no plaintext copy is written here.
        bank_account_identifier: null,
        account_number_hash: pending.account_number_hash,
        encrypted_account_number: pending.encrypted_account_number,
        masked_account_number: pending.masked_account_number,
        account_holder_name: pending.account_holder_name,
        verification_status: 'VERIFIED',
        is_active: true,
      };
      if (active) {
        await tx.vendorSettlementAccount.update({ where: { id: active.id }, data: activeData });
      } else {
        await tx.vendorSettlementAccount.create({
          data: {
            vendor_id: pending.vendor_id,
            tenant_id: change.tenant_id,
            settlement_currency: 'NGN',
            provider_connection: null,
            ...activeData,
          },
        });
      }
      await tx.vendorPayoutAccount.update({
        where: { id: pending.id },
        data: {
          payout_status: 'VERIFIED',
          verification_status: 'VERIFIED',
          payout_verified_at: now,
          payout_verified_by: input.actorId,
          verified_at: pending.verified_at ?? now,
          is_active: false,
        },
      });
    } else if (change.account_id) {
      if (!change.user_id) {
        throw createError(409, 'DESTINATION_OWNER_INVALID', 'The destination review case has no owner');
      }
      const approvedDestination = await tx.customerBankAccount.updateMany({
        where: { id: change.account_id, user_id: change.user_id },
        data: {
          payout_status: 'VERIFIED',
          payout_restricted_reason: null,
          payout_verified_at: now,
          payout_verified_by: input.actorId,
          is_default: true,
        },
      });
      if (approvedDestination.count !== 1) {
        throw createError(409, 'DESTINATION_OWNER_INVALID', 'The customer destination does not belong to this review case');
      }
      await tx.customerBankAccount.updateMany({
        where: { user_id: change.user_id, id: { not: change.account_id } },
        data: { is_default: false },
      });
    }
    // Release every hold that was waiting for exactly this condition.
    await tx.paymentHold.updateMany({
      where: { destination_change_id: change.id, status: { in: ['PENDING_SECURITY_REVIEW', 'ESCALATED'] } },
      data: {
        status: 'RELEASED',
        released_at: now,
        release_reason: 'Destination verified and approved by security review',
        decided_by: input.actorId,
        decided_at: now,
        second_approver_id: input.secondApproverId ?? null,
        second_approved_at: input.secondApproverId ? now : null,
      },
    });
    await tx.walletWithdrawal.updateMany({
      where: { destination_change_id: change.id, review_status: 'PENDING' },
      data: { review_status: 'APPROVED', reviewed_by: input.actorId, reviewed_at: now, review_reason: 'Destination approved by security review' },
    });
    return row;
  });
  assertAuditRecorded(
    await recordSecurityAudit({
      actorType: 'STAFF',
      actorId: input.actorId,
      actorRole: input.actorRole,
      targetType: 'payout_destination_change',
      targetId: change.id,
      action: 'PAYOUT_DESTINATION_APPROVED',
      outcome: 'ALLOWED',
      reason,
      caseRef: change.case_ref,
      approvalStatus: 'APPROVED',
      destinationChangeId: change.id,
      ipAddress: input.ipAddress ?? null,
      metadata: { secondApproverId: input.secondApproverId ?? null },
      tenantId: change.tenant_id,
    }),
    'PAYOUT_DESTINATION_APPROVED',
  );
  if (change.user_id) {
    await notify(change.user_id, {
      type: 'SECURITY',
      title: 'Payout destination verified',
      body: `Your payout destination ${change.new_masked_account} is verified and is now your default payout account.`,
      data: { kind: 'payout_destination_approved', caseRef: change.case_ref },
      channels: ['IN_APP', 'EMAIL'],
    });
  }
  return destinationChangeView(updated);
}

// ------------------------------------------------------------------
// Payment holds
// ------------------------------------------------------------------

export async function createSecurityHold(input: {
  userId: number | null;
  tenantId: number | null;
  subjectType: 'WITHDRAWAL' | 'PAYOUT' | 'DESTINATION' | 'REDEMPTION';
  subjectId: number;
  withdrawalUid?: string | null;
  amountMinor?: bigint | number | null;
  reasonCode: HoldReasonCode;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  reviewReason: string;
  destinationChangeId?: number | null;
  createdBy?: number | null;
  notifyOwner?: boolean;
  caseRef?: string | null;
}) {
  const holdUid = randomOpaqueId('HOLD');
  const caseRef = input.caseRef ?? randomOpaqueId('CASE-HOLD');
  const reviewReason = redactText(input.reviewReason);
  const row = await withTenantContext(authIdentityContext(), async (tx) => {
    const hold = await tx.paymentHold.create({
      data: {
        hold_uid: holdUid,
        tenant_id: input.tenantId,
        user_id: input.userId,
        subject_type: input.subjectType,
        subject_id: input.subjectId,
        withdrawal_uid: input.withdrawalUid ?? null,
        amount_minor: input.amountMinor != null ? BigInt(input.amountMinor as number) : null,
        reason_code: input.reasonCode,
        status: 'PENDING_SECURITY_REVIEW',
        destination_change_id: input.destinationChangeId ?? null,
        case_ref: caseRef,
        risk_level: input.riskLevel ?? 'MEDIUM',
        review_reason: reviewReason,
        created_by: input.createdBy ?? null,
      },
    });
    if (input.subjectType === 'WITHDRAWAL') {
      await tx.walletWithdrawal.updateMany({
        where: { id: input.subjectId },
        data: {
          review_status: 'PENDING',
          review_reason: reviewReason,
          security_hold_uid: holdUid,
        },
      });
    }
    return hold;
  });

  await runAfterCommit(() => recordSecurityAudit({
    actorType: input.createdBy ? 'STAFF' : 'SYSTEM',
    actorId: input.createdBy ?? null,
    targetType: input.subjectType.toLowerCase(),
    targetId: input.subjectId,
    action: 'SECURITY_HOLD_CREATED',
    outcome: 'BLOCKED',
    reason: reviewReason,
    caseRef,
    approvalStatus: 'PENDING_SECURITY_REVIEW',
    destinationChangeId: input.destinationChangeId ?? null,
    transactionRef: input.withdrawalUid ?? null,
    metadata: { reasonCode: input.reasonCode, riskLevel: input.riskLevel ?? 'MEDIUM' },
    tenantId: input.tenantId,
  }));
  const ownerUserId = input.userId;
  if (input.notifyOwner !== false && ownerUserId) {
    await runAfterCommit(() => notify(ownerUserId, {
      type: 'SECURITY',
      title: 'Payment pending security review',
      body:
        'A payment on your WMPC account is pending security review. Your funds are reserved and have not been released. ' +
        'You will be notified when the review is complete.',
      data: { kind: 'payment_hold', caseRef },
      channels: ['IN_APP', 'EMAIL'],
    }));
  }
  return { ...row, caseRef, holdUid };
}

export async function listHolds(filters: { status?: string; userId?: number; limit?: number } = {}) {
  const rows = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.paymentHold.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.userId ? { user_id: filters.userId } : {}),
      },
      orderBy: { id: 'desc' },
      take: Math.min(200, filters.limit ?? 50),
    }),
  );
  return rows.map(holdView);
}

export function holdView(row: {
  hold_uid: string;
  user_id: number | null;
  subject_type: string;
  subject_id: number;
  withdrawal_uid: string | null;
  amount_minor: bigint | null;
  currency: string;
  reason_code: string;
  status: string;
  case_ref: string;
  risk_level: string;
  review_reason: string | null;
  created_by: number | null;
  decided_by: number | null;
  decided_at: Date | null;
  second_approver_id: number | null;
  released_at: Date | null;
  release_reason: string | null;
  review_history: Prisma.JsonValue;
  created_at: Date;
}) {
  return {
    holdUid: row.hold_uid,
    userId: row.user_id,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    withdrawalUid: row.withdrawal_uid,
    amountMinor: row.amount_minor?.toString() ?? null,
    amountNgn: row.amount_minor != null ? (Number(row.amount_minor) / 100).toFixed(2) : null,
    currency: row.currency,
    reasonCode: row.reason_code,
    status: row.status,
    caseRef: row.case_ref,
    riskLevel: row.risk_level,
    reviewReason: row.review_reason,
    createdBy: row.created_by,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    secondApproverId: row.second_approver_id,
    releasedAt: row.released_at,
    releaseReason: row.release_reason,
    reviewHistory: row.review_history ?? [],
    createdAt: row.created_at,
  };
}

/**
 * Record a review decision on a hold. Withdrawal holds are released through
 * `withdrawal.service.adminReviewWithdrawal`, which calls this to close the
 * evidence row after the money movement has been resolved.
 */
export async function markHoldDecided(input: {
  holdUid: string;
  actorId: number;
  actorRole: string;
  decision: 'APPROVED' | 'REJECTED' | 'ESCALATED';
  reason: string;
  secondApproverId?: number | null;
}) {
  const hold = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.paymentHold.findUnique({ where: { hold_uid: input.holdUid } }),
  );
  if (!hold) throw createError(404, 'HOLD_NOT_FOUND', 'Security hold not found');
  const now = new Date();
  const history = Array.isArray(hold.review_history) ? (hold.review_history as unknown[]) : [];
  const updated = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.paymentHold.update({
      where: { id: hold.id },
      data: {
        status: input.decision,
        decided_by: input.actorId,
        decided_at: now,
        second_approver_id: input.secondApproverId ?? null,
        second_approved_at: input.secondApproverId ? now : null,
        released_at: input.decision === 'APPROVED' ? now : null,
        release_reason: input.decision === 'APPROVED' ? input.reason : null,
        review_history: [...history, {
          at: now.toISOString(),
          by: input.actorId,
          role: input.actorRole,
          decision: input.decision,
          reason: input.reason,
        }] as Prisma.InputJsonValue,
      },
    }),
  );
  await recordSecurityAudit({
    actorType: 'STAFF',
    actorId: input.actorId,
    actorRole: input.actorRole,
    targetType: 'payment_hold',
    targetId: hold.id,
    action: `SECURITY_HOLD_${input.decision}`,
    outcome: input.decision === 'APPROVED' ? 'ALLOWED' : 'BLOCKED',
    reason: input.reason,
    caseRef: hold.case_ref,
    approvalStatus: input.decision,
    transactionRef: hold.withdrawal_uid,
    tenantId: hold.tenant_id,
  });
  return holdView(updated);
}

// ------------------------------------------------------------------
// Suspicious activity → protections
// ------------------------------------------------------------------

/**
 * A suspicious login, failed identity verification or recovery attempt must
 * produce a concrete protection, not just a log line: pending payouts are put
 * on security review and the owner is told on a verified channel.
 */
export async function triggerSecurityProtection(input: {
  userId: number;
  tenantId?: number | null;
  reasonCode: HoldReasonCode;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  description: string;
  actorId?: number | null;
  actorRole?: string;
  ipAddress?: string | null;
}) {
  const description = redactText(input.description);
  const pending = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.walletWithdrawal.findMany({
      where: { user_id: input.userId, status: 'PENDING' },
      select: { id: true, withdrawal_uid: true, total_debit_ngn: true, security_hold_uid: true },
    }),
  );
  const holds: string[] = [];
  for (const row of pending) {
    if (row.security_hold_uid) continue;
    const created = await createSecurityHold({
      userId: input.userId,
      tenantId: input.tenantId ?? null,
      subjectType: 'WITHDRAWAL',
      subjectId: row.id,
      withdrawalUid: row.withdrawal_uid,
      amountMinor: BigInt(Math.round(Number(row.total_debit_ngn) * 100)),
      reasonCode: input.reasonCode,
      riskLevel: input.riskLevel ?? 'HIGH',
      reviewReason: description,
      createdBy: input.actorId ?? null,
    });
    holds.push(created.holdUid);
  }
  await recordSecurityAudit({
    actorType: input.actorId ? 'STAFF' : 'SYSTEM',
    actorId: input.actorId ?? null,
    actorRole: input.actorRole ?? null,
    targetType: 'user',
    targetId: input.userId,
    action: 'SECURITY_PROTECTION_TRIGGERED',
    outcome: 'BLOCKED',
    reason: description,
    ipAddress: input.ipAddress ?? null,
    metadata: { reasonCode: input.reasonCode, holdsCreated: holds.length },
    tenantId: input.tenantId ?? null,
  });
  await raiseStaffAlert({
    severity: input.riskLevel === 'LOW' ? 'MEDIUM' : 'HIGH',
    domain: input.reasonCode === 'SUSPICIOUS_LOGIN' ? 'AUTHENTICATION' : 'IDENTITY',
    title: 'Security protection triggered',
    description: `${description} (${holds.length} payout hold(s) created)`,
    entityType: 'user',
    entityId: input.userId,
    tenantId: input.tenantId ?? null,
    metadata: { reasonCode: input.reasonCode },
  });
  return { holdsCreated: holds.length, holdUids: holds };
}

// ------------------------------------------------------------------
// Dispatch guard (backend + provider execution layer)
// ------------------------------------------------------------------

export interface DestinationEligibility {
  eligible: boolean;
  payoutStatus: string;
  changeId: number | null;
  maskedAccount: string | null;
  reasons: string[];
}

/**
 * The authoritative, fresh read used IMMEDIATELY before a provider transfer.
 * Never cache the result: a restriction applied while a payout was queued must
 * still be honoured.
 */
export async function evaluateDestinationEligibility(input: {
  bankAccountId: number;
  userId: number;
}): Promise<DestinationEligibility> {
  const account = await loadAccount(input.bankAccountId);
  if (!account || account.user_id !== input.userId) {
    return {
      eligible: false,
      payoutStatus: 'MISSING',
      changeId: null,
      maskedAccount: null,
      reasons: ['Payout destination not found for this account'],
    };
  }
  const reasons: string[] = [];
  if (account.verification_status !== 'VERIFIED') reasons.push('Beneficiary was never provider-verified');
  if (account.payout_status !== 'VERIFIED') {
    reasons.push(
      account.payout_status === 'RESTRICTED'
        ? 'Payout destination was rejected by security review'
        : 'Payout destination is not verified for payouts (ownership verification incomplete)',
    );
  }
  const unresolvedChange = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findFirst({
      where: {
        user_id: input.userId,
        account_id: account.id,
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
      },
      select: { id: true, status: true },
    }),
  );
  if (unresolvedChange) {
    reasons.push(`An unresolved destination verification case (${unresolvedChange.status}) is open for this account`);
  }
  // Destination-scoped holds are attached to the open change case above; a
  // WITHDRAWAL hold blocks that withdrawal (enforced by the withdrawal
  // service), never every destination the customer owns.
  return {
    eligible: reasons.length === 0,
    payoutStatus: account.payout_status,
    changeId: unresolvedChange?.id ?? null,
    maskedAccount: safeBankAccountMask(account.masked_account_number),
    reasons,
  };
}

/** Throwing wrapper for the request path. */
export async function assertDestinationEligible(bankAccountId: number, userId: number): Promise<DestinationEligibility> {
  const result = await evaluateDestinationEligibility({ bankAccountId, userId });
  if (!result.eligible) {
    throw createError(423, 'PAYOUT_DESTINATION_UNVERIFIED', 'Payouts to this destination are blocked until it is verified', {
      payoutStatus: result.payoutStatus,
      reasons: result.reasons,
    });
  }
  return result;
}

/**
 * Vendor equivalent: the vendor settlement account must be VERIFIED at the
 * moment the bank transfer instruction is created.
 */
export async function assertVendorDestinationEligible(vendorId: number) {
  const account = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.vendorSettlementAccount.findUnique({
      where: { vendor_id: vendorId },
      select: {
        id: true,
        verification_status: true,
        bank_name: true,
        bank_account_identifier: true,
        encrypted_account_number: true,
        account_number_hash: true,
        account_holder_name: true,
        masked_account_number: true,
        is_active: true,
      },
    }),
  );
  if (!account) {
    throw createError(423, 'VENDOR_DESTINATION_MISSING', 'A vendor settlement account is required before any payout');
  }
  if (!account.is_active || account.verification_status !== 'VERIFIED' || !resolveVendorAccountNumber(account) || !account.account_holder_name) {
    throw createError(423, 'VENDOR_DESTINATION_UNVERIFIED', 'The vendor settlement account is not verified for payouts');
  }
  const inPlaceChange = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findFirst({
      where: {
        user_id: vendorId,
        account_type: 'VENDOR',
        account_id: account.id,
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
      },
      select: { id: true, status: true },
    }),
  );
  if (inPlaceChange) {
    throw createError(423, 'VENDOR_DESTINATION_UNVERIFIED', 'The active vendor destination has an unresolved change and cannot be paid');
  }
  // A separate VendorPayoutAccount pending case is intentionally not a hold on
  // this active destination. It cannot be used by the payout engine until the
  // reviewer promotes it through the decision endpoint.
  return { eligible: true, accountId: account.id, maskedAccount: vendorAccountMask(account) };
}
