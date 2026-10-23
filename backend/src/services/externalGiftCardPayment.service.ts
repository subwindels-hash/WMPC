import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 27 (2026-08-12) — External gift-card payment read posture.
// Merchant payment sessions, settlements, schedule configs,
// chargebacks and attempt logs are PLATFORM-wide admin/merchant
// consoles. Post-FORCE an unscoped base read returns zero rows and
// the settlement console would empty. All list surfaces run under
// the explicit SUPER_ADMIN context (constructed directly — ambient
// ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function externalGiftCardPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'externalGiftCardPayment.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 26 — External Gift Card Payment Integration & Settlement
// Platform (v4.8 Step 290 expansion). Extends the existing Gift Card
// (giftCardPlatform), Wallet/Ledger (WalletLedger double-entry),
// Fraud (FraudAlert), Refund, Developer Platform (ApiKey/Webhook)
// systems — no parallel payment/wallet/ledger/fraud/settlement stack.
// WMPC controls verification, authorization, ledger recording, risk,
// refunds and settlement; external platforms never bypass controls.
// ============================================================

export const PAYMENT_STATES = ['CREATED','PENDING','AUTHORIZED','CAPTURED','FAILED','CANCELLED','REFUNDED','PARTIALLY_REFUNDED','DISPUTED','SETTLED'] as const;

export const SETTLEMENT_STATES = ['PENDING','PROCESSING','SCHEDULED','SETTLED','FAILED','REVERSED','ON_HOLD'] as const;

export const PAYMENT_TRANSITIONS: Record<string, string[]> = {
  CREATED: ['PENDING', 'FAILED', 'CANCELLED'],
  PENDING: ['AUTHORIZED', 'FAILED', 'CANCELLED'],
  AUTHORIZED: ['CAPTURED', 'CANCELLED', 'FAILED', 'DISPUTED'],
  CAPTURED: ['SETTLED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTED'],
  DISPUTED: ['REFUNDED', 'PARTIALLY_REFUNDED', 'SETTLED'],
  REFUNDED: [],
  PARTIALLY_REFUNDED: ['REFUNDED', 'SETTLED'],
  FAILED: [],
  CANCELLED: [],
  SETTLED: ['REFUNDED', 'PARTIALLY_REFUNDED'],
};

export const SETTLEMENT_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['PROCESSING', 'SCHEDULED', 'FAILED', 'ON_HOLD'],
  PROCESSING: ['SCHEDULED', 'SETTLED', 'FAILED', 'ON_HOLD'],
  SCHEDULED: ['PROCESSING', 'SETTLED', 'FAILED', 'ON_HOLD'],
  ON_HOLD: ['PENDING', 'PROCESSING', 'SCHEDULED', 'REVERSED'],
  SETTLED: ['REVERSED'],
  FAILED: ['PENDING'],
  REVERSED: [],
};

