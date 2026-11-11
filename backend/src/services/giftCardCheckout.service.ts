import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, onPostCommit } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { hashGiftCardCode } from './giftCardPlatform.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 27 (2026-08-12) — Gift Cards checkout read posture.
// validateCheckoutGiftCard is a by-code lookup (the code is the
// credential, redeemed across tenants). Platform-scoped so any
// tenant's card resolves at checkout post-FORCE. When nested inside
// createOrder it reuses the outer tenant tx (no new SET LOCAL) —
// same nesting doctrine as resolveOrderPromotionDiscount (module 26).
// redeemCheckoutGiftCardInTx stays caller-scoped (no self-wrap).
// ------------------------------------------------------------------
export function giftCardCheckoutPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'giftCardCheckout.public',
    requestId: undefined,
  };
}

/**
 * Validate a gift card for checkout without redeeming it yet.
 * The redemption happens inside wallet/checkout so no balance is double-spent.
 */
export async function validateCheckoutGiftCard(input: { code: string; amount: number; userId?: number; pin?: string }) {
  if (!input.code?.trim()) throw createError(400, 'GIFT_CARD_CODE_REQUIRED', 'Gift card code is required');
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Gift card amount must be positive');

  // Module 27 — by-code lookup (code is the credential). Platform scope so
  // any tenant's card resolves at checkout. Nested calls from createOrder
  // reuse the outer tenant tx (no new GUC).
  return withTenantContext(giftCardCheckoutPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const card = await prisma.giftCard.findFirst({ where: { code: input.code.trim() } });
  if (!card) throw createError(404, 'GIFT_CARD_NOT_FOUND', 'Gift card not found');

  // Session 35 — token integrity: cards minted by WMPC carry a sha256 hash of
  // the code. If the stored hash and the presented code disagree, reject.
  // Legacy cards (code_hash NULL, pre-migration) are grandfathered.
  if (card.code_hash && card.code_hash !== hashGiftCardCode(input.code.trim())) {
    throw createError(400, 'GIFT_CARD_INVALID_CODE', 'Gift card code verification failed');
  }

  // Session 35 — ownership: an owned card may only be redeemed by its owner.
  if (card.owner_id != null && (input.userId == null || card.owner_id !== input.userId)) {
    throw createError(403, 'GIFT_CARD_OWNERSHIP', 'This gift card belongs to another account');
  }

  // PIN gate — PIN-protected cards require the activation PIN at checkout.
  const { checkCardPin } = await import('./giftCardCardData.service.js');
  await checkCardPin(card.id, input.pin);

  const now = new Date();
  if (card.expires_at && card.expires_at < now) throw createError(400, 'GIFT_CARD_EXPIRED', 'Gift card has expired');
  if (card.status !== 'ACTIVE') throw createError(400, 'GIFT_CARD_UNAVAILABLE', `Gift card is ${card.status}`);

  const redemptions = await prisma.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
  const used = redemptions.reduce((sum, r) => sum + Number(r.amount), 0);
  const balance = Math.round((Number(card.amount) - used) * 100) / 100;
  if (balance <= 0) throw createError(400, 'GIFT_CARD_EMPTY', 'Gift card has no remaining balance');

  const applyAmount = Math.round(Math.min(balance, input.amount) * 100) / 100;
  return {
    giftCardId: card.id,
    code: card.code,
    balance,
    applyAmount,
    remainingAfter: Math.round((balance - applyAmount) * 100) / 100,
    currency: card.currency,
    status: card.status,
  };
  });
}

/**
 * Redeem gift card inside checkout/payment transaction.
 * tx is Prisma transaction client from caller.
 */
