import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// WMPC Gift Card — complete card information & expiration
//
// Every generated WMPC Gift Card carries professional retail card
// data: public serial (card_number), issue date, backend-enforced
// expiration date, secure redemption credential (code, hashed),
// machine-readable QR reference and a policy-derived terms block.
//
// Expiration is CENTRAL: every redemption/payment path checks the
// card's expiration time on every request, and a periodic sweep
// transitions ACTIVE → EXPIRED (releasing merchant holds). The
// admin-configurable expiration policy lives in platform_settings.
//
// WMPC-native only — no Apple/Google gift card infrastructure.
// ============================================================

export interface GiftCardPolicy {
  expiration_months: number | null; // null = no expiry permitted by policy
  allow_no_expiration: boolean;
  terms: {
    eligible_purchases: string;
    cannot_redeem_for_cash: string;
    lost_stolen: string;
    refund_policy: string;
    transfer_policy: string;
    external_merchant_note: string;
    currency_note: string;
  };
  security_warning: string;
  redemption_instructions: string[];
  external_merchant_instructions: string;
  issuer_name: string;
  support_url: string;
  support_text: string;
}

export function giftCardCardDataContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'giftCardCardData.platform',
    requestId: undefined,
  };
}

const DEFAULT_TERMS: GiftCardPolicy['terms'] = {
  eligible_purchases: 'Use your WMPC Gift Card for eligible purchases on WINDELS Marketplace Community — products, services, eligible digital products, eligible WMPC services and participating external merchants connected through the WMPC Gift Card API.',
  cannot_redeem_for_cash: 'Cannot be redeemed for cash unless required by applicable law.',
  lost_stolen: 'Lost or stolen WMPC Gift Cards can be reported to WMPC Support. WMPC is not responsible for cards whose codes were shared with untrusted parties.',
  refund_policy: 'Purchases made with a WMPC Gift Card are refunded to the card balance per the WMPC refund policy where eligible.',
  transfer_policy: 'WMPC Gift Cards may be transferred to another WMPC account by the owner where permitted; the recipient accepts the transfer before ownership changes.',
  external_merchant_note: 'At participating external websites, select WMPC Gift Card at checkout and follow the merchant\'s WMPC payment instructions.',
  currency_note: 'The card can only be used in its issued currency; no silent currency conversion is performed.',
};

export const DEFAULT_POLICY: GiftCardPolicy = {
  expiration_months: 12,
  allow_no_expiration: false,
  terms: DEFAULT_TERMS,
  security_warning: 'Protect your WMPC Gift Card code. Do not share your redemption code with anyone you do not trust. WMPC will never ask you to disclose your full redemption code through an unsolicited message.',
  redemption_instructions: [
    'Sign in to your WMPC account.',
    'Select WMPC Gift Card at checkout.',
    'Enter or scan your Gift Card information.',
    'WMPC will securely validate the card.',
    'If approved, the eligible purchase amount will be deducted from the card balance.',
  ],
  external_merchant_instructions: 'At participating external websites, select WMPC Gift Card at checkout and follow the merchant\'s WMPC payment instructions.',
  issuer_name: 'WINDELS Marketplace Community (WMPC)',
  support_url: 'https://app.windels.com/support',
  support_text: 'For assistance, visit WMPC Support or contact WMPC Customer Support.',
};

/** Read the admin-configurable policy from platform_settings (with defaults). */
export async function giftCardPolicy(): Promise<GiftCardPolicy> {
  const { getSetting } = await import('./platformSetting.service.js');
  const monthsRow = await getSetting('gift_card_expiration_months');
  const allowNoneRow = await getSetting('gift_card_allow_no_expiration');
  const termsRow = await getSetting('gift_card_terms');
  const monthsVal = (monthsRow?.value as { months?: number | null } | undefined)?.months;
  return {
    ...DEFAULT_POLICY,
    // monthsVal === null is an explicit "no expiration" policy (only valid
    // when allow_no_expiration is enabled — updateGiftCardPolicy enforces).
    expiration_months: monthsVal === null ? null : (typeof monthsVal === 'number' && monthsVal > 0 ? monthsVal : DEFAULT_POLICY.expiration_months),
    allow_no_expiration: allowNoneRow ? Boolean((allowNoneRow.value as { allowed?: boolean })?.allowed) : DEFAULT_POLICY.allow_no_expiration,
    terms: { ...DEFAULT_POLICY.terms, ...((termsRow?.value as Partial<GiftCardPolicy['terms']>) ?? {}) },
  };
}

