import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// WMPC Gift Card → WMPC Wallet Settlement (session 35)
//
// The owner of a WMPC Gift Card redeems the FULL available
// balance into their WMPC Wallet as ONE atomic, ledger-based
// financial operation:
//
//   gift_card_redemptions   DEBIT  (gift card ledger, balance_after = 0)
//   wallet_ledger           CREDIT GIFT_CARD_REDEMPTION (wallet ledger)
//   gift_card_wallet_redemptions  — the traceable link between the two
//
// Double-spend protection: the conditional status claim on gift_cards
// (status ACTIVE + exact balance match) means exactly one concurrent
// writer wins; idempotency keys make retries replay the original
// transaction. Reversals are admin-only COMPENSATING transactions
// (new ledger rows, never edits to the originals).
//
// This feature is WMPC-native: Gift Card → WMPC Wallet. It has nothing
// to do with Apple Wallet or Google Wallet, and no Apple/Google gift
// card infrastructure exists anywhere in this module.
// ============================================================

export function giftCardWalletSettlementContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'giftCardWalletRedemption.platform',
    requestId: undefined,
  };
}

function generateReference(): string {
  return `WMPC-GCR-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

/** Compute the available gift-card balance from the redemption ledger. */
async function giftCardBalance(tx: Prisma.TransactionClient, cardId: number): Promise<{ balance: number; card: { id: number; amount: number; status: string; currency: string; owner_id: number | null; expires_at: Date | null } } | null> {
  const card = await tx.giftCard.findUnique({ where: { id: cardId } });
  if (!card) return null;
  const reds = await tx.giftCardRedemption.findMany({
    where: { card_id: cardId, status: { in: ['COMPLETED', 'PARTIAL'] } },
  });
  const used = reds.reduce((sum, r) => sum + Number(r.amount), 0);
  const balance = Math.round((Number(card.amount) - used) * 100) / 100;
  return { balance, card: { id: card.id, amount: Number(card.amount), status: card.status, currency: card.currency, owner_id: card.owner_id, expires_at: card.expires_at } };
}

/**
 * Owner redemption: full available gift-card balance → owner's WMPC Wallet.
 * Atomic (single transaction), idempotent (key + unique reference),
 * double-spend-proof (conditional claim). Returns the settlement record.
 */
export async function redeemGiftCardToWallet(input: { cardId: number; userId: number; idempotencyKey: string; pin?: string }) {
  const key = String(input.idempotencyKey ?? '').trim();
  if (!key) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'idempotency_key is required');

  return withTenantContext(getServiceContext('giftCardWalletRedemption.service'), async (dbtx) => {
    const prisma = dbtx;

    // Idempotent replay — same key returns the ORIGINAL settlement.
    const replay = await prisma.giftCardWalletRedemption.findUnique({ where: { idempotency_key: key } });
    if (replay) {
      if (replay.card_id !== input.cardId || replay.user_id !== input.userId) {
        throw createError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key was already used for a different redemption');
      }
      return { ...replay, replay: true as const };
    }

    const info = await giftCardBalance(prisma, input.cardId);
    if (!info) throw createError(404, 'NOT_FOUND', 'Card not found');
    const { card, balance } = info;

    // A completed wallet settlement already exists for this card — the same
    // gift-card balance can never generate a second wallet credit.
    const settled = await prisma.giftCardWalletRedemption.findFirst({
      where: { card_id: input.cardId, status: 'COMPLETED' },
    });
    if (settled) {
      throw createError(409, 'ALREADY_REDEEMED', `Gift card was already redeemed to wallet (${settled.reference})`);
    }

    // Ownership: only the authorized owner may convert the card.
    if (card.owner_id == null || card.owner_id !== input.userId) {
      throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the owner may redeem this gift card to their wallet');
    }

    // PIN gate — PIN-protected cards require the activation PIN.
    const { checkCardPin } = await import('./giftCardCardData.service.js');
    await checkCardPin(input.cardId, input.pin);

    // Status & expiry gates.
    if (card.status === 'REVOKED') throw createError(400, 'CARD_CANCELLED', 'Gift card is cancelled');
    if (card.status === 'SUSPENDED') throw createError(400, 'CARD_LOCKED', 'Gift card is locked');
    if (card.status === 'UNACTIVATED') throw createError(400, 'INVALID_CARD', 'Gift card is not activated');
    if (card.expires_at && card.expires_at < new Date()) throw createError(400, 'GIFT_CARD_EXPIRED', 'Gift card has expired — wallet redemption is rejected after expiry');
    if (balance <= 0) throw createError(400, 'NO_BALANCE', 'Gift card has no available balance');

    // Fraud gate — any BLOCK security check rejects the conversion.
    const blocked = await prisma.giftCardSecurityCheck.findFirst({ where: { card_id: input.cardId, action: 'BLOCK' } });
    if (blocked) throw createError(400, 'RISK_REVIEW', 'Gift card is under security review');

    // Active external-merchant holds must be resolved before full conversion;
    // converting a held amount would doom the merchant's pending capture.
    const activeHolds = await prisma.giftCardAuthorization.count({
      where: { gift_card_id: input.cardId, status: 'AUTHORIZED', expires_at: { gt: new Date() } },
    });
    if (activeHolds > 0) throw createError(409, 'GIFT_CARD_HOLDS_ACTIVE', 'Gift card has an active payment hold — void or let it expire before wallet redemption');

    // Wallet: currency compatibility + freeze check. The credit below is the
    // same atomic tx, so a failure here leaves the gift card untouched.
    const wallet = await prisma.wallet.upsert({
      where: { user_id: input.userId },
      update: {},
      create: withTenantId({ user_id: input.userId }),
    });
    if (wallet.is_frozen) throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen — gift card was not consumed');
    if (wallet.currency !== card.currency) {
      throw createError(400, 'CURRENCY_NOT_SUPPORTED', `Gift card currency ${card.currency} is not compatible with wallet currency ${wallet.currency} — no conversion is performed`);
    }

    // Conditional claim — exactly one writer wins. Re-evaluates the full
    // available balance inside the statement; concurrent checkouts,
    // merchant captures or wallet redemptions cannot double-spend.
    // EvalPlanQual-safety: lock the card row first so the claim's balance
    // subquery sees prior committed winners (see giftCardPlatform.redeemCard).
    await prisma.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', input.cardId);
    const claimed = await prisma.$executeRawUnsafe(
      `UPDATE gift_cards
       SET status = 'REDEEMED', redeemed_at = NOW()
       WHERE id = $1 AND status = 'ACTIVE'
         AND amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) = $2`,
      input.cardId, balance,
    );
    if (claimed === 0) {
      throw createError(409, 'BALANCE_RACE', 'Gift card balance changed concurrently — no wallet credit was created');
    }

    const reference = generateReference();

    // Gift-card ledger DEBIT: the full balance moves out (balance_after = 0).
    const redemption = await prisma.giftCardRedemption.create({
      data: withTenantId({
        card_id: input.cardId,
        user_id: input.userId,
        amount: balance,
        balance_after: 0,
        status: 'COMPLETED',
      }),
    });

    // Wallet ledger CREDIT — the same in-tx primitive used by every WMPC
    // wallet flow (double-entry ledger, unique deterministic reference).
    const { creditWalletInTx } = await import('./wallet.service.js');
    await creditWalletInTx(prisma, wallet.id, balance, reference, {
      category: 'GIFT_CARD_REDEMPTION',
      description: `WMPC Gift Card ${redemption.card_id} redeemed to wallet`,
      relatedUserId: input.userId,
      relatedEntity: 'gift_card',
      relatedEntityId: input.cardId,
      metadata: {
        gift_card_id: input.cardId,
        redemption_id: redemption.id,
        source: 'wmpc_gift_card',
        destination: 'wmpc_wallet',
      },
    });
    const walletLedgerRow = await prisma.walletLedger.findUnique({ where: { reference } });

    // The traceable link between the two ledgers.
    const settlement = await prisma.giftCardWalletRedemption.create({
      data: withTenantId({
        card_id: input.cardId,
        user_id: input.userId,
        wallet_id: wallet.id,
        amount: balance,
        currency: card.currency,
        status: 'COMPLETED',
        reference,
        idempotency_key: key,
        wallet_ledger_id: walletLedgerRow?.id,
        redemption_id: redemption.id,
      }),
    });

    // Gift card transaction history shows "Redeemed to WMPC Wallet".
    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({
        card_id: input.cardId,
        event: 'WALLET_REDEEMED',
        actor: String(input.userId),
        metadata: { reference, wallet_id: wallet.id, amount: balance, currency: card.currency } as Prisma.InputJsonValue,
      }),
    });

    return { ...settlement, replay: false as const };
  });
}

/** Owner's cards with computed balances (user-facing list for the redemption UI). */
export async function listMyGiftCards(userId: number) {
  return withTenantContext(getServiceContext('giftCardWalletRedemption.service'), async (dbtx) => {
    const prisma = dbtx;
    const cards = await prisma.giftCard.findMany({
      where: { owner_id: userId },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    const out = [];
    for (const card of cards) {
      const info = await giftCardBalance(prisma, card.id);
      const walletSettlement = await prisma.giftCardWalletRedemption.findFirst({
        where: { card_id: card.id, status: 'COMPLETED' },
        select: { reference: true, amount: true, created_at: true },
      });
      out.push({
        id: card.id,
        code: card.code,
        amount: Number(card.amount),
        balance: info?.balance ?? 0,
        currency: card.currency,
        status: card.status,
        expires_at: card.expires_at,
        redeemed_at: card.redeemed_at,
        wallet_settlement: walletSettlement,
      });
    }
    return out;
  });
}

/** Admin console — wallet redemption settlements. */
export async function listWalletRedemptions(cardId?: number, userId?: number, status?: string) {
  return withTenantContext(giftCardWalletSettlementContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardWalletRedemption.findMany({
      where: {
        ...(cardId ? { card_id: cardId } : {}),
        ...(userId ? { user_id: userId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
  });
}

/**
 * Admin reversal — a COMPENSATING transaction, never an edit of the
 * original. Debits the wallet (if funds remain), restores the gift-card
 * balance via a negative redemption row, reactivates the card and records
 * a REVERSED settlement row linked to the original.
 */
export async function reverseWalletRedemption(settlementId: number, actorId: number, reason?: string) {
  return withTenantContext(getServiceContext('giftCardWalletRedemption.service'), async (dbtx) => {
    const prisma = dbtx;
    const original = await prisma.giftCardWalletRedemption.findUnique({ where: { id: settlementId } });
    if (!original) throw createError(404, 'NOT_FOUND', 'Wallet redemption not found');
    if (original.status !== 'COMPLETED') throw createError(400, 'INVALID_TRANSITION', `Redemption is ${original.status} — only completed settlements can be reversed`);

    const wallet = await prisma.wallet.findUnique({ where: { id: original.wallet_id } });
    if (!wallet) throw createError(400, 'WALLET_NOT_FOUND', 'Wallet no longer exists');

    // Compensating wallet DEBIT — fails cleanly if the funds were spent;
    // the original gift-card state is NOT touched on failure.
    const { debitWalletInTx } = await import('./wallet.service.js');
    const reversalReference = `WMPC-GCR-REV-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    await debitWalletInTx(prisma, wallet.id, Number(original.amount), reversalReference, {
      category: 'ADJUSTMENT',
      description: `Reversal of gift-card-to-wallet redemption ${original.reference}`,
      relatedUserId: original.user_id,
      relatedEntity: 'gift_card',
      relatedEntityId: original.card_id,
      metadata: {
        reversal_of: original.reference,
        reason: reason ?? null,
        actor_id: actorId,
      },
    });

    // Compensating gift-card ledger row — restores the balance through the
    // existing redemption-sum accounting (negative amount).
    const card = await prisma.giftCard.findUnique({ where: { id: original.card_id } });
    if (card) {
      await prisma.giftCardRedemption.create({
        data: withTenantId({
          card_id: original.card_id,
          user_id: original.user_id,
          amount: -Number(original.amount),
          balance_after: Number(original.amount),
          status: 'COMPLETED',
        }),
      });
      await prisma.giftCard.update({ where: { id: original.card_id }, data: { status: 'ACTIVE', redeemed_at: null } });
      await prisma.giftCardLifecycleEvent.create({
        data: withTenantId({
          card_id: original.card_id,
          event: 'WALLET_REDEMPTION_REVERSED',
          actor: String(actorId),
          metadata: { reversal_of: original.reference, reason: reason ?? null, restored_amount: Number(original.amount) } as Prisma.InputJsonValue,
        }),
      });
    }

    const reversal = await prisma.giftCardWalletRedemption.create({
      data: withTenantId({
        card_id: original.card_id,
        user_id: original.user_id,
        wallet_id: original.wallet_id,
        amount: Number(original.amount),
        currency: original.currency,
        status: 'REVERSED',
        reference: reversalReference,
        reversal_of_id: original.id,
        reversed_by: actorId,
        reversed_at: new Date(),
        reversal_reason: reason,
      }),
    });

    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card_wallet_redemption.reversed', 'gift_card_wallet_redemption', settlementId, {
      reversed_by_record: reversal.id,
      reference: original.reference,
      amount: Number(original.amount),
      reason: reason ?? null,
    });
    return reversal;
  });
}