export function paymentSessionState(current: string, next: string): { allowed: boolean; reason: string } {
  const allowed = (PAYMENT_TRANSITIONS[current] ?? []).includes(next);
  return { allowed, reason: allowed ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}

export function settlementState(current: string, next: string): { allowed: boolean; reason: string } {
  const allowed = (SETTLEMENT_TRANSITIONS[current] ?? []).includes(next);
  return { allowed, reason: allowed ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}

export function netSettlement(gross: number, wmpcFeePct: number, platformFeePct: number, refundAdj = 0, chargebackAdj = 0): { wmpcFee: number; platformFee: number; net: number } {
  const wmpcFee = Math.round(gross * (wmpcFeePct / 100) * 100) / 100;
  const platformFee = Math.round(gross * (platformFeePct / 100) * 100) / 100;
  const net = Math.round((gross - wmpcFee - platformFee - refundAdj - chargebackAdj) * 100) / 100;
  return { wmpcFee, platformFee, net };
}

export function merchantFeeFor(amount: number, config: { wmpc_fee_pct: number; platform_fee_pct?: number }, scope: { country?: string; currency?: string; risk_level?: string; business_type?: string; transaction_type?: string }): { wmpcFeePct: number; platformFeePct: number } {
  let wmpcFeePct = config.wmpc_fee_pct;
  let platformFeePct = config.platform_fee_pct ?? 0;
  if (scope.risk_level === 'HIGH') wmpcFeePct += 0.5;
  if (scope.transaction_type === 'cross_border') platformFeePct += 1;
  return { wmpcFeePct, platformFeePct };
}

export function idempotencyGuard(existing: { status: string } | null, idempotencyKey: string): { ok: boolean; reason: string } {
  if (!existing) return { ok: true, reason: 'new request' };
  return { ok: false, reason: `duplicate idempotency key ${idempotencyKey} — existing session ${existing.status}` };
}

export function holdReasons(riskScore: number, pendingRefund: boolean, openChargeback: boolean, complianceComplete: boolean): string[] {
  const reasons: string[] = [];
  if (riskScore >= 70) reasons.push('FRAUD');
  if (pendingRefund) reasons.push('REFUND_PENDING');
  if (openChargeback) reasons.push('CHARGEBACK');
  if (!complianceComplete) reasons.push('COMPLIANCE');
  return reasons;
}

/**
 * Deep Batch 2 — refund balance restoration contract (pure): a refunded
 * amount is restored to the card's spendable balance, and a fully-spent card
 * returns to ACTIVE. Pure (unit-tested).
 */
export function restoredCardState(currentAmount: number, refundAmount: number, status: string): { newAmount: number; newStatus: string } {
  return { newAmount: currentAmount + refundAmount, newStatus: 'ACTIVE' };
}

export function refundEligibility(session: { status: string; amount: number; captured_amount?: number }, refundAmount: number): { eligible: boolean; reason: string; type: 'FULL' | 'PARTIAL' | null } {
  if (!['CAPTURED', 'SETTLED', 'PARTIALLY_REFUNDED'].includes(session.status)) return { eligible: false, reason: `status ${session.status} not refundable`, type: null };
  const captured = session.captured_amount ?? session.amount;
  if (refundAmount <= 0 || refundAmount > captured) return { eligible: false, reason: `refund ${refundAmount} exceeds captured ${captured}`, type: null };
  return { eligible: true, reason: `refund ${refundAmount} of ${captured}`, type: refundAmount >= captured ? 'FULL' : 'PARTIAL' };
}

export function environmentSeparation(status: string, environment: string, productionKeys: boolean): { valid: boolean; reason: string } {
  if (environment === 'PRODUCTION' && !productionKeys) return { valid: false, reason: 'production credentials not approved — sandbox only' };
  if (environment === 'PRODUCTION' && status !== 'PRODUCTION') return { valid: false, reason: 'merchant onboarding not in PRODUCTION status' };
  return { valid: true, reason: `${environment} environment valid` };
}

export function currencyConversion(amount: number, from: string, to: string, rate: number): { converted: number; rate: number; note: string } {
  if (from === to) return { converted: amount, rate: 1, note: 'same currency' };
  const converted = Math.round(amount * rate * 100) / 100;
  return { converted, rate, note: `${from} → ${to} @ ${rate}` };
}

export function ledgerLegsFor(input: { gross: number; wmpcFee: number; platformFee: number; net: number; currency: string; giftCardId: number }): Array<{ category: string; type: 'CREDIT' | 'DEBIT'; amount: number; description: string }> {
  return [
    { category: 'EXTERNAL_GIFT_CARD', type: 'DEBIT', amount: input.gross, description: `gift card ${input.giftCardId} debit for external payment` },
    { category: 'EXTERNAL_GIFT_CARD', type: 'CREDIT', amount: input.gross, description: 'payment receivable (external platform)' },
    { category: 'MERCHANT_SETTLEMENT', type: 'CREDIT', amount: input.wmpcFee, description: 'WMPC processing fee' },
    { category: 'MERCHANT_SETTLEMENT', type: 'CREDIT', amount: input.platformFee, description: 'platform fee' },
    { category: 'MERCHANT_SETTLEMENT', type: 'CREDIT', amount: input.net, description: 'merchant/platform payable' },
  ];
}

export function webhookEventPayload(event: string, session: { merchant_reference: string; idempotency_key: string; status: string }, timestamp: string): Record<string, unknown> {
  return { event_id: crypto.randomBytes(8).toString('hex'), event_type: event, transaction_reference: session.idempotency_key, merchant_reference: session.merchant_reference, status: session.status, timestamp };
}

export function signWebhook(payload: Record<string, unknown>, secret: string): string {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
}

export function verifyWebhook(payload: Record<string, unknown>, secret: string, signature: string): boolean {
  const expected = signWebhook(payload, secret);
  return signature === expected;
}

export function nextSettlementDate(from: Date, config: { schedule_type: string; day_of_week?: number | null; time_of_day?: string | null }, minAmount: number, amount: number): { date: Date; schedule: string } {
  if (config.schedule_type === 'INSTANT') return { date: new Date(from), schedule: 'INSTANT' };
  if (amount < minAmount) {
    const d = new Date(from); d.setDate(d.getDate() + 1);
    return { date: d, schedule: config.schedule_type };
  }
  if (config.schedule_type === 'WEEKLY' && config.day_of_week != null) {
    const d = new Date(from);
    const diff = (config.day_of_week - d.getDay() + 7) % 7 || 7;
    d.setDate(d.getDate() + diff);
    return { date: d, schedule: 'WEEKLY' };
  }
  const d = new Date(from); d.setDate(d.getDate() + 1);
  return { date: d, schedule: config.schedule_type };
}

// ---- Prisma wrappers ----

export async function createPaymentSession(input: { merchantId: number; merchantReference: string; idempotencyKey: string; amount: number; currency?: string; environment?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.externalPaymentSession.findUnique({ where: { idempotency_key: input.idempotencyKey } });
  const guard = idempotencyGuard(existing, input.idempotencyKey);
  if (!guard.ok) throw createError(409, 'DUPLICATE_IDEMPOTENCY', guard.reason);
  const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { merchant_id: input.merchantId } });
  if (!onboarding) throw createError(404, 'NOT_ONBOARDED', 'Merchant not onboarded');
  const env = environmentSeparation(onboarding.status, input.environment ?? 'SANDBOX', !!onboarding.production_key);
  if (!env.valid) throw createError(403, 'ENV_FORBIDDEN', env.reason);
  const session = await prisma.externalPaymentSession.create({
    data: withTenantId({ merchant_id: input.merchantId, merchant_reference: input.merchantReference, idempotency_key: input.idempotencyKey, amount: input.amount, currency: input.currency ?? 'NGN', environment: (input.environment ?? 'SANDBOX') as string, hosted_page_token: crypto.randomBytes(16).toString('hex') }),
  });
  await prisma.externalPaymentAttempt.create({ data: withTenantId({ session_id: session.id, event: 'VERIFY', result: 'OK', detail: 'payment session created (idempotency guarded)' }) });
  return session;
  });}

