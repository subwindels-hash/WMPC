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
import { withTenantContext, withFreshTenantContext } from '../../config/database.js';
import { authIdentityContext } from '../authContext.js';
import { createError } from '../../middleware/errorHandler.js';
import { notify } from '../notification.service.js';
import { recordSecurityAudit, assertAuditRecorded } from './securityAudit.service.js';
import { assertStepUp } from './stepUp.service.js';
import { randomOpaqueId, stripSecrets } from './crypto.js';

const prisma = new PrismaClient(prismaClientOptions());

export const PAYOUT_STATUSES = [
  'UNVERIFIED',
  'VERIFICATION_REQUIRED',
  'PENDING_SECURITY_REVIEW',
  'VERIFIED',
  'RESTRICTED',
] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const DESTINATION_CHANGE_STATUSES = [
  'VERIFICATION_REQUIRED',
  'PENDING_SECURITY_REVIEW',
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
            description: input.description,
            source: 'system',
            metadata: (input.metadata ? stripSecrets(input.metadata) : undefined) as Prisma.InputJsonValue | undefined,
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
}

/**
 * Called by the payout-destination service AFTER the provider resolved the
 * account. Returns the account's new payout state and the open case (if any).
 */
export async function recordDestinationChange(input: RecordDestinationInput) {
  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, tenant_id: true, customer_id: true, username: true, first_name: true, last_name: true },
    }),
  );
  if (!user) throw createError(404, 'USER_NOT_FOUND', 'Account not found');

  const previous = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.customerBankAccount.findFirst({
      where: {
        user_id: input.userId,
        id: { not: input.accountId },
        payout_status: 'VERIFIED',
      },
      orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
      select: { id: true, bank_name: true, masked_account_number: true, is_default: true },
    }),
  );

  // Re-submitting the same new account must NEVER create a second chance at
  // the workflow: if an unresolved case exists for this account, reuse it.
  const open = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findFirst({
      where: {
        user_id: input.userId,
        account_id: input.accountId,
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'ESCALATED'] },
      },
      orderBy: { id: 'desc' },
    }),
  );
  if (open) {
    return {
      change: open,
      changeUid: open.change_uid,
      payoutStatus: open.status === 'PENDING_SECURITY_REVIEW' ? 'PENDING_SECURITY_REVIEW' : 'VERIFICATION_REQUIRED',
      changeType: open.change_type,
      reused: true,
      requiresIdentityVerification: open.identity_reauthenticated_at == null,
      requiresOwnershipVerification: open.ownership_verified_at == null,
      requiresReviewer: true,
      risk: { level: open.risk_level as 'LOW' | 'MEDIUM' | 'HIGH', flags: (open.risk_flags as string[] | null) ?? [], requiresSecondApproval: open.requires_second_approval },
    };
  }

  const changeType: 'FIRST_DESTINATION' | 'DESTINATION_CHANGE' = previous ? 'DESTINATION_CHANGE' : 'FIRST_DESTINATION';
  const risk = await assessDestinationRisk({
    userId: input.userId,
    accountName: input.accountName,
    accountCountry: input.accountCountry,
    changeType,
  });

  // A first destination for an account with no prior payee is provider-verified
  // and released immediately unless the risk scan is HIGH. Every CHANGE starts
  // unverified and needs identity + ownership + a reviewer.
  const autoApprove = changeType === 'FIRST_DESTINATION' && risk.level !== 'HIGH';
  const status = autoApprove ? 'APPROVED' : 'VERIFICATION_REQUIRED';
  // Only the masked value ever leaves the destination service.
  const newMasked = (await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.customerBankAccount.findUnique({ where: { id: input.accountId }, select: { masked_account_number: true } }),
  ))?.masked_account_number ?? null;

  const changeUid = randomOpaqueId('PDC');
  const caseRef = randomOpaqueId('CASE-PDC');
  const now = new Date();
  const change = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.create({
      data: {
        change_uid: changeUid,
        tenant_id: input.tenantId ?? user.tenant_id ?? null,
        user_id: input.userId,
        account_id: input.accountId,
        account_type: 'CUSTOMER',
        change_type: changeType,
        previous_account_id: previous?.id ?? null,
        previous_bank_name: previous?.bank_name ?? null,
        previous_masked_account: previous?.masked_account_number ?? null,
        new_bank_code: input.bankCode,
        new_bank_name: input.bankName,
        new_masked_account: newMasked ?? 'unknown',
        new_account_name: input.accountName ?? null,
        status,
        provider_verification_status: 'VERIFIED',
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

  const payoutStatus: PayoutStatus = autoApprove ? 'VERIFIED' : 'VERIFICATION_REQUIRED';
  await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.customerBankAccount.update({
      where: { id: input.accountId },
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
  if (autoApprove) {
    await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.customerBankAccount.updateMany({
        where: { user_id: input.userId, id: { not: input.accountId } },
        data: { is_default: false },
      }),
    );
  }

  await recordSecurityAudit({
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
    metadata: {
      changeType,
      provider: input.gateway,
      previousMasked: previous?.masked_account_number ?? null,
      newMasked: newMasked,
      riskLevel: risk.level,
      riskFlags: risk.flags,
      autoApproved: autoApprove,
    },
    tenantId: input.tenantId ?? user.tenant_id ?? null,
  });

  if (changeType === 'DESTINATION_CHANGE') {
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
    await raiseStaffAlert({
      severity: risk.level === 'HIGH' ? 'CRITICAL' : 'HIGH',
      domain: 'IDENTITY',
      title: 'Payout destination changed — review required',
      description: `Customer ${user.customer_id?.trim() ?? input.userId} changed their payout destination to ${newMasked}. Payouts to the new account are restricted until identity and ownership are verified and a reviewer approves.`,
      entityType: 'payout_destination_change',
      entityId: change.id,
      tenantId: input.tenantId ?? user.tenant_id ?? null,
      metadata: { caseRef, riskLevel: risk.level, riskFlags: risk.flags },
    });
  }

  await notify(input.userId, {
    type: 'SECURITY',
    title: changeType === 'DESTINATION_CHANGE'
      ? 'Payout destination change received'
      : 'Payout destination added',
    body: changeType === 'DESTINATION_CHANGE'
      ? `We received a request to pay you to ${newMasked}. Payouts to this account are restricted until your identity and ownership are verified and reviewed. Payouts to your previous destination are unaffected. If you did not request this, contact WMPC support immediately.`
      : `A payout destination ending ${String(newMasked).slice(-4)} is now active on your WMPC account. If you did not add this account, contact WMPC support immediately.`,
    data: {
      kind: 'payout_destination_change',
      caseRef,
      changeType,
      status,
      maskedAccount: newMasked,
    },
    channels: ['IN_APP', 'EMAIL'],
  });

  return {
    change,
    changeUid,
    payoutStatus,
    changeType,
    reused: false,
    requiresIdentityVerification: !autoApprove,
    requiresOwnershipVerification: !autoApprove,
    requiresReviewer: changeType === 'DESTINATION_CHANGE',
    risk,
    caseRef,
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
  if (!['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW'].includes(change.status)) {
    throw createError(409, 'DESTINATION_CHANGE_CLOSED', `This destination change is already ${change.status.toLowerCase()}`);
  }
  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: input.userId }, select: { customer_id: true, username: true, tenant_id: true } }),
  );
  const now = new Date();
  const nextStatus = change.ownership_verified_at ? 'PENDING_SECURITY_REVIEW' : 'VERIFICATION_REQUIRED';
  const updated = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.update({
      where: { id: change.id },
      data: { identity_reauthenticated_at: now, status: nextStatus },
    }),
  );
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
  if (!['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'ESCALATED'].includes(change.status)) {
    throw createError(409, 'DESTINATION_CHANGE_CLOSED', `This destination change is already ${change.status.toLowerCase()}`);
  }
  const now = new Date();
  const nextStatus = change.identity_reauthenticated_at ? 'PENDING_SECURITY_REVIEW' : 'VERIFICATION_REQUIRED';
  const updated = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.update({
      where: { id: change.id },
      data: {
        ownership_verified_at: now,
        ownership_evidence: stripSecrets({
          method: input.method,
          reference: input.reference ?? null,
          notes: input.notes ?? null,
          verifiedBy: input.actorId,
          verifiedAt: now.toISOString(),
        }) as Prisma.InputJsonValue,
        status: nextStatus,
      },
    }),
  );
  await recordSecurityAudit({
    actorType: input.actorId ? 'STAFF' : 'SYSTEM',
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
    previousDestination: row.previous_masked_account
      ? { bankName: row.previous_bank_name, maskedAccount: row.previous_masked_account }
      : null,
    newDestination: { bankName: row.new_bank_name, maskedAccount: row.new_masked_account, accountName: row.new_account_name },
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

export async function getDestinationChange(changeUid: string) {
  const row = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findUnique({ where: { change_uid: changeUid } }),
  );
  if (!row) throw createError(404, 'DESTINATION_CHANGE_NOT_FOUND', 'Destination change case not found');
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
  const reason = String(input.reason ?? '').trim();
  if (reason.length < 10) {
    throw createError(400, 'REASON_REQUIRED', 'A documented reason (at least 10 characters) is required');
  }
  const change = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.payoutDestinationChange.findUnique({ where: { change_uid: input.changeUid } }),
  );
  if (!change) throw createError(404, 'DESTINATION_CHANGE_NOT_FOUND', 'Destination change case not found');
  if (change.user_id === input.actorId) {
    throw createError(403, 'SELF_REVIEW_FORBIDDEN', 'You cannot review your own destination change');
  }

  const now = new Date();
  if (input.decision === 'ESCALATE') {
    const updated = await withFreshTenantContext(authIdentityContext(), (tx) =>
      tx.payoutDestinationChange.update({
        where: { id: change.id },
        data: {
          status: 'ESCALATED',
          requires_second_approval: true,
          reviewed_by: input.actorId,
          reviewed_at: now,
          decision_reason: reason,
        },
      }),
    );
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
      const row = await tx.payoutDestinationChange.update({
        where: { id: change.id },
        data: {
          status: 'REJECTED',
          reviewed_by: input.actorId,
          reviewed_at: now,
          decision_reason: reason,
        },
      });
      if (change.account_id) {
        await tx.customerBankAccount.update({
          where: { id: change.account_id },
          data: {
            payout_status: 'RESTRICTED',
            payout_restricted_reason: `Payout destination rejected by security review: ${reason}`,
            payout_verified_at: null,
            is_default: false,
          },
        });
      }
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
  if (!['PENDING_SECURITY_REVIEW', 'ESCALATED'].includes(change.status)) {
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
    const row = await tx.payoutDestinationChange.update({
      where: { id: change.id },
      data: {
        status: 'APPROVED',
        reviewed_by: input.actorId,
        reviewed_at: now,
        decision_reason: reason,
        second_approver_id: input.secondApproverId ?? null,
        second_approved_at: input.secondApproverId ? now : null,
      },
    });
    if (change.account_id) {
      await tx.customerBankAccount.updateMany({
        where: { user_id: change.user_id ?? undefined },
        data: { is_default: false },
      });
      await tx.customerBankAccount.update({
        where: { id: change.account_id },
        data: {
          payout_status: 'VERIFIED',
          payout_restricted_reason: null,
          payout_verified_at: now,
          payout_verified_by: input.actorId,
          is_default: true,
        },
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
  const row = await withFreshTenantContext(authIdentityContext(), async (tx) => {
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
        review_reason: input.reviewReason,
        created_by: input.createdBy ?? null,
      },
    });
    if (input.subjectType === 'WITHDRAWAL') {
      await tx.walletWithdrawal.updateMany({
        where: { id: input.subjectId },
        data: {
          review_status: 'PENDING',
          review_reason: input.reviewReason,
          security_hold_uid: holdUid,
        },
      });
    }
    return hold;
  });

  await recordSecurityAudit({
    actorType: input.createdBy ? 'STAFF' : 'SYSTEM',
    actorId: input.createdBy ?? null,
    targetType: input.subjectType.toLowerCase(),
    targetId: input.subjectId,
    action: 'SECURITY_HOLD_CREATED',
    outcome: 'BLOCKED',
    reason: input.reviewReason,
    caseRef,
    approvalStatus: 'PENDING_SECURITY_REVIEW',
    destinationChangeId: input.destinationChangeId ?? null,
    transactionRef: input.withdrawalUid ?? null,
    metadata: { reasonCode: input.reasonCode, riskLevel: input.riskLevel ?? 'MEDIUM' },
    tenantId: input.tenantId,
  });
  if (input.notifyOwner !== false && input.userId) {
    await notify(input.userId, {
      type: 'SECURITY',
      title: 'Payment pending security review',
      body:
        'A payment on your WMPC account is pending security review. Your funds are reserved and have not been released. ' +
        'You will be notified when the review is complete.',
      data: { kind: 'payment_hold', caseRef },
      channels: ['IN_APP', 'EMAIL'],
    });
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
      reviewReason: input.description,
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
    reason: input.description,
    ipAddress: input.ipAddress ?? null,
    metadata: { reasonCode: input.reasonCode, holdsCreated: holds.length },
    tenantId: input.tenantId ?? null,
  });
  await raiseStaffAlert({
    severity: input.riskLevel === 'LOW' ? 'MEDIUM' : 'HIGH',
    domain: input.reasonCode === 'SUSPICIOUS_LOGIN' ? 'AUTHENTICATION' : 'IDENTITY',
    title: 'Security protection triggered',
    description: `${input.description} (${holds.length} payout hold(s) created)`,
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
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'ESCALATED'] },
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
    maskedAccount: account.masked_account_number,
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
      select: { id: true, verification_status: true, bank_name: true, bank_account_identifier: true, is_active: true },
    }),
  );
  if (!account) {
    throw createError(423, 'VENDOR_DESTINATION_MISSING', 'A vendor settlement account is required before any payout');
  }
  if (!account.is_active || account.verification_status !== 'VERIFIED') {
    throw createError(423, 'VENDOR_DESTINATION_UNVERIFIED', 'The vendor settlement account is not verified for payouts');
  }
  return { eligible: true, accountId: account.id };
}
