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
  return withTenantContext(getServiceContext('job.giftCardExpiry', { platformRole: 'SUPER_ADMIN' }), async (dbtx) => {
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
      count += 1;
    }
    return count;
  });
}