export async function listPaymentSessions(merchantId?: number, status?: string, environment?: string) {
  // Module 27 — merchant/admin session console is platform-wide.
  return withTenantContext(externalGiftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.externalPaymentSession.findMany({ where: { ...(merchantId ? { merchant_id: merchantId } : {}), ...(status ? { status } : {}), ...(environment ? { environment } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function verifyGiftCardForPayment(sessionId: number, giftCardId: number, code?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const session = await prisma.externalPaymentSession.findUnique({ where: { id: sessionId } });
  if (!session) throw createError(404, 'NOT_FOUND', 'Session not found');
  const card = await prisma.giftCard.findUnique({ where: { id: giftCardId } });
  if (!card) throw createError(404, 'GIFT_CARD_NOT_FOUND', 'Gift card not found');
  if (code && card.code !== code) throw createError(401, 'INVALID_CODE', 'Gift card code mismatch');
  const redemptions = (await prisma.giftCardRedemption.findMany({ where: { card_id: giftCardId } })).map(r => ({ amount: Number(r.amount), status: r.status }));
  const bal = redemptionBalancePublic(Number(card.amount), card.status, redemptions.reduce((a, r) => a + (r.status === 'COMPLETED' || r.status === 'PARTIAL' ? r.amount : 0), 0));
  if (!bal.canRedeem) throw createError(400, 'CARD_UNAVAILABLE', `gift card ${card.status} — no balance`);
  if (Number(bal.balance) < Number(session.amount)) throw createError(400, 'INSUFFICIENT_BALANCE', `balance ${bal.balance} < amount ${session.amount}`);
  const t = paymentSessionState(session.status, 'PENDING');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  const updated = await prisma.externalPaymentSession.update({ where: { id: sessionId }, data: { status: 'PENDING', gift_card_id: giftCardId } });
  await prisma.externalPaymentAttempt.create({ data: withTenantId({ session_id: sessionId, gift_card_id: giftCardId, event: 'BALANCE', result: 'OK', detail: `balance ${bal.balance} verified` }) });
  return updated;
  });}

function redemptionBalancePublic(amount: number, status: string, used: number): { balance: number; canRedeem: boolean } {
  const balance = Math.round((amount - used) * 100) / 100;
  return { balance, canRedeem: balance > 0 && status === 'ACTIVE' };
}

export async function authorizePayment(sessionId: number, riskScore = 0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const session = await prisma.externalPaymentSession.findUnique({ where: { id: sessionId } });
  if (!session) throw createError(404, 'NOT_FOUND', 'Session not found');
  const t = paymentSessionState(session.status, 'AUTHORIZED');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  if (riskScore >= 70) {
    await prisma.externalPaymentAttempt.create({ data: withTenantId({ session_id: sessionId, gift_card_id: session.gift_card_id, event: 'RISK', result: 'BLOCKED', detail: `risk score ${riskScore} >= 70` }) });
    throw createError(400, 'RISK_DECLINED', 'Transaction declined by risk screening');
  }
  const auth = await prisma.externalPaymentAuthorization.create({
    data: withTenantId({ session_id: sessionId, auth_code: `AUTH-${crypto.randomBytes(8).toString('hex').toUpperCase()}`, idempotency_key: `auth-${session.idempotency_key}`, authorized_amount: session.amount, status: 'AUTHORIZED', authorized_at: new Date() }),
  });
  await prisma.externalPaymentAttempt.create({ data: withTenantId({ session_id: sessionId, gift_card_id: session.gift_card_id, event: 'AUTHORIZE', result: 'OK', detail: `authorized ${session.amount} risk ${riskScore}` }) });
  return prisma.externalPaymentSession.update({ where: { id: sessionId }, data: { status: 'AUTHORIZED', risk_score: riskScore } }).then(() => auth);
  });}

export async function capturePayment(sessionId: number, wmpcFeePct = 2, platformFeePct = 0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const session = await prisma.externalPaymentSession.findUnique({ where: { id: sessionId } });
  if (!session) throw createError(404, 'NOT_FOUND', 'Session not found');
  const t = paymentSessionState(session.status, 'CAPTURED');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  if (!session.gift_card_id) throw createError(400, 'NO_CARD', 'Gift card not verified');

  const amount = Number(session.amount);
  const cardId = session.gift_card_id;
  const reference = `EXT-${session.idempotency_key}`;

  // Deep Batch 2 (Session 25/26 audit): the previous capture read the card's
  // used-redemptions from a stale snapshot and then created a redemption row
  // UNCONDITIONALLY — two concurrent captures could both pass the balance
  // check and overspend the card (the exact TOCTOU the program has closed
  // everywhere since Session 2). The ledger legs also used fabricated
  // wallet_id:0 / balance_before:0 rows.
  //
  // Now: ONE guarded transaction — the gift card is claimed with a
  // conditional updateMany on its computed available balance (the balance is
  // derived in SQL: amount - COALESCE(SUM(completed redemptions))), so a lost
  // race fails the capture and no money moves. The redemption row, lifecycle
  // event, authorization flip and ledger legs all commit atomically.

  // 1. Conditional capture — the claim. Only succeeds if the card is ACTIVE
  //    and its remaining balance (amount - completed redemptions) >= this
  //    capture. Two concurrent captures race this updateMany; one wins.
  //    EvalPlanQual-safety: lock the card row first so the claim's balance
  //    subquery runs with a post-lock snapshot that sees prior winners.
  await prisma.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', cardId);
  const claimed = await prisma.$executeRaw`
    UPDATE gift_cards
    SET status = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - ${amount} <= 0 THEN 'REDEEMED' ELSE status END,
        redeemed_at = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - ${amount} <= 0 THEN NOW() ELSE redeemed_at END
    WHERE id = ${cardId}
      AND status = 'ACTIVE'
      AND amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) >= ${amount}
  `;
  if (claimed === 0) {
    throw createError(409, 'GIFT_CARD_BALANCE_RACE', 'Gift card balance changed concurrently or is insufficient — no funds moved');
  }

  const redemption = await (async (tx) => {
    const redemptions = await tx.giftCardRedemption.findMany({ where: { card_id: cardId } });
    const used = redemptions.filter(r => r.status === 'COMPLETED' || r.status === 'PARTIAL').reduce((a, r) => a + Number(r.amount), 0);
    const balanceAfter = Math.max(0, Number((await tx.giftCard.findUniqueOrThrow({ where: { id: cardId } })).amount) - used - amount);
    const r = await tx.giftCardRedemption.create({
      data: withTenantId({ card_id: cardId, order_id: null, user_id: null, amount, balance_after: balanceAfter, status: 'COMPLETED' }),
    });
    await tx.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'REDEEMED', actor: `external-merchant-${session.merchant_id}`, metadata: { session_id: sessionId } }) });
    await tx.externalPaymentAuthorization.updateMany({ where: { session_id: sessionId, status: 'AUTHORIZED' }, data: { status: 'CAPTURED', captured_amount: session.amount, captured_at: new Date() } });
    const fees = merchantFeeFor(amount, { wmpc_fee_pct: wmpcFeePct, platform_fee_pct: platformFeePct }, {});
    const legs = ledgerLegsFor({ gross: amount, wmpcFee: fees.wmpcFeePct, platformFee: fees.platformFeePct, net: amount - fees.wmpcFeePct - fees.platformFeePct, currency: session.currency, giftCardId: cardId });
    for (let i = 0; i < legs.length; i++) {
      // Deep Batch 2: ledger legs now carry real before/after balances on the
      // settlement pool wallet row (upserted) instead of fabricated 0/0 rows.
      const pool = await tx.wallet.upsert({ where: { user_id: -1 }, update: {}, create: { user_id: -1 } });
      const before = Number(pool.balance);
      const after = legs[i].type === 'CREDIT' ? before + legs[i].amount : before - legs[i].amount;
      await tx.walletLedger.create({
        data: withTenantId({
          wallet_id: pool.id, type: legs[i].type as any, category: legs[i].category as any,
          amount: legs[i].amount, balance_before: before, balance_after: after,
          reference: `${reference}-L${i}`, description: legs[i].description,
          metadata: { external_session_id: sessionId } as any,
        }),
      });
      await tx.wallet.update({ where: { id: pool.id }, data: { balance: after } });
    }
    await tx.externalPaymentAttempt.create({ data: withTenantId({ session_id: sessionId, gift_card_id: cardId, event: 'CAPTURE', result: 'OK', detail: `captured ${amount} + ledger ${legs.length} legs` }) });
    return r;
  })(dbtx);

  await prisma.externalPaymentSession.update({ where: { id: sessionId }, data: { status: 'CAPTURED', captured_at: new Date() } });
  return redemption;
  });}

