// ============================================================
// WMPC — "How much of my wallet can I actually withdraw, right now?"
// (Session 39)
//
// The wallet has ONE authoritative balance (`wallets.balance`) and one
// reservation counter (`wallets.frozen_balance`). This module never invents a
// second balance — it derives an *explanation* of the authoritative numbers:
//
//   withdrawable = balance − reserved − active redemption holds
//
// Active holds are the money the platform must not let leave yet:
//   • SETTLEMENT_HOLD  provider-confirmed proceeds still inside the configured
//                      post-settlement risk window (`settlement_hold_minutes`)
//   • RISK_REVIEW      proceeds whose redemption the platform flagged
//   • DISPUTED         proceeds whose redemption is under dispute
//
// Unsettled / unverified / rejected redemptions never appear here at all: they
// were never credited, so there is nothing to hold.
//
// Holds are derived from durable redemption rows, so they survive restarts and
// cannot be "released" by a lost job. They expire by clock, and the derived
// total is always capped so it can never exceed what is actually in the wallet.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { describeWithdrawalPolicy, loadGiftCardPolicy, type GiftCardWithdrawalPolicy } from './giftCardPolicy.service.js';
import { addMoney2, formatMinor2, parseScaledBigInt, subMoney2 } from './decimalMoney.js';

const prisma = new PrismaClient(prismaClientOptions());
void prisma;

function customerContext(tenantId: number, userId: number): RequestContext {
  return { tenantId, userId, platformRole: null, tenantRole: null, serviceIdentity: 'gift-card-trading.withdrawability' };
}

async function userTenant(userId: number): Promise<number> {
  const user = await withTenantContext(
    { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'gift-card-trading.withdrawability-admin' },
    (tx) => tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true, account_status: true } }),
  );
  if (!user || user.account_status !== 'ACTIVE' || user.tenant_id == null) {
    throw createError(403, 'CUSTOMER_NOT_ELIGIBLE', 'An active WMPC customer account is required');
  }
  return user.tenant_id;
}

export type HoldReason = 'SETTLEMENT_HOLD' | 'RISK_REVIEW' | 'DISPUTED';

export interface WalletHoldView {
  kind: 'GIFT_CARD_REDEMPTION';
  redemptionUid: string;
  amountNgn: string;
  reason: HoldReason;
  /** When the hold expires by clock; null = released only by an admin action. */
  releasesAt: string | null;
  explanation: string;
}

export interface WithdrawabilityView {
  /** Wallet ledger balance (authoritative). */
  ledgerBalanceNgn: string;
  /** Already reserved by an in-flight withdrawal. */
  reservedNgn: string;
  /** Sum of active gift-card redemption holds. */
  holdsNgn: string;
  /** ledgerBalance − reserved − holds (never below zero). */
  withdrawableNgn: string;
  walletFrozen: boolean;
  currency: string;
  holds: WalletHoldView[];
  /** Latest provider-confirmed settlement that is funding the wallet. */
  lastCreditedAt: string | null;
  policy: ReturnType<typeof describeWithdrawalPolicy>;
}

/**
 * Is this exact amount withdrawable right now? Used by the withdrawal
 * reservation, which must never trust a figure computed outside its lock.
 */
export async function assertWithdrawable(input: {
  userId: number;
  tenantId: number;
  amountNgn: string;
  policy?: GiftCardWithdrawalPolicy;
}): Promise<WithdrawabilityView> {
  const view = await getWalletWithdrawability(input.userId, { tenantId: input.tenantId, policy: input.policy });
  const requested = parseScaledBigInt(input.amountNgn, 2, 'amountNgn');
  if (parseScaledBigInt(view.withdrawableNgn, 2) >= requested) return view;
  const held = view.holds.filter((hold) => hold.reason !== 'SETTLEMENT_HOLD' || parseScaledBigInt(hold.amountNgn, 2) > 0n);
  const reason = held.length
    ? `Funds are not yet withdrawable: ${held.map((hold) => `${hold.amountNgn} held (${hold.reason === 'SETTLEMENT_HOLD' ? 'settlement window' : hold.reason === 'RISK_REVIEW' ? 'risk review' : 'dispute'})`).join('; ')}`
    : 'Available WMPC Wallet funds are insufficient for this withdrawal';
  throw createError(409, 'FUNDS_NOT_WITHDRAWABLE', reason);
}

