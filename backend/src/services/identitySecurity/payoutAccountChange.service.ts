// Previous payout-account ownership verification for destination changes.
//
// This module deliberately does not create or execute payouts. It proves that
// the authenticated owner can read/confirm the number on the CURRENT destination,
// then issues a short-lived, single-use grant which the existing payout service
// must consume before it can write a new destination.

import { timingSafeEqual } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { withFreshTenantContext, withTenantContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { authIdentityContext } from '../authContext.js';
import { notify } from '../notification.service.js';
import {
  computeBankAccountHash,
  decryptSensitivePayload,
  encryptSensitivePayload,
  maskBankAccountNumber,
  safeBankAccountMask,
} from '../giftCardTrading/securityCrypto.js';
import { assertStepUp } from './stepUp.service.js';
import { computeSecretHmac, constantTimeEqualHex, randomToken } from './crypto.js';
import { recordSecurityAudit } from './securityAudit.service.js';
import { vendorBankCode } from '../vendorAccount.service.js';

export type PayoutAccountType = 'CUSTOMER' | 'VENDOR';

export const PREVIOUS_ACCOUNT_SECURITY_MESSAGE =
  'For your security, you must verify your previously registered bank account number before changing your payout account. Your new bank account will remain pending review until it is approved.';
export const PREVIOUS_ACCOUNT_VERIFICATION_FAILED_MESSAGE =
  'The previous bank account number could not be verified. Please check the number and try again. Your payout account has not been changed.';
export const PAYOUT_CHANGE_PENDING_MESSAGE =
  'Your bank account change request has been submitted successfully. Your new payout account will become active after security review.';
export const FIRST_PAYOUT_ACCOUNT_MESSAGE =
  'No previous payout account is registered. Provider verification is required before the first destination can be used.';
export const FIRST_VENDOR_PAYOUT_ACCOUNT_MESSAGE =
  'No previous vendor payout account is registered. The first vendor destination requires provider verification and security review before payouts can use it.';

export const PREVIOUS_ACCOUNT_MAX_ATTEMPTS = 5;
export const PREVIOUS_ACCOUNT_LOCK_MS = 15 * 60 * 1000;
export const PREVIOUS_ACCOUNT_GRANT_TTL_MS = 15 * 60 * 1000;

interface PreviousAccountRow {
  accountType: PayoutAccountType;
  accountId: number;
  userId: number;
  tenantId: number | null;
  bankCode: string;
  bankName: string;
  accountName: string | null;
  country: string;
  payoutStatus: string;
  verificationStatus: string;
  isDefault: boolean;
  accountNumberHash: string | null;
  encryptedAccountNumber: string | null;
  maskedAccountNumber: string | null;
  // Internal only. Never include this in a response or an audit payload.
  legacyAccountNumber?: string | null;
}

export interface PreviousAccountView {
  accountType: PayoutAccountType;
  accountId: number;
  bankCode: string;
  bankName: string;
  accountName: string | null;
  maskedAccountNumber: string;
  payoutStatus: string;
  isDefault: boolean;
}

export interface PreviousAccountGrant {
  verificationId: number;
  token: string;
  expiresAt: Date;
  verifiedAt: Date;
  previousAccount: PreviousAccountView;
}

function maskForDisplay(row: Pick<PreviousAccountRow, 'maskedAccountNumber' | 'legacyAccountNumber' | 'encryptedAccountNumber'>): string {
  const storedMask = safeBankAccountMask(row.maskedAccountNumber);
  if (row.encryptedAccountNumber) {
    const decrypted = decryptedAccountNumber(row);
    // Corrupt protected data must not resurrect a stale legacy mask. The
    // verification itself fails closed; the display contains no raw value.
    return decrypted ? storedMask ?? maskBankAccountNumber(decrypted) : '••••';
  }
  const legacy = row.legacyAccountNumber?.trim();
  if (legacy) {
    const digits = legacy.replace(/\D/g, '');
    const lastFour = digits.slice(-4) || legacy.slice(-4);
    return storedMask ?? (lastFour ? `******${lastFour}` : '••••');
  }
  return storedMask ?? '••••';
}

function previousView(row: PreviousAccountRow): PreviousAccountView {
  return {
    accountType: row.accountType,
    accountId: row.accountId,
    bankCode: row.bankCode,
    bankName: row.bankName,
    accountName: row.accountName,
    maskedAccountNumber: maskForDisplay(row),
    payoutStatus: row.payoutStatus,
    isDefault: row.isDefault,
  };
}

async function loadPreviousAccount(
  tx: Prisma.TransactionClient,
  userId: number,
  accountType: PayoutAccountType,
): Promise<PreviousAccountRow | null> {
  if (accountType === 'CUSTOMER') {
    const row = await tx.customerBankAccount.findFirst({
      where: { user_id: userId },
      // Any existing row means this is not the first destination. Include
      // pending/restricted rows too, otherwise a user could bypass verification
      // by adding another account while their first change is still under review.
      orderBy: [{ is_default: 'desc' }, { payout_status: 'desc' }, { created_at: 'desc' }],
      select: {
        id: true,
        user_id: true,
        tenant_id: true,
        bank_code: true,
        bank_name: true,
        account_name: true,
        country: true,
        payout_status: true,
        verification_status: true,
        is_default: true,
        account_number_hash: true,
        encrypted_account_number: true,
        masked_account_number: true,
      },
    });
    if (!row) return null;
    return {
      accountType,
      accountId: row.id,
      userId: row.user_id,
      tenantId: row.tenant_id,
      bankCode: row.bank_code,
      bankName: row.bank_name,
      accountName: row.account_name,
      country: row.country,
      payoutStatus: row.payout_status,
      verificationStatus: row.verification_status,
      isDefault: row.is_default,
      accountNumberHash: row.account_number_hash,
      encryptedAccountNumber: row.encrypted_account_number,
      maskedAccountNumber: row.masked_account_number,
    };
  }

  const row = await tx.vendorSettlementAccount.findFirst({
    // Only the currently payable destination is a previous account. An
    // inactive first-registration draft is not proof of account ownership and
    // must not force a rejected/new first registration through change verification.
    where: { vendor_id: userId, is_active: true, verification_status: 'VERIFIED' },
    orderBy: [{ is_active: 'desc' }, { verification_status: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      vendor_id: true,
      tenant_id: true,
      bank_code: true,
      bank_name: true,
      bank_country: true,
      account_holder_name: true,
      verification_status: true,
      is_active: true,
      provider_connection: true,
      bank_account_identifier: true,
      account_number_hash: true,
      encrypted_account_number: true,
      masked_account_number: true,
    },
  });
  if (!row) return null;
  return {
    accountType,
    accountId: row.id,
    userId: row.vendor_id,
    tenantId: row.tenant_id,
    bankCode: vendorBankCode(row.provider_connection, row.bank_code),
    bankName: row.bank_name ?? 'Registered bank',
    accountName: row.account_holder_name,
    country: row.bank_country ?? 'NG',
    payoutStatus: row.verification_status,
    verificationStatus: row.verification_status,
    isDefault: true,
    accountNumberHash: row.account_number_hash,
    encryptedAccountNumber: row.encrypted_account_number,
    maskedAccountNumber: row.masked_account_number,
    legacyAccountNumber: row.bank_account_identifier,
  };
}

export async function getPreviousPayoutAccount(userId: number, accountType: PayoutAccountType = 'CUSTOMER') {
  const previous = await withFreshTenantContext(authIdentityContext(), (tx) => loadPreviousAccount(tx, userId, accountType));
  // This is an API-facing helper. Never return the internal row: it contains
  // encrypted values, a keyed fingerprint and, for legacy rows, a raw number.
  return previous ? previousView(previous) : null;
}

export async function getPreviousAccountChangeContext(userId: number, accountType: PayoutAccountType = 'CUSTOMER') {
  const previous = await getPreviousPayoutAccount(userId, accountType);
  return {
    accountType,
    previousAccount: previous,
    requiresPreviousVerification: Boolean(previous),
    message: previous
      ? PREVIOUS_ACCOUNT_SECURITY_MESSAGE
      : accountType === 'VENDOR' ? FIRST_VENDOR_PAYOUT_ACCOUNT_MESSAGE : FIRST_PAYOUT_ACCOUNT_MESSAGE,
  };
}

function normalizeSubmittedAccount(accountType: PayoutAccountType, value: string): string {
  const clean = String(value ?? '').replace(/\s+/g, '');
  if (accountType === 'CUSTOMER') {
    if (!/^\d{10}$/.test(clean)) {
      throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Enter the full 10-digit previous bank account number');
    }
    return clean;
  }
  if (clean.length < 6 || clean.length > 64 || !/^[A-Za-z0-9_-]+$/.test(clean)) {
    throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Enter the full previous account number or provider token');
  }
  return clean;
}

function constantTimeStringEqual(expected: string, received: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function decryptedAccountNumber(row: Pick<PreviousAccountRow, 'encryptedAccountNumber' | 'legacyAccountNumber'>): string | null {
  if (row.encryptedAccountNumber) {
    try {
      const payload = decryptSensitivePayload<{ accountNumber?: unknown }>(row.encryptedAccountNumber);
      return typeof payload.accountNumber === 'string' ? payload.accountNumber : null;
    } catch {
      return null;
    }
  }
  return row.legacyAccountNumber ?? null;
}

function accountMatches(row: PreviousAccountRow, submitted: string): boolean {
  const stored = decryptedAccountNumber(row);
  if (row.encryptedAccountNumber) {
    // AES-GCM authentication makes the decrypted value authoritative. Never
    // fall back to the legacy plaintext column or to a fingerprint alone when
    // the envelope is unreadable. A stale fingerprint may be backfilled after
    // a successful comparison, but it cannot make a corrupt row verifiable.
    return stored != null && constantTimeStringEqual(stored, submitted);
  }
  if (row.accountNumberHash) {
    const candidate = computeBankAccountHash(row.bankCode, submitted);
    if (constantTimeEqualHex(row.accountNumberHash, candidate)) return true;
  }
  // Legacy rows may not have a fingerprint yet. Compare only inside the
  // server; never return the decrypted value. A successful legacy comparison
  // backfills the keyed fingerprint below.
  return stored != null && constantTimeStringEqual(stored, submitted);
}

function grantHash(token: string): string {
  return computeSecretHmac('payout-account-change-grant-v1', token);
}

function activeVerificationWhere(userId: number, accountType: PayoutAccountType, previousAccountId: number) {
  return {
    user_id: userId,
    account_type: accountType,
    previous_account_id: previousAccountId,
    status: { in: ['PENDING', 'VERIFIED', 'LOCKED'] },
  } satisfies Prisma.PayoutAccountChangeVerificationWhereInput;
}

async function auditPreviousAttempt(input: {
  userId: number;
  tenantId: number | null;
  accountType: PayoutAccountType;
  previous: PreviousAccountRow;
  action: 'PREVIOUS_PAYOUT_ACCOUNT_VERIFICATION_FAILED' | 'PREVIOUS_PAYOUT_ACCOUNT_VERIFICATION_LOCKED' | 'PREVIOUS_PAYOUT_ACCOUNT_VERIFIED';
  outcome: 'FAILED' | 'BLOCKED' | 'ALLOWED';
  attempts: number;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  await recordSecurityAudit({
    actorType: 'USER',
    actorId: input.userId,
    actorRole: input.accountType,
    targetType: 'user',
    targetId: input.userId,
    action: input.action,
    outcome: input.outcome,
    reason: input.action === 'PREVIOUS_PAYOUT_ACCOUNT_VERIFIED'
      ? 'Previous payout account number confirmed with step-up authentication'
      : 'Previous payout account number could not be confirmed',
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
    tenantId: input.tenantId,
    metadata: {
      accountType: input.accountType,
      previousAccountId: input.previous.accountId,
      maskedAccount: maskForDisplay(input.previous),
      attempts: input.attempts,
    },
  });
}

/**
 * Verify the CURRENT previous destination and issue a grant. The step-up token
 * is purpose-bound and includes TOTP whenever 2FA is enabled on the account.
 */
export async function verifyPreviousPayoutAccount(input: {
  userId: number;
  accountType?: PayoutAccountType;
  previousAccountNumber: string;
  stepUpToken?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<PreviousAccountGrant> {
  const accountType = input.accountType ?? 'CUSTOMER';
  assertStepUp(input.stepUpToken, input.userId, 'PAYOUT_DESTINATION_CHANGE');
  const submitted = normalizeSubmittedAccount(accountType, input.previousAccountNumber);
  const now = new Date();

  const result = await withFreshTenantContext(authIdentityContext(), async (tx) => {
    const previous = await loadPreviousAccount(tx, input.userId, accountType);
    if (!previous) {
      throw createError(409, 'NO_PREVIOUS_PAYOUT_ACCOUNT', 'There is no previously registered payout account to verify');
    }
    const lockKey = `payout-previous:${input.userId}:${accountType}:${previous.accountId}`;
    // PostgreSQL reports the lock function's result as `void`; Prisma cannot
    // deserialize that native type even through $executeRaw. Casting to text
    // keeps the lock while returning a supported scalar result.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))::text`;
    let verification = await tx.payoutAccountChangeVerification.findFirst({
      where: activeVerificationWhere(input.userId, accountType, previous.accountId),
      orderBy: { id: 'desc' },
    });

    if (verification?.locked_until && verification.locked_until.getTime() > now.getTime()) {
      return { kind: 'locked' as const, previous, verification };
    }
    const reset = !verification || verification.expires_at.getTime() <= now.getTime() || verification.status === 'VERIFIED';
    if (!verification) {
      verification = await tx.payoutAccountChangeVerification.create({
        data: {
          tenant_id: previous.tenantId,
          user_id: input.userId,
          account_type: accountType,
          previous_account_id: previous.accountId,
          status: 'PENDING',
          expires_at: new Date(now.getTime() + PREVIOUS_ACCOUNT_GRANT_TTL_MS),
          request_ip_address: input.ipAddress ?? null,
        },
      });
    } else if (reset) {
      // Re-verification rotates the grant and starts a fresh attempt window.
      // In particular, an old grant cannot be replayed after a new verification.
      verification = await tx.payoutAccountChangeVerification.update({
        where: { id: verification.id },
        data: {
          status: 'PENDING',
          failed_attempts: 0,
          locked_until: null,
          last_failed_at: null,
          verified_at: null,
          consumed_at: null,
          expires_at: new Date(now.getTime() + PREVIOUS_ACCOUNT_GRANT_TTL_MS),
          token_hash: null,
          request_ip_address: input.ipAddress ?? null,
          verified_ip_address: null,
        },
      });
    }

    if (!accountMatches(previous, submitted)) {
      const attempts = verification.failed_attempts + 1;
      const locked = attempts >= PREVIOUS_ACCOUNT_MAX_ATTEMPTS;
      const updated = await tx.payoutAccountChangeVerification.update({
        where: { id: verification.id },
        data: {
          failed_attempts: attempts,
          last_failed_at: now,
          status: locked ? 'LOCKED' : 'PENDING',
          locked_until: locked ? new Date(now.getTime() + PREVIOUS_ACCOUNT_LOCK_MS) : null,
          request_ip_address: input.ipAddress ?? null,
        },
      });
      return { kind: locked ? 'locked' as const : 'failed' as const, previous, verification: updated, attempts };
    }

    // Backfill protected representations for legacy rows without retaining a
    // plaintext copy solely for this verification operation.
    const fingerprint = computeBankAccountHash(previous.bankCode, submitted);
    const encrypted = encryptSensitivePayload({ accountNumber: submitted });
    if (accountType === 'CUSTOMER') {
      await tx.customerBankAccount.update({
        where: { id: previous.accountId },
        data: {
          account_number_hash: previous.accountNumberHash ?? fingerprint,
          encrypted_account_number: previous.encryptedAccountNumber ?? encrypted,
          masked_account_number: previous.maskedAccountNumber ?? maskBankAccountNumber(submitted),
        },
      });
    } else {
      await tx.vendorSettlementAccount.update({
        where: { id: previous.accountId },
        data: {
          bank_code: previous.bankCode === 'VENDOR' ? null : previous.bankCode,
          account_number_hash: previous.accountNumberHash ?? fingerprint,
          encrypted_account_number: previous.encryptedAccountNumber ?? encrypted,
          masked_account_number: previous.maskedAccountNumber ?? maskBankAccountNumber(submitted),
        },
      });
    }

    const token = randomToken(32);
    const verifiedAt = new Date();
    const updated = await tx.payoutAccountChangeVerification.update({
      where: { id: verification.id },
      data: {
        status: 'VERIFIED',
        failed_attempts: 0,
        locked_until: null,
        last_failed_at: null,
        verified_at: verifiedAt,
        consumed_at: null,
        expires_at: new Date(verifiedAt.getTime() + PREVIOUS_ACCOUNT_GRANT_TTL_MS),
        token_hash: grantHash(token),
        verified_ip_address: input.ipAddress ?? null,
      },
    });
    return { kind: 'success' as const, previous, verification: updated, token, verifiedAt };
  });

  if (result.kind === 'success') {
    await auditPreviousAttempt({
      userId: input.userId,
      tenantId: result.previous.tenantId,
      accountType,
      previous: result.previous,
      action: 'PREVIOUS_PAYOUT_ACCOUNT_VERIFIED',
      outcome: 'ALLOWED',
      attempts: 0,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return {
      verificationId: result.verification.id,
      token: result.token,
      expiresAt: result.verification.expires_at,
      verifiedAt: result.verifiedAt,
      previousAccount: previousView(result.previous),
    };
  }

  const attempts = result.kind === 'failed' ? result.attempts : result.verification.failed_attempts;
  await auditPreviousAttempt({
    userId: input.userId,
    tenantId: result.previous.tenantId,
    accountType,
    previous: result.previous,
    action: result.kind === 'locked' ? 'PREVIOUS_PAYOUT_ACCOUNT_VERIFICATION_LOCKED' : 'PREVIOUS_PAYOUT_ACCOUNT_VERIFICATION_FAILED',
    outcome: result.kind === 'locked' ? 'BLOCKED' : 'FAILED',
    attempts,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  if (result.kind === 'locked') {
    const retryAt = result.verification.locked_until ?? new Date(Date.now() + PREVIOUS_ACCOUNT_LOCK_MS);
    if (attempts >= PREVIOUS_ACCOUNT_MAX_ATTEMPTS) {
      await notify(input.userId, {
        type: 'SECURITY',
        title: 'Previous payout account verification locked',
        body: 'Too many previous bank account verification attempts were unsuccessful. Payout details have not been changed. Try again after the temporary lock expires.',
        channels: ['IN_APP', 'EMAIL'],
      });
    }
    throw createError(423, 'PREVIOUS_ACCOUNT_VERIFICATION_LOCKED', 'Too many failed attempts. Please try again later. Your payout account has not been changed.', {
      retryAt,
    });
  }
  throw createError(401, 'PREVIOUS_ACCOUNT_VERIFICATION_FAILED', PREVIOUS_ACCOUNT_VERIFICATION_FAILED_MESSAGE);
}

async function loadValidGrant(
  tx: Prisma.TransactionClient,
  input: { userId: number; accountType: PayoutAccountType; token: string },
) {
  const previous = await loadPreviousAccount(tx, input.userId, input.accountType);
  if (!previous) throw createError(409, 'NO_PREVIOUS_PAYOUT_ACCOUNT', 'There is no previously registered payout account to verify');
  const hash = grantHash(input.token);
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${hash}))::text`;
  const verification = await tx.payoutAccountChangeVerification.findUnique({ where: { token_hash: hash } });
  const now = new Date();
  if (
    !verification
    || verification.user_id !== input.userId
    || verification.account_type !== input.accountType
    || verification.previous_account_id !== previous.accountId
    || verification.status !== 'VERIFIED'
    || verification.consumed_at != null
    || verification.expires_at.getTime() <= now.getTime()
  ) {
    throw createError(403, 'PREVIOUS_ACCOUNT_VERIFICATION_REQUIRED', PREVIOUS_ACCOUNT_SECURITY_MESSAGE);
  }
  return { previous, verification };
}

/** Check without consuming; used before calling the external bank provider. */
export async function assertPreviousAccountVerification(input: {
  userId: number;
  accountType?: PayoutAccountType;
  token?: string | null;
}) {
  const accountType = input.accountType ?? 'CUSTOMER';
  return withFreshTenantContext(authIdentityContext(), async (tx) => {
    const previous = await loadPreviousAccount(tx, input.userId, accountType);
    if (!previous) return { required: false as const };
    if (!input.token) {
      throw createError(403, 'PREVIOUS_ACCOUNT_VERIFICATION_REQUIRED', PREVIOUS_ACCOUNT_SECURITY_MESSAGE);
    }
    const { verification } = await loadValidGrant(tx, { userId: input.userId, accountType, token: input.token });
    return { required: true as const, verificationId: verification.id, verifiedAt: verification.verified_at };
  });
}

/** Atomically consume a grant immediately before the new destination is written. */
export async function consumePreviousAccountVerification(input: {
  userId: number;
  accountType?: PayoutAccountType;
  token: string;
}): Promise<{ verificationId: number; verifiedAt: Date; previousAccount: PreviousAccountView }> {
  const accountType = input.accountType ?? 'CUSTOMER';
  return withTenantContext(authIdentityContext(), async (tx) => {
    const { previous, verification } = await loadValidGrant(tx, { userId: input.userId, accountType, token: input.token });
    const now = new Date();
    const consumed = await tx.payoutAccountChangeVerification.updateMany({
      where: {
        id: verification.id,
        status: 'VERIFIED',
        consumed_at: null,
        expires_at: { gt: now },
      },
      data: { status: 'CONSUMED', consumed_at: now },
    });
    if (consumed.count !== 1) {
      throw createError(409, 'PREVIOUS_ACCOUNT_VERIFICATION_REPLAYED', 'This payout account verification has already been used or expired');
    }
    if (!verification.verified_at) {
      throw createError(403, 'PREVIOUS_ACCOUNT_VERIFICATION_REQUIRED', PREVIOUS_ACCOUNT_SECURITY_MESSAGE);
    }
    return {
      verificationId: verification.id,
      verifiedAt: verification.verified_at,
      previousAccount: previousView(previous),
    };
  });
}