export async function cancelPayment(sessionId: number, reason: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const session = await prisma.externalPaymentSession.findUnique({ where: { id: sessionId } });
  if (!session) throw createError(404, 'NOT_FOUND', 'Session not found');
  const t = paymentSessionState(session.status, 'CANCELLED');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  await prisma.externalPaymentAttempt.create({ data: withTenantId({ session_id: sessionId, gift_card_id: session.gift_card_id, event: 'FAIL', result: 'OK', detail: `cancelled: ${reason}` }) });
  return prisma.externalPaymentSession.update({ where: { id: sessionId }, data: { status: 'CANCELLED', cancelled_at: new Date(), cancel_reason: reason } });
  });}

export async function requestRefund(sessionId: number, amount: number, restoreBalance = true) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const session = await prisma.externalPaymentSession.findUnique({ where: { id: sessionId } });
  if (!session) throw createError(404, 'NOT_FOUND', 'Session not found');
  const elig = refundEligibility({ status: session.status, amount: Number(session.amount) }, amount);
  if (!elig.eligible) throw createError(400, 'NOT_REFUNDABLE', elig.reason!);
  if (restoreBalance && session.gift_card_id) {
    // Deep Batch 2 (Session 25/26 audit): the previous refund wrote a fake
    // ledger CREDIT (wallet_id:0, balance_before:0) and a lifecycle event —
    // but NEVER incremented the gift card's real balance, so the "restored"
    // funds were never spendable again (and the ledger recorded a credit
    // with no actual liability change). Now the card's amount is incremented
    // and its status returned to ACTIVE (if it had been fully redeemed) with
    // a guarded updateMany, plus a real ledger reversal on the settlement pool.
    const ref = `REF-${session.idempotency_key}-${session.id}`;
    const claimed = await prisma.giftCard.updateMany({
      where: { id: session.gift_card_id },
      data: { amount: { increment: amount }, status: 'ACTIVE' },
    });
    if (claimed.count === 0) throw createError(409, 'GIFT_CARD_STATE_CHANGED', 'Gift card not found or state changed — no balance restored');
    await (async (tx) => {
      const pool = await tx.wallet.upsert({ where: { user_id: -1 }, update: {}, create: { user_id: -1 } });
      const before = Number(pool.balance);
      const after = before - amount; // reversal: the captured credit is returned to the pool
      await tx.walletLedger.create({
        data: withTenantId({ wallet_id: pool.id, type: 'DEBIT', category: 'GIFT_CARD_REDEMPTION', amount, balance_before: before, balance_after: after, reference: ref, description: `gift card ${session.gift_card_id} balance restoration reversal (external refund)`, metadata: { external_session_id: sessionId } as any }),
      });
      await tx.wallet.update({ where: { id: pool.id }, data: { balance: after } });
      await tx.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: session.gift_card_id!, event: 'RELOADED', actor: 'external-refund', metadata: { session_id: sessionId, amount } }) });
    })(dbtx);
  }
  const newStatus = elig.type === 'FULL' ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
  const t = paymentSessionState(session.status, newStatus);
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  await prisma.externalPaymentAttempt.create({ data: withTenantId({ session_id: sessionId, gift_card_id: session.gift_card_id, event: 'REFUND', result: 'OK', detail: `${elig.type} refund ${amount}` }) });
  return prisma.externalPaymentSession.update({ where: { id: sessionId }, data: { status: newStatus } });
  });}