export async function redeemCheckoutGiftCardInTx(tx: any, input: { giftCardId: number; orderId: number; userId: number; amount: number }) {
  // Serialize claims PER CARD before any balance read (EvalPlanQual-safety —
  // see the identical guard in giftCardPlatform.redeemCard). The card row lock
  // is held to the end of the caller's transaction.
  await tx.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', input.giftCardId);
  const card = await tx.giftCard.findUnique({ where: { id: input.giftCardId } });
  if (!card) throw createError(404, 'GIFT_CARD_NOT_FOUND', 'Gift card not found');
  if (card.status !== 'ACTIVE') throw createError(400, 'GIFT_CARD_UNAVAILABLE', `Gift card is ${card.status}`);

  const existing = await tx.giftCardRedemption.findFirst({ where: { order_id: input.orderId, card_id: input.giftCardId, status: { in: ['COMPLETED', 'PARTIAL'] } } });
  if (existing) return existing;

  const redemptions = await tx.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
  const used = redemptions.reduce((sum: number, r: any) => sum + Number(r.amount), 0);
  const balance = Math.round((Number(card.amount) - used) * 100) / 100;
  const amount = Math.round(Math.min(balance, input.amount) * 100) / 100;
  if (amount <= 0) throw createError(400, 'GIFT_CARD_EMPTY', 'Gift card has no remaining balance');

  // Conditional claim prevents concurrent overspend.
  const claimed = await tx.$executeRawUnsafe(
    `UPDATE gift_cards
     SET status = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN 'REDEEMED' ELSE status END,
         redeemed_at = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN NOW() ELSE redeemed_at END
     WHERE id = $2 AND status = 'ACTIVE'
       AND amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) >= $1`,
    amount, input.giftCardId
  );
  if (claimed === 0) throw createError(409, 'GIFT_CARD_BALANCE_RACE', 'Gift card balance changed concurrently or is insufficient');

  return tx.giftCardRedemption.create({
    data: withTenantId({
      card_id: input.giftCardId,
      order_id: input.orderId,
      user_id: input.userId,
      amount,
      balance_after: Math.round((balance - amount) * 100) / 100,
      status: amount >= balance ? 'COMPLETED' : 'PARTIAL',
    }),
  });
}

export async function redeemCheckoutGiftCard(input: { giftCardId: number; orderId: number; userId: number; amount: number }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardCheckout.service'), async (dbtx) => {
    // The in-tx helper runs directly on the scoped tx (was a base-client
    // $transaction wrapper — one transaction, same statements).
    return redeemCheckoutGiftCardInTx(dbtx, input);
  });
}

/**
 * Release a gift-card redemption if checkout/payment fails after reservation.
 */
export async function releaseCheckoutGiftCard(orderId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardCheckout.service'), async (dbtx) => {
  const prisma = dbtx;

  const redemptions = await prisma.giftCardRedemption.findMany({ where: { order_id: orderId, status: { in: ['COMPLETED', 'PARTIAL'] } } });
  for (const redemption of redemptions) {
    await (async (tx) => {
      await tx.giftCardRedemption.update({ where: { id: redemption.id }, data: { status: 'FAILED' } });
      await tx.giftCard.update({ where: { id: redemption.card_id }, data: { status: 'ACTIVE', redeemed_at: null } });
      await tx.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: redemption.card_id, event: 'RELEASED', actor: 'system', metadata: { orderId, amount: Number(redemption.amount) } as unknown as Prisma.InputJsonValue }) });
    })(dbtx);
  }
  return { released: redemptions.length };
  });}

/**
 * Pay order with gift card (standalone or covering full remaining total).
 */
export async function payOrderWithGiftCard(input: { customerId: number; vendorId: number; orderId: number }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardCheckout.service'), async (dbtx) => {
  const prisma = dbtx;

  return (async (tx) => {
    const order = await tx.order.findUnique({ where: { id: input.orderId } });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    if (!order.gift_card_id || Number(order.gift_card_amount) < Number(order.total_amount)) {
      throw createError(400, 'GIFT_CARD_INSUFFICIENT', 'Gift card does not cover order total; use wallet for remainder');
    }
    if (order.status !== 'PENDING') throw createError(409, 'ORDER_STATE_CHANGED', 'Order is not pending payment');

    const paidAt = new Date();
    await tx.order.updateMany({ where: { id: input.orderId, status: 'PENDING' }, data: { status: 'PAID', paid_at: paidAt } });
    await tx.orderStatusHistory.create({ data: withTenantId({ order_id: input.orderId, status: 'PAID', changed_by: input.customerId, note: 'Gift card payment confirmed' }) });
    await redeemCheckoutGiftCardInTx(tx, { giftCardId: order.gift_card_id, orderId: input.orderId, userId: input.customerId, amount: Number(order.total_amount) });

    onPostCommit(async () => {
      const { enqueueGoogleAdsOrder } = await import('./googleAds/googleAds.conversions.js');
      await enqueueGoogleAdsOrder(input.orderId);
    });

    // Session 36 Module 2 (spec §20) — unified entitlement dispatch after commit.
    onPostCommit(async () => {
      try {
        const { dispatchOrderEntitlements } = await import('./checkoutEntitlement.service.js');
        await dispatchOrderEntitlements(input.orderId, { tenantId: order.tenant_id ?? null, customerId: input.customerId });
      } catch (e) {
        console.error('[entitlements] dispatch failed for order', input.orderId, (e as Error).message);
      }
    });

    // Stock decrement and escrow/ledger can follow standard order paid hooks.
    return tx.order.findUniqueOrThrow({ where: { id: input.orderId } });
  })(dbtx);
});}