/** Admin upsert of the expiration/terms policy (audited). */
export async function updateGiftCardPolicy(adminId: number, input: { expiration_months?: number | null; allow_no_expiration?: boolean; terms?: Partial<GiftCardPolicy['terms']> }) {
  const { upsertSetting } = await import('./platformSetting.service.js');
  const policy = await giftCardPolicy();
  const months = input.expiration_months === null ? null : input.expiration_months ?? policy.expiration_months;
  if (months !== null && (!Number.isInteger(months) || months < 1 || months > 240)) {
    throw createError(400, 'INVALID_POLICY', 'expiration_months must be an integer between 1 and 240, or null');
  }
  if (!policy.allow_no_expiration && months === null) {
    throw createError(400, 'INVALID_POLICY', 'A null expiration requires the allow_no_expiration policy to be enabled first');
  }
  await upsertSetting(adminId, 'gift_card_expiration_months', { months }, 'gift_card');
  if (input.allow_no_expiration !== undefined) {
    await upsertSetting(adminId, 'gift_card_allow_no_expiration', { allowed: input.allow_no_expiration }, 'gift_card');
  }
  if (input.terms) {
    const merged = { ...policy.terms, ...input.terms };
    await upsertSetting(adminId, 'gift_card_terms', merged, 'gift_card');
  }
  const { recordAdminAudit } = await import('./adminAudit.service.js');
  await recordAdminAudit(adminId, 'gift_card.policy_updated', 'platform_setting', null, { expiration_months: months, allow_no_expiration: input.allow_no_expiration });
  return giftCardPolicy();
}

/** Expiration date for a card issued NOW, per policy. */
export async function defaultCardExpiration(from: Date = new Date()): Promise<Date | null> {
  const policy = await giftCardPolicy();
  if (policy.expiration_months === null) return null; // only when policy explicitly permits
  const d = new Date(from);
  d.setMonth(d.getMonth() + policy.expiration_months);
  return d;
}

export function generateCardNumber(): string {
  return `WMPC-GC-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

/**
 * QR payload: a SECURE REFERENCE, never the redemption secret. Resolves to
 * the card-identification surface; validation always flows through the
 * authenticated WMPC Gift Card service.
 */
export function cardQrPayload(cardNumber: string): string {
  return `https://app.windels.com/gc/${cardNumber}`;
}

/** Display status for customer-facing surfaces. */
export function cardDisplayStatus(status: string, balance: number, amount: number): string {
  if (status === 'ACTIVE' && balance > 0 && balance < amount) return 'PARTIALLY_REDEEMED';
  if (status === 'ACTIVE' && balance <= 0) return 'BALANCE_EXHAUSTED';
  return status;
}

export async function computeCardBalance(tx: Prisma.TransactionClient, cardId: number): Promise<{ balance: number; redeemed: number } | null> {
  const card = await tx.giftCard.findUnique({ where: { id: cardId } });
  if (!card) return null;
  const reds = await tx.giftCardRedemption.findMany({ where: { card_id: cardId, status: { in: ['COMPLETED', 'PARTIAL'] } } });
  const redeemed = reds.reduce((sum, r) => sum + Number(r.amount), 0);
  return { balance: Math.round((Number(card.amount) - redeemed) * 100) / 100, redeemed: Math.round(redeemed * 100) / 100 };
}

/** Lazy identity backfill for cards minted before this feature shipped. */
async function ensureCardIdentity(tx: Prisma.TransactionClient, card: { id: number; card_number: string | null; issued_at: Date | null; created_at: Date; expires_at: Date | null }): Promise<{ card_number: string; issued_at: Date; expires_at: Date | null }> {
  let cardNumber = card.card_number;
  const issuedAt = card.issued_at ?? card.created_at;
  let expiresAt = card.expires_at;
  if (!cardNumber) {
    cardNumber = generateCardNumber();
    await tx.giftCard.update({ where: { id: card.id }, data: { card_number: cardNumber } });
  }
  if (!card.issued_at) {
    await tx.giftCard.update({ where: { id: card.id }, data: { issued_at: issuedAt } });
  }
  if (!expiresAt) {
    const policy = await giftCardPolicy();
    if (policy.expiration_months !== null) {
      expiresAt = new Date(issuedAt);
      expiresAt.setMonth(expiresAt.getMonth() + policy.expiration_months);
      await tx.giftCard.update({ where: { id: card.id }, data: { expires_at: expiresAt } });
    }
  }
  return { card_number: cardNumber, issued_at: issuedAt, expires_at: expiresAt };
}