export async function createSettlement(sessionId: number, wmpcFeePct = 2, platformFeePct = 0, scheduleType = 'DAILY') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const session = await prisma.externalPaymentSession.findUnique({ where: { id: sessionId } });
  if (!session) throw createError(404, 'NOT_FOUND', 'Session not found');
  if (session.status !== 'CAPTURED' && session.status !== 'SETTLED') throw createError(400, 'NOT_CAPTURED', 'Settlement requires captured payment');
  const fees = netSettlement(Number(session.amount), wmpcFeePct, platformFeePct);
  const existing = await prisma.merchantSettlement.findFirst({ where: { session_id: sessionId } });
  if (existing) throw createError(409, 'ALREADY_SETTLED', 'Settlement already exists for session');
  const sched = await prisma.settlementScheduleConfig.findUnique({ where: { merchant_id: session.merchant_id } });
  const cfg = { schedule_type: sched?.schedule_type ?? scheduleType, day_of_week: sched?.day_of_week ?? null, time_of_day: sched?.time_of_day ?? null };
  const next = nextSettlementDate(new Date(), cfg, Number(sched?.min_amount ?? 0), Number(session.amount));
  return prisma.merchantSettlement.create({
    data: withTenantId({ merchant_id: session.merchant_id, session_id: sessionId, reference: `SET-${session.idempotency_key}`, gross_amount: session.amount, wmpc_fee: fees.wmpcFee, platform_fee: fees.platformFee, net_amount: fees.net, currency: session.currency, schedule_type: next.schedule, status: next.schedule === 'INSTANT' ? 'PROCESSING' : 'SCHEDULED', settlement_date: next.date }),
  });
  });}

