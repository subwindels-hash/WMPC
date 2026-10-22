import crypto from 'node:crypto';
import { Prisma, type CustomerBankAccount, type WalletWithdrawalStatus } from '@prisma/client';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withTenantId } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { notify } from '../notification.service.js';
import { appendWalletInvalidation, creditWalletExactInTx } from '../wallet.service.js';
import { assertGiftCardTradingReleaseEnabled } from './releaseGate.js';
import { compareMoney2, formatMinor2, parsePositiveMinor2 } from './decimalMoney.js';
import {
  computeBankAccountHash,
  decryptSensitivePayload,
  encryptSensitivePayload,
  maskBankAccountNumber,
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

function withdrawalView(row: {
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
  bank_account?: Pick<CustomerBankAccount, 'bank_name' | 'masked_account_number' | 'account_name'>;
}) {
  return {
    withdrawalId: row.withdrawal_uid,
    reference: row.reference,
    amountNgn: row.amount_ngn.toString(),
    feeNgn: row.fee_amount_ngn.toString(),
    totalDebitNgn: row.total_debit_ngn.toString(),
    currency: row.currency,
    status: row.status,
    providerStatus: row.provider_status,
    failureReason: row.failure_reason,
    initiatedAt: row.initiated_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    bankAccount: row.bank_account ? {
      bankName: row.bank_account.bank_name,
      maskedAccountNumber: row.bank_account.masked_account_number,
      accountName: row.bank_account.account_name,
    } : undefined,
  };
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
}) {
  assertGiftCardTradingReleaseEnabled();
  const userId = input.userId;
  const tenantId = await userTenant(userId);
  const cleanAccount = input.accountNumber.replace(/\s+/g, '');
  if (!/^\d{10}$/.test(cleanAccount)) {
    throw createError(400, 'INVALID_ACCOUNT_NUMBER', 'Nigerian bank account numbers must contain exactly 10 digits');
  }
  const verified = await getPayoutAdapter(input.gateway).verifyBankAccount(
    input.bankCode,
    input.bankName,
    cleanAccount,
  );
  if (verified.accountNumber !== cleanAccount || !verified.accountName.trim()) {
    throw createError(502, 'BANK_VERIFICATION_INCONSISTENT', 'The payout provider did not confirm the submitted beneficiary details');
  }
  const fingerprint = computeBankAccountHash(input.bankCode, cleanAccount);
  const encrypted = encryptSensitivePayload({ accountNumber: cleanAccount });
  return withTenantContext(customerContext(tenantId, userId), async (tx) => {
    if (input.makeDefault) {
      await tx.customerBankAccount.updateMany({ where: { user_id: userId }, data: { is_default: false } });
    }
    const row = await tx.customerBankAccount.upsert({
      where: {
        user_id_bank_code_account_number_hash: {
          user_id: userId,
          bank_code: input.bankCode,
          account_number_hash: fingerprint,
        },
      },
      update: {
        bank_name: verified.bankName,
        encrypted_account_number: encrypted,
        masked_account_number: maskBankAccountNumber(cleanAccount),
        account_name: verified.accountName,
        verification_provider: input.gateway,
        verification_status: 'VERIFIED',
        recipient_code: verified.recipientCode ?? null,
        verified_at: new Date(),
        is_default: input.makeDefault ?? false,
      },
      create: withTenantId({
        user_id: userId,
        bank_code: verified.bankCode,
        bank_name: verified.bankName,
        account_number_hash: fingerprint,
        encrypted_account_number: encrypted,
        masked_account_number: maskBankAccountNumber(cleanAccount),
        account_name: verified.accountName,
        currency: 'NGN',
        country: 'NG',
        verification_provider: input.gateway,
        verification_status: 'VERIFIED',
        recipient_code: verified.recipientCode ?? null,
        verified_at: new Date(),
        is_default: input.makeDefault ?? false,
      }),
    });
    const { encrypted_account_number: _secret, account_number_hash: _hash, ...safe } = row;
    return safe;
  });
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
        created_at: true,
      },
    });
    return rows;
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
  if (new Prisma.Decimal(wallet.balance).minus(wallet.frozen_balance).lt(amount)) {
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
  return result;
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
  const tenantId = await userTenant(input.userId);
  if (!input.idempotencyKey || input.idempotencyKey.length < 10 || input.idempotencyKey.length > 128) {
    throw createError(400, 'INVALID_IDEMPOTENCY_KEY', 'A 10–128 character Idempotency-Key header is required');
  }
  const principalMinor = parsePositiveMinor2(input.amountNgn, 'amountNgn');
  const feeMinor = input.feeNgn == null ? 0n : parsePositiveMinor2(input.feeNgn, 'feeNgn');
  const total = formatMinor2(principalMinor + feeMinor);
  const gateway = input.gateway ?? 'PAYSTACK';
  const adapter = getPayoutAdapter(gateway);
  if (!await adapter.isConfigured()) {
    throw createError(503, 'PAYOUT_PROVIDER_NOT_CONFIGURED', `${gateway} payout transfers are not configured`);
  }

  const result = await withTenantContext(customerContext(tenantId, input.userId), async (tx) => {
    const replay = await tx.walletWithdrawal.findUnique({ where: { idempotency_key: input.idempotencyKey }, include: { bank_account: true } });
    if (replay) {
      if (replay.user_id !== input.userId || replay.bank_account_id !== input.bankAccountId || replay.amount_ngn.toString() !== formatMinor2(principalMinor)) {
        throw createError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'Idempotency key is already associated with a different withdrawal');
      }
      return { row: replay, replay: true };
    }
    const account = await tx.customerBankAccount.findFirst({
      where: { id: input.bankAccountId, user_id: input.userId, verification_status: 'VERIFIED', currency: 'NGN', country: 'NG' },
    });
    if (!account) throw createError(400, 'VERIFIED_BANK_ACCOUNT_REQUIRED', 'Choose one of your verified NGN bank accounts');
    const wallet = await tx.wallet.upsert({
      where: { user_id: input.userId },
      update: {},
      create: withTenantId({ user_id: input.userId, currency: 'NGN' }),
    });
    const reference = `WMPC-WDR-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
    const withdrawalUid = `WMPC-WD-${crypto.randomBytes(10).toString('hex').toUpperCase()}`;
    await reserveWithdrawalInTx(tx, wallet.id, total);
    const row = await tx.walletWithdrawal.create({
      data: withTenantId({
        withdrawal_uid: withdrawalUid,
        user_id: input.userId,
        wallet_id: wallet.id,
        bank_account_id: account.id,
        idempotency_key: input.idempotencyKey,
        reference,
        amount_ngn: formatMinor2(principalMinor),
        fee_amount_ngn: formatMinor2(feeMinor),
        total_debit_ngn: total,
        payout_provider: gateway,
        status: 'PENDING',
      }),
      include: { bank_account: true },
    });
    return { row, replay: false };
  });
  if (result.replay) return { ...withdrawalView(result.row), idempotentReplay: true };

  // Provider network I/O occurs after the durable hold/withdrawal row commits.
  // Unknown timeouts leave the reservation PROCESSING; funds are never freed
  // until a final provider state is verified.
  const bank = result.row.bank_account;
  if (!bank.encrypted_account_number || !bank.account_name || bank.verification_status !== 'VERIFIED') {
    await withTenantContext(customerContext(tenantId, input.userId), async (tx) => {
      await releaseWithdrawalHold(tx, result.row.wallet_id, result.row.total_debit_ngn.toString());
      await tx.walletWithdrawal.update({
        where: { id: result.row.id },
        data: { status: 'FAILED', failure_reason: 'Verified beneficiary data became unavailable before payout dispatch', failed_at: new Date() },
      });
    });
    throw createError(409, 'BANK_ACCOUNT_UNAVAILABLE', 'Verified beneficiary details are unavailable; the wallet reservation has been released');
  }
  const secret = decryptSensitivePayload<{ accountNumber: string }>(bank.encrypted_account_number);
  let initiated: TransferStatusResult;
  try {
    initiated = await adapter.initiateTransfer({
      reference: result.row.reference,
      amountNgn: result.row.total_debit_ngn.toString(),
      currency: 'NGN',
      bankCode: bank.bank_code,
      bankName: bank.bank_name,
      accountNumber: secret.accountNumber,
      accountName: bank.account_name,
      recipientCode: bank.recipient_code,
      narration: `WMPC gift card settlement wallet withdrawal ${result.row.withdrawal_uid}`,
    });
  } catch (error) {
    await withTenantContext(customerContext(tenantId, input.userId), (tx) =>
      tx.walletWithdrawal.update({
        where: { id: result.row.id },
        data: {
          status: 'PROCESSING',
          provider_status: 'INITIATION_UNKNOWN',
          last_synced_at: new Date(),
          failure_reason: `Provider outcome unknown after initiation attempt: ${(error as Error).message}`.slice(0, 500),
        },
      }),
    );
    throw createError(502, 'PAYOUT_OUTCOME_UNKNOWN', 'Payout provider outcome is unknown. Funds remain reserved while WMPC reconciles the transfer.');
  }
  const updated = await applyWithdrawalOutcome({
    withdrawalId: result.row.id,
    tenantId,
    userId: input.userId,
    outcome: initiated,
    source: 'PROVIDER_API',
  });
  return { ...withdrawalView(updated), idempotentReplay: false };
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