export async function getWalletWithdrawability(
  userId: number,
  options: { tenantId?: number; policy?: GiftCardWithdrawalPolicy; now?: Date } = {},
): Promise<WithdrawabilityView> {
  const tenantId = options.tenantId ?? (await userTenant(userId));
  const policy = options.policy ?? (await loadGiftCardPolicy());
  const now = options.now ?? new Date();
  const holdCutoff = new Date(now.getTime() - policy.settlement_hold_minutes * 60_000);

  return withTenantContext(customerContext(tenantId, userId), async (tx) => {
    const wallet = await tx.wallet.findUnique({
      where: { user_id: userId },
      select: { balance: true, frozen_balance: true, is_frozen: true, currency: true },
    });
    const balance = wallet ? formatMinor2(parseScaledBigInt(wallet.balance.toString(), 2)) : '0.00';
    const reserved = wallet ? formatMinor2(parseScaledBigInt(wallet.frozen_balance.toString(), 2)) : '0.00';

    // Only credited proceeds can be held; anything unverified/unsettled has no
    // wallet entry and therefore no hold either.
    const credited = await tx.giftCardTradeRedemption.findMany({
      where: {
        user_id: userId,
        wallet_ledger_id: { not: null },
        OR: [
          { flagged_for_review: true },
          { status: 'DISPUTED' },
          ...(policy.settlement_hold_minutes > 0
            ? [{ status: 'SETTLED' as const, wallet_credited_at: { gt: holdCutoff } }]
            : []),
        ],
      },
      select: {
        redemption_uid: true,
        net_payout_ngn: true,
        status: true,
        flagged_for_review: true,
        wallet_credited_at: true,
      },
      orderBy: { wallet_credited_at: 'desc' },
      take: 200,
    });

    const lastCredited = await tx.giftCardTradeRedemption.findFirst({
      where: { user_id: userId, wallet_ledger_id: { not: null } },
      orderBy: { wallet_credited_at: 'desc' },
      select: { wallet_credited_at: true },
    });

    const holds: WalletHoldView[] = credited.map((row) => {
      const amountNgn = formatMinor2(parseScaledBigInt(row.net_payout_ngn.toString(), 2));
      const riskHold = row.flagged_for_review || row.status === 'DISPUTED';
      const reason: HoldReason = row.status === 'DISPUTED' ? 'DISPUTED' : row.flagged_for_review ? 'RISK_REVIEW' : 'SETTLEMENT_HOLD';
      const releasesAt = riskHold || policy.settlement_hold_minutes === 0 || !row.wallet_credited_at
        ? null
        : new Date(row.wallet_credited_at.getTime() + policy.settlement_hold_minutes * 60_000).toISOString();
      return {
        kind: 'GIFT_CARD_REDEMPTION',
        redemptionUid: row.redemption_uid,
        amountNgn,
        reason,
        releasesAt,
        explanation: reason === 'DISPUTED'
          ? 'This redemption is under dispute, so its proceeds stay in your wallet but cannot be withdrawn yet.'
          : reason === 'RISK_REVIEW'
            ? 'This redemption is in a risk review; our finance team will release it once reviewed.'
            : `Settlement risk window: withdrawable from ${releasesAt ?? 'soon'}.`,
      };
    });

    // Cap the held total at what the wallet actually still contains: a completed
    // withdrawal may already have taken part of the money out.
    const available = subMoney2(balance, reserved);
    let holdsTotal = '0.00';
    for (const hold of holds) holdsTotal = addMoney2(holdsTotal, hold.amountNgn);
    if (parseScaledBigInt(available, 2) < parseScaledBigInt(holdsTotal, 2)) holdsTotal = available;
    if (parseScaledBigInt(holdsTotal, 2) < 0n) holdsTotal = '0.00';

    const withdrawable = subMoney2(available, holdsTotal);
    return {
      ledgerBalanceNgn: balance,
      reservedNgn: reserved,
      holdsNgn: holdsTotal,
      withdrawableNgn: parseScaledBigInt(withdrawable, 2) < 0n ? '0.00' : withdrawable,
      walletFrozen: Boolean(wallet?.is_frozen),
      currency: wallet?.currency ?? 'NGN',
      holds,
      lastCreditedAt: lastCredited?.wallet_credited_at?.toISOString() ?? null,
      policy: describeWithdrawalPolicy(policy),
    };
  });
}
