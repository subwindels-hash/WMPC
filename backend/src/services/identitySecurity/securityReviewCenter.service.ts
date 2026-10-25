// ============================================================
// Session 40 — Security & Payout Review Center (Admin / Super Admin).
//
// One read model over the security surfaces that already exist, so a reviewer
// sees the whole picture instead of hunting across modules:
//   • pending payout-destination changes and their verification state
//   • payouts held for security review
//   • withdrawals waiting on a risk decision
//   • suspicious access / failed PIN and recovery attempts
//   • support and administrative-access sessions
//   • open verification cases
//   • high-risk security alerts
//
// Filters: date range, account type, Customer ID, username, risk level, payout
// status and case status. Bank account numbers are masked; no PIN, password or
// token is ever part of this payload.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withFreshTenantContext } from '../../config/database.js';
import { authIdentityContext } from '../authContext.js';
import { holdView } from './payoutProtection.service.js';
import { supportSessionView } from './supportAccess.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface ReviewCenterFilters {
  from?: Date;
  to?: Date;
  accountType?: 'CUSTOMER' | 'VENDOR';
  customerId?: string;
  username?: string;
  riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  payoutStatus?: string;
  caseStatus?: string;
  limit?: number;
}

async function resolveUserScope(filters: ReviewCenterFilters): Promise<number[] | null> {
  if (!filters.customerId && !filters.username) return null;
  return withFreshTenantContext(authIdentityContext(), async (tx) => {
    const users = await tx.user.findMany({
      where: {
        ...(filters.customerId ? { customer_id: filters.customerId.trim() } : {}),
        ...(filters.username ? { username: { equals: filters.username.trim().toLowerCase(), mode: 'insensitive' as const } } : {}),
      },
      select: { id: true },
      take: 50,
    });
    return users.map((u) => u.id);
  });
}

function dateWindow(filters: ReviewCenterFilters) {
  if (!filters.from && !filters.to) return undefined;
  return {
    ...(filters.from ? { gte: filters.from } : {}),
    ...(filters.to ? { lte: filters.to } : {}),
  };
}

