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

/** Unique transaction reference for every successful financial operation. */
export function generateRedemptionReference(): string {
  return `WGC-R-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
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

function assertBatchInput(quantity: number, denominations: number[] | undefined) {
  // Service-level guard: callers other than the admin console (scripts,
  // internal jobs, future surfaces) must not be able to mint an unbounded or
  // empty batch. Mirrors the controller schema so direct service use is safe.
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5000) {
    throw createError(400, 'INVALID_BATCH_QUANTITY', 'quantity must be an integer between 1 and 5000');
  }
  if (denominations !== undefined) {
    if (!Array.isArray(denominations) || denominations.length === 0) {
      throw createError(400, 'INVALID_BATCH_DENOMINATIONS', 'denominations must contain at least one amount');
    }
    if (denominations.some((value) => !Number.isFinite(value) || value <= 0)) {
      throw createError(400, 'INVALID_BATCH_DENOMINATIONS', 'every denomination must be a positive number');
    }
  }
}

export async function createBatch(templateId: number | undefined, quantity: number, denominations?: number[], createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  assertBatchInput(quantity, denominations);
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  // A batch pointing at a template that does not exist used to be accepted
  // and produced cards whose design could never be resolved.
  if (templateId !== undefined && templateId !== null) {
    const template = await prisma.giftCardTemplate.findUnique({ where: { id: templateId } });
    if (!template) throw createError(404, 'TEMPLATE_NOT_FOUND', 'Gift card template not found');
  }

  const batch = await prisma.giftCardBatch.create({ data: withTenantId({ batch_number: generateBatchNumber(), template_id: templateId, quantity, denominations: denominations ?? [], status: 'GENERATING', created_by: createdBy }) });
  const { generateCardNumber } = await import('./giftCardCardData.service.js');
  const amounts = denominations && denominations.length > 0 ? denominations : [1000];
  const issuedAt = new Date();
  // Single multi-row insert instead of N round-trips: keeping the whole
  // generation in one statement avoids hitting the transaction timeout for
  // legitimately large (but in-range) batches.
  await prisma.giftCard.createMany({
    data: Array.from({ length: quantity }, (_, i) => {
      const code = generateCardCode();
      return withTenantId({ code, code_hash: hashGiftCardCode(code), card_number: generateCardNumber(), issued_at: issuedAt, batch_id: batch.id, template_id: templateId, amount: amounts[i % amounts.length] });
    }),
  });
  return prisma.giftCardBatch.update({ where: { id: batch.id }, data: { status: 'READY' } });
  });}

export async function listBatches(status?: string) {
  // Module 27 — admin batch console is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardBatch.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function listCards(status?: string, batchId?: number, ownerId?: number, search?: string) {
  // Module 27 — admin card console is platform-wide.
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCard.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(batchId ? { batch_id: batchId } : {}),
        ...(ownerId ? { owner_id: ownerId } : {}),
        ...(search ? { OR: [{ code: { contains: search, mode: 'insensitive' as const } }, { recipient_email: { contains: search, mode: 'insensitive' as const } }] } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 100,
      // Never ship the credential hashes to the browser: pin_hash guards a
      // 4-digit PIN and would be trivially reversible offline.
      omit: { code_hash: true, pin_hash: true },
    });
  });
}

export async function activateCard(cardId: number, ownerId?: number, recipientEmail?: string, expiresAt?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
  if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
  const t = cardLifecycle(card.status, 'ACTIVE');
  if (!t.allowed) throw createError(400, 'INVALID_TRANSITION', t.reason);
  // Expiration policy: activation stamps the expiration date when the card
  // was minted without one (policy-controlled; see giftCardCardData).
  let finalExpiresAt = expiresAt ?? card.expires_at;
  let issuedAt = card.issued_at;
  if (!finalExpiresAt) {
    const { defaultCardExpiration } = await import('./giftCardCardData.service.js');
    finalExpiresAt = await defaultCardExpiration(issuedAt ?? new Date());
  }
  if (!issuedAt) issuedAt = new Date();
  await prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'ACTIVATED', actor: ownerId ? `user:${ownerId}` : 'system' }) });
  return prisma.giftCard.update({
    where: { id: cardId },
    data: {
      status: 'ACTIVE',
      owner_id: ownerId ?? card.owner_id,
      recipient_email: recipientEmail,
      issued_at: issuedAt,
      expires_at: finalExpiresAt,
      activated_at: new Date(),
    },
  });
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

export async function redeemCard(
  cardId: number,
  orderId: number | undefined,
  userId: number | undefined,
  amount: number,
  pin?: string,
  // Developer API provenance: the credential performing the redemption is
  // stamped on the authoritative row so reversals can be authorized later.
  opts: { apiKeyId?: number } = {},
) {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Redemption amount must be positive');
  }

  type Failure = { reason: string; code: string; message: string };
  type Outcome =
    | { kind: 'failure'; failure: Failure }
    | { kind: 'success'; redemption: { id: number; status: string; reference: string; balance_after: number } };

  // The mutation transaction: validate + conditional claim + redemption. A
  // thrown error here rolls the transaction back, so failure EVIDENCE
  // (attempt rows, velocity suspension) is recorded AFTER this tx commits —
  // see the failure branch below. Success attempts live inside the tx.
  const outcome: Outcome = await withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  // Serialize claims PER CARD before any balance read: under READ COMMITTED,
  // the conditional-claim UPDATE's balance subquery re-checks with its original
  // statement snapshot (EvalPlanQual), which cannot see a concurrent winner's
  // not-yet-committed redemption row. Locking the card row first forces later
  // claimants' statements to start after the winner commits, so their balance
  // snapshot is correct. Without this, two concurrent redemptions could both
  // pass the claim and overspend.
  await prisma.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', cardId);

  const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
  if (!card) {
    return { kind: 'failure', failure: { reason: 'NOT_FOUND', code: 'NOT_FOUND', message: 'Card not found' } } as Outcome;
  }

  // Ownership/authorization (first-party enforcement): an owned card can only
  // be redeemed by its owner. The code alone is NOT the authorization for an
  // assigned card.
  if (card.owner_id != null && (userId == null || card.owner_id !== userId)) {
    return { kind: 'failure', failure: { reason: 'OWNERSHIP', code: 'GIFT_CARD_OWNERSHIP', message: 'This gift card belongs to another account' } } as Outcome;
  }

  // PIN gate — committed failure recording happens inside checkCardPin.
  try {
    const { checkCardPin } = await import('./giftCardCardData.service.js');
    await checkCardPin(cardId, pin);
  } catch (e) {
    const code = (e as { code?: string }).code ?? 'GIFT_CARD_PIN_INVALID';
    return { kind: 'failure', failure: { reason: code, code, message: (e as Error).message } } as Outcome;
  }

  // Expiry is enforced here, not just derived for display.
  if (cardStatusByTime(card.expires_at, card.status) === 'EXPIRED') {
    return { kind: 'failure', failure: { reason: 'EXPIRED', code: 'GIFT_CARD_EXPIRED', message: 'Gift card has expired' } } as Outcome;
  }

  const redemptions = (await prisma.giftCardRedemption.findMany({ where: { card_id: cardId } })).map(r => ({ amount: Number(r.amount), status: r.status }));
  const bal = redemptionBalance({ amount: Number(card.amount), status: card.status, redemptions });
  if (!bal.canRedeem) {
    return { kind: 'failure', failure: { reason: card.status === 'SUSPENDED' ? 'SUSPENDED' : 'NO_BALANCE', code: 'NO_BALANCE', message: 'Card has no available balance' } } as Outcome;
  }
  if (amount > bal.balance) {
    return { kind: 'failure', failure: { reason: 'INSUFFICIENT_BALANCE', code: 'INSUFFICIENT_BALANCE', message: `amount exceeds balance ${bal.balance}` } } as Outcome;
  }

  // Conditional claim -- the read-then-write above is not atomic on its own.
  // This single statement re-evaluates the remaining balance inside the
  // UPDATE, so exactly one concurrent writer can win; the loser sees
  // rowCount 0. Same guard used by redeemCheckoutGiftCardInTx.
  const claimed = await prisma.$executeRawUnsafe(
    `UPDATE gift_cards
     SET status = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN 'REDEEMED' ELSE status END,
         redeemed_at = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN NOW() ELSE redeemed_at END
     WHERE id = $2 AND status = 'ACTIVE'
       AND amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) >= $1`,
    amount, cardId
  );
  if (claimed === 0) {
    return { kind: 'failure', failure: { reason: 'BALANCE_RACE', code: 'GIFT_CARD_BALANCE_RACE', message: 'Gift card balance changed concurrently or is insufficient' } } as Outcome;
  }

  const remaining = Math.round((bal.balance - amount) * 100) / 100;
  const redemption = await prisma.giftCardRedemption.create({ data: withTenantId({ card_id: cardId, order_id: orderId, user_id: userId, amount, balance_after: remaining, status: remaining <= 0 ? 'COMPLETED' : 'PARTIAL', reference: generateRedemptionReference(), api_key_id: opts.apiKeyId ?? null }) });
  await prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'REDEEMED', actor: userId != null ? String(userId) : 'order' }) });
  await recordRedemptionAttempt(prisma, cardId, userId, true);
  return { kind: 'success', redemption: { id: redemption.id, status: redemption.status, reference: redemption.reference ?? '', balance_after: remaining } } as Outcome;
  });

  if (outcome.kind === 'success') return outcome.redemption;

  // Failure evidence must survive the caller's error: record the attempt and
  // run the velocity guard in committed transactions, then throw.
  await withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    await recordRedemptionAttempt(dbtx, cardId, userId, false, outcome.failure.reason);
  });
  await withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    const card = await dbtx.giftCard.findUnique({ where: { id: cardId } });
    if (card) await enforceAttemptVelocity(dbtx, cardId, card.status);
  });
  throw createError(outcome.failure.code === 'NOT_FOUND' ? 404 : outcome.failure.code === 'GIFT_CARD_OWNERSHIP' ? 403 : outcome.failure.code === 'GIFT_CARD_BALANCE_RACE' ? 409 : 400, outcome.failure.code, outcome.failure.message);
}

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

// ============================================================
// First-party ownership, transfer, lock/unlock, cancellation and
// security hardening (session 35 — WMPC Gift Card scope correction).
// The WMPC Gift Card is a native store-value product: WMPC owns
// generation, issuance, ownership, transfer, locking, cancellation
// and redemption. No Apple/Google gift card or wallet-pass engine is
// (or ever was) part of this module.
// ============================================================

/**
 * sha256 of the plaintext code — stored alongside for verification.
 * Normalised (trim + upper-case) so a holder typing a printed code in lower
 * case still validates, and so every writer agrees on ONE scheme.
 */
export function hashGiftCardCode(code: string): string {
  return crypto.createHash('sha256').update(String(code).trim().toUpperCase()).digest('hex');
}

const FAILED_ATTEMPT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const FAILED_ATTEMPT_SUSPEND_THRESHOLD = 5;

/** Record one redemption attempt (success or failure) inside the open tx. */
async function recordRedemptionAttempt(
  tx: Prisma.TransactionClient,
  cardId: number,
  userId: number | undefined,
  success: boolean,
  failureReason?: string,
  ipAddress?: string,
): Promise<void> {
  await tx.giftCardRedemptionAttempt.create({
    data: withTenantId({ card_id: cardId, user_id: userId, ip_address: ipAddress, success, failure_reason: failureReason }),
  });
}

/**
 * Suspicious-pattern guard: if a card accumulates ≥5 failed redemption
 * attempts within 10 minutes, flag it (BLOCK security check) and suspend
 * the card until an admin reviews and unlocks it.
 */
async function enforceAttemptVelocity(
  tx: Prisma.TransactionClient,
  cardId: number,
  cardStatus: string,
): Promise<void> {
  if (cardStatus !== 'ACTIVE') return;
  const cutoff = new Date(Date.now() - FAILED_ATTEMPT_WINDOW_MS);
  const failed = await tx.giftCardRedemptionAttempt.count({
    where: { card_id: cardId, success: false, created_at: { gte: cutoff } },
  });
  if (failed < FAILED_ATTEMPT_SUSPEND_THRESHOLD) return;
  const already = await tx.giftCardSecurityCheck.count({
    where: { card_id: cardId, check_type: 'attempt_velocity', action: 'BLOCK' },
  });
  if (already > 0) return;
  await tx.giftCardSecurityCheck.create({
    data: withTenantId({ card_id: cardId, check_type: 'attempt_velocity', risk_score: 85, action: 'BLOCK', result: { failed_attempts_window_ms: FAILED_ATTEMPT_WINDOW_MS, failed_attempts: failed } as Prisma.InputJsonValue }),
  });
  await tx.giftCard.update({ where: { id: cardId }, data: { status: 'SUSPENDED' } });
  await tx.giftCardLifecycleEvent.create({
    data: withTenantId({ card_id: cardId, event: 'SUSPENDED', actor: 'security', metadata: { reason: 'attempt_velocity' } as Prisma.InputJsonValue }),
  });
}

/** Lock a card (ACTIVE/SUSPENDED → SUSPENDED) — admin action, fully audited. */
export async function lockGiftCard(cardId: number, actorId: number, reason?: string) {
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    const t = cardLifecycle(card.status, 'SUSPENDED');
    if (!t.allowed) throw createError(400, 'INVALID_TRANSITION', t.reason);
    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: cardId, event: 'LOCKED', actor: String(actorId), metadata: reason ? ({ reason } as Prisma.InputJsonValue) : Prisma.JsonNull }),
    });
    const updated = await prisma.giftCard.update({ where: { id: cardId }, data: { status: 'SUSPENDED' } });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card.locked', 'gift_card', cardId, { reason: reason ?? null, previous_status: card.status });
    return updated;
  });
}

/** Unlock a card (SUSPENDED → ACTIVE) — admin action, fully audited. */
export async function unlockGiftCard(cardId: number, actorId: number) {
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    const t = cardLifecycle(card.status, 'ACTIVE');
    if (!t.allowed) throw createError(400, 'INVALID_TRANSITION', t.reason);
    await prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: cardId, event: 'UNLOCKED', actor: String(actorId) }) });
    const updated = await prisma.giftCard.update({ where: { id: cardId }, data: { status: 'ACTIVE' } });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card.unlocked', 'gift_card', cardId, { previous_status: card.status });
    return updated;
  });
}

/**
 * Cancel a card (any non-terminal state → REVOKED). If the card has an owner
 * with a wallet and an outstanding balance, the balance is refunded to that
 * wallet via the double-entry ledger (category REFUND) inside the same
 * transaction. Admin action, fully audited.
 */
export async function cancelGiftCard(cardId: number, actorId: number, reason?: string) {
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    if (['REDEEMED', 'EXPIRED', 'REVOKED'].includes(card.status)) {
      throw createError(400, 'INVALID_TRANSITION', `cannot cancel a ${card.status} card`);
    }

    const redemptions = (await prisma.giftCardRedemption.findMany({ where: { card_id: cardId } })).map((r) => ({ amount: Number(r.amount), status: r.status }));
    const bal = redemptionBalance({ amount: Number(card.amount), status: card.status, redemptions });
    const outstanding = bal.balance > 0 ? bal.balance : 0;

    let refundCredited = 0;
    if (outstanding > 0 && card.owner_id) {
      const wallet = await prisma.wallet.findUnique({ where: { user_id: card.owner_id } });
      if (wallet) {
        const { creditWalletInTx } = await import('./wallet.service.js');
        await creditWalletInTx(prisma, wallet.id, outstanding, `GFTCANCEL-${cardId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`, {
          category: 'REFUND',
          description: `Gift card #${card.code} cancelled — outstanding balance refund`,
          relatedUserId: card.owner_id,
          relatedEntity: 'gift_card',
          relatedEntityId: cardId,
          metadata: { reason: reason ?? 'cancelled_by_admin', actor_id: actorId },
        });
        refundCredited = outstanding;
      }
    }

    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({
        card_id: cardId,
        event: 'CANCELLED',
        actor: String(actorId),
        metadata: { reason: reason ?? null, refunded_amount: refundCredited } as Prisma.InputJsonValue,
      }),
    });
    const updated = await prisma.giftCard.update({ where: { id: cardId }, data: { status: 'REVOKED' } });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card.cancelled', 'gift_card', cardId, {
      reason: reason ?? null,
      previous_status: card.status,
      outstanding_refunded: refundCredited,
    });
    return { ...updated, outstanding_refunded: refundCredited };
  });
}

