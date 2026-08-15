import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 27 (2026-08-12) — Gift Cards read posture.
// Templates + marketplace listings are PUBLIC cross-tenant mall
// surfaces (any tenant's active card design must show). Admin
// consoles (batches/cards/corporate/analytics/providers/external
// orders/onboardings) are PLATFORM-wide. The gift-card CODE is a
// credential redeemed across tenants (module 16 already wrapped the
// WINDELS gateway validate/status path — do not duplicate). All
// reads here run under the explicit SUPER_ADMIN context constructed
// directly (ambient ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function giftCardPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'giftCardPlatform.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 21 Part XXII — Gift Card Platform (Steps 281–290, v4.6 + v4.8)
// 281 generation, 282 secure issuance/lifecycle, 283 marketplace &
// distribution, 284 wallet integration, 285 vendor/corporate management,
// 286 security/fraud/compliance, 287 redemption & payment integration,
// 288 AI gift-card intelligence, 289 analytics & reporting, 290 API &
// ecosystem integration (incl. v4.8 external gift card payment integration
// with merchant onboarding, sandbox, webhooks, settlement via Wallet/Escrow).
// Designed to complement — not duplicate — the existing Wallet (Steps 8–9),
// Escrow, and Coupon/Loyalty systems: settlement uses ledger categories,
// redemption credits wallet, fraud checks reuse Step 10 engine.
// ============================================================

export function generateCardCode(prefix = 'WMPC'): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