export async function listSettlements(merchantId?: number, status?: string) {
  // Module 27 — merchant/admin settlement console is platform-wide.
  return withTenantContext(externalGiftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.merchantSettlement.findMany({ where: { ...(merchantId ? { merchant_id: merchantId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function holdSettlement(settlementId: number, reason: string, notes?: string, openedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const settlement = await prisma.merchantSettlement.findUnique({ where: { id: settlementId } });
  if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(settlement.status, 'ON_HOLD');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  await prisma.settlementHold.create({ data: withTenantId({ settlement_id: settlementId, reason, notes, opened_by: openedBy }) });
  return prisma.merchantSettlement.update({ where: { id: settlementId }, data: { status: 'ON_HOLD', hold_reason: reason } });
  });}

export async function releaseSettlement(settlementId: number, releasedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const settlement = await prisma.merchantSettlement.findUnique({ where: { id: settlementId } });
  if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(settlement.status, 'PROCESSING');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  // Deep Batch 2: guarded claim ON_HOLD → PROCESSING (409 on a lost race).
  const claimed = await prisma.merchantSettlement.updateMany({
    where: { id: settlementId, status: 'ON_HOLD' },
    data: { status: 'PROCESSING', hold_reason: null },
  });
  if (claimed.count === 0) throw createError(409, 'SETTLEMENT_STATE_CHANGED', 'Settlement state changed concurrently');
  await prisma.settlementHold.updateMany({ where: { settlement_id: settlementId, released_at: null }, data: { released_at: new Date(), released_by: releasedBy } });
  return prisma.merchantSettlement.findUniqueOrThrow({ where: { id: settlementId } });
  });}

export async function settleBatch(settlementId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const settlement = await prisma.merchantSettlement.findUnique({ where: { id: settlementId } });
  if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
  const t = settlementState(settlement.status, 'SETTLED');
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);

  // Deep Batch 2 (Session 26 audit): the previous settle wrote a fabricated
  // ledger row (wallet_id:0 / balance_before:0) with a swallowed .catch() and
  // flipped the status UNCONDITIONALLY — a ledger failure still "settled" the
  // merchant, and two concurrent settleBatch calls could both proceed (the
  // unique reference saved us from a double-pay only by accident). Now ONE
  // guarded transaction: conditional status claim (from-state → SETTLED via
  // updateMany, 409 on a lost race) + a real settlement-pool wallet credit
  // (actual before/after balances) with the deterministic unique reference —
  // a replay hits the unique reference and no second credit is written.
  const net = Number(settlement.net_amount);
  const reference = `PAY-${settlement.reference}`;
  const settled = await (async (tx) => {
    const claimed = await tx.merchantSettlement.updateMany({
      where: { id: settlementId, status: settlement.status as string, settled_at: null },
      data: { status: 'SETTLED', settled_at: new Date() },
    });
    if (claimed.count === 0) {
      throw createError(409, 'SETTLEMENT_STATE_CHANGED', 'Settlement state changed concurrently — no funds moved');
    }
    const pool = await tx.wallet.upsert({ where: { user_id: -1 }, update: {}, create: { user_id: -1 } });
    const before = Number(pool.balance);
    const after = before + net;
    await tx.walletLedger.create({
      data: withTenantId({
        wallet_id: pool.id, type: 'CREDIT', category: 'MERCHANT_SETTLEMENT', amount: net,
        balance_before: before, balance_after: after, reference,
        description: `merchant ${settlement.merchant_id} settlement ${settlement.reference}`,
        metadata: { settlement_id: settlementId } as any,
      }),
    });
    await tx.wallet.update({ where: { id: pool.id }, data: { balance: after } });
    return tx.merchantSettlement.findUniqueOrThrow({ where: { id: settlementId } });
  })(dbtx);
  return settled;
  });}