/** Full card information block (owner or admin; code revealed only to them). */
export async function getCardInfo(cardId: number, userId?: number, userRole?: string) {
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN';
    if (!isAdmin && (card.owner_id == null || card.owner_id !== userId)) {
      throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the owner may view this card');
    }
    const { card_number, issued_at, expires_at } = await ensureCardIdentity(prisma, {
      id: card.id, card_number: card.card_number, issued_at: card.issued_at, created_at: card.created_at, expires_at: card.expires_at,
    });
    const bal = await computeCardBalance(prisma, card.id);
    if (!bal) throw createError(404, 'NOT_FOUND', 'Card not found');
    const displayStatus = cardDisplayStatus(card.status, bal.balance, Number(card.amount));
    const policy = await giftCardPolicy();
    return {
      id: card.id,
      card_number,
      code: isAdmin || card.owner_id === userId ? card.code : undefined, // authenticated reveal only
      amount: Number(card.amount),
      balance: bal.balance,
      redeemed_amount: bal.redeemed,
      currency: card.currency,
      status: displayStatus,
      raw_status: card.status,
      issued_at,
      expires_at,
      activated_at: card.activated_at,
      redeemed_at: card.redeemed_at,
      qr_payload: cardQrPayload(card_number),
      policy: { issuer_name: policy.issuer_name, support_url: policy.support_url, support_text: policy.support_text, security_warning: policy.security_warning, terms: policy.terms, redemption_instructions: policy.redemption_instructions, external_merchant_instructions: policy.external_merchant_instructions },
    };
  });
}

/** Balance check (§13) — same data without the sensitive code. */
export async function getCardBalance(cardId: number, userId?: number, userRole?: string) {
  const info = await getCardInfo(cardId, userId, userRole);
  const { code: _code, ...rest } = info;
  return rest;
}

/** Transaction history for one card (owner or admin). */
export async function getCardTransactions(cardId: number, userId?: number, userRole?: string) {
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    const isAdmin = userRole === 'ADMIN' || userRole === 'SUPER_ADMIN';
    if (!isAdmin && (card.owner_id == null || card.owner_id !== userId)) {
      throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the owner may view this card');
    }
    const [redemptions, walletSettlements, lifecycle] = await Promise.all([
      prisma.giftCardRedemption.findMany({ where: { card_id: cardId }, orderBy: { created_at: 'desc' }, take: 100 }),
      prisma.giftCardWalletRedemption.findMany({ where: { card_id: cardId }, orderBy: { created_at: 'desc' }, take: 20 }),
      prisma.giftCardLifecycleEvent.findMany({ where: { card_id: cardId }, orderBy: { created_at: 'desc' }, take: 50 }),
    ]);
    return { redemptions, wallet_settlements: walletSettlements, lifecycle_events: lifecycle };
  });
}

/**
 * Expiration sweep: cards whose expiration time has passed transition
 * ACTIVE → EXPIRED, their active merchant authorizations are released
 * (hold returned, ledger + webhook), and the lifecycle is recorded.
 * Every payment path ALSO checks expiration per-request, so a card can
 * never be used during the gap between sweeps (§22).
 */
export async function expireGiftCardsSweep(): Promise<number> {
  const expiredIds: number[] = [];
  const expiredCount = await withTenantContext(getServiceContext('job.giftCardExpiry', { platformRole: 'SUPER_ADMIN' }), async (dbtx) => {
    const prisma = dbtx;
    const expired = await prisma.giftCard.findMany({
      where: { status: 'ACTIVE', expires_at: { not: null, lt: new Date() } },
      take: 200,
    });
    let count = 0;
    for (const card of expired) {
      // Release active merchant holds on the card (no expired card may be
      // captured later — see capturePayment's expiry re-check as well).
      const holds = await prisma.giftCardAuthorization.findMany({
        where: { gift_card_id: card.id, status: 'AUTHORIZED' },
      });
      for (const hold of holds) {
        await prisma.giftCardAuthorization.update({ where: { id: hold.id }, data: { status: 'EXPIRED', voided_at: new Date() } });
        const intent = await prisma.giftCardPaymentIntent.findUnique({ where: { id: hold.intent_id } });
        if (intent && intent.status === 'AUTHORIZED') {
          await prisma.giftCardPaymentIntent.update({ where: { id: intent.id }, data: { status: 'EXPIRED' } });
        }
        // Ledger row for the released hold (the merchant network sweep's
        // EXPIRED handler covers the same pattern; write it here so the
        // gift-card-centric ledger stays complete).
        const redsAgg = await prisma.giftCardRedemption.aggregate({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } }, _sum: { amount: true } });
        const used = Number(redsAgg._sum.amount ?? 0);
        const balance = Math.round((Number(card.amount) - used) * 100) / 100;
        await prisma.giftCardPaymentLedger.create({
          data: withTenantId({
            gift_card_id: card.id,
            merchant_onboarding_id: hold.merchant_onboarding_id,
            intent_id: hold.intent_id,
            amount: Number(hold.amount),
            currency: hold.currency,
            transaction_type: 'EXPIRED',
            previous_balance: balance,
            new_balance: Math.round((balance + Number(hold.amount)) * 100) / 100,
            merchant_reference: intent?.merchant_reference,
            metadata: { reason: 'gift_card_expired' } as Prisma.InputJsonValue,
          }),
        });
      }
      await prisma.giftCard.update({ where: { id: card.id }, data: { status: 'EXPIRED' } });
      await prisma.giftCardLifecycleEvent.create({
        data: withTenantId({ card_id: card.id, event: 'EXPIRED', actor: 'system', metadata: { expires_at: card.expires_at } as Prisma.InputJsonValue }),
      });
      expiredIds.push(card.id);
      count += 1;
    }
    return count;
  });
  // Signed developer webhooks (gift_card.expired) — only after the expiry
  // commits; fan-out is limited to the issuing developer's endpoints.
  if (expiredIds.length) {
    const { dispatchGiftCardEvent } = await import('./giftCardWebhook.service.js');
    for (const cardId of expiredIds) {
      await dispatchGiftCardEvent({ type: 'gift_card.expired', cardId, data: { status: 'EXPIRED' } }).catch(() => undefined);
    }
  }
  return expiredCount;
}