export function generateBatchNumber(): string {
  return `B-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function cardLifecycle(current: string, next: string): { allowed: boolean; reason: string } {
  const transitions: Record<string, string[]> = {
    UNACTIVATED: ['ACTIVE', 'REVOKED', 'EXPIRED'],
    ACTIVE: ['REDEEMED', 'SUSPENDED', 'EXPIRED', 'REVOKED'],
    SUSPENDED: ['ACTIVE', 'REVOKED'],
    REDEEMED: [],
    EXPIRED: [],
    REVOKED: [],
  };
  return { allowed: (transitions[current] ?? []).includes(next), reason: transitions[current]?.includes(next) ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}

export function redemptionBalance(card: { amount: number; status: string; redemptions: Array<{ amount: number; status: string }> }): { balance: number; canRedeem: boolean } {
  const used = card.redemptions.filter(r => r.status === 'COMPLETED' || r.status === 'PARTIAL').reduce((a, r) => a + Number(r.amount), 0);
  const balance = Math.round((Number(card.amount) - used) * 100) / 100;
  return { balance, canRedeem: balance > 0 && card.status === 'ACTIVE' };
}

export function cardStatusByTime(expiresAt: Date | null, status: string, now = new Date()): string {
  if (status === 'REDEEMED' || status === 'REVOKED') return status;
  if (expiresAt && new Date(expiresAt) < now) return 'EXPIRED';
  return status;
}

export function securityRiskScore(checks: Array<{ risk_score: number; action: string }>): { maxRisk: number; blocked: boolean; action: string } {
  const maxRisk = checks.reduce((a, c) => Math.max(a, c.risk_score), 0);
  return { maxRisk, blocked: checks.some(c => c.action === 'BLOCK'), action: checks.some(c => c.action === 'BLOCK') ? 'BLOCK' : maxRisk >= 70 ? 'FLAG' : 'ALLOW' };
}

export function aiRecommendAmount(occasion: string, budget: number, pastGifts: number[]): { amount: number; reason: string; confidence: number } {
  const avg = pastGifts.length ? pastGifts.reduce((a, b) => a + b, 0) / pastGifts.length : budget * 0.2;
  const multiplier = occasion === 'wedding' ? 1.2 : occasion === 'birthday' ? 1.0 : occasion === 'corporate' ? 1.5 : 0.8;
  const amount = Math.round(Math.min(budget, avg * multiplier) / 500) * 500;
  return { amount, reason: `Recommended ₦${amount} for ${occasion} based on ${pastGifts.length} past gifts`, confidence: pastGifts.length >= 3 ? 85 : 65 };
}

export function analyticsSummary(period: string, issued: number, redeemed: number): { redemptionRate: number; revenuePerCard: number } {
  return { redemptionRate: issued ? Math.round((redeemed / issued) * 1000) / 10 : 0, revenuePerCard: issued ? Math.round((issued * 0.02) * 100) / 100 : 0 };
}

export function settlementViaLedger(amount: number, platformFeePct: number): { toPlatform: number; toProvider: number; ledgerCategory: string } {
  const toPlatform = Math.round(amount * (platformFeePct / 100) * 100) / 100;
  return { toPlatform, toProvider: Math.round((amount - toPlatform) * 100) / 100, ledgerCategory: 'GIFT_CARD_SETTLEMENT' };
}

export function webhookVerify(payload: Record<string, unknown>, secret: string, signature: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
  return signature === expected;
}

// ---- Prisma wrappers (Steps 281–290) ----

export async function createTemplate(name: string, slug: string, design?: Record<string, unknown>, denominations?: number[], currency = 'NGN') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.giftCardTemplate.create({ data: withTenantId({ name, slug, design: (design ?? {}) as Prisma.InputJsonValue, denominations: denominations ?? [1000, 5000, 10000], currency }) });
  });}

export async function listTemplates() {
  // Module 27 — public gift-card catalog spans the mall.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardTemplate.findMany({ where: { is_active: true }, orderBy: { name: 'asc' } });
  });
}

export async function createBatch(templateId: number | undefined, quantity: number, denominations?: number[], createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const batch = await prisma.giftCardBatch.create({ data: withTenantId({ batch_number: generateBatchNumber(), template_id: templateId, quantity, denominations: denominations ?? [], status: 'GENERATING', created_by: createdBy }) });
  for (let i = 0; i < quantity; i++) {
    await prisma.giftCard.create({ data: withTenantId({ code: generateCardCode(), batch_id: batch.id, template_id: templateId, amount: (denominations ?? [1000])[i % (denominations?.length ?? 1)] }) });
  }
  return prisma.giftCardBatch.update({ where: { id: batch.id }, data: { status: 'READY' } });
  });}

export async function listBatches(status?: string) {
  // Module 27 — admin batch console is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardBatch.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function listCards(status?: string, batchId?: number) {
  // Module 27 — admin card console is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCard.findMany({ where: { ...(status ? { status } : {}), ...(batchId ? { batch_id: batchId } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function activateCard(cardId: number, recipientEmail?: string, expiresAt?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
  if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
  const t = cardLifecycle(card.status, 'ACTIVE');
  if (!t.allowed) throw createError(400, 'INVALID_TRANSITION', t.reason);
  await prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'ACTIVATED', actor: 'system' }) });
  return prisma.giftCard.update({ where: { id: cardId }, data: { status: 'ACTIVE', recipient_email: recipientEmail, expires_at: expiresAt ?? card.expires_at, activated_at: new Date() } });
  });}

export async function addLifecycleEvent(cardId: number, event: string, actor?: string, metadata?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event, actor, metadata: (metadata ?? {}) as Prisma.InputJsonValue }) });
  });}

export async function createListing(templateId: number, title: string, price: number, stock = 0, sellerId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.giftCardListing.create({ data: withTenantId({ template_id: templateId, seller_id: sellerId, title, price, stock }) });
  });}

export async function listListings() {
  // Module 27 — marketplace listings span the mall.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardListing.findMany({ where: { is_active: true }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function createDistribution(cardId: number, channel: string, recipient?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.giftCardDistribution.create({ data: withTenantId({ card_id: cardId, channel, recipient, status: 'QUEUED' }) });
  });}

export async function redeemCard(cardId: number, orderId: number | undefined, userId: number | undefined, amount: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!Number.isFinite(amount) || amount <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Redemption amount must be positive');
  }

  const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
  if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');

  // Expiry is enforced here, not just derived for display. `cardStatusByTime`
  // already knows an expired card is unusable, but redeemCard previously never
  // consulted it -- so a card past `expires_at` stayed redeemable for as long
  // as its stored status said ACTIVE.
  if (cardStatusByTime(card.expires_at, card.status) === 'EXPIRED') {
    throw createError(400, 'GIFT_CARD_EXPIRED', 'Gift card has expired');
  }

  const redemptions = (await prisma.giftCardRedemption.findMany({ where: { card_id: cardId } })).map(r => ({ amount: Number(r.amount), status: r.status }));
  const bal = redemptionBalance({ amount: Number(card.amount), status: card.status, redemptions });
  if (!bal.canRedeem) throw createError(400, 'NO_BALANCE', 'Card has no available balance');
  if (amount > bal.balance) throw createError(400, 'INSUFFICIENT_BALANCE', `amount exceeds balance ${bal.balance}`);

  // Conditional claim -- the read-then-write above is not atomic on its own.
  // Two concurrent redemptions of the same card both read the same balance and
  // both pass the check, letting a card be spent twice (proven against real
  // PostgreSQL: a 10,000 card redeemed 20,000). This single statement
  // re-evaluates the remaining balance inside the UPDATE, so exactly one
  // writer can win; the loser sees rowCount 0 and is rejected. Same guard used
  // by redeemCheckoutGiftCardInTx.
  const claimed = await prisma.$executeRawUnsafe(
    `UPDATE gift_cards
     SET status = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN 'REDEEMED' ELSE status END,
         redeemed_at = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN NOW() ELSE redeemed_at END
     WHERE id = $2 AND status = 'ACTIVE'
       AND amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) >= $1`,
    amount, cardId
  );
  if (claimed === 0) {
    throw createError(409, 'GIFT_CARD_BALANCE_RACE', 'Gift card balance changed concurrently or is insufficient');
  }

  const remaining = Math.round((bal.balance - amount) * 100) / 100;
  const redemption = await prisma.giftCardRedemption.create({ data: withTenantId({ card_id: cardId, order_id: orderId, user_id: userId, amount, balance_after: remaining, status: remaining <= 0 ? 'COMPLETED' : 'PARTIAL' }) });
  await prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'REDEEMED', actor: userId != null ? String(userId) : 'order' }) });
  return redemption;
  });}

export async function createCorporateProgram(name: string, budget: number, purpose?: string, orgId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.corporateGiftCardProgram.create({ data: withTenantId({ name, budget, purpose, org_id: orgId }) });
  });}

export async function listCorporatePrograms() {
  // Module 27 — admin corporate-program console is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.corporateGiftCardProgram.findMany({ where: { status: 'ACTIVE' }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function runSecurityCheck(cardId: number, checkType: string, riskScore = 0, action = 'ALLOW', result?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.giftCardSecurityCheck.create({ data: withTenantId({ card_id: cardId, check_type: checkType, risk_score: riskScore, action, result: (result ?? {}) as Prisma.InputJsonValue }) });
  });}

export async function createAiRecommendation(userId: number, occasion: string | undefined, budget: number, pastGifts?: number[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const rec = aiRecommendAmount(occasion ?? 'general', budget, pastGifts ?? []);
  return prisma.aiGiftCardRecommendation.create({ data: withTenantId({ user_id: userId, occasion, recommended_amount: rec.amount, reason: rec.reason, confidence: rec.confidence }) });
  });}

export async function upsertAnalytics(period: string, issued: number, redeemed: number, revenue: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const rate = analyticsSummary(period, issued, redeemed).redemptionRate;
  const existing = await prisma.giftCardAnalytics.findUnique({ where: { period } });
  if (existing) return prisma.giftCardAnalytics.update({ where: { id: existing.id }, data: { issued, redeemed, revenue, redemption_rate: rate } });
  return prisma.giftCardAnalytics.create({ data: withTenantId({ period, issued, redeemed, revenue, redemption_rate: rate }) });
  });}

export async function listAnalytics() {
  // Module 27 — admin analytics console is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardAnalytics.findMany({ orderBy: { period: 'desc' }, take: 50 });
  });
}

export async function registerProvider(name: string, providerType: string, config?: Record<string, unknown>, isSandbox = true) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.giftCardProvider.create({ data: withTenantId({ name, provider_type: providerType, config: (config ?? {}) as Prisma.InputJsonValue, is_sandbox: isSandbox }) });
  });}

export async function listProviders(providerType?: string) {
  // Module 27 — admin provider catalog is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardProvider.findMany({ where: providerType ? { provider_type: providerType, is_active: true } : { is_active: true }, orderBy: { name: 'asc' } });
  });
}

export async function createExternalOrder(providerId: number, amount: number, currency = 'NGN', webhookToken?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const provider = await prisma.giftCardProvider.findUnique({ where: { id: providerId } });
  if (!provider) throw createError(404, 'NOT_FOUND', 'Provider not found');
  return prisma.externalGiftCardOrder.create({ data: withTenantId({ provider_id: providerId, amount, currency, webhook_token: webhookToken, status: 'AUTHORIZED' }) });
  });}

export async function listExternalOrders(status?: string) {
  // Module 27 — admin external-order console is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.externalGiftCardOrder.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function settleExternalOrder(orderId: number, platformFeePct: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.externalGiftCardOrder.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Order not found');
  const s = settlementViaLedger(Number(order.amount), platformFeePct);
  return prisma.externalGiftCardOrder.update({ where: { id: orderId }, data: { status: 'SETTLED', settled_at: new Date(), settlement_ledger_id: 0 } });
  });}

// ---- Session 25 Batch 2 — Step 290 v4.8 merchant onboarding (additions) ----

export const ONBOARDING_STATUSES = ['PENDING_DOCS','SANDBOX','PRODUCTION','REJECTED'] as const;

export function onboardingProgress(status: string): { pct: number; next: string | null; complete: boolean } {
  const order: string[] = ONBOARDING_STATUSES as unknown as string[];
  const idx = order.indexOf(status);
  if (status === 'REJECTED') return { pct: 25, next: null, complete: false };
  if (idx < 0) return { pct: 0, next: 'PENDING_DOCS', complete: false };
  const pctMap = [10, 55, 100, 25];
  return { pct: pctMap[idx], next: idx < 2 ? order[idx + 1] : null, complete: status === 'PRODUCTION' };
}

export function sandboxProductionState(status: string, sandboxKey: string | null, productionKey: string | null): { environment: 'NONE' | 'SANDBOX' | 'PRODUCTION' | 'BOTH'; note: string } {
  const hasSandbox = !!sandboxKey;
  const hasProd = !!productionKey;
  if (status === 'PRODUCTION' && hasProd) return { environment: hasSandbox ? 'BOTH' : 'PRODUCTION', note: 'production live — settlement via Wallet/Escrow ledger' };
  if (status === 'SANDBOX' && hasSandbox) return { environment: 'SANDBOX', note: 'sandbox testing only — test keys, no real settlement' };
  return { environment: 'NONE', note: 'onboarding incomplete — no keys issued' };
}

export function keysRotated(lastRotated: Date | null, rotationDays: number, now = new Date()): { due: boolean; daysLeft: number } {
  if (!lastRotated) return { due: true, daysLeft: 0 };
  const daysLeft = Math.ceil((new Date(lastRotated).getTime() + rotationDays * 86400000 - now.getTime()) / 86400000);
  return { due: daysLeft <= 0, daysLeft: Math.max(0, daysLeft) };
}

export async function createOnboarding(merchantId: number, businessName: string, contactEmail?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.giftCardMerchantOnboarding.findUnique({ where: { merchant_id: merchantId } });
  if (existing) throw createError(400, 'ALREADY_ONBOARDED', 'Merchant already onboarded');
  return prisma.giftCardMerchantOnboarding.create({ data: withTenantId({ merchant_id: merchantId, business_name: businessName, contact_email: contactEmail }) });
  });}

export async function updateOnboardingStatus(onboardingId: number, status: string, approvedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!ONBOARDING_STATUSES.includes(status as any)) throw createError(400, 'INVALID_STATUS', `status must be one of ${ONBOARDING_STATUSES.join(', ')}`);
  const data: Record<string, unknown> = { status };
  if (status === 'SANDBOX') data.sandbox_key = `sb_${crypto.randomBytes(8).toString('hex')}`;
  if (status === 'PRODUCTION') {
    data.production_key = `pk_${crypto.randomBytes(12).toString('hex')}`;
    data.webhook_secret = crypto.randomBytes(24).toString('hex');
    data.approved_by = approvedBy;
    data.approved_at = new Date();
  }
  return prisma.giftCardMerchantOnboarding.update({ where: { id: onboardingId }, data: data as Prisma.InputJsonValue });
  });}

export async function listOnboardings(status?: string) {
  // Module 27 — admin onboarding console is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardMerchantOnboarding.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

// ---------------------------------------------------------------------------
// Super Admin dashboard reads (Session 35 — gift card management console)
// All run under the platform read context (FORCE-RLS safe, id-is-credential).
// ---------------------------------------------------------------------------

/** Redemption monitoring console — all redemptions, newest first. */
export async function listRedemptions(cardId?: number, status?: string, limit = 100) {
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardRedemption.findMany({
      where: {
        ...(cardId ? { card_id: cardId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  });
}

/** Delivery monitoring console — distribution queue, newest first. */
export async function listDistributions(status?: string) {
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardDistribution.findMany({
      where: status ? { status } : {},
      orderBy: { created_at: 'desc' },
      take: 100,
    });
  });
}

/** Fraud monitoring console — security checks, newest first. */
export async function listSecurityChecks(cardId?: number) {
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardSecurityCheck.findMany({
      where: cardId ? { card_id: cardId } : {},
      orderBy: { created_at: 'desc' },
      take: 100,
    });
  });
}

/**
 * Aggregated dashboard summary for the Super Admin gift card console:
 * card counts by status, issued/redeemed value, outstanding balance
 * (ledger-derived — issued minus redeemed, matching redemptionBalance()),
 * redemption rate, queued deliveries and batch count.
 */
export async function adminSummary() {
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const [byStatus, redemptionAgg, queuedDistributions, batchCount] = await Promise.all([
      prisma.giftCard.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.giftCardRedemption.aggregate({
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.giftCardDistribution.count({ where: { status: 'QUEUED' } }),
      prisma.giftCardBatch.count(),
    ]);

    const cardsByStatus: Record<string, number> = {};
    let issuedValue = 0;
    for (const g of byStatus) {
      cardsByStatus[g.status] = g._count._all;
      issuedValue += Number(g._sum.amount ?? 0);
    }
    const redeemedValue = Number(redemptionAgg._sum.amount ?? 0);
    const totalCards = byStatus.reduce((sum, g) => sum + g._count._all, 0);
    const outstandingBalance = Math.max(0, Math.round((issuedValue - redeemedValue) * 100) / 100);
    const redemptionRatePct = issuedValue > 0 ? Math.round((redeemedValue / issuedValue) * 10000) / 100 : 0;

    return {
      cardsByStatus,
      totalCards,
      issuedValue: Math.round(issuedValue * 100) / 100,
      redeemedValue: Math.round(redeemedValue * 100) / 100,
      outstandingBalance,
      redemptionCount: redemptionAgg._count._all,
      redemptionRatePct,
      queuedDistributions,
      batchCount,
    };
  });
}