/** Owner → recipient transfer request. Ownership is enforced by the service. */
export async function transferGiftCard(input: {
  cardId: number;
  fromUserId: number;
  toUserId: number;
  message?: string;
}) {
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findUnique({ where: { id: input.cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    if (input.toUserId === input.fromUserId) throw createError(400, 'INVALID_TRANSFER', 'Cannot transfer a gift card to yourself');
    // Only the card owner may transfer it; an unowned card cannot be transferred.
    if (card.owner_id == null || card.owner_id !== input.fromUserId) {
      throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the current owner may transfer this gift card');
    }
    if (card.status === 'REDEEMED' || card.status === 'REVOKED' || card.status === 'EXPIRED' ||
        (card.expires_at && card.expires_at < new Date())) {
      throw createError(400, 'GIFT_CARD_EXPIRED', `Cannot transfer a ${card.status === 'ACTIVE' ? 'expired' : card.status} card`);
    }
    // A pending transfer already exists — replace it rather than stack duplicates.
    await prisma.giftCardTransfer.updateMany({
      where: { card_id: input.cardId, status: 'PENDING' },
      data: { status: 'CANCELLED', responded_at: new Date() },
    });
    const transfer = await prisma.giftCardTransfer.create({
      data: withTenantId({ card_id: input.cardId, from_user_id: input.fromUserId, to_user_id: input.toUserId, message: input.message }),
    });
    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: input.cardId, event: 'TRANSFER_INITIATED', actor: String(input.fromUserId), metadata: { transfer_id: transfer.id, to_user_id: input.toUserId } as Prisma.InputJsonValue }),
    });
    return transfer;
  });
}