// ============================================================
// Completion modules (session 35, continued)
// PIN activation codes · reload/top-up · expiry reminders ·
// corporate approval + AML/KYC · breakage forecasting.
// ============================================================

// ---- PIN / activation codes (Step 281) ----

const PIN_PATTERN = /^\d{4,6}$/;
export const PIN_FAIL_LOCK_THRESHOLD = 5;

export function generateCardPin(): string {
  return String(crypto.randomInt(1000, 10000)); // 4-digit, crypto-random
}

export function hashCardPin(pin: string): string {
  return crypto.createHash('sha256').update(`wmpc-pin:${String(pin)}`).digest('hex');
}

function pinTimingSafeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a); const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/** Set (or replace) a card's PIN. Owner-only; PIN is never stored plaintext. */
export async function setCardPin(cardId: number, userId: number, newPin: string) {
  const pin = String(newPin ?? '').trim();
  if (!PIN_PATTERN.test(pin)) throw createError(400, 'INVALID_PIN', 'PIN must be 4–6 digits');
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const db = dbtx;
    const card = await db.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    if (card.owner_id == null || card.owner_id !== userId) throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the owner may set the PIN');
    if (card.status === 'REDEEMED' || card.status === 'EXPIRED' || card.status === 'REVOKED') {
      throw createError(400, 'INVALID_TRANSITION', `Cannot set a PIN on a ${card.status} card`);
    }
    await db.giftCard.update({ where: { id: cardId }, data: { pin_hash: hashCardPin(pin), pin_failed_attempts: 0 } });
    await db.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'PIN_SET', actor: String(userId) }) });
    return { ok: true };
  });
}

/** Change the PIN — the current PIN must verify first (failure-counted). */
export async function changeCardPin(cardId: number, userId: number, oldPin: string, newPin: string) {
  await checkCardPin(cardId, oldPin); // counts failures + enforces velocity
  return setCardPin(cardId, userId, newPin);
}

/** Admin PIN reset — new PIN returned ONCE (hash stored), audit-logged. */
export async function resetCardPin(cardId: number, actorId: number) {
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const db = dbtx;
    const card = await db.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    if (card.status === 'REDEEMED' || card.status === 'EXPIRED' || card.status === 'REVOKED') {
      throw createError(400, 'INVALID_TRANSITION', `Cannot reset a PIN on a ${card.status} card`);
    }
    const pin = generateCardPin();
    await db.giftCard.update({ where: { id: cardId }, data: { pin_hash: hashCardPin(pin), pin_failed_attempts: 0 } });
    await db.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'PIN_RESET', actor: String(actorId) }) });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card.pin_reset', 'gift_card', cardId, {});
    return { pin };
  });
}

/**
 * Central PIN gate — called by every redemption path (checkout, first-party
 * redeem, wallet settlement, merchant authorize). PIN-less cards pass
 * through. Failed attempts are recorded in COMMITTED transactions (they
 * must survive the caller's error), and 5 failures suspend the card.
 */
export async function checkCardPin(cardId: number, pin?: string): Promise<void> {
  const card = await withTenantContext(giftCardCardDataContext(), async (dbtx) =>
    dbtx.giftCard.findUnique({ where: { id: cardId } })
  );
  if (!card || !card.pin_hash) return; // no PIN configured — pass
  const presented = String(pin ?? '').trim();
  if (!presented) throw createError(400, 'GIFT_CARD_PIN_REQUIRED', 'This gift card requires its activation PIN');
  if (pinTimingSafeEqual(card.pin_hash, hashCardPin(presented))) return;

  // Committed failure record + velocity guard (survives the caller's rollback).
  await withTenantContext(getServiceContext('giftCardCardData.pinGate'), async (dbtx) => {
    await dbtx.giftCard.updateMany({ where: { id: cardId }, data: { pin_failed_attempts: { increment: 1 } } });
    await dbtx.giftCardRedemptionAttempt.create({ data: withTenantId({ card_id: cardId, success: false, failure_reason: 'PIN_INVALID' }) });
  });
  await withTenantContext(getServiceContext('giftCardCardData.pinGate'), async (dbtx) => {
    const c = await dbtx.giftCard.findUnique({ where: { id: cardId } });
    if (c && c.pin_failed_attempts >= PIN_FAIL_LOCK_THRESHOLD && c.status === 'ACTIVE') {
      await dbtx.giftCard.update({ where: { id: cardId }, data: { status: 'SUSPENDED' } });
      await dbtx.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'SUSPENDED', actor: 'security', metadata: { reason: 'pin_velocity' } as Prisma.InputJsonValue }) });
    }
  });
  throw createError(400, 'GIFT_CARD_PIN_INVALID', 'PIN verification failed');
}

