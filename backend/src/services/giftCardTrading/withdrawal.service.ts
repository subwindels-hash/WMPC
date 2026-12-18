import crypto from 'node:crypto';
import { Prisma, type CustomerBankAccount, type WalletWithdrawalStatus } from '@prisma/client';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withFreshTenantContext, withTenantContext, withTenantId } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { notify } from '../notification.service.js';
import { appendWalletInvalidation, creditWalletExactInTx } from '../wallet.service.js';
import { assertGiftCardTradingReleaseEnabled } from './releaseGate.js';
import {
  assertDestinationEligible,
  evaluateDestinationEligibility,
  recordDestinationChange,
} from '../identitySecurity/payoutProtection.service.js';
import { recordSecurityAudit } from '../identitySecurity/securityAudit.service.js';
import {
  assertPreviousAccountVerification,
  consumePreviousAccountVerification,
  getPreviousAccountChangeContext,
  PAYOUT_CHANGE_PENDING_MESSAGE,
  PREVIOUS_ACCOUNT_SECURITY_MESSAGE,
  verifyPreviousPayoutAccount,
} from '../identitySecurity/payoutAccountChange.service.js';
import {
  assertInstantWithdrawalReleaseEnabled,
  computeWithdrawalFee,
  gatewayBlockers,
  loadGiftCardPolicy,
  saveGiftCardPolicy,
  type GiftCardWithdrawalPolicy,
} from './giftCardPolicy.service.js';
import { assertWithdrawable, getWalletWithdrawability } from './withdrawability.service.js';
import {
  bookGiftCardWithdrawalPaid,
  bookGiftCardWithdrawalReversed,
  giftCardFundingPosition,
} from '../marketplaceFunding.service.js';
import { compareMoney2, formatMinor2, parseScaledBigInt, parsePositiveMinor2 } from './decimalMoney.js';
import {
  computeBankAccountHash,
  decryptSensitivePayload,
  encryptSensitivePayload,
  maskBankAccountNumber,
  safeBankAccountMask,
  sanitizeForAuditAndLogs,
} from './securityCrypto.js';
import {
  getPayoutAdapter,
  type PayoutGatewayCode,
  type TransferStatusResult,
  type VerifiedPayoutWebhook,
} from './payoutAdapter.js';

const prisma = new PrismaClient(prismaClientOptions());
const PLATFORM_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: null,
  serviceIdentity: 'gift-card-trading.payout-admin',
};

function customerContext(tenantId: number, userId: number): RequestContext {
  return { tenantId, userId, platformRole: null, tenantRole: null, serviceIdentity: 'gift-card-trading.payout-customer' };
}

async function userTenant(userId: number): Promise<number> {
  const user = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true, account_status: true } }),
  );
  if (!user || user.account_status !== 'ACTIVE' || user.tenant_id == null) {
    throw createError(403, 'CUSTOMER_NOT_ELIGIBLE', 'An active WMPC customer account is required');
  }
  return user.tenant_id;
}

export interface WithdrawalRowView {
  withdrawal_uid: string;
  reference: string;
  amount_ngn: Prisma.Decimal;
  fee_amount_ngn: Prisma.Decimal;
  total_debit_ngn: Prisma.Decimal;
  currency: string;
  status: WalletWithdrawalStatus;
  provider_status: string | null;
  failure_reason: string | null;
  initiated_at: Date;
  completed_at: Date | null;
  created_at: Date;
  review_status?: string;
  review_reason?: string | null;
  policy_snapshot?: Prisma.JsonValue | null;
  funding_movement_key?: string | null;
  funding_booked_at?: Date | null;
  payout_provider?: string;
  last_synced_at?: Date | null;
  bank_account?: Pick<CustomerBankAccount, 'bank_name' | 'masked_account_number' | 'account_name'>;
}

/**
 * Customer-facing explanation of the *actual* state. It never promises an
 * arrival time: it reports what happened, what is happening, and — when the
 * provider is slower than the configured target — that it is delayed.
 */
export function withdrawalStatusExplanation(row: {
  status: WalletWithdrawalStatus;
  provider_status?: string | null;
  review_status?: string;
  review_reason?: string | null;
  failure_reason?: string | null;
  initiated_at?: Date;
  completed_at?: Date | null;
  policy_snapshot?: Prisma.JsonValue | null;
  now?: Date;
}): { stage: string; message: string; delayed: boolean; awaitingReview: boolean } {
  const now = row.now ?? new Date();
  const snapshot = (row.policy_snapshot && typeof row.policy_snapshot === 'object' ? row.policy_snapshot : {}) as Record<string, unknown>;
  const targetSeconds = typeof snapshot.providerConfirmationTargetSeconds === 'number'
    ? snapshot.providerConfirmationTargetSeconds
    : 300;
  const ageSeconds = row.initiated_at ? Math.max(0, (now.getTime() - row.initiated_at.getTime()) / 1000) : 0;
  const awaitingReview = row.review_status === 'PENDING';
  const delayed = (row.status === 'PENDING' || row.status === 'PROCESSING') && ageSeconds > targetSeconds;

  if (awaitingReview) {
    return {
      stage: 'RISK_REVIEW',
      message: row.review_reason
        ? `Held for a risk check: ${row.review_reason}`
        : 'Held for a risk check. No money has moved and your funds stay reserved.',
      delayed,
      awaitingReview,
    };
  }
  switch (row.status) {
    case 'COMPLETED':
      return {
        stage: 'COMPLETED',
        message: `Paid. ${row.completed_at ? `Your bank confirmed the transfer on ${row.completed_at.toISOString()}.` : ''}`.trim(),
        delayed: false,
        awaitingReview,
      };
    case 'FAILED':
      return {
        stage: 'FAILED',
        message: row.failure_reason
          ? `The transfer did not go through: ${row.failure_reason}. Your funds were released back to your available balance.`
          : 'The transfer did not go through. Your funds were released back to your available balance.',
        delayed: false,
        awaitingReview,
      };
    case 'REVERSED':
      return {
        stage: 'REVERSED',
        message: 'The provider reversed this transfer. The amount was credited back to your wallet.',
        delayed: false,
        awaitingReview,
      };
    case 'PROCESSING':
      return {
        stage: 'PROCESSING',
        message: delayed
          ? 'Your bank or payout provider has not confirmed the transfer yet. It is being checked automatically; no duplicate transfer will be created.'
          : 'Submitted to the payout provider. We are waiting for the provider to confirm the transfer.',
        delayed,
        awaitingReview,
      };
    default:
      return {
        stage: 'PENDING',
        message: delayed
          ? 'Queued for automatic submission longer than usual. It will be retried automatically.'
          : 'Queued for automatic submission to the payout provider.',
        delayed,
        awaitingReview,
      };
  }
}

function withdrawalView(row: WithdrawalRowView) {
  const base = {
    withdrawalId: row.withdrawal_uid,
    reference: row.reference,
    amountNgn: row.amount_ngn.toString(),
    feeNgn: row.fee_amount_ngn.toString(),
    totalDebitNgn: row.total_debit_ngn.toString(),
    currency: row.currency,
    status: row.status,
    providerStatus: row.provider_status,
    failureReason: row.failure_reason,
    reviewStatus: row.review_status ?? 'NOT_REQUIRED',
    reviewReason: row.review_reason ?? null,
    payoutProvider: row.payout_provider ?? null,
    funding: {
      movementKey: row.funding_movement_key ?? null,
      bookedAt: row.funding_booked_at ?? null,
    },
    initiatedAt: row.initiated_at,
    completedAt: row.completed_at,
    lastSyncedAt: row.last_synced_at ?? null,
    createdAt: row.created_at,
    bankAccount: row.bank_account ? {
      bankName: row.bank_account.bank_name,
      maskedAccountNumber: safeBankAccountMask(row.bank_account.masked_account_number),
      accountName: row.bank_account.account_name,
    } : undefined,
  };
  return { ...base, statusDetail: withdrawalStatusExplanation(row) };
}

export async function listPayoutBanks(gateway: PayoutGatewayCode = 'PAYSTACK') {
  assertGiftCardTradingReleaseEnabled();
  return getPayoutAdapter(gateway).listBanks();
}