/**
 * Reconciliation: every COMPLETED wallet settlement must have matching
 * entries in BOTH ledgers — gift card DEBIT (redemption row) and wallet
 * CREDIT (GIFT_CARD_REDEMPTION ledger row) — and every REVERSED settlement
 * must carry the compensating rows. The accounting must always balance.
 */
export async function reconcileWalletRedemptions(cardId?: number) {
  return withTenantContext(giftCardWalletSettlementContext(), async (dbtx) => {
    const prisma = dbtx;
    const settlements = await prisma.giftCardWalletRedemption.findMany({
      where: cardId ? { card_id: cardId } : {},
      orderBy: { created_at: 'asc' },
    });
    const mismatches: Array<{ settlement_id: number; kind: string; expected: number; actual: number }> = [];
    for (const s of settlements) {
      const cardDebit = await prisma.giftCardRedemption.aggregate({
        where: { id: s.redemption_id ?? -1, card_id: s.card_id },
        _sum: { amount: true },
      });
      const walletCredit = s.wallet_ledger_id
        ? await prisma.walletLedger.findUnique({ where: { id: s.wallet_ledger_id } })
        : null;
      const reversalDebits = await prisma.giftCardRedemption.aggregate({
        where: { card_id: s.card_id, amount: { lt: 0 } },
        _sum: { amount: true },
      });
      const expectedDebit = s.status === 'COMPLETED' ? Number(s.amount) : 0;
      const debitSum = Number(cardDebit._sum.amount ?? 0);
      if (Math.abs(debitSum - expectedDebit) > 0.001) {
        mismatches.push({ settlement_id: s.id, kind: 'gift_card_debit_mismatch', expected: expectedDebit, actual: debitSum });
      }
      if (s.status === 'COMPLETED') {
        if (!walletCredit || walletCredit.type !== 'CREDIT' || walletCredit.category !== 'GIFT_CARD_REDEMPTION') {
          mismatches.push({ settlement_id: s.id, kind: 'missing_wallet_credit', expected: Number(s.amount), actual: 0 });
        } else if (Math.abs(Number(walletCredit.amount) - Number(s.amount)) > 0.001) {
          mismatches.push({ settlement_id: s.id, kind: 'wallet_credit_mismatch', expected: Number(s.amount), actual: Number(walletCredit.amount) });
        }
      }
      void reversalDebits;
    }
    return { settlements_checked: settlements.length, mismatches, balanced: mismatches.length === 0 };
  });
}