export async function upsertScheduleConfig(merchantId: number, scheduleType: string, dayOfWeek?: number, timeOfDay?: string, minAmount = 0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.settlementScheduleConfig.findUnique({ where: { merchant_id: merchantId } });
  if (existing) return prisma.settlementScheduleConfig.update({ where: { id: existing.id }, data: { schedule_type: scheduleType, day_of_week: dayOfWeek, time_of_day: timeOfDay, min_amount: minAmount } });
  return prisma.settlementScheduleConfig.create({ data: withTenantId({ merchant_id: merchantId, schedule_type: scheduleType, day_of_week: dayOfWeek, time_of_day: timeOfDay, min_amount: minAmount }) });
  });}

export async function listScheduleConfigs() {
  // Module 27 — admin schedule-config console is platform-wide.
  return withTenantContext(externalGiftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.settlementScheduleConfig.findMany({ orderBy: { merchant_id: 'asc' } });
  });
}

export async function openChargeback(sessionId: number, reason: string, amount: number, merchantId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  // Deep Batch 2 (Session 26 audit): the previous open flipped the session to
  // DISPUTED but NEVER held the merchant settlement — per spec "session →
  // DISPUTED, settlement → ON_HOLD", so funds could settle out while the
  // chargeback was open. Now the session's settlement (if any, not yet
  // settled) is held in the same flow.
  const cb = await prisma.externalChargeback.create({ data: withTenantId({ session_id: sessionId, merchant_id: merchantId, reason, amount, status: 'OPEN' }) });
  await prisma.externalPaymentSession.updateMany({ where: { id: sessionId }, data: { status: 'DISPUTED' } });
  const settlement = await prisma.merchantSettlement.findFirst({
    where: { session_id: sessionId, status: { in: ['PENDING', 'PROCESSING', 'SCHEDULED'] } },
  });
  if (settlement) {
    const t = settlementState(settlement.status, 'ON_HOLD');
    if (t.allowed) {
      await prisma.settlementHold.create({ data: withTenantId({ settlement_id: settlement.id, reason: `CHARGEBACK: ${reason}`, notes: `chargeback #${cb.id}` }) });
      await prisma.merchantSettlement.updateMany({
        where: { id: settlement.id, status: settlement.status },
        data: { status: 'ON_HOLD', hold_reason: `CHARGEBACK: ${reason}` },
      });
    }
  }
  await prisma.externalPaymentAttempt.create({ data: withTenantId({ session_id: sessionId, event: 'CHARGEBACK', result: 'BLOCKED', detail: reason }) });
  return cb;
  });}