/** Unlock a PIN-velocity suspension (clears the failed counter). */
export async function unlockCardPin(cardId: number, actorId: number) {
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const db = dbtx;
    const card = await db.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    if (card.status === 'SUSPENDED') {
      await db.giftCard.update({ where: { id: cardId }, data: { status: 'ACTIVE', pin_failed_attempts: 0 } });
    } else {
      await db.giftCard.update({ where: { id: cardId }, data: { pin_failed_attempts: 0 } });
    }
    await db.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'UNLOCKED', actor: String(actorId), metadata: { reason: 'pin_velocity_review' } as Prisma.InputJsonValue }) });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card.pin_unlocked', 'gift_card', cardId, {});
    return { ok: true };
  });
}

// ---- Reload / top-up (Step 282) ----

export async function reloadGiftCard(input: {
  cardId: number;
  payerUserId?: number; // owner-funded; absent → platform-funded (admin)
  actorId: number;
  amount: number;
  reason?: string;
  idempotencyKey: string;
  fundingSource: 'USER_WALLET' | 'PLATFORM';
}) {
  const amount = Math.round(input.amount * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Reload amount must be positive');
  const key = String(input.idempotencyKey ?? '').trim();
  if (!key) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'idempotency_key is required');

  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const db = dbtx;
    const replay = await db.giftCardReload.findUnique({ where: { idempotency_key: key } });
    if (replay) {
      if (replay.card_id !== input.cardId) throw createError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key was already used for a different reload');
      return { ...replay, replay: true as const };
    }
    const card = await db.giftCard.findUnique({ where: { id: input.cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    if (['REDEEMED', 'EXPIRED', 'REVOKED'].includes(card.status)) {
      throw createError(400, 'INVALID_TRANSITION', `Cannot reload a ${card.status} card`);
    }
    if (input.fundingSource === 'USER_WALLET') {
      if (card.owner_id == null || card.owner_id !== input.payerUserId) {
        throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the owner may fund a reload');
      }
      if (card.status !== 'ACTIVE') throw createError(400, 'INVALID_TRANSITION', `Cannot reload a ${card.status} card`);
      const { ensureWallet, debitWalletInTx } = await import('./wallet.service.js');
      const wallet = await ensureWallet(input.payerUserId!);
      const reference = `NGRELOAD-${card.id}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      await debitWalletInTx(dbtx, wallet.id, amount, reference, {
        category: 'ADJUSTMENT',
        description: `Gift card reload (${card.code})`,
        relatedEntity: 'gift_card', relatedEntityId: card.id,
        metadata: { reload: true, funding_source: 'USER_WALLET' },
      });
      const ledgerRow = await db.walletLedger.findUnique({ where: { reference } });
      const reload = await db.giftCardReload.create({
        data: withTenantId({ card_id: card.id, amount, funding_source: 'USER_WALLET', payer_user_id: input.payerUserId, wallet_ledger_id: ledgerRow?.id, reference, idempotency_key: key, created_by: input.actorId, reason: input.reason }),
      });
      await db.giftCard.update({
        where: { id: card.id },
        data: { amount: { increment: amount }, reloaded_amount: { increment: amount } },
      });
      await db.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: card.id, event: 'RELOADED', actor: String(input.payerUserId), metadata: { amount, reference, funding_source: 'USER_WALLET' } as Prisma.InputJsonValue }) });
      return { ...reload, replay: false as const };
    }
    // PLATFORM-funded (admin-authorized): no wallet movement; the platform
    // float liability is recorded in the reload ledger + audit trail.
    const reference = `NGRELOAD-${card.id}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const reload = await db.giftCardReload.create({
      data: withTenantId({ card_id: card.id, amount, funding_source: 'PLATFORM', payer_user_id: null, reference, idempotency_key: key, created_by: input.actorId, reason: input.reason }),
    });
    await db.giftCard.update({
      where: { id: card.id },
      data: { amount: { increment: amount }, reloaded_amount: { increment: amount } },
    });
    await db.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: card.id, event: 'RELOADED', actor: String(input.actorId), metadata: { amount, reference, funding_source: 'PLATFORM' } as Prisma.InputJsonValue }) });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(input.actorId, 'gift_card.reloaded', 'gift_card', card.id, { amount, funding_source: 'PLATFORM', reference, reason: input.reason ?? null });
    return { ...reload, replay: false as const };
  });
}