/** Recipient accepts a pending transfer — ownership moves, audited. */
export async function acceptGiftCardTransfer(transferId: number, userId: number) {
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    const prisma = dbtx;
    const transfer = await prisma.giftCardTransfer.findUnique({ where: { id: transferId } });
    if (!transfer) throw createError(404, 'NOT_FOUND', 'Transfer not found');
    if (transfer.status !== 'PENDING') throw createError(400, 'INVALID_TRANSITION', `Transfer is already ${transfer.status}`);
    if (transfer.to_user_id !== userId) throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the recipient may accept this transfer');
    const card = await prisma.giftCard.findUnique({ where: { id: transfer.card_id } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Card not found');
    if (card.owner_id !== transfer.from_user_id) throw createError(409, 'GIFT_CARD_OWNERSHIP', 'Card ownership changed since the transfer was created');

    const updatedTransfer = await prisma.giftCardTransfer.update({
      where: { id: transferId },
      data: { status: 'ACCEPTED', responded_at: new Date() },
    });
    await prisma.giftCard.update({ where: { id: transfer.card_id }, data: { owner_id: transfer.to_user_id } });
    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: transfer.card_id, event: 'TRANSFER_ACCEPTED', actor: String(userId), metadata: { transfer_id: transferId, from_user_id: transfer.from_user_id } as Prisma.InputJsonValue }),
    });
    return updatedTransfer;
  });
}