export async function addVerifiedBankAccount(input: {
  userId: number;
  gateway: PayoutGatewayCode;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  makeDefault?: boolean;
  previousAccountNumber?: string;
  previousAccountVerificationToken?: string;
  stepUpToken?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  assertGiftCardTradingReleaseEnabled();
  const userId = input.userId;
  const tenantId = await userTenant(userId);
  const cleanAccount = input.accountNumber.replace(/\s+/g, '');
  if (!/^\d{10}$/.test(cleanAccount)) {
    throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Nigerian bank account numbers must contain exactly 10 digits');
  }

  // Read the previous destination before doing any write. This check is also
  // what prevents a session or direct API caller from treating an existing
  // payout destination as a first-time registration.
  const previousContext = await getPreviousAccountChangeContext(userId, 'CUSTOMER');
  const requiresPreviousVerification = previousContext.requiresPreviousVerification;
  const fingerprint = computeBankAccountHash(input.bankCode, cleanAccount);

  // Resolve an identical open case before asking for another grant. This is
  // the HTTP/service equivalent of recordDestinationChange's replay guard.
  const openReview = await withFreshTenantContext(customerContext(tenantId, userId), async (tx) => {
    const change = await tx.payoutDestinationChange.findFirst({
      where: {
        user_id: userId,
        account_type: 'CUSTOMER',
        status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
      },
      orderBy: { id: 'desc' },
    });
    if (!change) return null;
    const destination = change.account_id
      ? await tx.customerBankAccount.findFirst({ where: { id: change.account_id, user_id: userId } })
      : null;
    return { change, destination };
  });
  if (openReview) {
    const { change, destination } = openReview;
    if (!destination) {
      throw createError(409, 'PAYOUT_DESTINATION_INVALID', 'The open payout review no longer has a valid destination');
    }
    let sameDestination = false;
    if (destination.bank_code === input.bankCode) {
      if (destination.account_number_hash) {
        sameDestination = destination.account_number_hash === fingerprint;
      } else if (destination.encrypted_account_number) {
        try {
          const payload = decryptSensitivePayload<{ accountNumber?: unknown }>(destination.encrypted_account_number);
          sameDestination = payload.accountNumber === cleanAccount;
        } catch {
          sameDestination = false;
        }
      }
    }
    if (!sameDestination) {
      throw createError(409, 'PAYOUT_CHANGE_IN_PROGRESS', 'A different payout destination is already pending security review. Wait for the review to finish before submitting another account.');
    }
    const {
      encrypted_account_number: _encrypted,
      account_number_hash: _hash,
      recipient_code: _recipientCode,
      masked_account_number: _storedMask,
      ...safe
    } = destination;
    return {
      ...safe,
      masked_account_number: safeBankAccountMask(destination.masked_account_number) ?? '••••',
      payout_status: destination.payout_status,
      message: PAYOUT_CHANGE_PENDING_MESSAGE,
      previousAccount: previousContext.previousAccount?.accountId === destination.id
        ? null
        : previousContext.previousAccount,
      destination_change: {
        change_uid: change.change_uid,
        change_type: change.change_type,
        status: change.status,
        requires_identity_verification: change.identity_reauthenticated_at == null,
        requires_ownership_verification: change.ownership_verified_at == null,
        requires_reviewer: true,
        risk_level: change.risk_level,
        risk_flags: change.risk_flags,
        case_ref: change.case_ref,
        reused_open_case: true,
      },
    };
  }

  let verificationToken = input.previousAccountVerificationToken ?? null;
  if (requiresPreviousVerification && !verificationToken && input.previousAccountNumber) {
    const grant = await verifyPreviousPayoutAccount({
      userId,
      accountType: 'CUSTOMER',
      previousAccountNumber: input.previousAccountNumber,
      stepUpToken: input.stepUpToken,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    verificationToken = grant.token;
  }
  if (requiresPreviousVerification && !verificationToken) {
    throw createError(403, 'PREVIOUS_ACCOUNT_VERIFICATION_REQUIRED', PREVIOUS_ACCOUNT_SECURITY_MESSAGE);
  }
  if (requiresPreviousVerification && verificationToken) {
    // Validate the grant before contacting the provider. The grant is consumed
    // only after provider validation, immediately before the pending write.
    await assertPreviousAccountVerification({ userId, accountType: 'CUSTOMER', token: verificationToken });
  }

  const verified = await getPayoutAdapter(input.gateway).verifyBankAccount(
    input.bankCode,
    input.bankName,
    cleanAccount,
  );
  if (verified.accountNumber !== cleanAccount || !verified.accountName.trim()) {
    throw createError(502, 'BANK_VERIFICATION_INCONSISTENT', 'The payout provider did not confirm the submitted beneficiary details');
  }

  const encrypted = encryptSensitivePayload({ accountNumber: cleanAccount });
  const now = new Date();
  // The destination write and its review case are one transaction. If review
  // creation fails, no partially registered destination is left behind.
  const { safe, protection } = await withTenantContext(customerContext(tenantId, userId), async (tx) => {
    const consumed = requiresPreviousVerification && verificationToken
      ? await consumePreviousAccountVerification({ userId, accountType: 'CUSTOMER', token: verificationToken })
      : null;
    const existing = await tx.customerBankAccount.findUnique({
      where: {
        user_id_bank_code_account_number_hash: {
          user_id: userId,
          bank_code: input.bankCode,
          account_number_hash: fingerprint,
        },
      },
    });
    if (existing && existing.payout_status === 'VERIFIED') {
      // Re-submitting an already active destination is not a new change and
      // must never flip its default/review state as a side effect.
      throw createError(409, 'PAYOUT_ACCOUNT_ALREADY_ACTIVE', 'This payout account is already active; no change was made');
    }
    const data = {
      bank_name: verified.bankName,
      encrypted_account_number: encrypted,
      masked_account_number: maskBankAccountNumber(cleanAccount),
      account_name: verified.accountName,
      verification_provider: input.gateway,
      verification_status: 'VERIFIED' as const,
      recipient_code: verified.recipientCode ?? null,
      verified_at: now,
      // A change remains pending even if the caller requested a default.
      // recordDestinationChange alone may promote a destination after review.
      is_default: false,
      ...(requiresPreviousVerification
        ? { payout_status: 'PENDING_REVIEW', payout_restricted_reason: 'Destination change pending security review', payout_verified_at: null }
        : {}),
    };
    const row = existing
      ? await tx.customerBankAccount.update({ where: { id: existing.id }, data })
      : await tx.customerBankAccount.create({
          data: withTenantId({
            user_id: userId,
            bank_code: verified.bankCode,
            account_number_hash: fingerprint,
            currency: 'NGN',
            country: 'NG',
            ...data,
          }),
        });
    const {
      encrypted_account_number: _secret,
      account_number_hash: _hash,
      recipient_code: _recipientCode,
      masked_account_number: _storedMask,
      ...safeRow
    } = row;
    const safe = {
      ...safeRow,
      masked_account_number: safeBankAccountMask(row.masked_account_number) ?? '••••',
    };

    // Provider verification is NOT ownership verification. Every add/change
    // goes through the same workflow and dispatch-time guard. Calling this
    // inside the outer transaction lets its database writes join atomically.
    const protection = await recordDestinationChange({
      userId,
      tenantId,
      accountId: row.id,
      gateway: input.gateway,
      bankCode: row.bank_code,
      bankName: row.bank_name,
      accountName: row.account_name,
      accountCountry: row.country,
      previousAccountVerificationId: consumed?.verificationId ?? null,
      requirePreviousAccountVerification: true,
      identityReauthenticatedAt: consumed?.verifiedAt ?? null,
      pendingReview: requiresPreviousVerification,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return { safe, protection };
  });
  return {
    ...safe,
    payout_status: protection.payoutStatus,
    message: protection.payoutStatus === 'PENDING_REVIEW' || protection.payoutStatus === 'PENDING_SECURITY_REVIEW' || protection.payoutStatus === 'VERIFICATION_REQUIRED'
      ? PAYOUT_CHANGE_PENDING_MESSAGE
      : protection.payoutStatus === 'VERIFIED'
        ? 'Bank beneficiary verified by the selected payout provider.'
        : previousContext.message,
    previousAccount: previousContext.previousAccount,
    destination_change: {
      change_uid: protection.changeUid,
      change_type: protection.changeType,
      status: protection.change.status,
      requires_identity_verification: protection.requiresIdentityVerification,
      requires_ownership_verification: protection.requiresOwnershipVerification,
      requires_reviewer: protection.requiresReviewer,
      risk_level: protection.risk.level ?? protection.change.risk_level,
      risk_flags: protection.risk.flags ?? [],
      case_ref: protection.change.case_ref,
      reused_open_case: protection.reused,
    },
  };
}

export async function listMyBankAccounts(userId: number) {
  const tenantId = await userTenant(userId);
  return withTenantContext(customerContext(tenantId, userId), async (tx) => {
    const rows = await tx.customerBankAccount.findMany({
      where: { user_id: userId },
      orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
      select: {
        id: true,
        bank_code: true,
        bank_name: true,
        masked_account_number: true,
        account_name: true,
        currency: true,
        country: true,
        verification_provider: true,
        verification_status: true,
        is_default: true,
        verified_at: true,
        // Session 40 — payout eligibility is separate from provider
        // verification, so the UI can show "Destination Unverified".
        payout_status: true,
        payout_restricted_reason: true,
        payout_verified_at: true,
        last_destination_change_id: true,
        created_at: true,
      },
    });
    return rows.map((row) => ({
      ...row,
      masked_account_number: safeBankAccountMask(row.masked_account_number),
    }));
  });
}

/**
 * Reserve available funds without changing the authoritative wallet balance.
 * The row is locked and the available-balance predicate is evaluated inside
 * PostgreSQL; concurrent payout requests serialize on the wallet row.
 */
async function reserveWithdrawalInTx(
  tx: Prisma.TransactionClient,
  walletId: number,
  totalDebit: string,
  heldForRedemptions?: string,
): Promise<void> {
  const amount = new Prisma.Decimal(totalDebit);
  const locked = await tx.$queryRaw<Array<{ id: number; balance: Prisma.Decimal; frozen_balance: Prisma.Decimal; is_frozen: boolean }>>`
    SELECT id, balance, frozen_balance, is_frozen
    FROM wallets
    WHERE id = ${walletId}
    FOR UPDATE
  `;
  const wallet = locked[0];
  if (!wallet) throw createError(404, 'WALLET_NOT_FOUND', 'WMPC wallet was not found');
  if (wallet.is_frozen) throw createError(423, 'WALLET_FROZEN', 'Withdrawals are disabled for this wallet');
  // `balance - frozen - holds` is the only figure a withdrawal may draw on.
  const holds = new Prisma.Decimal(heldForRedemptions ?? '0.00');
  if (new Prisma.Decimal(wallet.balance).minus(wallet.frozen_balance).minus(holds).lt(amount)) {
    throw createError(400, 'INSUFFICIENT_BALANCE', 'Available WMPC Wallet funds are insufficient for this withdrawal');
  }
  await tx.wallet.update({ where: { id: walletId }, data: { frozen_balance: { increment: amount } } });
  await appendWalletInvalidation(tx, walletId);
}

async function releaseWithdrawalHold(
  tx: Prisma.TransactionClient,
  walletId: number,
  totalDebit: string,
): Promise<void> {
  const amount = new Prisma.Decimal(totalDebit);
  const released = await tx.wallet.updateMany({
    where: { id: walletId, frozen_balance: { gte: amount } },
    data: { frozen_balance: { decrement: amount } },
  });
  if (released.count) await appendWalletInvalidation(tx, walletId);
}

/**
 * Book (or repair) the centralized funding movement that paid this transfer.
 * Idempotent by movement key, so a retried webhook or worker pass can call it
 * again without double-booking; a failure is logged and repaired by
 * `reconcileWithdrawalFunding`, never silently ignored.
 */
async function recordWithdrawalFundingPaid(row: {
  id: number;
  reference: string;
  amount_ngn: Prisma.Decimal;
  fee_amount_ngn: Prisma.Decimal;
  payout_provider: string;
  currency: string;
  tenant_id: number | null;
  funding_movement_key?: string | null;
}): Promise<void> {
  if (row.funding_movement_key) return;
  try {
    const booking = await bookGiftCardWithdrawalPaid({
      reference: row.reference,
      amountNgn: Number(row.amount_ngn.toString()),
      feeNgn: Number(row.fee_amount_ngn.toString()),
      payoutProvider: row.payout_provider,
      currency: row.currency,
      tenantId: row.tenant_id,
    });
    await withTenantContext(PLATFORM_CONTEXT, (tx) =>
      tx.walletWithdrawal.update({
        where: { id: row.id },
        data: { funding_movement_key: booking.movementKey, funding_booked_at: new Date() },
      }),
    );
  } catch (error) {
    console.error('[WalletWithdrawal] payout funding booking failed; will be repaired by the reconciliation worker:', (error as Error).message);
  }
}

async function recordWithdrawalFundingReversal(row: {
  id: number;
  reference: string;
  amount_ngn: Prisma.Decimal;
  fee_amount_ngn: Prisma.Decimal;
  currency: string;
  tenant_id: number | null;
  funding_reversal_key?: string | null;
}): Promise<void> {
  if (row.funding_reversal_key) return;
  try {
    const booking = await bookGiftCardWithdrawalReversed({
      reference: row.reference,
      amountNgn: Number(row.amount_ngn.toString()),
      feeNgn: Number(row.fee_amount_ngn.toString()),
      currency: row.currency,
      tenantId: row.tenant_id,
      reason: 'provider reversed a completed customer payout',
    });
    await withTenantContext(PLATFORM_CONTEXT, (tx) =>
      tx.walletWithdrawal.update({ where: { id: row.id }, data: { funding_reversal_key: booking.movementKey } }),
    );
  } catch (error) {
    console.error('[WalletWithdrawal] reversal funding booking failed; will be repaired by the reconciliation worker:', (error as Error).message);
  }
}

async function applyWithdrawalOutcome(input: {
  withdrawalId: number;
  tenantId: number;
  userId: number;
  outcome: TransferStatusResult;
  source: 'PROVIDER_API' | 'PROVIDER_WEBHOOK' | 'RECONCILIATION_JOB';
}) {
  const result = await withTenantContext(customerContext(input.tenantId, input.userId), async (tx) => {
    const withdrawal = await tx.walletWithdrawal.findUnique({
      where: { id: input.withdrawalId },
      include: { bank_account: true },
    });
    if (!withdrawal) throw createError(404, 'WITHDRAWAL_NOT_FOUND', 'Wallet withdrawal was not found');
    const previousStatus: string = withdrawal.status;
    const next = input.outcome.mappedStatus;
    if (previousStatus === 'REVERSED' || (previousStatus === 'COMPLETED' && next !== 'REVERSED')) return withdrawal;
    if (next === 'PROCESSING' || next === 'PENDING') {
      return tx.walletWithdrawal.update({
        where: { id: withdrawal.id },
        data: {
          status: 'PROCESSING',
          provider_status: input.outcome.providerStatus,
          provider_transfer_code: input.outcome.providerTransferCode ?? withdrawal.provider_transfer_code,
          last_synced_at: new Date(),
          metadata: sanitizeForAuditAndLogs(input.outcome.sanitizedPayload) as Prisma.InputJsonValue,
        },
        include: { bank_account: true },
      });
    }

    const amount = withdrawal.total_debit_ngn.toString();
    if (next === 'COMPLETED') {
      if (!input.outcome.amountNgn || compareMoney2(input.outcome.amountNgn, withdrawal.total_debit_ngn.toString()) !== 0) {
        throw createError(409, 'PAYOUT_AMOUNT_MISMATCH', 'Provider final payout amount is missing or differs from the reserved wallet debit; funds remain reserved for investigation');
      }
      const update = await tx.wallet.updateMany({
        where: {
          id: withdrawal.wallet_id,
          balance: { gte: new Prisma.Decimal(amount) },
          frozen_balance: { gte: new Prisma.Decimal(amount) },
        },
        data: {
          balance: { decrement: new Prisma.Decimal(amount) },
          frozen_balance: { decrement: new Prisma.Decimal(amount) },
        },
      });
      if (update.count !== 1) {
        throw createError(409, 'WITHDRAWAL_DEBIT_RACE', 'Reserved wallet amount is inconsistent; payout requires reconciliation');
      }
      const after = await tx.wallet.findUniqueOrThrow({ where: { id: withdrawal.wallet_id } });
      const ledger = await tx.walletLedger.create({
        data: withTenantId({
          wallet_id: withdrawal.wallet_id,
          type: 'DEBIT',
          category: 'WITHDRAWAL',
          amount: new Prisma.Decimal(amount),
          balance_before: new Prisma.Decimal(after.balance).plus(amount),
          balance_after: after.balance,
          reference: withdrawal.reference,
          description: `Confirmed bank withdrawal ${withdrawal.withdrawal_uid}`,
          related_entity: 'wallet_withdrawal',
          related_entity_id: withdrawal.id,
          status: 'COMPLETED',
          metadata: {
            contra: 'confirmed_external_bank_transfer',
            payoutProvider: withdrawal.payout_provider,
            providerTransferCode: input.outcome.providerTransferCode,
          },
        }),
      });
      await appendWalletInvalidation(tx, withdrawal.wallet_id);
      return tx.walletWithdrawal.update({
        where: { id: withdrawal.id },
        data: {
          status: 'COMPLETED',
          provider_status: input.outcome.providerStatus,
          provider_transfer_code: input.outcome.providerTransferCode ?? withdrawal.provider_transfer_code,
          debit_ledger_id: ledger.id,
          completed_at: new Date(),
          last_synced_at: new Date(),
          metadata: sanitizeForAuditAndLogs(input.outcome.sanitizedPayload) as Prisma.InputJsonValue,
        },
        include: { bank_account: true },
      });
    }

    if (next === 'FAILED') {
      await releaseWithdrawalHold(tx, withdrawal.wallet_id, amount);
      return tx.walletWithdrawal.update({
        where: { id: withdrawal.id },
        data: {
          status: 'FAILED',
          provider_status: input.outcome.providerStatus,
          failure_reason: input.outcome.failureReason?.slice(0, 500) ?? 'Payout provider reported failure',
          failed_at: new Date(),
          last_synced_at: new Date(),
          metadata: sanitizeForAuditAndLogs(input.outcome.sanitizedPayload) as Prisma.InputJsonValue,
        },
        include: { bank_account: true },
      });
    }

    if (next === 'REVERSED') {
      if (previousStatus === 'COMPLETED') {
        const ledger = await creditWalletExactInTx(tx, withdrawal.wallet_id, amount, `${withdrawal.reference}-REVERSAL`, {
          category: 'ADJUSTMENT',
          description: `Confirmed payout reversal ${withdrawal.withdrawal_uid}`,
          relatedEntity: 'wallet_withdrawal',
          relatedEntityId: withdrawal.id,
          metadata: {
            contra: 'external_bank_payout_reversal',
            payoutReference: withdrawal.reference,
          },
        });
        void ledger;
        const reversal = await tx.walletLedger.findUniqueOrThrow({ where: { reference: `${withdrawal.reference}-REVERSAL` }, select: { id: true } });
        return tx.walletWithdrawal.update({
          where: { id: withdrawal.id },
          data: {
            status: 'REVERSED',
            provider_status: input.outcome.providerStatus,
            reversal_ledger_id: reversal.id,
            reversed_at: new Date(),
            last_synced_at: new Date(),
          },
          include: { bank_account: true },
        });
      }
      await releaseWithdrawalHold(tx, withdrawal.wallet_id, amount);
      return tx.walletWithdrawal.update({
        where: { id: withdrawal.id },
        data: { status: 'REVERSED', provider_status: input.outcome.providerStatus, reversed_at: new Date(), last_synced_at: new Date() },
        include: { bank_account: true },
      });
    }
    return withdrawal;
  });

  if (result.status === 'COMPLETED') {
    // Provider-confirmed: the payout now leaves the centralized funding pool.
    await recordWithdrawalFundingPaid(result);
    try {
      await notify(input.userId, {
        type: 'WALLET',
        title: 'Bank withdrawal completed',
        body: `Your WMPC Wallet withdrawal of ₦${result.amount_ngn.toString()} has been confirmed by ${result.payout_provider}.`,
        data: { kind: 'wallet_withdrawal', reference: result.reference, withdrawalId: result.withdrawal_uid },
        channels: ['IN_APP', 'EMAIL'],
      });
    } catch { /* ledger state is authoritative */ }
  }
  if (result.status === 'FAILED') {
    try {
      await notify(input.userId, {
        type: 'WALLET',
        title: 'Bank withdrawal could not be completed',
        body: `Your WMPC Wallet withdrawal of ₦${result.amount_ngn.toString()} failed at ${result.payout_provider}. The reserved amount has been released back to your available balance.`,
        data: { kind: 'wallet_withdrawal', reference: result.reference, withdrawalId: result.withdrawal_uid },
        channels: ['IN_APP', 'EMAIL'],
      });
    } catch { /* ledger state is authoritative */ }
  }
  if (result.status === 'REVERSED') {
    await recordWithdrawalFundingReversal(result);
    try {
      await notify(input.userId, {
        type: 'WALLET',
        title: 'Bank withdrawal was reversed',
        body: `The provider reversed your ₦${result.amount_ngn.toString()} withdrawal. The amount has been credited back to your WMPC Wallet.`,
        data: { kind: 'wallet_withdrawal', reference: result.reference, withdrawalId: result.withdrawal_uid },
        channels: ['IN_APP', 'EMAIL'],
      });
    } catch { /* ledger state is authoritative */ }
  }
  return result;
}

// ------------------------------------------------------------------
// Policy, limits, risk and funding guards (Session 39)
// ------------------------------------------------------------------

function policyMoney(value: number | null): string | null {
  return value === null ? null : formatMinor2(BigInt(Math.round(value * 100)));
}

/** Throws with the exact reason a payout provider cannot be used. */
function assertGatewaySelectable(policy: GiftCardWithdrawalPolicy, gateway: PayoutGatewayCode): void {
  if (!policy.instant_withdrawals_enabled) {
    throw createError(503, 'INSTANT_WITHDRAWALS_DISABLED', 'Instant wallet withdrawals are disabled by WMPC finance');
  }
  if (policy.paused_globally) {
    throw createError(503, 'WITHDRAWALS_PAUSED', `Withdrawals are temporarily paused${policy.pause_reason ? `: ${policy.pause_reason}` : ''}`);
  }
  if (!policy.payout_gateways.includes(gateway)) {
    throw createError(422, 'PAYOUT_PROVIDER_NOT_PERMITTED', `${gateway} is not an enabled payout provider for WMPC wallet withdrawals`);
  }
  if (policy.paused_gateways.includes(gateway)) {
    throw createError(503, 'PAYOUT_PROVIDER_PAUSED', `${gateway} payouts are temporarily paused${policy.pause_reason ? `: ${policy.pause_reason}` : ''}`);
  }
}

interface WithdrawalUsage {
  countToday: number;
  amountTodayNgn: string;
  countLastHour: number;
}

/** Rolling usage in UTC — limits are money/velocity facts, not calendar facts. */
async function loadWithdrawalUsage(tx: Prisma.TransactionClient, userId: number, now: Date): Promise<WithdrawalUsage> {
  const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const rows = await tx.walletWithdrawal.findMany({
    where: {
      user_id: userId,
      created_at: { gte: startOfDay },
      status: { in: ['PENDING', 'PROCESSING', 'COMPLETED'] },
    },
    select: { total_debit_ngn: true, created_at: true, review_status: true },
  });
  let amountMinor = 0n;
  let countToday = 0;
  let countLastHour = 0;
  for (const row of rows) {
    // A rejected risk review never committed money, so it does not count.
    if (row.review_status === 'REJECTED') continue;
    countToday += 1;
    amountMinor += parseScaledBigInt(row.total_debit_ngn.toString(), 2);
    if (row.created_at >= hourAgo) countLastHour += 1;
  }
  return {
    countToday,
    amountTodayNgn: formatMinor2(amountMinor),
    countLastHour,
  };
}

async function hasEarlierWithdrawalToBeneficiary(
  tx: Prisma.TransactionClient,
  userId: number,
  bankAccountId: number,
): Promise<boolean> {
  const previous = await tx.walletWithdrawal.findFirst({
    where: { user_id: userId, bank_account_id: bankAccountId, status: { in: ['COMPLETED', 'PROCESSING'] } },
    select: { id: true },
  });
  return Boolean(previous);
}

export interface WithdrawalPolicyDecision {
  policy: GiftCardWithdrawalPolicy;
  gateway: PayoutGatewayCode;
  feeNgn: string;
  totalDebitNgn: string;
  reviewRequired: boolean;
  reviewReason: string | null;
  riskFlags: string[];
  policySnapshot: Record<string, unknown>;
}

/**
 * Apply every configured rule to a requested withdrawal BEFORE any money is
 * reserved. Pure-ish: it reads policy + funding position, never writes.
 */
async function evaluateWithdrawalRequest(input: {
  userId: number;
  policy: GiftCardWithdrawalPolicy;
  gateway: PayoutGatewayCode;
  principalNgn: string;
  requestedFeeNgn?: string | number | null;
}): Promise<WithdrawalPolicyDecision> {
  const { policy } = input;
  assertGatewaySelectable(policy, input.gateway);

  const principal = input.principalNgn;
  const min = policyMoney(policy.min_withdrawal_ngn)!;
  if (compareMoney2(principal, min) < 0) {
    throw createError(400, 'BELOW_MINIMUM_WITHDRAWAL', `The minimum wallet withdrawal is ₦${min}`);
  }
  const max = policyMoney(policy.max_withdrawal_ngn);
  if (max !== null && compareMoney2(principal, max) > 0) {
    throw createError(400, 'ABOVE_MAXIMUM_WITHDRAWAL', `The maximum wallet withdrawal is ₦${max}`);
  }

  const fee = computeWithdrawalFee(policy, principal);
  if (input.requestedFeeNgn != null && compareMoney2(input.requestedFeeNgn, fee.feeNgn) !== 0) {
    throw createError(422, 'WITHDRAWAL_FEE_MISMATCH', `The withdrawal fee is calculated by WMPC (₦${fee.feeNgn} for this amount) and cannot be supplied by the client`);
  }

  // Funding first: an authorised transfer must have cleared money behind it.
  const position = await giftCardFundingPosition({ amountNgn: Number(fee.totalDebitNgn) });
  if (!position.sufficient) {
    throw createError(
      503,
      'PAYOUT_FUNDING_UNAVAILABLE',
      `The configured payout funding pool does not hold enough provider-confirmed funds for this transfer (available ₦${position.payoutPoolNgn.toFixed(2)}). The request was not sent to the bank.`,
    );
  }

  return {
    policy,
    gateway: input.gateway,
    feeNgn: fee.feeNgn,
    totalDebitNgn: fee.totalDebitNgn,
    reviewRequired: false,
    reviewReason: null,
    riskFlags: [],
    policySnapshot: {
      policyVersion: policy.version,
      minWithdrawalNgn: min,
      maxWithdrawalNgn: max,
      dailyLimitNgn: policyMoney(policy.daily_withdrawal_limit_ngn),
      feeType: policy.fee_type,
      feeFlatNgn: policyMoney(policy.fee_flat_ngn),
      feePercent: policy.fee_percent,
      feeBearer: policy.fee_bearer,
      settlementHoldMinutes: policy.settlement_hold_minutes,
      payoutGateway: input.gateway,
      processingTargetSeconds: policy.processing_target_seconds,
      providerConfirmationTargetSeconds: policy.provider_confirmation_target_seconds,
      capturedAt: new Date().toISOString(),
    },
  };
}

/** Roll the risk decision onto an evaluated request. Never a mandatory queue. */
function applyRiskRules(input: {
  decision: WithdrawalPolicyDecision;
  usage: WithdrawalUsage;
  principalNgn: string;
  newBeneficiary: boolean;
}): WithdrawalPolicyDecision {
  const { policy } = input.decision;
  const flags: string[] = [];
  if (policy.review_threshold_ngn !== null) {
    const threshold = policyMoney(policy.review_threshold_ngn)!;
    if (compareMoney2(input.principalNgn, threshold) >= 0) flags.push('AMOUNT_ABOVE_AUTO_THRESHOLD');
  }
  if (policy.review_new_beneficiary && input.newBeneficiary) flags.push('NEW_BENEFICIARY');
  if (input.usage.countLastHour + 1 > policy.max_withdrawals_per_hour) flags.push('VELOCITY_LIMIT');

  return {
    ...input.decision,
    reviewRequired: flags.length > 0,
    reviewReason: flags.length
      ? flags
          .map((flag) => (flag === 'AMOUNT_ABOVE_AUTO_THRESHOLD'
            ? 'amount above the automatic limit'
            : flag === 'NEW_BENEFICIARY'
              ? 'first payout to this bank account'
              : 'unusual withdrawal frequency'))
          .join('; ')
      : null,
    riskFlags: flags,
  };
}

// ------------------------------------------------------------------
// Dispatch (shared by the customer API, admin approval and the worker)
// ------------------------------------------------------------------

/**
 * True when a payout provider's rejection is about the *reference*, not the
 * money: the previous attempt may have been accepted before WMPC recorded it.
 */
export function isDuplicateReferenceRejection(reason: string | null | undefined): boolean {
  if (!reason) return false;
  return /duplicate|already (?:been )?(?:used|processed|exists|completed)|reference (?:already|exists)/i.test(reason);
}

export type DispatchOutcome = 'SUBMITTED' | 'BLOCKED_FUNDING' | 'BANK_UNAVAILABLE' | 'UNKNOWN' | 'SKIPPED';

export type WithdrawalView = ReturnType<typeof withdrawalView>;

export interface DispatchResult {
  outcome: DispatchOutcome;
  row: WithdrawalView | null;
  message: string;
}

/**
 * Submit one reserved withdrawal to the payout provider. This is the ONLY place
 * a transfer instruction is created, and it is idempotent in practice: the
 * withdrawal row must still be PENDING, and the provider receives the row's
 * unique `reference`, so a retry cannot create a second transfer for the same
 * request.
 */
export async function dispatchWithdrawal(input: {
  withdrawalId: number;
  tenantId: number;
  userId: number;
  source?: 'CUSTOMER' | 'ADMIN' | 'WORKER';
}): Promise<DispatchResult> {
  const context = customerContext(input.tenantId, input.userId);
  const row = await withTenantContext(context, (tx) =>
    tx.walletWithdrawal.findUnique({ where: { id: input.withdrawalId }, include: { bank_account: true } }),
  );
  if (!row) throw createError(404, 'WITHDRAWAL_NOT_FOUND', 'Wallet withdrawal was not found');
  if (row.status !== 'PENDING') {
    return { outcome: 'SKIPPED', row: withdrawalView(row), message: `Withdrawal is already ${row.status}` };
  }
  if (row.review_status === 'PENDING') {
    return { outcome: 'SKIPPED', row: withdrawalView(row), message: 'Withdrawal is awaiting a risk review' };
  }

  // A pause (global or per provider) must also stop QUEUED transfers, not just
  // new requests. The worker and an explicit retry therefore re-check here.
  const policy = await loadGiftCardPolicy();
  const blockers = gatewayBlockers(policy, row.payout_provider as PayoutGatewayCode);
  if (blockers.length) {
    return {
      outcome: 'SKIPPED',
      row: withdrawalView(row),
      message: `Submission paused: ${blockers.join(', ')}`,
    };
  }

  await withTenantContext(context, (tx) =>
    tx.walletWithdrawal.update({
      where: { id: row.id },
      data: { provider_status: 'SUBMITTING', last_synced_at: new Date() },
    }),
  );

  const bank = row.bank_account;
  if (!bank.encrypted_account_number || !bank.account_name || bank.verification_status !== 'VERIFIED') {
    const updated = await withTenantContext(context, async (tx) => {
      await releaseWithdrawalHold(tx, row.wallet_id, row.total_debit_ngn.toString());
      return tx.walletWithdrawal.update({
        where: { id: row.id },
        data: {
          status: 'FAILED',
          provider_status: 'BENEFICIARY_UNAVAILABLE',
          failure_reason: 'Verified beneficiary data became unavailable before payout dispatch',
          failed_at: new Date(),
        },
        include: { bank_account: true },
      });
    });
    return {
      outcome: 'BANK_UNAVAILABLE',
      row: withdrawalView(updated),
      message: 'Verified beneficiary details are unavailable; the wallet reservation has been released',
    };
  }

  // Session 40 — the destination guard runs in a FRESH read at the exact point
  // of no return. A destination restricted after the request was queued (or
  // after it was approved) is still blocked here, and the provider adapter is
  // never called.
  const destinationGuard = await evaluateDestinationEligibility({
    bankAccountId: bank.id,
    userId: input.userId,
  });
  if (!destinationGuard.eligible) {
    const updated = await withTenantContext(context, (tx) =>
      tx.walletWithdrawal.update({
        where: { id: row.id },
        data: {
          provider_status: 'DESTINATION_UNVERIFIED',
          destination_guard_status: 'BLOCKED',
          destination_change_id: destinationGuard.changeId,
          last_synced_at: new Date(),
          failure_reason: `Payout destination is not verified for payouts: ${destinationGuard.reasons.join('; ')}`,
        },
        include: { bank_account: true },
      }),
    );
    await recordSecurityAudit({
      actorType: 'SYSTEM',
      targetType: 'user',
      targetId: input.userId,
      action: 'PAYOUT_DESTINATION_BLOCKED',
      outcome: 'BLOCKED',
      reason: destinationGuard.reasons.join('; '),
      requestRef: row.reference,
      destinationChangeId: destinationGuard.changeId ?? undefined,
      metadata: { withdrawalId: row.id, maskedAccount: destinationGuard.maskedAccount, payoutStatus: destinationGuard.payoutStatus },
      tenantId: input.tenantId,
    });
    return {
      outcome: 'BANK_UNAVAILABLE',
      row: withdrawalView(updated),
      message: 'Payouts to this destination are blocked until the destination is verified',
    };
  }
  await withTenantContext(context, (tx) =>
    tx.walletWithdrawal.update({
      where: { id: row.id },
      data: { destination_guard_status: 'PASSED', destination_change_id: destinationGuard.changeId },
    }),
  );


  // Funding is verified immediately BEFORE the transfer instruction exists.
  const position = await giftCardFundingPosition({ amountNgn: Number(row.total_debit_ngn) });
  if (!position.sufficient) {
    const updated = await withTenantContext(context, (tx) =>
      tx.walletWithdrawal.update({
        where: { id: row.id },
        data: {
          provider_status: 'FUNDING_UNAVAILABLE',
          last_synced_at: new Date(),
          failure_reason: `Payout funding pool holds ₦${position.payoutPoolNgn.toFixed(2)} of provider-confirmed funds; transfer not submitted`,
        },
        include: { bank_account: true },
      }),
    );
    return {
      outcome: 'BLOCKED_FUNDING',
      row: withdrawalView(updated),
      message: 'The configured payout funding pool does not cover this transfer yet; it stays queued until cleared funds are confirmed',
    };
  }

  const adapter = getPayoutAdapter(row.payout_provider as PayoutGatewayCode);
  if (!await adapter.isConfigured()) {
    const updated = await withTenantContext(context, (tx) =>
      tx.walletWithdrawal.update({
        where: { id: row.id },
        data: {
          provider_status: 'PAYOUT_PROVIDER_NOT_CONFIGURED',
          last_synced_at: new Date(),
          failure_reason: `${row.payout_provider} payout transfers are not configured`,
        },
        include: { bank_account: true },
      }),
    );
    return { outcome: 'BLOCKED_FUNDING', row: withdrawalView(updated), message: `${row.payout_provider} payout transfers are not configured` };
  }

  const secret = decryptSensitivePayload<{ accountNumber: string }>(bank.encrypted_account_number);
  let initiated: TransferStatusResult;
  try {
    initiated = await adapter.initiateTransfer({
      reference: row.reference,
      amountNgn: row.total_debit_ngn.toString(),
      currency: 'NGN',
      bankCode: bank.bank_code,
      bankName: bank.bank_name,
      accountNumber: secret.accountNumber,
      accountName: bank.account_name,
      recipientCode: bank.recipient_code,
      narration: `WMPC gift card settlement wallet withdrawal ${row.withdrawal_uid}`,
    });
  } catch (error) {
    const updated = await withTenantContext(context, (tx) =>
      tx.walletWithdrawal.update({
        where: { id: row.id },
        data: {
          status: 'PROCESSING',
          provider_status: 'INITIATION_UNKNOWN',
          last_synced_at: new Date(),
          failure_reason: `Provider outcome unknown after initiation attempt: ${(error as Error).message}`.slice(0, 500),
        },
        include: { bank_account: true },
      }),
    );
    return {
      outcome: 'UNKNOWN',
      row: withdrawalView(updated),
      message: 'Payout provider outcome is unknown. Funds remain reserved while WMPC reconciles the transfer.',
    };
  }

  // A "failure" that is really the provider refusing a *duplicate reference*
  // (recovery after a crash between provider acceptance and our update) proves a
  // transfer may already exist. Never release the customer's funds on that
  // signal: ask the provider what actually exists and record the truth.
  let outcome = initiated;
  if (initiated.mappedStatus === 'FAILED' && isDuplicateReferenceRejection(initiated.failureReason)) {
    try {
      outcome = await adapter.getTransferStatus(row.reference);
    } catch {
      const unverified = await withTenantContext(context, (tx) =>
        tx.walletWithdrawal.update({
          where: { id: row.id },
          data: {
            status: 'PROCESSING',
            provider_status: 'FAILURE_UNVERIFIED',
            last_synced_at: new Date(),
            failure_reason: 'Provider rejected the reference as a duplicate; the existing transfer is being verified before any funds are released',
          },
          include: { bank_account: true },
        }),
      );
      return {
        outcome: 'UNKNOWN',
        row: withdrawalView(unverified),
        message: 'A transfer with this reference may already exist. Funds stay reserved while WMPC verifies it with the provider.',
      };
    }
  }

  const updated = await applyWithdrawalOutcome({
    withdrawalId: row.id,
    tenantId: input.tenantId,
    userId: input.userId,
    outcome,
    source: 'PROVIDER_API',
  });
  return {
    outcome: 'SUBMITTED',
    row: withdrawalView(updated),
    message: updated.status === 'PROCESSING'
      ? 'Submitted to the payout provider; waiting for provider confirmation'
      : `Withdrawal ${updated.status}`,
  };
}

export async function initiateWalletWithdrawal(input: {
  userId: number;
  bankAccountId: number;
  amountNgn: string | number;
  idempotencyKey: string;
  gateway?: PayoutGatewayCode;
  feeNgn?: string | number;
}) {
  assertGiftCardTradingReleaseEnabled();
  assertInstantWithdrawalReleaseEnabled();
  const policy = await loadGiftCardPolicy();
  const tenantId = await userTenant(input.userId);
  if (!input.idempotencyKey || input.idempotencyKey.length < 10 || input.idempotencyKey.length > 128) {
    throw createError(400, 'INVALID_IDEMPOTENCY_KEY', 'A 10–128 character Idempotency-Key header is required');
  }
  const principalMinor = parsePositiveMinor2(input.amountNgn, 'amountNgn');
  const principalNgn = formatMinor2(principalMinor);
  const gateway = (input.gateway ?? policy.payout_gateways[0] ?? 'PAYSTACK') as PayoutGatewayCode;

  const decision = await evaluateWithdrawalRequest({
    userId: input.userId,
    policy,
    gateway,
    principalNgn,
    requestedFeeNgn: input.feeNgn,
  });

  const adapter = getPayoutAdapter(gateway);
  if (!await adapter.isConfigured()) {
    throw createError(503, 'PAYOUT_PROVIDER_NOT_CONFIGURED', `${gateway} payout transfers are not configured`);
  }

  const result = await withTenantContext(customerContext(tenantId, input.userId), async (tx) => {
    const replay = await tx.walletWithdrawal.findUnique({ where: { idempotency_key: input.idempotencyKey }, include: { bank_account: true } });
    if (replay) {
      if (replay.user_id !== input.userId || replay.bank_account_id !== input.bankAccountId || replay.amount_ngn.toString() !== principalNgn) {
        throw createError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'Idempotency key is already associated with a different withdrawal');
      }
      return { row: replay, replay: true, reviewRequired: false, riskFlags: [] as string[], reviewReason: null as string | null };
    }
    const account = await tx.customerBankAccount.findFirst({
      where: { id: input.bankAccountId, user_id: input.userId, currency: 'NGN', country: 'NG' },
    });
    if (!account) throw createError(400, 'VERIFIED_BANK_ACCOUNT_REQUIRED', 'Choose one of your verified NGN bank accounts');
    // Session 40 — a bank account being provider-verified is not enough: the
    // destination must be verified for PAYOUTS (ownership + review), and no
    // open security case may exist for it.
    await assertDestinationEligible(account.id, input.userId);
    const wallet = await tx.wallet.upsert({
      where: { user_id: input.userId },
      update: {},
      create: withTenantId({ user_id: input.userId, currency: 'NGN' }),
    });

    // Limits and velocity are evaluated on committed rows, inside the same
    // serialisable unit of work as the reservation below.
    const now = new Date();
    const usage = await loadWithdrawalUsage(tx, input.userId, now);
    if (usage.countToday + 1 > policy.daily_withdrawal_count_limit) {
      throw createError(429, 'DAILY_WITHDRAWAL_COUNT_LIMIT', `You can make at most ${policy.daily_withdrawal_count_limit} withdrawals per day`);
    }
    const dailyLimit = policyMoney(policy.daily_withdrawal_limit_ngn);
    if (dailyLimit !== null) {
      const projected = formatMinor2(parseScaledBigInt(usage.amountTodayNgn, 2) + parseScaledBigInt(decision.totalDebitNgn, 2));
      if (compareMoney2(projected, dailyLimit) > 0) {
        throw createError(429, 'DAILY_WITHDRAWAL_LIMIT', `Today's withdrawals would exceed the daily limit of ₦${dailyLimit}`);
      }
    }
    const newBeneficiary = policy.review_new_beneficiary
      ? !(await hasEarlierWithdrawalToBeneficiary(tx, input.userId, account.id))
      : false;
    const risk = applyRiskRules({
      decision,
      usage,
      principalNgn,
      newBeneficiary,
    });

    // Funds must be genuinely withdrawable: not unsettled, not disputed, not
    // risk-held, not already reserved by another request.
    const withdrawability = await assertWithdrawable({
      userId: input.userId,
      tenantId,
      amountNgn: decision.totalDebitNgn,
      policy,
    });

    const reference = `WMPC-WDR-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
    const withdrawalUid = `WMPC-WD-${crypto.randomBytes(10).toString('hex').toUpperCase()}`;
    await reserveWithdrawalInTx(tx, wallet.id, decision.totalDebitNgn, withdrawability.holdsNgn);
    const row = await tx.walletWithdrawal.create({
      data: withTenantId({
        withdrawal_uid: withdrawalUid,
        user_id: input.userId,
        wallet_id: wallet.id,
        bank_account_id: account.id,
        idempotency_key: input.idempotencyKey,
        reference,
        amount_ngn: principalNgn,
        fee_amount_ngn: decision.feeNgn,
        total_debit_ngn: decision.totalDebitNgn,
        payout_provider: gateway,
        status: 'PENDING',
        review_status: risk.reviewRequired ? 'PENDING' : 'NOT_REQUIRED',
        review_reason: risk.reviewReason,
        risk_flags: risk.riskFlags.length ? (risk.riskFlags as Prisma.InputJsonValue) : undefined,
        policy_snapshot: decision.policySnapshot as Prisma.InputJsonValue,
      }),
      include: { bank_account: true },
    });
    return {
      row,
      replay: false,
      reviewRequired: risk.reviewRequired,
      riskFlags: risk.riskFlags,
      reviewReason: risk.reviewReason,
    };
  });

  if (result.replay) return { ...withdrawalView(result.row), idempotentReplay: true };

  if (result.reviewRequired) {
    try {
      await notify(input.userId, {
        type: 'WALLET',
        title: 'Withdrawal held for a quick risk check',
        body: `Your ₦${result.row.amount_ngn.toString()} withdrawal is reserved and needs a short risk review (${result.reviewReason}). No money has moved.`,
        data: { kind: 'wallet_withdrawal', withdrawalId: result.row.withdrawal_uid, reference: result.row.reference },
        channels: ['IN_APP', 'EMAIL'],
      });
    } catch { /* the reservation is the authoritative fact */ }
    const view = withdrawalView(result.row);
    return { ...view, idempotentReplay: false };
  }

  const dispatched = await dispatchWithdrawal({
    withdrawalId: result.row.id,
    tenantId,
    userId: input.userId,
    source: 'CUSTOMER',
  });

  if (dispatched.outcome === 'UNKNOWN') {
    try {
      await notify(input.userId, {
        type: 'WALLET',
        title: 'Withdrawal submitted — awaiting confirmation',
        body: `₦${result.row.amount_ngn.toString()} is reserved and we are confirming the transfer with ${gateway}. No second transfer will be created.`,
        data: { kind: 'wallet_withdrawal', withdrawalId: result.row.withdrawal_uid, reference: result.row.reference },
        channels: ['IN_APP'],
      });
    } catch { /* authoritative state is the withdrawal row */ }
    throw createError(502, 'PAYOUT_OUTCOME_UNKNOWN', dispatched.message);
  }
  if (dispatched.outcome === 'BANK_UNAVAILABLE') {
    throw createError(409, 'BANK_ACCOUNT_UNAVAILABLE', dispatched.message);
  }
  if (dispatched.outcome === 'BLOCKED_FUNDING') {
    try {
      await notify(input.userId, {
        type: 'WALLET',
        title: 'Withdrawal queued',
        body: `Your ₦${result.row.amount_ngn.toString()} withdrawal is reserved but cleared payout funds are not confirmed yet. It will be submitted automatically.`,
        data: { kind: 'wallet_withdrawal', withdrawalId: result.row.withdrawal_uid, reference: result.row.reference },
        channels: ['IN_APP', 'EMAIL'],
      });
    } catch { /* authoritative state is the withdrawal row */ }
    return { ...(dispatched.row ?? withdrawalView(result.row)), idempotentReplay: false };
  }
  if (dispatched.row?.status === 'PROCESSING') {
    try {
      await notify(input.userId, {
        type: 'WALLET',
        title: 'Withdrawal processing',
        body: `₦${result.row.amount_ngn.toString()} has been sent to ${gateway} for payment to your verified bank account. We will confirm as soon as the provider does.`,
        data: { kind: 'wallet_withdrawal', withdrawalId: result.row.withdrawal_uid, reference: result.row.reference },
        channels: ['IN_APP'],
      });
    } catch { /* authoritative state is the withdrawal row */ }
  }
  return { ...(dispatched.row ?? withdrawalView(result.row)), idempotentReplay: false };
}

export async function verifyWithdrawalStatus(input: { userId: number; withdrawalUid: string }) {
  const tenantId = await userTenant(input.userId);
  const row = await withTenantContext(customerContext(tenantId, input.userId), (tx) =>
    tx.walletWithdrawal.findFirst({ where: { withdrawal_uid: input.withdrawalUid, user_id: input.userId } }),
  );
  if (!row) throw createError(404, 'WITHDRAWAL_NOT_FOUND', 'Wallet withdrawal was not found');
  if (row.status === 'COMPLETED' || row.status === 'FAILED' || row.status === 'REVERSED') return withdrawalView(row);
  const adapter = getPayoutAdapter(row.payout_provider as PayoutGatewayCode);
  const outcome = await adapter.getTransferStatus(row.reference);
  const updated = await applyWithdrawalOutcome({
    withdrawalId: row.id,
    tenantId,
    userId: input.userId,
    outcome,
    source: 'RECONCILIATION_JOB',
  });
  return withdrawalView(updated);
}

export async function listMyWithdrawals(userId: number) {
  const tenantId = await userTenant(userId);
  return withTenantContext(customerContext(tenantId, userId), async (tx) => {
    const rows = await tx.walletWithdrawal.findMany({
      where: { user_id: userId },
      include: { bank_account: true },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    return rows.map((row) => withdrawalView(row));
  });
}

export async function processPayoutWebhook(input: {
  gateway: PayoutGatewayCode;
  rawBody: Buffer | string;
  headers: Record<string, string | string[] | undefined>;
}) {
  const adapter = getPayoutAdapter(input.gateway);
  let event: VerifiedPayoutWebhook;
  try {
    event = await adapter.verifyAndParseWebhook(input.rawBody, input.headers);
  } catch (error) {
    const raw = Buffer.isBuffer(input.rawBody) ? input.rawBody : Buffer.from(String(input.rawBody));
    const digest = crypto.createHash('sha256').update(raw).digest('hex');
    try {
      await withTenantContext(PLATFORM_CONTEXT, (tx) => tx.walletWithdrawalWebhookEvent.create({
        data: withTenantId({
          gateway: input.gateway,
          event_id: `rejected-${digest}`,
          event_type: 'INVALID_SIGNATURE_OR_REPLAY',
          reference: null,
          signature_valid: false,
          processing_status: 'REJECTED',
          sanitized_payload: { bodySha256: digest },
          error_message: String((error as { code?: string }).code ?? 'INVALID_WEBHOOK'),
        }),
      }));
    } catch (recordError) {
      if ((recordError as { code?: string }).code !== 'P2002') throw recordError;
    }
    throw error;
  }
  let saved;
  try {
    saved = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
      tx.walletWithdrawalWebhookEvent.create({
        data: withTenantId({
          gateway: input.gateway,
          event_id: event.eventId,
          event_type: event.eventType,
          reference: event.reference,
          signature_valid: true,
          processing_status: 'RECEIVED',
          sanitized_payload: sanitizeForAuditAndLogs(event.sanitizedPayload) as Prisma.InputJsonValue,
        }),
      }),
    );
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return { accepted: true, duplicate: true };
    throw error;
  }
  const row = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findUnique({ where: { reference: event.reference }, select: { id: true, user_id: true } }),
  );
  if (!row) {
    await withTenantContext(PLATFORM_CONTEXT, (tx) =>
      tx.walletWithdrawalWebhookEvent.update({ where: { id: saved.id }, data: { processing_status: 'IGNORED', error_message: 'Unknown reference' } }),
    );
    return { accepted: true, duplicate: false, ignored: true };
  }
  const tenantId = await userTenant(row.user_id);
  const outcome: TransferStatusResult = {
    reference: event.reference,
    providerTransferCode: event.providerTransferCode,
    providerStatus: event.providerStatus,
    mappedStatus: event.mappedStatus,
    amountNgn: event.amountNgn,
    failureReason: event.failureReason,
    sanitizedPayload: event.sanitizedPayload,
  };
  try {
    const updated = await applyWithdrawalOutcome({
      withdrawalId: row.id,
      tenantId,
      userId: row.user_id,
      outcome,
      source: 'PROVIDER_WEBHOOK',
    });
    await withTenantContext(PLATFORM_CONTEXT, (tx) =>
      tx.walletWithdrawalWebhookEvent.update({ where: { id: saved.id }, data: { withdrawal_id: row.id, processing_status: 'PROCESSED' } }),
    );
    return { accepted: true, duplicate: false, withdrawal: withdrawalView(updated) };
  } catch (error) {
    await withTenantContext(PLATFORM_CONTEXT, (tx) =>
      tx.walletWithdrawalWebhookEvent.update({
        where: { id: saved.id },
        data: {
          withdrawal_id: row.id,
          processing_status: 'FAILED',
          error_message: sanitizeForAuditAndLogs((error as Error).message),
        },
      }),
    );
    throw error;
  }
}

export async function listAdminWithdrawals(status?: WalletWithdrawalStatus) {
  return withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findMany({
      where: status ? { status } : {},
      include: {
        user: { select: { id: true, email: true, first_name: true, last_name: true } },
        bank_account: { select: { bank_name: true, masked_account_number: true, account_name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 500,
    }),
  );
}

export async function adminReconcileWithdrawals(actorId: number) {
  const rows = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findMany({ where: { status: { in: ['PENDING', 'PROCESSING'] } }, take: 500, orderBy: { created_at: 'asc' } }),
  );
  const checked = [];
  for (const row of rows) {
    const adapter = getPayoutAdapter(row.payout_provider as PayoutGatewayCode);
    try {
      const outcome = await adapter.getTransferStatus(row.reference);
      const tenantId = await userTenant(row.user_id);
      const updated = await applyWithdrawalOutcome({
        withdrawalId: row.id,
        tenantId,
        userId: row.user_id,
        outcome,
        source: 'RECONCILIATION_JOB',
      });
      checked.push({ reference: row.reference, status: updated.status });
    } catch (error) {
      checked.push({ reference: row.reference, status: 'REQUIRES_REVIEW', error: sanitizeForAuditAndLogs((error as Error).message) });
    }
  }
  await recordAdminAudit(actorId, 'wallet_withdrawal_reconciliation_run', 'wallet_withdrawal', null, {
    checked: checked.length,
    statusCounts: checked.reduce<Record<string, number>>((acc, item) => { acc[item.status] = (acc[item.status] ?? 0) + 1; return acc; }, {}),
  });
  return { checked: checked.length, results: checked };
}

// ------------------------------------------------------------------
// Super Admin / worker surface (Session 39)
// ------------------------------------------------------------------

export async function getMyWithdrawability(userId: number) {
  return getWalletWithdrawability(userId);
}

export interface AdminWithdrawalFilters {
  status?: WalletWithdrawalStatus;
  reviewStatus?: string;
  gateway?: PayoutGatewayCode;
  onlySuspicious?: boolean;
  limit?: number;
  since?: Date;
}

/** Queue view for finance: every state, plus the customer-facing explanation. */
export async function listAdminWithdrawalQueue(filters: AdminWithdrawalFilters = {}) {
  const rows = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.reviewStatus ? { review_status: filters.reviewStatus } : {}),
        ...(filters.gateway ? { payout_provider: filters.gateway } : {}),
        ...(filters.onlySuspicious ? { risk_flags: { not: Prisma.DbNull } } : {}),
        ...(filters.since ? { created_at: { gte: filters.since } } : {}),
      },
      include: {
        user: { select: { id: true, email: true, first_name: true, last_name: true } },
        bank_account: { select: { bank_name: true, masked_account_number: true, account_name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(500, Math.max(1, filters.limit ?? 200)),
    }),
  );
  return rows.map((row) => ({
    ...withdrawalView(row),
    riskFlags: row.risk_flags ?? [],
    user: row.user ? { id: row.user.id, email: row.user.email, name: `${row.user.first_name ?? ''} ${row.user.last_name ?? ''}`.trim() } : null,
  }));
}

export async function getWithdrawalOperationsSummary() {
  const policy = await loadGiftCardPolicy();
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [grouped, reviewQueue, pendingFunding, failures24h, completed24h, suspicious, funding] = await Promise.all([
    withTenantContext(PLATFORM_CONTEXT, (tx) => tx.walletWithdrawal.groupBy({ by: ['status'], _count: { _all: true } })),
    withTenantContext(PLATFORM_CONTEXT, (tx) => tx.walletWithdrawal.count({ where: { review_status: 'PENDING' } })),
    withTenantContext(PLATFORM_CONTEXT, (tx) => tx.walletWithdrawal.count({ where: { status: 'PENDING', provider_status: 'FUNDING_UNAVAILABLE' } })),
    withTenantContext(PLATFORM_CONTEXT, (tx) => tx.walletWithdrawal.count({ where: { status: 'FAILED', failed_at: { gte: since24h } } })),
    withTenantContext(PLATFORM_CONTEXT, (tx) =>
      tx.walletWithdrawal.findMany({
        where: { status: 'COMPLETED', completed_at: { gte: since24h } },
        select: { initiated_at: true, completed_at: true, amount_ngn: true },
      }),
    ),
    withTenantContext(PLATFORM_CONTEXT, (tx) => tx.walletWithdrawal.count({ where: { risk_flags: { not: Prisma.DbNull } } })),
    giftCardFundingPosition({}),
  ]);

  const statuses: Record<string, number> = {};
  for (const group of grouped) statuses[group.status] = group._count._all;
  const durations = completed24h
    .filter((row) => row.completed_at)
    .map((row) => (row.completed_at!.getTime() - row.initiated_at.getTime()) / 1000);
  const avgSeconds = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null;

  return {
    statuses,
    reviewQueue,
    pendingFunding,
    failures24h,
    completed24h: completed24h.length,
    averageSecondsToCompletion24h: avgSeconds,
    suspiciousTotal: suspicious,
    funding,
    pausedGlobally: policy.paused_globally,
    pausedGateways: policy.paused_gateways,
    pauseReason: policy.pause_reason,
    instantWithdrawalsEnabled: policy.instant_withdrawals_enabled,
    processingTargetSeconds: policy.processing_target_seconds,
    providerConfirmationTargetSeconds: policy.provider_confirmation_target_seconds,
    policyVersion: policy.version,
  };
}

/**
 * Clear (approve) or reject a risk-held withdrawal. This is the ONLY manual
 * gate in the flow; everything else is automatic.
 */
export async function adminReviewWithdrawal(input: {
  actorId: number;
  withdrawalUid: string;
  decision: 'APPROVE' | 'REJECT';
  note?: string;
}) {
  const row = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findUnique({ where: { withdrawal_uid: input.withdrawalUid } }),
  );
  if (!row) throw createError(404, 'WITHDRAWAL_NOT_FOUND', 'Wallet withdrawal was not found');
  if (row.review_status !== 'PENDING') {
    throw createError(409, 'REVIEW_NOT_PENDING', `This withdrawal is not awaiting a risk review (review status: ${row.review_status})`);
  }
  const tenantId = await userTenant(row.user_id);

  if (input.decision === 'REJECT') {
    const updated = await withTenantContext(customerContext(tenantId, row.user_id), async (tx) => {
      const current = await tx.walletWithdrawal.findUniqueOrThrow({ where: { id: row.id } });
      if (current.status === 'PENDING') {
        await releaseWithdrawalHold(tx, current.wallet_id, current.total_debit_ngn.toString());
      }
      return tx.walletWithdrawal.update({
        where: { id: current.id },
        data: {
          status: current.status === 'PENDING' ? 'FAILED' : current.status,
          review_status: 'REJECTED',
          review_reason: input.note?.slice(0, 500) ?? current.review_reason,
          reviewed_by: input.actorId,
          reviewed_at: new Date(),
          failure_reason: input.note?.slice(0, 500) ?? 'Rejected during risk review; funds released',
          failed_at: current.status === 'PENDING' ? new Date() : current.failed_at,
        },
        include: { bank_account: true },
      });
    });
    await recordAdminAudit(input.actorId, 'wallet_withdrawal_review_rejected', 'wallet_withdrawal', row.id, {
      reference: row.reference,
      amountNgn: row.amount_ngn.toString(),
      note: input.note ?? null,
    });
    try {
      await notify(row.user_id, {
        type: 'WALLET',
        title: 'Withdrawal not approved',
        body: `Your ₦${row.amount_ngn.toString()} withdrawal was not approved${input.note ? `: ${input.note}` : ''}. The reserved amount has been returned to your available balance.`,
        data: { kind: 'wallet_withdrawal', withdrawalId: row.withdrawal_uid, reference: row.reference },
        channels: ['IN_APP', 'EMAIL'],
      });
    } catch { /* ledger is authoritative */ }
    return withdrawalView(updated);
  }

  const approved = await withTenantContext(customerContext(tenantId, row.user_id), (tx) =>
    tx.walletWithdrawal.update({
      where: { id: row.id },
      data: {
        review_status: 'APPROVED',
        reviewed_by: input.actorId,
        reviewed_at: new Date(),
        review_reason: input.note?.slice(0, 500) ?? row.review_reason,
      },
      include: { bank_account: true },
    }),
  );
  await recordAdminAudit(input.actorId, 'wallet_withdrawal_review_approved', 'wallet_withdrawal', row.id, {
    reference: row.reference,
    amountNgn: row.amount_ngn.toString(),
    note: input.note ?? null,
  });
  const dispatched = await dispatchWithdrawal({ withdrawalId: row.id, tenantId, userId: row.user_id, source: 'ADMIN' });
  return dispatched.row ?? withdrawalView(approved);
}

/** Retry a PENDING withdrawal that was parked (e.g. funding was unavailable). */
export async function retryWithdrawalDispatch(input: { actorId: number; withdrawalUid: string }) {
  const row = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findUnique({ where: { withdrawal_uid: input.withdrawalUid } }),
  );
  if (!row) throw createError(404, 'WITHDRAWAL_NOT_FOUND', 'Wallet withdrawal was not found');
  if (row.status !== 'PENDING') throw createError(409, 'WITHDRAWAL_NOT_PENDING', `Only a queued withdrawal can be retried (status: ${row.status})`);
  if (row.review_status === 'PENDING') throw createError(409, 'WITHDRAWAL_AWAITING_REVIEW', 'Clear the risk review before submitting the transfer');
  const tenantId = await userTenant(row.user_id);
  const dispatched = await dispatchWithdrawal({ withdrawalId: row.id, tenantId, userId: row.user_id, source: 'ADMIN' });
  await recordAdminAudit(input.actorId, 'wallet_withdrawal_dispatch_retry', 'wallet_withdrawal', row.id, {
    reference: row.reference,
    outcome: dispatched.outcome,
  });
  return { outcome: dispatched.outcome, message: dispatched.message, withdrawal: dispatched.row };
}

/**
 * Repair funding bookings for rows whose post-commit booking failed. Safe to
 * run repeatedly: the funding writer is idempotent by movement key.
 */
export async function reconcileWithdrawalFunding(limit = 100) {
  const completed = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findMany({
      where: { status: 'COMPLETED', debit_ledger_id: { not: null }, funding_movement_key: null },
      orderBy: { completed_at: 'asc' },
      take: limit,
    }),
  );
  for (const row of completed) await recordWithdrawalFundingPaid(row);
  const reversed = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findMany({
      where: { status: 'REVERSED', reversal_ledger_id: { not: null }, funding_reversal_key: null },
      orderBy: { reversed_at: 'asc' },
      take: limit,
    }),
  );
  for (const row of reversed) await recordWithdrawalFundingReversal(row);
  return { paidBooked: completed.length, reversedBooked: reversed.length };
}

export interface WithdrawalWorkerSummary {
  dispatched: number;
  blockedFunding: number;
  polled: number;
  completed: number;
  failed: number;
  fundingRepaired: number;
  skipped: number;
  errors: string[];
}

/**
 * One worker pass — the automatic half of "instant" withdrawals:
 *  1. repair any missing funding booking,
 *  2. ask the provider about transfers whose outcome we never learned
 *     (never resubmit — a PROCESSING row is only ever confirmed or failed),
 *  3. submit queued withdrawals that are not risk-held.
 */
export async function processPendingWithdrawals(input: { limit?: number; pollAfterSeconds?: number } = {}): Promise<WithdrawalWorkerSummary> {
  const limit = Math.min(100, Math.max(1, input.limit ?? 25));
  const pollAfterSeconds = Math.max(30, input.pollAfterSeconds ?? 60);
  const summary: WithdrawalWorkerSummary = {
    dispatched: 0, blockedFunding: 0, polled: 0, completed: 0, failed: 0, fundingRepaired: 0, skipped: 0, errors: [],
  };

  try {
    const repaired = await reconcileWithdrawalFunding(limit);
    summary.fundingRepaired = repaired.paidBooked + repaired.reversedBooked;
  } catch (error) {
    summary.errors.push(`funding repair: ${(error as Error).message}`);
  }

  // 1) Confirm or fail in-flight transfers. Never creates a second transfer.
  const inFlight = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findMany({
      where: {
        status: 'PROCESSING',
        OR: [{ last_synced_at: null }, { last_synced_at: { lte: new Date(Date.now() - pollAfterSeconds * 1000) } }],
      },
      orderBy: { initiated_at: 'asc' },
      take: limit,
    }),
  );
  for (const row of inFlight) {
    try {
      const adapter = getPayoutAdapter(row.payout_provider as PayoutGatewayCode);
      const outcome = await adapter.getTransferStatus(row.reference);
      const tenantId = await userTenant(row.user_id);
      const updated = await applyWithdrawalOutcome({
        withdrawalId: row.id,
        tenantId,
        userId: row.user_id,
        outcome,
        source: 'RECONCILIATION_JOB',
      });
      summary.polled += 1;
      if (updated.status === 'COMPLETED') summary.completed += 1;
      if (updated.status === 'FAILED') summary.failed += 1;
    } catch (error) {
      summary.errors.push(`poll ${row.reference}: ${(error as Error).message}`);
      await withTenantContext(PLATFORM_CONTEXT, (tx) =>
        tx.walletWithdrawal.update({ where: { id: row.id }, data: { last_synced_at: new Date() } }),
      ).catch(() => undefined);
    }
  }

  // 2) Submit queued withdrawals (automatic; no per-transaction admin approval).
  const pending = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.walletWithdrawal.findMany({
      where: {
        status: 'PENDING',
        review_status: { not: 'PENDING' },
        created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      orderBy: { created_at: 'asc' },
      take: limit,
    }),
  );
  for (const row of pending) {
    try {
      const tenantId = await userTenant(row.user_id);
      const dispatched = await dispatchWithdrawal({ withdrawalId: row.id, tenantId, userId: row.user_id, source: 'WORKER' });
      if (dispatched.outcome === 'SUBMITTED') summary.dispatched += 1;
      else if (dispatched.outcome === 'BLOCKED_FUNDING') summary.blockedFunding += 1;
      else summary.skipped += 1;
      if (dispatched.row?.status === 'COMPLETED') summary.completed += 1;
      if (dispatched.row?.status === 'FAILED') summary.failed += 1;
    } catch (error) {
      summary.errors.push(`dispatch ${row.reference}: ${(error as Error).message}`);
    }
  }

  return summary;
}

/** Pause/resume withdrawals globally or per provider (Super Admin). */
export async function setWithdrawalPause(input: {
  actorId: number;
  pausedGlobally?: boolean;
  pausedGateways?: PayoutGatewayCode[];
  reason?: string;
}) {
  const policy = await loadGiftCardPolicy({ fresh: true });
  const next = await saveGiftCardPolicy({
    actorId: input.actorId,
    paused_globally: input.pausedGlobally ?? policy.paused_globally,
    paused_gateways: input.pausedGateways ?? policy.paused_gateways,
    pause_reason: input.reason ?? policy.pause_reason,
    confirmInstantWithdrawals: true,
  });
  await recordAdminAudit(input.actorId, 'wallet_withdrawal_pause_update', 'platform_setting', null, {
    pausedGlobally: next.paused_globally,
    pausedGateways: next.paused_gateways,
    pauseReason: next.pause_reason,
    policyVersion: next.version,
  });
  return next;
}