export async function listCardReloads(cardId: number) {
  return withTenantContext(giftCardCardDataContext(), async (dbtx) =>
    dbtx.giftCardReload.findMany({ where: { card_id: cardId }, orderBy: { created_at: 'desc' }, take: 100 })
  );
}

// ---- Expiry reminders (Step 284) ----

/** One notification per card per configured window (guarded claim). */
export async function sendExpiryReminders(now: Date = new Date()): Promise<number> {
  return withTenantContext(getServiceContext('job.giftCardExpiryReminders', { platformRole: 'SUPER_ADMIN' }), async (dbtx) => {
    const db = dbtx;
    const { getSetting } = await import('./platformSetting.service.js');
    const daysRow = await getSetting('gift_card_expiry_reminder_days');
    const days = Number((daysRow?.value as { days?: number } | undefined)?.days ?? 7) || 7;
    const windowEnd = new Date(now.getTime() + days * 86_400_000);
    const due = await db.giftCard.findMany({
      where: { status: 'ACTIVE', owner_id: { not: null }, expires_at: { not: null, gte: now, lte: windowEnd }, expiry_reminder_sent_at: null },
      take: 100,
    });
    let sent = 0;
    for (const card of due) {
      const claimed = await db.giftCard.updateMany({
        where: { id: card.id, expiry_reminder_sent_at: null },
        data: { expiry_reminder_sent_at: now },
      });
      if (claimed.count === 0) continue;
      const expiry = card.expires_at!.toLocaleDateString('en-NG', { year: 'numeric', month: 'long', day: 'numeric' });
      // Delivery is best-effort: a queue/email outage must not fail the sweep
      // (the guarded claim above already de-duplicates the reminder).
      try {
        const { notify } = await import('./notification.service.js');
        await notify(card.owner_id!, {
          type: 'WALLET',
          title: `Your WMPC Gift Card expires ${expiry}`,
          body: `Card ${card.card_number ?? card.code} still holds a balance — redeem it before it expires.`,
          data: { entityType: 'gift_card', entityId: card.id, cardId: card.id },
          channels: ['IN_APP', 'EMAIL'],
        });
        const owner = await db.user.findUnique({ where: { id: card.owner_id! }, select: { email: true } });
        if (owner?.email) {
          const { sendEmail } = await import('../utils/email.js');
          await sendEmail({
            to: owner.email,
            subject: `Your WMPC Gift Card expires ${expiry}`,
            text: `Your WMPC Gift Card (${card.card_number ?? card.code}) expires on ${expiry}. Redeem or use the remaining balance before then.`,
          }).catch(() => undefined);
        }
      } catch (deliveryError) {
        console.warn('[giftCardCardData] expiry reminder delivery failed (best-effort):', (deliveryError as Error).message);
      }
      sent += 1;
    }
    return sent;
  });
}

// ---- Corporate approval workflow + AML/KYC (Steps 285–286) ----

export async function requestCorporateIssuance(input: {
  programId: number;
  amount: number;
  recipientEmail?: string;
  purpose?: string;
  requestedBy: number;
}) {
  const amount = Math.round(input.amount * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Issuance amount must be positive');
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const db = dbtx;
    const program = await db.corporateGiftCardProgram.findUnique({ where: { id: input.programId } });
    if (!program) throw createError(404, 'NOT_FOUND', 'Corporate program not found');
    if (program.status !== 'ACTIVE') throw createError(400, 'INVALID_TRANSITION', `Program is ${program.status}`);
    // AML/KYC gate: cumulative issuance beyond the threshold requires KYC.
    const afterSpend = Math.round((Number(program.spent) + amount) * 100) / 100;
    const threshold = program.aml_threshold != null ? Number(program.aml_threshold) : 5_000_000;
    if (afterSpend > threshold && program.kyc_status !== 'APPROVED') {
      throw createError(400, 'KYC_REQUIRED', `Issuance would exceed the AML threshold of ${threshold} — corporate KYC approval is required`);
    }
    // Budget gate up front (the final claim re-checks under a guard).
    if (afterSpend > Number(program.budget)) {
      throw createError(400, 'BUDGET_EXCEEDED', `Issuance would exceed the program budget of ${Number(program.budget)}`);
    }
    const issuance = await db.giftCardProgramIssuance.create({
      data: withTenantId({ program_id: program.id, amount, recipient_email: input.recipientEmail, purpose: input.purpose, requested_by: input.requestedBy, status: program.requires_approval ? 'PENDING_APPROVAL' : 'PENDING_APPROVAL' }),
    });
    if (!program.requires_approval) {
      return approveCorporateIssuance(issuance.id, input.requestedBy);
    }
    return issuance;
  });
}