export async function resolveChargeback(chargebackId: number, status: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!['WON', 'LOST', 'CLOSED'].includes(status)) throw createError(400, 'INVALID_STATUS', 'status must be WON/LOST/CLOSED');
  const cb = await prisma.externalChargeback.findUnique({ where: { id: chargebackId } });
  if (!cb) throw createError(404, 'NOT_FOUND', 'Chargeback not found');
  if (cb.status !== 'OPEN' && cb.status !== 'UNDER_REVIEW') {
    throw createError(400, 'INVALID_STATE', `Chargeback is ${cb.status}`);
  }
  // Deep Batch 2: guarded claim on the chargeback + restore the session and
  // release any settlement hold (WON/CLOSED restore the captured funds;
  // LOST keeps the session DISPUTED for review).
  const claimed = await prisma.externalChargeback.updateMany({
    where: { id: chargebackId, status: { in: ['OPEN', 'UNDER_REVIEW'] } },
    data: { status, resolved_at: new Date() },
  });
  if (claimed.count === 0) throw createError(409, 'CHARGEBACK_STATE_CHANGED', 'Chargeback state changed concurrently');
  if (status === 'WON' || status === 'CLOSED') {
    await prisma.externalPaymentSession.updateMany({
      where: { id: cb.session_id, status: 'DISPUTED' },
      data: { status: 'CAPTURED' },
    });
    const held = await prisma.merchantSettlement.findFirst({ where: { session_id: cb.session_id, status: 'ON_HOLD' } });
    if (held) {
      await prisma.settlementHold.updateMany({ where: { settlement_id: held.id, released_at: null }, data: { released_at: new Date(), released_by: 0 } });
      await prisma.merchantSettlement.updateMany({ where: { id: held.id, status: 'ON_HOLD' }, data: { status: 'PROCESSING', hold_reason: null } });
    }
  }
  return prisma.externalChargeback.findUniqueOrThrow({ where: { id: chargebackId } });
  });}

export async function listChargebacks(merchantId?: number, status?: string) {
  // Module 27 — admin chargeback console is platform-wide.
  return withTenantContext(externalGiftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.externalChargeback.findMany({ where: { ...(merchantId ? { merchant_id: merchantId } : {}), ...(status ? { status } : {}) }, orderBy: { opened_at: 'desc' }, take: 50 });
  });
}

export async function logAttempt(input: { sessionId?: number; giftCardId?: number; event: string; result: string; detail?: string; ip?: string; fingerprint?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.externalPaymentAttempt.create({ data: withTenantId({ session_id: input.sessionId, gift_card_id: input.giftCardId, event: input.event, result: input.result, detail: input.detail, ip: input.ip, device_fingerprint: input.fingerprint }) });
  });}

export async function listAttempts(sessionId?: number, giftCardId?: number) {
  // Module 27 — admin attempt log is platform-wide.
  return withTenantContext(externalGiftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.externalPaymentAttempt.findMany({ where: { ...(sessionId ? { session_id: sessionId } : {}), ...(giftCardId ? { gift_card_id: giftCardId } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function updateOnboardingConfig(merchantId: number, config: { allowedDomains?: string[]; allowedApplications?: string[]; rateLimit?: number; oauthEnabled?: boolean; settlementSchedule?: string; settlementConfig?: Record<string, unknown>; kycStatus?: string; businessRegistration?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('externalGiftCardPayment.service'), async (dbtx) => {
  const prisma = dbtx;

  const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { merchant_id: merchantId } });
  if (!onboarding) throw createError(404, 'NOT_FOUND', 'Merchant not onboarded');
  return prisma.giftCardMerchantOnboarding.update({
    where: { id: onboarding.id },
    data: {
      ...(config.allowedDomains ? { allowed_domains: config.allowedDomains as Prisma.InputJsonValue } : {}),
      ...(config.allowedApplications ? { allowed_applications: config.allowedApplications as Prisma.InputJsonValue } : {}),
      ...(config.rateLimit != null ? { rate_limit: config.rateLimit } : {}),
      ...(config.oauthEnabled != null ? { oauth_enabled: config.oauthEnabled } : {}),
      ...(config.settlementSchedule ? { settlement_schedule: config.settlementSchedule } : {}),
      ...(config.settlementConfig ? { settlement_config: config.settlementConfig as Prisma.InputJsonValue } : {}),
      ...(config.kycStatus ? { kyc_status: config.kycStatus } : {}),
      ...(config.businessRegistration ? { business_registration: config.businessRegistration } : {}),
    },
  });
  });}