/** Recipient declines a pending transfer — ownership unchanged. */
export async function declineGiftCardTransfer(transferId: number, userId: number) {
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    const prisma = dbtx;
    const transfer = await prisma.giftCardTransfer.findUnique({ where: { id: transferId } });
    if (!transfer) throw createError(404, 'NOT_FOUND', 'Transfer not found');
    if (transfer.status !== 'PENDING') throw createError(400, 'INVALID_TRANSITION', `Transfer is already ${transfer.status}`);
    if (transfer.to_user_id !== userId) throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the recipient may decline this transfer');
    const updated = await prisma.giftCardTransfer.update({ where: { id: transferId }, data: { status: 'DECLINED', responded_at: new Date() } });
    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: transfer.card_id, event: 'TRANSFER_DECLINED', actor: String(userId), metadata: { transfer_id: transferId } as Prisma.InputJsonValue }),
    });
    return updated;
  });
}

/** Admin transfer console (platform read). */
export async function listTransfers(cardId?: number, userId?: number, status?: string) {
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardTransfer.findMany({
      where: {
        ...(cardId ? { card_id: cardId } : {}),
        ...(userId ? { OR: [{ from_user_id: userId }, { to_user_id: userId }] } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
  });
}

/** Admin attempt-monitoring console (platform read). */
export async function listRedemptionAttempts(cardId?: number, success?: boolean) {
  return withTenantContext(giftCardPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardRedemptionAttempt.findMany({
      where: {
        ...(cardId ? { card_id: cardId } : {}),
        ...(success !== undefined ? { success } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
  });
}

/**
 * Purchase → issuance: mint, activate and deliver one WMPC gift card per
 * paid order line whose product is a gift card product. Idempotent — the
 * `order_items.issued_card_id` marker means a re-run issues nothing twice.
 * The card is delivered to the buyer's WMPC account (channel 'account'),
 * owned by the buyer, active and immediately redeemable.
 */
export async function issueGiftCardsForPaidOrder(orderId: number): Promise<number> {
  return withTenantContext(getServiceContext('giftCardPlatform.service'), async (dbtx) => {
    const prisma = dbtx;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: { include: { product: true } } },
    });
    if (!order) throw createError(404, 'NOT_FOUND', 'Order not found');
    if (order.status !== 'PAID') throw createError(400, 'INVALID_TRANSITION', `Order is ${order.status} — gift cards issue only on paid orders`);
    // Purchase intent (store checkout) — carries denomination identity, theme,
    // region and gifting metadata. Read explicitly: the relation is not part of
    // the Order model (it points at the order, not the other way round).
    const orderPurchase = await prisma.giftCardPurchase.findUnique({ where: { order_id: orderId } });

    let issued = 0;
    for (const item of order.items) {
      if (item.issued_card_id) continue; // idempotency marker — already issued
      if ((item.product as { product_type?: string } | null)?.product_type !== 'GIFT_CARD') continue;

      // ---- WMPC Gift Card store issuance (2026-10-24) ----
      // CSPRNG credentials (code + PIN), hash + AES-256-GCM envelope storage,
      // catalogue identity (product/denomination/theme/region), purchase
      // linkage and gifting metadata. The artwork and the buyer delivery
      // package are produced after commit by giftCardStore.finalisePurchase.
      const secrets = await import('./giftCardSecrets.js');
      const code = secrets.generateSecureGiftCardCode();
      const pin = secrets.generateSecureGiftCardPin();
      const qrReference = secrets.generateQrReference();
      const { generateCardNumber, defaultCardExpiration } = await import('./giftCardCardData.service.js');
      const issuedAt = new Date();
      const purchase = orderPurchase;
      const card = await prisma.giftCard.create({
        data: withTenantId({
          code,
          code_hash: secrets.hashGiftCardCodeValue(code),
          code_encrypted: secrets.encryptGiftCardSecret(code),
          pin_hash: secrets.hashGiftCardPinValue(pin),
          pin_encrypted: secrets.encryptGiftCardSecret(pin),
          card_number: generateCardNumber(),
          qr_reference: qrReference,
          issued_at: issuedAt,
          expires_at: await defaultCardExpiration(issuedAt),
          amount: Number(item.total_price),
          currency: order.currency,
          status: 'ACTIVE', // directly issued on confirmed purchase — no manual activation step
          owner_id: order.customer_id,
          activated_at: issuedAt,
          order_id: orderId,
          product_id: purchase?.product_id ?? null,
          denomination_id: purchase?.denomination_id ?? null,
          region_code: purchase?.region_code ?? null,
          theme_key: purchase?.theme_key ?? null,
          recipient_name: purchase?.recipient_name ?? null,
          recipient_message: purchase?.message ?? null,
          sender_name: purchase?.sender_name ?? null,
          recipient_email: purchase?.recipient_email ?? null,
        }),
      });
      await prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: card.id, event: 'GENERATED', actor: 'system', metadata: { order_id: orderId } as Prisma.InputJsonValue }) });
      await prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: card.id, event: 'ACTIVATED', actor: 'system', metadata: { order_id: orderId } as Prisma.InputJsonValue }) });
      await prisma.giftCardDistribution.create({
        data: withTenantId({ card_id: card.id, channel: 'account', recipient: String(order.customer_id), status: 'DELIVERED', sent_at: new Date() }),
      });
      await prisma.giftCardLifecycleEvent.create({ data: withTenantId({ card_id: card.id, event: 'DELIVERED', actor: 'system', metadata: { channel: 'account', order_id: orderId } as Prisma.InputJsonValue }) });
      await prisma.orderItem.update({ where: { id: item.id }, data: { issued_card_id: card.id } });
      if (purchase) {
        await prisma.giftCardPurchase.update({
          where: { id: purchase.id },
          data: { status: 'ISSUED', card_id: card.id },
        });
      }
      issued += 1;
    }
    return issued;
  });
}