export async function approveCorporateIssuance(issuanceId: number, actorId: number) {
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const db = dbtx;
    const issuance = await db.giftCardProgramIssuance.findUnique({ where: { id: issuanceId } });
    if (!issuance) throw createError(404, 'NOT_FOUND', 'Issuance request not found');
    if (!['PENDING_APPROVAL', 'APPROVED'].includes(issuance.status)) {
      throw createError(400, 'INVALID_TRANSITION', `Cannot approve a ${issuance.status} issuance`);
    }
    if (issuance.card_id) return issuance; // already issued — idempotent
    const program = await db.corporateGiftCardProgram.findUnique({ where: { id: issuance.program_id } });
    if (!program || program.status !== 'ACTIVE') throw createError(400, 'INVALID_TRANSITION', 'Program is not active');
    // Guarded budget claim — exactly one winner under concurrency.
    const claimed = await db.corporateGiftCardProgram.updateMany({
      where: { id: program.id, status: 'ACTIVE', budget: { gte: Number(program.spent) + Number(issuance.amount) - 0.001 } },
      data: { spent: { increment: Number(issuance.amount) } },
    });
    if (claimed.count === 0) throw createError(409, 'BUDGET_EXCEEDED', 'Program budget is insufficient after concurrent activity');
    const { generateCardNumber, defaultCardExpiration } = await import('./giftCardCardData.service.js');
    const { generateCardCode, hashGiftCardCode } = await import('./giftCardPlatform.service.js');
    const code = generateCardCode();
    const card = await db.giftCard.create({
      data: withTenantId({
        code, code_hash: hashGiftCardCode(code), card_number: generateCardNumber(),
        issued_at: new Date(), expires_at: await defaultCardExpiration(),
        amount: Number(issuance.amount), currency: 'NGN',
        status: 'ACTIVE', recipient_email: issuance.recipient_email, activated_at: new Date(),
      }),
    });
    await db.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: card.id, event: 'GENERATED', actor: 'system', metadata: { corporate_program: program.id, issuance_id: issuance.id } as Prisma.InputJsonValue }) });
    await db.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: card.id, event: 'ACTIVATED', actor: 'system', metadata: { corporate_program: program.id } as Prisma.InputJsonValue }) });
    const updated = await db.giftCardProgramIssuance.update({
      where: { id: issuanceId },
      data: { status: 'ISSUED', card_id: card.id, approved_by: actorId, approved_at: new Date() },
    });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card.corporate_issuance_approved', 'gift_card_program_issuance', issuanceId, { program_id: program.id, card_id: card.id, amount: Number(issuance.amount) });
    return { ...updated, card_code: code };
  });
}

export async function rejectCorporateIssuance(issuanceId: number, actorId: number, reason?: string) {
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const db = dbtx;
    const issuance = await db.giftCardProgramIssuance.findUnique({ where: { id: issuanceId } });
    if (!issuance) throw createError(404, 'NOT_FOUND', 'Issuance request not found');
    if (issuance.status !== 'PENDING_APPROVAL') throw createError(400, 'INVALID_TRANSITION', `Cannot reject a ${issuance.status} issuance`);
    const updated = await db.giftCardProgramIssuance.update({
      where: { id: issuanceId },
      data: { status: 'REJECTED', rejection_reason: reason, approved_by: actorId, approved_at: new Date() },
    });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card.corporate_issuance_rejected', 'gift_card_program_issuance', issuanceId, { reason: reason ?? null });
    return updated;
  });
}

export async function listProgramIssuances(programId?: number, status?: string) {
  return withTenantContext(giftCardCardDataContext(), async (dbtx) =>
    dbtx.giftCardProgramIssuance.findMany({
      where: { ...(programId ? { program_id: programId } : {}), ...(status ? { status } : {}) },
      orderBy: { created_at: 'desc' },
      take: 200,
    })
  );
}

export async function setProgramKycStatus(programId: number, kycStatus: string, actorId: number) {
  if (!['NOT_REQUIRED', 'PENDING', 'APPROVED'].includes(kycStatus)) throw createError(400, 'INVALID_STATUS', 'kycStatus must be NOT_REQUIRED|PENDING|APPROVED');
  return withTenantContext(getServiceContext('giftCardCardData.service'), async (dbtx) => {
    const db = dbtx;
    const program = await db.corporateGiftCardProgram.findUnique({ where: { id: programId } });
    if (!program) throw createError(404, 'NOT_FOUND', 'Corporate program not found');
    const updated = await db.corporateGiftCardProgram.update({ where: { id: programId }, data: { kyc_status: kycStatus } });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card.program_kyc_updated', 'corporate_gift_card_program', programId, { kyc_status: kycStatus });
    return updated;
  });
}

// ---- Breakage forecasting (Step 288) ----

/**
 * Deterministic unused-balance forecast. Per active card, the probability of
 * future redemption decays with age against the platform's observed
 * redemption rate; breakage = Σ balance × P(never redeemed). Snapshot rows
 * are persisted for reporting.
 */