export async function getSecurityReviewCenter(filters: ReviewCenterFilters = {}) {
  const limit = Math.min(100, Math.max(1, filters.limit ?? 25));
  const userIds = await resolveUserScope(filters);
  const window = dateWindow(filters);
  const userFilter = userIds ? { user_id: { in: userIds } } : {};

  // Payout-status filtering happens on the destination rows themselves.
  const accountIdsForPayoutStatus = filters.payoutStatus
    ? await withFreshTenantContext(authIdentityContext(), async (tx) =>
        (
          await tx.customerBankAccount.findMany({
            where: { payout_status: filters.payoutStatus, ...(userIds ? { user_id: { in: userIds } } : {}) },
            select: { id: true },
            take: 500,
          })
        ).map((r) => r.id),
      )
    : null;

  const changeWhere: Prisma.PayoutDestinationChangeWhereInput = {
    ...(window ? { created_at: window } : {}),
    ...(userFilter as Prisma.PayoutDestinationChangeWhereInput),
    ...(filters.riskLevel ? { risk_level: filters.riskLevel } : {}),
    ...(filters.caseStatus ? { status: filters.caseStatus } : {}),
    ...(filters.accountType ? { account_type: filters.accountType } : {}),
    ...(accountIdsForPayoutStatus ? { account_id: { in: accountIdsForPayoutStatus } } : {}),
  };
  const holdWhere: Prisma.PaymentHoldWhereInput = {
    ...(window ? { created_at: window } : {}),
    ...(userFilter as Prisma.PaymentHoldWhereInput),
    ...(filters.riskLevel ? { risk_level: filters.riskLevel } : {}),
    ...(filters.caseStatus ? { status: filters.caseStatus } : {}),
  };
  const withdrawalWhere: Prisma.WalletWithdrawalWhereInput = {
    ...(window ? { created_at: window } : {}),
    ...(userFilter as Prisma.WalletWithdrawalWhereInput),
    review_status: 'PENDING',
  };

  return withFreshTenantContext(
    { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'security.review-center', requestId: undefined },
    async (tx) => {
      const [
        changes,
        holds,
        withdrawals,
        suspicious,
        sessions,
        challenges,
        alerts,
        auditTrail,
        counts,
      ] = await Promise.all([
        tx.payoutDestinationChange.findMany({ where: changeWhere, orderBy: { id: 'desc' }, take: limit }),
        tx.paymentHold.findMany({ where: holdWhere, orderBy: { id: 'desc' }, take: limit }),
        tx.walletWithdrawal.findMany({ where: withdrawalWhere, orderBy: { id: 'desc' }, take: limit }),
        tx.securityAuditEvent.findMany({
          where: {
            ...(window ? { occurred_at: window } : {}),
            outcome: { in: ['FAILED', 'BLOCKED'] },
            ...(userIds ? { target_id: { in: userIds }, target_type: 'user' } : {}),
          },
          orderBy: { id: 'desc' },
          take: limit,
        }),
        tx.supportAccessSession.findMany({
          where: { ...(window ? { started_at: window } : {}), status: { in: ['ACTIVE', 'PENDING_APPROVAL', 'EXPIRED', 'REVOKED'] } },
          orderBy: { id: 'desc' },
          take: limit,
        }),
        tx.supportVerificationChallenge.findMany({
          where: { ...(window ? { created_at: window } : {}), status: { in: ['PENDING', 'FAILED', 'EXPIRED'] } },
          orderBy: { id: 'desc' },
          take: limit,
        }),
        tx.securityEvent.findMany({
          where: { ...(window ? { created_at: window } : {}), severity: { in: ['HIGH', 'CRITICAL'] } },
          orderBy: { id: 'desc' },
          take: limit,
        }),
        tx.securityAuditEvent.findMany({ orderBy: { id: 'desc' }, take: limit }),
        Promise.all([
          tx.payoutDestinationChange.count({ where: { status: 'VERIFICATION_REQUIRED' } }),
          tx.payoutDestinationChange.count({ where: { status: 'PENDING_SECURITY_REVIEW' } }),
          tx.payoutDestinationChange.count({ where: { status: 'APPROVED' } }),
          tx.payoutDestinationChange.count({ where: { status: 'REJECTED' } }),
          tx.payoutDestinationChange.count({ where: { status: 'ESCALATED' } }),
          tx.paymentHold.count({ where: { status: 'PENDING_SECURITY_REVIEW' } }),
          tx.paymentHold.count({ where: { status: 'ESCALATED' } }),
          tx.walletWithdrawal.count({ where: { review_status: 'PENDING' } }),
          tx.supportAccessSession.count({ where: { status: 'ACTIVE' } }),
          tx.user.count({ where: { customer_id: null } }),
          tx.userSecurityPin.count({ where: { expires_at: { lte: new Date() } } }),
          tx.userSecurityPin.count({ where: { locked_until: { gt: new Date() } } }),
        ]),
      ]);

      const userIdsForLookup = Array.from(new Set([
        ...changes.map((c) => c.user_id),
        ...holds.map((h) => h.user_id),
        ...withdrawals.map((w) => w.user_id),
        ...suspicious.map((s) => s.target_id),
      ].filter((v): v is number => typeof v === 'number')));

      const people = userIdsForLookup.length
        ? await tx.user.findMany({
            where: { id: { in: userIdsForLookup } },
            select: { id: true, customer_id: true, username: true, first_name: true, last_name: true },
          })
        : [];
      const personById = new Map(people.map((p) => [p.id, p]));
      const person = (id: number | null | undefined) => {
        if (!id) return null;
        const p = personById.get(id);
        return p
          ? { userId: p.id, customerId: p.customer_id?.trim() ?? null, username: p.username, displayName: `${p.first_name} ${p.last_name}`.trim() }
          : { userId: id, customerId: null, username: null, displayName: null };
      };

      return {
        generatedAt: new Date(),
        filters: {
          from: filters.from ?? null,
          to: filters.to ?? null,
          accountType: filters.accountType ?? null,
          customerId: filters.customerId ?? null,
          username: filters.username ?? null,
          riskLevel: filters.riskLevel ?? null,
          payoutStatus: filters.payoutStatus ?? null,
          caseStatus: filters.caseStatus ?? null,
        },
        counts: {
          destinationChangesAwaitingVerification: counts[0],
          destinationChangesPendingReview: counts[1],
          destinationChangesApproved: counts[2],
          destinationChangesRejected: counts[3],
          destinationChangesEscalated: counts[4],
          holdsPendingReview: counts[5],
          holdsEscalated: counts[6],
          withdrawalsPendingReview: counts[7],
          activeSupportSessions: counts[8],
          accountsMissingCustomerId: counts[9],
          expiredSecurityPins: counts[10],
          lockedSecurityPins: counts[11],
        },
        payoutDestinationChanges: changes.map((c) => ({
          changeUid: c.change_uid,
          caseRef: c.case_ref,
          customer: person(c.user_id),
          accountType: c.account_type,
          changeType: c.change_type,
          status: c.status,
          riskLevel: c.risk_level,
          riskFlags: (c.risk_flags as string[] | null) ?? [],
          requiresSecondApproval: c.requires_second_approval,
          identityVerified: c.identity_reauthenticated_at != null,
          ownershipVerified: c.ownership_verified_at != null,
          previousDestination: c.previous_masked_account
            ? { bankName: c.previous_bank_name, maskedAccount: c.previous_masked_account }
            : null,
          newDestination: { bankName: c.new_bank_name, maskedAccount: c.new_masked_account, accountName: c.new_account_name },
          secondApproverId: c.second_approver_id,
          reviewedBy: c.reviewed_by,
          reviewedAt: c.reviewed_at,
          decisionReason: c.decision_reason,
          createdAt: c.created_at,
        })),
        paymentHolds: holds.map((h) => ({ ...holdView(h), customer: person(h.user_id) })),
        withdrawalsPendingReview: withdrawals.map((w) => ({
          withdrawalUid: w.withdrawal_uid,
          customer: person(w.user_id),
          amountNgn: w.amount_ngn.toString(),
          feeNgn: w.fee_amount_ngn.toString(),
          status: w.status,
          providerStatus: w.provider_status,
          reviewStatus: w.review_status,
          reviewReason: w.review_reason,
          riskFlags: w.risk_flags,
          securityHoldUid: w.security_hold_uid,
          createdAt: w.created_at,
        })),
        suspiciousActivity: suspicious.map((s) => ({
          eventUid: s.event_uid,
          occurredAt: s.occurred_at,
          action: s.action,
          outcome: s.outcome,
          reason: s.reason,
          actorType: s.actor_type,
          actorId: s.actor_id,
          customer: person(s.target_id),
          metadata: s.metadata,
        })),
        supportSessions: sessions.map((s) => ({
          ...supportSessionView(s),
          admin: person(s.admin_id),
          target: person(s.target_user_id),
        })),
        verificationCases: challenges.map((c) => ({
          challengeUid: c.challenge_uid,
          caseRef: c.case_ref,
          customer: person(c.user_id),
          requestedBy: c.requested_by,
          channel: c.channel,
          destinationMasked: c.destination_masked,
          status: c.status,
          attempts: c.attempts,
          maxAttempts: c.max_attempts,
          expiresAt: c.expires_at,
          verifiedAt: c.verified_at,
          createdAt: c.created_at,
        })),
        alerts: alerts.map((a) => ({
          id: a.id,
          severity: a.severity,
          domain: a.domain,
          title: a.title,
          description: a.description,
          entityType: a.entity_type,
          entityId: a.entity_id,
          createdAt: a.created_at,
        })),
        auditTrail: auditTrail.map((a) => ({
          eventUid: a.event_uid,
          occurredAt: a.occurred_at,
          actorType: a.actor_type,
          actorId: a.actor_id,
          actorRole: a.actor_role,
          actorSessionId: a.actor_session_id,
          action: a.action,
          outcome: a.outcome,
          reason: a.reason,
          caseRef: a.case_ref,
          approvalStatus: a.approval_status,
          targetType: a.target_type,
          targetId: a.target_id,
          customerId: a.target_customer_id,
          username: a.target_username,
          entryHash: a.entry_hash,
        })),
      };
    },
  );
}

/** Customer-facing status vocabulary — identical on web and mobile. */
export const SECURITY_STATUS_LABELS = {
  VERIFICATION_REQUIRED: 'Verification Required',
  PENDING_SECURITY_REVIEW: 'Pending Security Review',
  DESTINATION_UNVERIFIED: 'Destination Unverified',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  RESTRICTED: 'Payout Restricted',
  UNVERIFIED: 'Unverified — Payout Restricted',
  VERIFIED: 'Verified',
  ACTIVE: 'Active',
  LOCKED: 'Temporarily Locked',
  EXPIRED: 'Expired',
  MISSING: 'Not Issued',
} as const;

export type SecurityStatusKey = keyof typeof SECURITY_STATUS_LABELS;