export async function forecastGiftCardBreakage(period?: string): Promise<{ period: string; total_outstanding: number; expected_redemptions: number; forecast_breakage: number; redemption_rate_assumption: number; card_count: number }> {
  return withTenantContext(giftCardCardDataContext(), async (dbtx) => {
    const db = dbtx;
    const cards = await db.giftCard.findMany({ where: { status: 'ACTIVE' }, take: 50_000 });
    const analytics = await db.giftCardAnalytics.findMany({ orderBy: { created_at: 'desc' }, take: 12 });
    const issuedTotal = analytics.reduce((s, a) => s + a.issued, 0);
    const redeemedTotal = analytics.reduce((s, a) => s + a.redeemed, 0);
    const observedRate = issuedTotal > 0 ? Math.min(1, Math.max(0.05, redeemedTotal / issuedTotal)) : 0.8;
    const DECAY_PER_DAY = 0.0025;
    let outstanding = 0; let expected = 0; let count = 0;
    for (const card of cards) {
      const reds = await db.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
      const used = reds.reduce((s, r) => s + Number(r.amount), 0);
      const balance = Math.round((Number(card.amount) - used) * 100) / 100;
      if (balance <= 0) continue;
      const ageDays = Math.max(0, (Date.now() - card.created_at.getTime()) / 86_400_000);
      const pRedeem = Math.max(0.05, observedRate - ageDays * DECAY_PER_DAY);
      outstanding += balance;
      expected += balance * pRedeem;
      count += 1;
    }
    const snapshot = {
      period: period ?? new Date().toISOString().slice(0, 7),
      total_outstanding: Math.round(outstanding * 100) / 100,
      expected_redemptions: Math.round(expected * 100) / 100,
      forecast_breakage: Math.round(Math.max(0, outstanding - expected) * 100) / 100,
      redemption_rate_assumption: Math.round(observedRate * 10000) / 10000,
      card_count: count,
    };
    await db.giftCardBreakageForecast.create({ data: withTenantId(snapshot) });
    return snapshot;
  });
}

export async function listBreakageForecasts() {
  return withTenantContext(giftCardCardDataContext(), async (dbtx) =>
    dbtx.giftCardBreakageForecast.findMany({ orderBy: { created_at: 'desc' }, take: 24 })
  );
}

// ---- Barcode / NFC / scan redemption (Step 281) ----

/**
 * Machine-readable references. QR, barcode AND NFC all encode the SAME
 * secure reference — the public card serial — never the redemption secret.
 * NFC tags carry the identical payload as an NDEF URI record.
 */
export function cardBarcodePayload(cardNumber: string): string {
  return cardNumber; // Code128 of the public serial
}

export function cardNfcPayload(cardNumber: string): string {
  return `https://app.windels.com/gc/${cardNumber}`; // NDEF URI record
}

/** Code128 barcode PNG for a card (owner/admin authenticated). */
export async function getCardBarcodePng(cardId: number, userId?: number, userRole?: string): Promise<Buffer> {
  const info = await getCardInfo(cardId, userId, userRole);
  const bwipjs = await import('bwip-js');
  return bwipjs.toBuffer({
    bcid: 'code128',
    text: cardBarcodePayload(info.card_number),
    scale: 3,
    height: 12,
    includetext: true,
    textxalign: 'center',
  });
}

/**
 * Scan redemption: a scanned QR/barcode/NFC reference resolves to the card.
 * Owners get their card summary (balance/status — never the secret code) for
 * checkout apply; validation always flows through the authenticated service.
 */
export async function resolveScannedCard(ref: string, userId: number) {
  const scanned = String(ref ?? '').trim();
  if (!scanned) throw createError(400, 'SCAN_REF_REQUIRED', 'A scanned card reference is required');
  const serial = scanned.startsWith('https://app.windels.com/gc/') ? scanned.slice('https://app.windels.com/gc/'.length) : scanned;
  return withTenantContext(giftCardCardDataContext(), async (dbtx) => {
    const db = dbtx;
    const card = await db.giftCard.findFirst({ where: { card_number: serial } });
    if (!card) throw createError(404, 'CARD_NOT_FOUND', 'No WMPC Gift Card matches this reference');
    if (card.owner_id == null || card.owner_id !== userId) {
      throw createError(403, 'GIFT_CARD_OWNERSHIP', 'This card belongs to another account');
    }
    const bal = await computeCardBalance(db, card.id);
    return {
      id: card.id,
      card_number: card.card_number,
      status: cardDisplayStatus(card.status, bal?.balance ?? 0, Number(card.amount)),
      balance: bal?.balance ?? 0,
      amount: Number(card.amount),
      currency: card.currency,
      expires_at: card.expires_at,
      // The full redemption code is NEVER returned from a scan — the
      // checkout applies it server-side after explicit user confirmation.
    };
  });
}
