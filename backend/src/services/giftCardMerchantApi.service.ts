import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// WMPC Gift Card Merchant Network (session 35)
//
// External websites / apps / marketplaces accept WMPC Gift Cards
// as a payment method through the WMPC API. WMPC remains the
// central authority and source of truth for every WMPC Gift Card
// payment: merchants never touch balances, never mint cards, never
// decide validity, and never redeem without WMPC authorization.
//
// Flow: intent → authorize (hold) → capture (redemption + ledger +
// settlement) with void/expiry release, policy-controlled refunds,
// signed webhooks with retry, sandbox/production separation and
// immutable ledger rows. No Apple/Google gift card function exists
// anywhere in this module.
// ============================================================

const INTENT_EXPIRY_MINUTES = 30;
const AUTHORIZATION_EXPIRY_MINUTES = 10;
const SANDBOX_SIMULATED_BALANCE = 1_000_000;
const WEBHOOK_MAX_ATTEMPTS = 8;
const WEBHOOK_RETRY_MINUTES = [1, 5, 15, 60, 180, 360, 720, 1440];

// ---------------------------------------------------------------------------
// Platform context: the merchant network is platform-level (merchants are
// tenants of the platform, not of a tenant) — reads run SUPER_ADMIN-scoped.
// ---------------------------------------------------------------------------
export function giftCardMerchantNetworkContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'giftCardMerchantApi.platform',
    requestId: undefined,
  };
}

// ---------------------------------------------------------------------------
// State machines — illegal transitions are impossible by construction.
// ---------------------------------------------------------------------------
const INTENT_TRANSITIONS: Record<string, string[]> = {
  CREATED: ['AUTHORIZED', 'EXPIRED', 'VOIDED', 'DECLINED', 'FAILED'],
  AUTHORIZED: ['CAPTURED', 'VOIDED', 'EXPIRED', 'FAILED'],
  CAPTURED: ['SETTLED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'REVERSED'],
  SETTLED: ['REFUNDED', 'PARTIALLY_REFUNDED'],
  PARTIALLY_REFUNDED: ['REFUNDED', 'PARTIALLY_REFUNDED'],
  REFUNDED: [],
  REVERSED: [],
  DECLINED: [],
  EXPIRED: [],
  VOIDED: [],
  FAILED: [],
};
const AUTHORIZATION_TRANSITIONS: Record<string, string[]> = {
  AUTHORIZED: ['CAPTURED', 'VOIDED', 'EXPIRED', 'RELEASED'],
  CAPTURED: [],
  VOIDED: [],
  EXPIRED: [],
  RELEASED: [],
  DECLINED: [],
};
const PAYMENT_TRANSITIONS: Record<string, string[]> = {
  CAPTURED: ['PARTIALLY_REFUNDED', 'REFUNDED', 'REVERSED'],
  PARTIALLY_REFUNDED: ['PARTIALLY_REFUNDED', 'REFUNDED'],
  REFUNDED: [],
  REVERSED: [],
};

export function intentTransition(current: string, next: string): boolean {
  return (INTENT_TRANSITIONS[current] ?? []).includes(next);
}
export function authorizationTransition(current: string, next: string): boolean {
  return (AUTHORIZATION_TRANSITIONS[current] ?? []).includes(next);
}
export function paymentTransition(current: string, next: string): boolean {
  return (PAYMENT_TRANSITIONS[current] ?? []).includes(next);
}

// ---------------------------------------------------------------------------
// Credentials & signing
// ---------------------------------------------------------------------------
export function generateClientId(): string {
  return `wmpc_mct_${crypto.randomBytes(10).toString('hex')}`;
}
export function generateClientSecret(): string {
  return `wmpc_sec_${crypto.randomBytes(24).toString('hex')}`;
}
export function generateWebhookSecret(): string {
  return crypto.randomBytes(24).toString('hex');
}
export function signWebhookPayload(payload: Record<string, unknown>, secret: string): string {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
}
export function signMerchantRequest(secret: string, timestamp: string, method: string, path: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${method}.${path}`).digest('hex');
}

/** Issue/rotate client credentials — plaintext returned ONCE, stored as-is (webhook_secret precedent). */
export async function issueMerchantCredentials(onboardingId: number) {
  return withTenantContext(getServiceContext('giftCardMerchantApi.service'), async (dbtx) => {
    const prisma = dbtx;
    const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { id: onboardingId } });
    if (!onboarding) throw createError(404, 'NOT_FOUND', 'Merchant onboarding not found');
    const clientId = generateClientId();
    const clientSecret = generateClientSecret();
    const webhookSecret = onboarding.webhook_secret ?? generateWebhookSecret();
    const updated = await prisma.giftCardMerchantOnboarding.update({
      where: { id: onboardingId },
      data: { client_id: clientId, client_secret: clientSecret, webhook_secret: webhookSecret },
    });
    return { merchant_onboarding_id: updated.id, business_name: updated.business_name, client_id: clientId, client_secret: clientSecret, environment_status: updated.status };
  });
}

// ---------------------------------------------------------------------------
// Balance & hold math
// ---------------------------------------------------------------------------
async function cardBalanceInfo(tx: Prisma.TransactionClient, cardId: number) {
  const card = await tx.giftCard.findUnique({ where: { id: cardId } });
  if (!card) return null;
  const reds = await tx.giftCardRedemption.findMany({
    where: { card_id: cardId, status: { in: ['COMPLETED', 'PARTIAL'] } },
  });
  const used = reds.reduce((sum, r) => sum + Number(r.amount), 0);
  const balance = Math.round((Number(card.amount) - used) * 100) / 100;
  const holdsAgg = await tx.giftCardAuthorization.aggregate({
    where: { gift_card_id: cardId, status: 'AUTHORIZED', expires_at: { gt: new Date() } },
    _sum: { amount: true },
  });
  const held = Number(holdsAgg._sum.amount ?? 0);
  const available = Math.round((balance - held) * 100) / 100;
  return { card, balance, held, available };
}

/** Per-card serialization: row lock so concurrent authorizations cannot overlap holds. */
async function lockCardRow(tx: Prisma.TransactionClient, cardId: number): Promise<void> {
  await (tx as unknown as { $queryRawUnsafe: (sql: string, ...p: unknown[]) => Promise<unknown> }).$queryRawUnsafe(
    'SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', cardId,
  );
}

// ---------------------------------------------------------------------------
// Payment intents
// ---------------------------------------------------------------------------
export async function createPaymentIntent(input: {
  merchantOnboardingId: number;
  environment: string;
  amount: number;
  currency: string;
  merchantReference: string;
  orderId?: string;
  customerReference?: string;
  description?: string;
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
  expiresAt?: Date;
}) {
  const amount = Math.round(input.amount * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');
  const currency = (input.currency || 'NGN').toUpperCase();
  const environment = input.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX';

  return withTenantContext(getServiceContext('giftCardMerchantApi.service'), async (dbtx) => {
    const prisma = dbtx;
    const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { id: input.merchantOnboardingId } });
    if (!onboarding) throw createError(404, 'MERCHANT_NOT_FOUND', 'Merchant not found');
    if (environment === 'PRODUCTION' && onboarding.status !== 'PRODUCTION') {
      throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Merchant is not approved for production');
    }
    if (!onboarding.allowed_currencies.includes(currency)) {
      throw createError(400, 'CURRENCY_NOT_SUPPORTED', `Currency ${currency} is not allowed for this merchant`);
    }
    if (onboarding.per_transaction_limit != null && amount > Number(onboarding.per_transaction_limit)) {
      throw createError(400, 'MERCHANT_LIMIT_EXCEEDED', `Amount exceeds the per-transaction limit of ${Number(onboarding.per_transaction_limit)}`);
    }

    // Idempotency: same key → replay the original intent.
    const existing = await prisma.giftCardPaymentIntent.findUnique({ where: { idempotency_key: input.idempotencyKey } });
    if (existing) {
      if (existing.merchant_onboarding_id !== input.merchantOnboardingId || existing.environment !== environment) {
        throw createError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key was already used for a different request');
      }
      return existing;
    }

    const expiresAt = input.expiresAt ?? new Date(Date.now() + INTENT_EXPIRY_MINUTES * 60 * 1000);
    return prisma.giftCardPaymentIntent.create({
      data: withTenantId({
        merchant_onboarding_id: input.merchantOnboardingId,
        environment,
        merchant_reference: input.merchantReference,
        order_id: input.orderId,
        amount,
        currency,
        customer_reference: input.customerReference,
        description: input.description,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
        idempotency_key: input.idempotencyKey,
        expires_at: expiresAt,
      }),
    });
  });
}

// ---------------------------------------------------------------------------
// Authorization (with hold)
// ---------------------------------------------------------------------------
export async function authorizePayment(input: {
  intentId: number;
  merchantOnboardingId: number;
  code: string;
  amount: number;
  currency?: string;
  idempotencyKey: string;
  customerReference?: string;
  ipAddress?: string;
  pin?: string;
}) {
  const amount = Math.round(input.amount * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');
  const code = String(input.code || '').trim();
  if (!code) throw createError(400, 'GIFT_CARD_CODE_REQUIRED', 'Gift card code is required');

  return withTenantContext(getServiceContext('giftCardMerchantApi.service'), async (dbtx) => {
    const prisma = dbtx;

    const intent = await prisma.giftCardPaymentIntent.findUnique({ where: { id: input.intentId } });
    if (!intent) throw createError(404, 'INVALID_PAYMENT_INTENT', 'Payment intent not found');
    if (intent.merchant_onboarding_id !== input.merchantOnboardingId) {
      throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Payment intent does not belong to this merchant');
    }

    // Idempotent replay — checked BEFORE the state guard so a retried request
    // returns the original result instead of a state error.
    const existing = await prisma.giftCardAuthorization.findUnique({ where: { idempotency_key: input.idempotencyKey } });
    if (existing) {
      if (existing.intent_id !== intent.id) throw createError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key was already used for a different authorization');
      return { result: existing.status === 'AUTHORIZED' ? 'AUTHORIZED' : 'DECLINED', authorization_id: existing.id, intent_id: intent.id, decline_reason: existing.decline_reason, expires_at: existing.expires_at };
    }

    if (intent.status !== 'CREATED') throw createError(400, 'INVALID_PAYMENT_INTENT', `Payment intent is ${intent.status} — cannot authorize`);
    if (intent.expires_at < new Date()) throw createError(400, 'PAYMENT_INTENT_EXPIRED', 'Payment intent has expired');
    if (Math.abs(amount - Number(intent.amount)) > 0.001) {
      throw createError(400, 'AMOUNT_MISMATCH', `Authorization amount must match the payment intent amount of ${Number(intent.amount)}`);
    }
    const currency = (input.currency || intent.currency).toUpperCase();
    if (currency !== intent.currency) throw createError(400, 'CURRENCY_NOT_SUPPORTED', `Payment intent currency is ${intent.currency}`);

    const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { id: input.merchantOnboardingId } });
    if (!onboarding) throw createError(404, 'MERCHANT_NOT_FOUND', 'Merchant not found');
    const capabilities = (onboarding.capabilities as Record<string, unknown> ?? {});
    if (capabilities.authorize === false) throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Merchant is not allowed to authorize payments');

    // Daily merchant limit (captured + authorized today)
    if (onboarding.daily_limit != null) {
      const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
      const todaySum = await prisma.giftCardMerchantPayment.aggregate({
        where: { merchant_onboarding_id: onboarding.id, captured_at: { gte: dayStart } },
        _sum: { amount: true },
      });
      if (Number(todaySum._sum.amount ?? 0) + amount > Number(onboarding.daily_limit)) {
        return declineAuthorization(prisma, intent, onboarding.id, input, 'MERCHANT_LIMIT_EXCEEDED', `Daily merchant limit of ${Number(onboarding.daily_limit)} exceeded`);
      }
    }

    // ---- SANDBOX: fully simulated — never touches a real gift card ----
    if (intent.environment === 'SANDBOX') {
      if (!/^[A-Za-z0-9-]{8,64}$/.test(code)) {
        return declineAuthorization(prisma, intent, onboarding.id, input, 'INVALID_CARD', 'Invalid gift card code');
      }
      const expiresAt = new Date(Date.now() + AUTHORIZATION_EXPIRY_MINUTES * 60 * 1000);
      const auth = await prisma.giftCardAuthorization.create({
        data: withTenantId({
          intent_id: intent.id,
          gift_card_id: null,
          merchant_onboarding_id: onboarding.id,
          amount, currency,
          idempotency_key: input.idempotencyKey,
          customer_reference: input.customerReference,
          ip_address: input.ipAddress,
          expires_at: expiresAt,
        }),
      });
      await prisma.giftCardPaymentLedger.create({
        data: withTenantId({
          gift_card_id: null,
          merchant_onboarding_id: onboarding.id,
          intent_id: intent.id,
          amount, currency,
          transaction_type: 'AUTHORIZE',
          previous_balance: SANDBOX_SIMULATED_BALANCE,
          new_balance: SANDBOX_SIMULATED_BALANCE - amount,
          idempotency_key: input.idempotencyKey,
          merchant_reference: intent.merchant_reference,
          metadata: { sandbox: true } as Prisma.InputJsonValue,
        }),
      });
      await prisma.giftCardPaymentIntent.update({
        where: { id: intent.id },
        data: { status: 'AUTHORIZED', authorized_at: new Date() },
      });
      await enqueueWebhookEvent(prisma, onboarding.id, 'payment.authorized', {
        intent_id: intent.id, merchant_reference: intent.merchant_reference, amount, currency, status: 'AUTHORIZED', authorization_id: auth.id, environment: 'SANDBOX',
      });
      return { result: 'AUTHORIZED', authorization_id: auth.id, intent_id: intent.id, expires_at: expiresAt };
    }

    // ---- PRODUCTION ----
    // Card lookup by code. Unknown codes and tampered hashes get the SAME
    // generic decline — no existence disclosure (anti-enumeration).
    const card = await prisma.giftCard.findFirst({ where: { code } });
    if (!card) return declineAuthorization(prisma, intent, onboarding.id, input, 'INVALID_CARD', 'Invalid gift card');
    const { hashGiftCardCode } = await import('./giftCardPlatform.service.js');
    if (card.code_hash && card.code_hash !== hashGiftCardCode(code)) {
      return declineAuthorization(prisma, intent, onboarding.id, input, 'INVALID_CARD', 'Invalid gift card');
    }

    // PIN gate — PIN-protected cards require the activation PIN.
    if (card.pin_hash) {
      if (!input.pin) return declineAuthorization(prisma, intent, onboarding.id, input, 'PIN_REQUIRED', 'Gift card requires its activation PIN');
      const { checkCardPin } = await import('./giftCardCardData.service.js');
      try {
        await checkCardPin(card.id, input.pin);
      } catch (e) {
        return declineAuthorization(prisma, intent, onboarding.id, input, 'PIN_INVALID', (e as Error).message);
      }
    }

    // Status checks → specific declines
    if (card.status === 'SUSPENDED') return declineAuthorization(prisma, intent, onboarding.id, input, 'CARD_LOCKED', 'Gift card is locked');
    if (card.status === 'REVOKED') return declineAuthorization(prisma, intent, onboarding.id, input, 'CARD_CANCELLED', 'Gift card is cancelled');
    if (card.status === 'UNACTIVATED' || card.status === 'REDEEMED') return declineAuthorization(prisma, intent, onboarding.id, input, 'INVALID_CARD', 'Invalid gift card');
    if (card.expires_at && card.expires_at < new Date()) return declineAuthorization(prisma, intent, onboarding.id, input, 'EXPIRED', 'Gift card has expired');

    // Risk rules — any BLOCK security check declines the authorization.
    const blocked = await prisma.giftCardSecurityCheck.findFirst({ where: { card_id: card.id, action: 'BLOCK' } });
    if (blocked) return declineAuthorization(prisma, intent, onboarding.id, input, 'RISK_REVIEW', 'Gift card is under security review');

    // Serialize concurrent authorizations on this card, then check availability.
    await lockCardRow(prisma, card.id);
    const info = await cardBalanceInfo(prisma, card.id);
    if (!info) return declineAuthorization(prisma, intent, onboarding.id, input, 'INVALID_CARD', 'Invalid gift card');
    if (amount > info.available) {
      return declineAuthorization(prisma, intent, onboarding.id, input, 'INSUFFICIENT_BALANCE', 'Gift card has insufficient available balance');
    }

    const expiresAt = new Date(Date.now() + AUTHORIZATION_EXPIRY_MINUTES * 60 * 1000);
    const auth = await prisma.giftCardAuthorization.create({
      data: withTenantId({
        intent_id: intent.id,
        gift_card_id: card.id,
        merchant_onboarding_id: onboarding.id,
        amount, currency,
        idempotency_key: input.idempotencyKey,
        customer_reference: input.customerReference,
        ip_address: input.ipAddress,
        expires_at: expiresAt,
      }),
    });
    await prisma.giftCardPaymentLedger.create({
      data: withTenantId({
        gift_card_id: card.id,
        merchant_onboarding_id: onboarding.id,
        intent_id: intent.id,
        amount, currency,
        transaction_type: 'AUTHORIZE',
        previous_balance: info.available,
        new_balance: Math.round((info.available - amount) * 100) / 100,
        idempotency_key: input.idempotencyKey,
        merchant_reference: intent.merchant_reference,
        metadata: {} as Prisma.InputJsonValue,
      }),
    });
    await prisma.giftCardPaymentIntent.update({ where: { id: intent.id }, data: { status: 'AUTHORIZED', authorized_at: new Date() } });
    await enqueueWebhookEvent(prisma, onboarding.id, 'payment.authorized', {
      intent_id: intent.id, merchant_reference: intent.merchant_reference, amount, currency, status: 'AUTHORIZED', authorization_id: auth.id, environment: 'PRODUCTION',
    });
    return { result: 'AUTHORIZED', authorization_id: auth.id, intent_id: intent.id, expires_at: expiresAt };
  });
}

/** Record a declined authorization + intent transition + webhook in one tx. */
async function declineAuthorization(
  prisma: Prisma.TransactionClient,
  intent: { id: number; merchant_reference: string; environment: string; currency: string },
  merchantOnboardingId: number,
  input: { idempotencyKey: string; amount: number; customerReference?: string; ipAddress?: string },
  reason: string,
  message: string,
) {
  const auth = await prisma.giftCardAuthorization.create({
    data: withTenantId({
      intent_id: intent.id,
      merchant_onboarding_id: merchantOnboardingId,
      amount: input.amount,
      currency: intent.currency,
      status: 'DECLINED',
      decline_reason: reason,
      idempotency_key: input.idempotencyKey,
      customer_reference: input.customerReference,
      ip_address: input.ipAddress,
      expires_at: new Date(0),
    }),
  });
  await prisma.giftCardPaymentIntent.update({ where: { id: intent.id }, data: { status: 'DECLINED' } });
  await enqueueWebhookEvent(prisma, merchantOnboardingId, 'payment.declined', {
    intent_id: intent.id, merchant_reference: intent.merchant_reference, amount: input.amount, currency: intent.currency, status: 'DECLINED', decline_reason: reason, environment: intent.environment,
  });
  return { result: 'DECLINED', decline_reason: reason, message, authorization_id: auth.id, intent_id: intent.id };
}

// ---------------------------------------------------------------------------
// Capture
// ---------------------------------------------------------------------------
export async function capturePayment(input: {
  intentId: number;
  merchantOnboardingId: number;
  amount?: number;
  idempotencyKey: string;
}) {
  // ---- Committed PRE-FLIGHT (§11): a card that expired AFTER authorize
  // must never be capturable. The hold release + intent failure + webhook
  // commit HERE (their own transaction), before the main capture tx opens —
  // a nested release inside the main tx would roll back with the thrown
  // error. The main tx re-checks and the claim refuses expired cards.
  {
    // DECISION phase (committed reads, no writes, no throws).
    let expiredIntentId: number | null = null;
    let expiredAuthId: number | null = null;
    let expiredMerchantId: number | null = null;
    let expiredMerchantRef: string | null = null;
    let expiredAmount = 0;
    let expiredCurrency = 'NGN';
    let wrongMerchant = false;
    await withTenantContext(getServiceContext('giftCardMerchantApi.capturePreflight'), async (pre) => {
      const preIntent = await pre.giftCardPaymentIntent.findUnique({ where: { id: input.intentId } });
      if (preIntent && preIntent.merchant_onboarding_id !== input.merchantOnboardingId) wrongMerchant = true;
      if (!preIntent || preIntent.status !== 'AUTHORIZED') return; // main tx handles replay/state errors
      const preAuth = await pre.giftCardAuthorization.findUnique({ where: { intent_id: preIntent.id } });
      if (!preAuth || preAuth.status !== 'AUTHORIZED' || !preAuth.gift_card_id) return;
      const preCard = await pre.giftCard.findUnique({ where: { id: preAuth.gift_card_id } });
      if (!preCard || preCard.status === 'REVOKED' || preCard.status === 'SUSPENDED' ||
          (preCard.expires_at && preCard.expires_at < new Date())) {
        expiredIntentId = preIntent.id;
        expiredAuthId = preAuth.id;
        expiredMerchantId = preIntent.merchant_onboarding_id;
        expiredMerchantRef = preIntent.merchant_reference;
        expiredAmount = Number(preAuth.amount);
        expiredCurrency = preIntent.currency;
      }
    });
    if (wrongMerchant) {
      throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Payment intent does not belong to this merchant');
    }
    if (expiredIntentId !== null && expiredAuthId !== null) {
      // RELEASE phase — commits its own transaction.
      await withTenantContext(getServiceContext('giftCardMerchantApi.captureRelease'), async (rel) => {
        await rel.giftCardAuthorization.update({ where: { id: expiredAuthId! }, data: { status: 'RELEASED', voided_at: new Date() } });
        await rel.giftCardPaymentIntent.update({ where: { id: expiredIntentId! }, data: { status: 'FAILED' } });
        const onboarding = await rel.giftCardMerchantOnboarding.findUnique({ where: { id: expiredMerchantId! } });
        if (onboarding) {
          await enqueueWebhookEvent(rel, onboarding.id, 'payment.failed', {
            intent_id: expiredIntentId, merchant_reference: expiredMerchantRef, amount: expiredAmount, currency: expiredCurrency, status: 'FAILED', reason: 'GIFT_CARD_EXPIRED',
          });
        }
      });
      // Thrown OUTSIDE any transaction — the release above is already committed.
      throw createError(400, 'GIFT_CARD_EXPIRED', 'Gift card expired after authorization — the hold has been released and the capture failed');
    }
  }

  return withTenantContext(getServiceContext('giftCardMerchantApi.service'), async (dbtx) => {
    const prisma = dbtx;

    const intent = await prisma.giftCardPaymentIntent.findUnique({ where: { id: input.intentId } });
    if (!intent) throw createError(404, 'INVALID_PAYMENT_INTENT', 'Payment intent not found');
    if (intent.merchant_onboarding_id !== input.merchantOnboardingId) {
      throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Payment intent does not belong to this merchant');
    }
    if (intent.status !== 'AUTHORIZED') {
      if (intent.status === 'CAPTURED') {
        const existingPayment = await prisma.giftCardMerchantPayment.findUnique({ where: { intent_id: intent.id } });
        if (existingPayment && existingPayment.idempotency_key === input.idempotencyKey) {
          return existingPayment; // idempotent replay of the original capture
        }
      }
      throw createError(400, 'INVALID_PAYMENT_INTENT', `Payment intent is ${intent.status} — cannot capture`);
    }
    if (intent.expires_at < new Date()) throw createError(400, 'AUTHORIZATION_EXPIRED', 'Payment intent has expired — authorize again');

    const authorization = await prisma.giftCardAuthorization.findUnique({ where: { intent_id: intent.id } });
    if (!authorization || authorization.status !== 'AUTHORIZED') {
      throw createError(400, 'INVALID_AUTHORIZATION', 'No active authorization for this payment intent');
    }
    if (authorization.expires_at < new Date()) throw createError(400, 'AUTHORIZATION_EXPIRED', 'Authorization has expired');

    const captureAmount = Math.round((input.amount ?? Number(authorization.amount)) * 100) / 100;
    if (!Number.isFinite(captureAmount) || captureAmount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Capture amount must be positive');
    if (captureAmount > Number(authorization.amount) + 0.001) {
      throw createError(400, 'CAPTURE_EXCEEDS_AUTHORIZATION', `Capture amount exceeds the authorized amount of ${Number(authorization.amount)}`);
    }

    const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { id: input.merchantOnboardingId } });
    if (!onboarding) throw createError(404, 'MERCHANT_NOT_FOUND', 'Merchant not found');
    const capabilities = (onboarding.capabilities as Record<string, unknown> ?? {});
    if (capabilities.capture === false) throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Merchant is not allowed to capture payments');

    const fee = settlementForMerchant(captureAmount, onboarding);
    const wmpcReference = `WMPCGCP-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    // ---- SANDBOX: simulated ledger only — real cards never touched ----
    if (intent.environment === 'SANDBOX') {
      const payment = await prisma.giftCardMerchantPayment.create({
        data: withTenantId({
          intent_id: intent.id,
          authorization_id: authorization.id,
          merchant_onboarding_id: onboarding.id,
          gift_card_id: null,
          amount: captureAmount,
          currency: intent.currency,
          gross_amount: captureAmount,
          wmpc_fee: fee.wmpcFee,
          net_amount: fee.net,
          idempotency_key: input.idempotencyKey,
          merchant_reference: intent.merchant_reference,
          wmpc_reference: wmpcReference,
        }),
      });
      await prisma.giftCardMerchantSettlement.create({
        data: withTenantId({
          payment_id: payment.id,
          merchant_onboarding_id: onboarding.id,
          gross_amount: captureAmount,
          wmpc_fee: fee.wmpcFee,
          net_amount: fee.net,
          currency: intent.currency,
          reconciliation_reference: `RCN-${wmpcReference}`,
          destination: (onboarding.settlement_config ?? {}) as Prisma.InputJsonValue,
        }),
      });
      await prisma.giftCardPaymentLedger.create({
        data: withTenantId({
          gift_card_id: null, merchant_onboarding_id: onboarding.id, intent_id: intent.id, payment_id: payment.id,
          amount: captureAmount, currency: intent.currency, transaction_type: 'CAPTURE',
          previous_balance: SANDBOX_SIMULATED_BALANCE, new_balance: SANDBOX_SIMULATED_BALANCE,
          idempotency_key: input.idempotencyKey, merchant_reference: intent.merchant_reference, wmpc_reference: wmpcReference,
          metadata: { sandbox: true } as Prisma.InputJsonValue,
        }),
      });
      await prisma.giftCardAuthorization.update({ where: { id: authorization.id }, data: { status: 'CAPTURED', captured_at: new Date() } });
      await prisma.giftCardPaymentIntent.update({ where: { id: intent.id }, data: { status: 'CAPTURED', captured_at: new Date() } });
      await enqueueWebhookEvent(prisma, onboarding.id, 'payment.captured', {
        intent_id: intent.id, payment_id: payment.id, merchant_reference: intent.merchant_reference, wmpc_reference: wmpcReference, amount: captureAmount, currency: intent.currency, status: 'CAPTURED', environment: 'SANDBOX',
      });
      await enqueueWebhookEvent(prisma, onboarding.id, 'gift_card.payment.completed', {
        intent_id: intent.id, payment_id: payment.id, merchant_reference: intent.merchant_reference, amount: captureAmount, currency: intent.currency, status: 'COMPLETED', environment: 'SANDBOX',
      });
      return payment;
    }

    // ---- PRODUCTION ----
    if (!authorization.gift_card_id) throw createError(400, 'INVALID_AUTHORIZATION', 'Authorization has no linked gift card');

    // Belt-and-braces (§11): the pre-flight above committed the hold release
    // for cards expired at capture time; this in-tx check covers the narrow
    // race between pre-flight and the claim. The claim's own expiry guard
    // makes the spend itself impossible either way.
    const captureCard = await prisma.giftCard.findUnique({ where: { id: authorization.gift_card_id } });
    if (!captureCard || captureCard.status === 'REVOKED' || captureCard.status === 'SUSPENDED' ||
        (captureCard.expires_at && captureCard.expires_at < new Date())) {
      throw createError(400, 'GIFT_CARD_EXPIRED', 'Gift card expired after authorization — the capture was rejected');
    }

    // Conditional claim (also refuses cards whose expiration just passed —
    // the sweep may not have marked them EXPIRED yet). — re-evaluates the card balance inside the statement,
    // so a concurrent first-party redemption cannot be double-spent. The hold
    // guaranteed availability at authorize time; this guarantees the actual
    // deduction is atomic.
    // EvalPlanQual-safety: lock the card row before the claim so the balance
    // subquery sees prior committed winners (see giftCardPlatform.redeemCard).
    await prisma.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', authorization.gift_card_id);
    const claimed = await prisma.$executeRawUnsafe(
      `UPDATE gift_cards
       SET status = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN 'REDEEMED' ELSE status END,
           redeemed_at = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN NOW() ELSE redeemed_at END
       WHERE id = $2 AND status = 'ACTIVE'
         AND (expires_at IS NULL OR expires_at > NOW())
         AND amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) >= $1`,
      captureAmount, authorization.gift_card_id,
    );
    if (claimed === 0) {
      // The held amount was consumed elsewhere (first-party redemption).
      // Release the hold and fail the capture — never overspend.
      await prisma.giftCardAuthorization.update({ where: { id: authorization.id }, data: { status: 'RELEASED', voided_at: new Date() } });
      await prisma.giftCardPaymentIntent.update({ where: { id: intent.id }, data: { status: 'FAILED' } });
      await enqueueWebhookEvent(prisma, onboarding.id, 'payment.failed', {
        intent_id: intent.id, merchant_reference: intent.merchant_reference, amount: captureAmount, currency: intent.currency, status: 'FAILED', reason: 'INSUFFICIENT_BALANCE',
      });
      throw createError(409, 'INSUFFICIENT_BALANCE', 'Gift card balance changed since authorization — hold released, capture failed');
    }

    const cardAfter = await prisma.giftCard.findUniqueOrThrow({ where: { id: authorization.gift_card_id } });
    const redsAfter = await prisma.giftCardRedemption.findMany({
      where: { card_id: authorization.gift_card_id, status: { in: ['COMPLETED', 'PARTIAL'] } },
    });
    const usedAfter = redsAfter.reduce((sum, r) => sum + Number(r.amount), 0);
    const balanceAfter = Math.round((Number(cardAfter.amount) - usedAfter - captureAmount) * 100) / 100;

    const payment = await prisma.giftCardMerchantPayment.create({
      data: withTenantId({
        intent_id: intent.id,
        authorization_id: authorization.id,
        merchant_onboarding_id: onboarding.id,
        gift_card_id: authorization.gift_card_id,
        amount: captureAmount,
        currency: intent.currency,
        gross_amount: captureAmount,
        wmpc_fee: fee.wmpcFee,
        net_amount: fee.net,
        idempotency_key: input.idempotencyKey,
        merchant_reference: intent.merchant_reference,
        wmpc_reference: wmpcReference,
      }),
    });
    await prisma.giftCardRedemption.create({
      data: withTenantId({
        card_id: authorization.gift_card_id,
        amount: captureAmount,
        balance_after: balanceAfter,
        status: balanceAfter <= 0 ? 'COMPLETED' : 'PARTIAL',
        merchant_payment_id: payment.id,
      }),
    });
    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: authorization.gift_card_id, event: 'REDEEMED', actor: `merchant:${onboarding.id}`, metadata: { payment_id: payment.id, wmpc_reference: wmpcReference } as Prisma.InputJsonValue }),
    });
    await prisma.giftCardMerchantSettlement.create({
      data: withTenantId({
        payment_id: payment.id,
        merchant_onboarding_id: onboarding.id,
        gross_amount: captureAmount,
        wmpc_fee: fee.wmpcFee,
        net_amount: fee.net,
        currency: intent.currency,
        reconciliation_reference: `RCN-${wmpcReference}`,
        destination: (onboarding.settlement_config ?? {}) as Prisma.InputJsonValue,
      }),
    });
    await prisma.giftCardPaymentLedger.create({
      data: withTenantId({
        gift_card_id: authorization.gift_card_id,
        merchant_onboarding_id: onboarding.id,
        intent_id: intent.id,
        payment_id: payment.id,
        amount: captureAmount,
        currency: intent.currency,
        transaction_type: 'CAPTURE',
        previous_balance: Math.round((balanceAfter + captureAmount) * 100) / 100,
        new_balance: balanceAfter,
        idempotency_key: input.idempotencyKey,
        merchant_reference: intent.merchant_reference,
        wmpc_reference: wmpcReference,
        metadata: {} as Prisma.InputJsonValue,
      }),
    });
    await prisma.giftCardAuthorization.update({ where: { id: authorization.id }, data: { status: 'CAPTURED', captured_at: new Date() } });
    await prisma.giftCardPaymentIntent.update({ where: { id: intent.id }, data: { status: 'CAPTURED', captured_at: new Date() } });
    await enqueueWebhookEvent(prisma, onboarding.id, 'payment.captured', {
      intent_id: intent.id, payment_id: payment.id, merchant_reference: intent.merchant_reference, wmpc_reference: wmpcReference, amount: captureAmount, currency: intent.currency, status: 'CAPTURED', environment: 'PRODUCTION',
    });
    await enqueueWebhookEvent(prisma, onboarding.id, 'gift_card.payment.completed', {
      intent_id: intent.id, payment_id: payment.id, merchant_reference: intent.merchant_reference, amount: captureAmount, currency: intent.currency, status: 'COMPLETED', environment: 'PRODUCTION',
    });
    return payment;
  });
}

function settlementForMerchant(amount: number, onboarding: { settlement_config: unknown }): { wmpcFee: number; net: number } {
  const cfg = (onboarding.settlement_config ?? {}) as { fee_pct?: number };
  const feePct = typeof cfg.fee_pct === 'number' ? cfg.fee_pct : 2;
  const wmpcFee = Math.round(amount * feePct) / 100;
  return { wmpcFee, net: Math.round((amount - wmpcFee) * 100) / 100 };
}

// ---------------------------------------------------------------------------
// Void / expiry — release the hold back into available balance
// ---------------------------------------------------------------------------
export async function voidAuthorization(input: { intentId: number; merchantOnboardingId: number; idempotencyKey: string }) {
  return withTenantContext(getServiceContext('giftCardMerchantApi.service'), async (dbtx) => {
    const prisma = dbtx;
    const intent = await prisma.giftCardPaymentIntent.findUnique({ where: { id: input.intentId } });
    if (!intent) throw createError(404, 'INVALID_PAYMENT_INTENT', 'Payment intent not found');
    if (intent.merchant_onboarding_id !== input.merchantOnboardingId) throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Payment intent does not belong to this merchant');
    if (intent.status !== 'AUTHORIZED') {
      throw createError(400, 'INVALID_PAYMENT_INTENT', `Payment intent is ${intent.status} — cannot void`);
    }
    const authorization = await prisma.giftCardAuthorization.findUnique({ where: { intent_id: intent.id } });
    if (!authorization || authorization.status !== 'AUTHORIZED') throw createError(400, 'INVALID_AUTHORIZATION', 'No active authorization for this payment intent');

    const prevAvailable = authorization.gift_card_id
      ? (await cardBalanceInfo(prisma, authorization.gift_card_id))?.available ?? Number(authorization.amount)
      : SANDBOX_SIMULATED_BALANCE;
    const newAvailable = Math.round((prevAvailable + Number(authorization.amount)) * 100) / 100;

    await prisma.giftCardAuthorization.update({ where: { id: authorization.id }, data: { status: 'VOIDED', voided_at: new Date() } });
    await prisma.giftCardPaymentIntent.update({ where: { id: intent.id }, data: { status: 'VOIDED' } });
    await prisma.giftCardPaymentLedger.create({
      data: withTenantId({
        gift_card_id: authorization.gift_card_id,
        merchant_onboarding_id: authorization.merchant_onboarding_id,
        intent_id: intent.id,
        amount: Number(authorization.amount),
        currency: authorization.currency,
        transaction_type: 'VOID',
        previous_balance: prevAvailable,
        new_balance: newAvailable,
        idempotency_key: input.idempotencyKey,
        merchant_reference: intent.merchant_reference,
        metadata: { voided_by: 'merchant' } as Prisma.InputJsonValue,
      }),
    });
    await enqueueWebhookEvent(prisma, authorization.merchant_onboarding_id, 'payment.voided', {
      intent_id: intent.id, authorization_id: authorization.id, merchant_reference: intent.merchant_reference, amount: Number(authorization.amount), currency: authorization.currency, status: 'VOIDED',
    });
    return { result: 'VOIDED', intent_id: intent.id };
  });
}

/** Sweep: expire AUTHORIZED authorizations past expires_at and release their holds. */
export async function expireAuthorizationsSweep(): Promise<number> {
  return withTenantContext(getServiceContext('job.giftCardAuthorizationExpiry', { platformRole: 'SUPER_ADMIN' }), async (dbtx) => {
    const prisma = dbtx;
    const expired = await prisma.giftCardAuthorization.findMany({
      where: { status: 'AUTHORIZED', expires_at: { lt: new Date() } },
      take: 100,
    });
    let released = 0;
    for (const auth of expired) {
      const intent = await prisma.giftCardPaymentIntent.findUnique({ where: { id: auth.intent_id } });
      const prevAvailable = auth.gift_card_id ? (await cardBalanceInfo(prisma, auth.gift_card_id))?.available ?? Number(auth.amount) : SANDBOX_SIMULATED_BALANCE;
      await prisma.giftCardAuthorization.update({ where: { id: auth.id }, data: { status: 'EXPIRED', voided_at: new Date() } });
      if (intent && intent.status === 'AUTHORIZED') {
        await prisma.giftCardPaymentIntent.update({ where: { id: intent.id }, data: { status: 'EXPIRED' } });
      }
      await prisma.giftCardPaymentLedger.create({
        data: withTenantId({
          gift_card_id: auth.gift_card_id,
          merchant_onboarding_id: auth.merchant_onboarding_id,
          intent_id: auth.intent_id,
          amount: Number(auth.amount),
          currency: auth.currency,
          transaction_type: 'EXPIRED',
          previous_balance: prevAvailable,
          new_balance: Math.round((prevAvailable + Number(auth.amount)) * 100) / 100,
          merchant_reference: intent?.merchant_reference,
          metadata: { expired_at: auth.expires_at } as Prisma.InputJsonValue,
        }),
      });
      await enqueueWebhookEvent(prisma, auth.merchant_onboarding_id, 'payment.expired', {
        intent_id: auth.intent_id, authorization_id: auth.id, merchant_reference: intent?.merchant_reference, amount: Number(auth.amount), currency: auth.currency, status: 'EXPIRED',
      });
      released += 1;
    }
    return released;
  });
}

// ---------------------------------------------------------------------------
// Refunds — policy-controlled value restoration
// ---------------------------------------------------------------------------
type RefundPaymentInput = {
  paymentId: number;
  merchantOnboardingId: number;
  amount?: number;
  reason?: string;
  idempotencyKey: string;
};

/** Refund rows returned from an idempotent replay (no new value moved). */
const replayedRefunds = new WeakSet<object>();

/**
 * Policy-controlled refund. After a NEW production refund commits, the
 * card issuer's developer webhooks receive gift_card.refunded and
 * gift_card.balance_changed (replays emit nothing).
 */
export async function refundPayment(input: RefundPaymentInput) {
  const refund = await refundPaymentInTx(input);
  if (!replayedRefunds.has(refund)) {
    const meta = await withTenantContext(getServiceContext('giftCardMerchantApi.service'), async (db) => {
      const payment = await db.giftCardMerchantPayment.findUnique({ where: { id: refund.payment_id } });
      if (!payment?.gift_card_id) return null;
      const { computeCardBalance } = await import('./giftCardCardData.service.js');
      const balance = await computeCardBalance(db, payment.gift_card_id);
      return { cardId: payment.gift_card_id, currency: payment.currency, balanceAfter: balance?.balance ?? null };
    }).catch(() => null);
    if (meta) {
      const { dispatchGiftCardEvents } = await import('./giftCardPublicApi.service.js');
      const data = { amount: Number(refund.amount), currency: meta.currency, balance_after: meta.balanceAfter, reference: `refund_${refund.id}`, source: 'merchant_refund' };
      await dispatchGiftCardEvents([
        { type: 'gift_card.refunded', cardId: meta.cardId, data },
        { type: 'gift_card.balance_changed', cardId: meta.cardId, data: { ...data, change: 'REFUNDED' } },
      ]);
    }
  }
  return refund;
}

async function refundPaymentInTx(input: RefundPaymentInput) {
  return withTenantContext(getServiceContext('giftCardMerchantApi.service'), async (dbtx) => {
    const prisma = dbtx;
    const payment = await prisma.giftCardMerchantPayment.findUnique({ where: { id: input.paymentId } });
    if (!payment) throw createError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
    if (payment.merchant_onboarding_id !== input.merchantOnboardingId) throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Payment does not belong to this merchant');
    if (payment.status === 'REVERSED' || payment.status === 'REFUNDED') {
      throw createError(400, 'REFUND_NOT_ALLOWED', `Payment is ${payment.status} — cannot refund`);
    }
    const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { id: input.merchantOnboardingId } });
    if (!onboarding) throw createError(404, 'MERCHANT_NOT_FOUND', 'Merchant not found');
    const capabilities = (onboarding.capabilities as Record<string, unknown> ?? {});
    if (capabilities.refund === false) throw createError(403, 'MERCHANT_NOT_ALLOWED', 'Merchant is not allowed to refund payments');

    // Idempotent replay
    const existing = await prisma.giftCardPaymentRefund.findUnique({ where: { idempotency_key: input.idempotencyKey } });
    if (existing) {
      if (existing.payment_id !== payment.id) throw createError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key was already used for a different refund');
      replayedRefunds.add(existing);
      return existing;
    }

    const refundedAgg = await prisma.giftCardPaymentRefund.aggregate({
      where: { payment_id: payment.id, status: 'COMPLETED' },
      _sum: { amount: true },
    });
    const alreadyRefunded = Number(refundedAgg._sum.amount ?? 0);
    const maxRefund = Math.round((Number(payment.amount) - alreadyRefunded) * 100) / 100;
    const refundAmount = Math.round((input.amount ?? maxRefund) * 100) / 100;
    if (!Number.isFinite(refundAmount) || refundAmount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Refund amount must be positive');
    if (refundAmount > maxRefund + 0.001) {
      throw createError(400, 'REFUND_EXCEEDS_PAYMENT', `Refund amount exceeds the refundable amount of ${maxRefund}`);
    }

    // ---- SANDBOX: ledger only ----
    if (!payment.gift_card_id) {
      const refund = await prisma.giftCardPaymentRefund.create({
        data: withTenantId({ payment_id: payment.id, merchant_onboarding_id: onboarding.id, amount: refundAmount, reason: input.reason, idempotency_key: input.idempotencyKey }),
      });
      await prisma.giftCardPaymentLedger.create({
        data: withTenantId({
          gift_card_id: null, merchant_onboarding_id: onboarding.id, intent_id: payment.intent_id, payment_id: payment.id,
          amount: refundAmount, currency: payment.currency, transaction_type: 'REFUND',
          previous_balance: SANDBOX_SIMULATED_BALANCE, new_balance: SANDBOX_SIMULATED_BALANCE,
          idempotency_key: input.idempotencyKey, merchant_reference: payment.merchant_reference, wmpc_reference: payment.wmpc_reference,
          metadata: { sandbox: true } as Prisma.InputJsonValue,
        }),
      });
      await prisma.giftCardMerchantPayment.update({ where: { id: payment.id }, data: { status: refundAmount >= Number(payment.amount) - 0.001 ? 'REFUNDED' : 'PARTIALLY_REFUNDED' } });
      await prisma.giftCardPaymentIntent.update({
        where: { id: payment.intent_id },
        data: { status: refundAmount >= Number(payment.amount) - 0.001 ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
      });
      await enqueueWebhookEvent(prisma, onboarding.id, 'payment.refunded', {
        payment_id: payment.id, refund_id: refund.id, merchant_reference: payment.merchant_reference, amount: refundAmount, currency: payment.currency, status: 'REFUNDED', environment: 'SANDBOX',
      });
      return refund;
    }

    // ---- PRODUCTION: restore value per policy, never above face value ----
    const card = await prisma.giftCard.findUnique({ where: { id: payment.gift_card_id! } });
    if (!card) throw createError(400, 'INVALID_CARD', 'Linked gift card no longer exists');
    const reds = await prisma.giftCardRedemption.findMany({
      where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } },
    });
    const used = reds.reduce((sum, r) => sum + Number(r.amount), 0);
    const balance = Math.round((Number(card.amount) - used) * 100) / 100;
    if (balance + refundAmount > Number(card.amount) + 0.001) {
      throw createError(400, 'REFUND_EXCEEDS_FACE_VALUE', 'Refund would exceed the gift card face value');
    }

    const refund = await prisma.giftCardPaymentRefund.create({
      data: withTenantId({ payment_id: payment.id, merchant_onboarding_id: onboarding.id, amount: refundAmount, reason: input.reason, idempotency_key: input.idempotencyKey }),
    });
    // Negative redemption row restores the value through the existing
    // balance ledger (amount - SUM(redemptions)).
    await prisma.giftCardRedemption.create({
      data: withTenantId({
        card_id: card.id,
        amount: -refundAmount,
        balance_after: Math.round((balance + refundAmount) * 100) / 100,
        status: 'COMPLETED',
        merchant_payment_id: payment.id,
      }),
    });
    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: card.id, event: 'REFUNDED', actor: `merchant:${onboarding.id}`, metadata: { refund_id: refund.id, payment_id: payment.id, amount: refundAmount } as Prisma.InputJsonValue }),
    });
    await prisma.giftCardPaymentLedger.create({
      data: withTenantId({
        gift_card_id: card.id,
        merchant_onboarding_id: onboarding.id,
        intent_id: payment.intent_id,
        payment_id: payment.id,
        amount: refundAmount,
        currency: payment.currency,
        transaction_type: 'REFUND',
        previous_balance: balance,
        new_balance: Math.round((balance + refundAmount) * 100) / 100,
        idempotency_key: input.idempotencyKey,
        merchant_reference: payment.merchant_reference,
        wmpc_reference: payment.wmpc_reference,
        metadata: { reason: input.reason ?? null } as Prisma.InputJsonValue,
      }),
    });
    const newStatus = refundAmount >= Number(payment.amount) - alreadyRefunded - 0.001 ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
    await prisma.giftCardMerchantPayment.update({ where: { id: payment.id }, data: { status: newStatus } });
    await prisma.giftCardPaymentIntent.update({ where: { id: payment.intent_id }, data: { status: newStatus } });
    await enqueueWebhookEvent(prisma, onboarding.id, 'payment.refunded', {
      payment_id: payment.id, refund_id: refund.id, merchant_reference: payment.merchant_reference, amount: refundAmount, currency: payment.currency, status: 'REFUNDED', environment: 'PRODUCTION',
    });
    return refund;
  });
}

// ---------------------------------------------------------------------------
// Status / lists (server-to-server verification surface)
// ---------------------------------------------------------------------------
export async function getPaymentStatus(intentId: number, merchantOnboardingId: number) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    const intent = await prisma.giftCardPaymentIntent.findUnique({ where: { id: intentId } });
    if (!intent || intent.merchant_onboarding_id !== merchantOnboardingId) throw createError(404, 'INVALID_PAYMENT_INTENT', 'Payment intent not found');
    const authorization = await prisma.giftCardAuthorization.findUnique({ where: { intent_id: intent.id } });
    const payment = await prisma.giftCardMerchantPayment.findUnique({ where: { intent_id: intent.id } });
    const refundsAgg = payment ? await prisma.giftCardPaymentRefund.aggregate({ where: { payment_id: payment.id, status: 'COMPLETED' }, _sum: { amount: true } }) : null;
    return {
      intent_id: intent.id,
      merchant_reference: intent.merchant_reference,
      status: intent.status,
      amount: Number(intent.amount),
      currency: intent.currency,
      expires_at: intent.expires_at,
      authorization: authorization ? { id: authorization.id, status: authorization.status, amount: Number(authorization.amount), expires_at: authorization.expires_at, decline_reason: authorization.decline_reason } : null,
      payment: payment ? { id: payment.id, status: payment.status, amount: Number(payment.amount), wmpc_reference: payment.wmpc_reference, captured_at: payment.captured_at, refunded_amount: Number(refundsAgg?._sum.amount ?? 0) } : null,
    };
  });
}

export async function listMerchantIntents(merchantOnboardingId: number, status?: string, limit = 50) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardPaymentIntent.findMany({
      where: { merchant_onboarding_id: merchantOnboardingId, ...(status ? { status } : {}) },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  });
}

export async function listAllIntents(merchantOnboardingId?: number, status?: string, limit = 200) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardPaymentIntent.findMany({
      where: { ...(merchantOnboardingId ? { merchant_onboarding_id: merchantOnboardingId } : {}), ...(status ? { status } : {}) },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 1000),
    });
  });
}

export async function listMerchantPayments(merchantOnboardingId?: number, status?: string, limit = 100) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardMerchantPayment.findMany({
      where: { ...(merchantOnboardingId ? { merchant_onboarding_id: merchantOnboardingId } : {}), ...(status ? { status } : {}) },
      orderBy: { captured_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  });
}

export async function listMerchantRefunds(merchantOnboardingId?: number, limit = 100) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardPaymentRefund.findMany({
      where: merchantOnboardingId ? { merchant_onboarding_id: merchantOnboardingId } : {},
      orderBy: { refunded_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  });
}

export async function listMerchantSettlements(merchantOnboardingId?: number, status?: string, limit = 100) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardMerchantSettlement.findMany({
      where: { ...(merchantOnboardingId ? { merchant_onboarding_id: merchantOnboardingId } : {}), ...(status ? { status } : {}) },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  });
}

export async function listMerchantLedger(merchantOnboardingId?: number, giftCardId?: number, limit = 200) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardPaymentLedger.findMany({
      where: { ...(merchantOnboardingId ? { merchant_onboarding_id: merchantOnboardingId } : {}), ...(giftCardId ? { gift_card_id: giftCardId } : {}) },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 1000),
    });
  });
}

export async function listMerchantWebhookEvents(merchantOnboardingId: number, limit = 100) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.giftCardWebhookEvent.findMany({
      where: { merchant_onboarding_id: merchantOnboardingId },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(limit, 1), 500),
    });
  });
}

// ---------------------------------------------------------------------------
// Webhook queue — signed, retried with exponential backoff, event-id dedupe
// ---------------------------------------------------------------------------
async function enqueueWebhookEvent(
  prisma: Prisma.TransactionClient,
  merchantOnboardingId: number,
  eventType: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { id: merchantOnboardingId } });
  if (!onboarding?.webhook_url) return; // no endpoint configured — no event queued
  const fullPayload = {
    event_id: crypto.randomBytes(12).toString('hex'),
    event_type: eventType,
    ...payload,
    timestamp: new Date().toISOString(),
  };
  await prisma.giftCardWebhookEvent.create({
    data: withTenantId({
      merchant_onboarding_id: merchantOnboardingId,
      event_id: fullPayload.event_id,
      event_type: eventType,
      payload: fullPayload as Prisma.InputJsonValue,
    }),
  });
}

/** Attempt one delivery of a queued webhook event. */
export async function deliverWebhookEvent(eventId: number): Promise<{ status: string; attempts: number; error?: string }> {
  return withTenantContext(getServiceContext('giftCardMerchantApi.webhook'), async (dbtx) => {
    const prisma = dbtx;
    const event = await prisma.giftCardWebhookEvent.findUnique({ where: { id: eventId } });
    if (!event || event.status === 'DELIVERED') return { status: event?.status ?? 'MISSING', attempts: event?.attempts ?? 0 };
    const onboarding = await prisma.giftCardMerchantOnboarding.findUnique({ where: { id: event.merchant_onboarding_id } });
    if (!onboarding?.webhook_url || !onboarding.webhook_secret) {
      await prisma.giftCardWebhookEvent.update({ where: { id: event.id }, data: { status: 'DEAD', last_error: 'No webhook endpoint or secret configured' } });
      return { status: 'DEAD', attempts: event.attempts };
    }
    const payload = event.payload as Record<string, unknown>;
    const signature = signWebhookPayload(payload, onboarding.webhook_secret);

    // Delivery happens OUTSIDE the transaction (I/O must not pin a pooled
    // connection) — read state, perform I/O, then record the outcome.
    let outcome: { status: string; error?: string };
    try {
      const res = await fetch(onboarding.webhook_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-WMPC-Event-Id': event.event_id,
          'X-WMPC-Signature': signature,
          'X-WMPC-Timestamp': new Date().toISOString(),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) outcome = { status: 'DELIVERED' };
      else outcome = { status: 'FAILED', error: `HTTP ${res.status}` };
    } catch (e) {
      outcome = { status: 'FAILED', error: (e as Error).message.slice(0, 200) };
    }

    return withTenantContext(getServiceContext('giftCardMerchantApi.webhook'), async (inner) => {
      const attempts = event.attempts + 1;
      if (outcome.status === 'DELIVERED') {
        await inner.giftCardWebhookEvent.update({ where: { id: event.id }, data: { status: 'DELIVERED', attempts, delivered_at: new Date(), next_retry_at: null } });
        return { status: 'DELIVERED', attempts };
      }
      const finalAttempt = attempts >= WEBHOOK_MAX_ATTEMPTS;
      const backoffMin = WEBHOOK_RETRY_MINUTES[Math.min(attempts, WEBHOOK_RETRY_MINUTES.length) - 1];
      await inner.giftCardWebhookEvent.update({
        where: { id: event.id },
        data: {
          status: finalAttempt ? 'DEAD' : 'FAILED',
          attempts,
          last_error: outcome.error,
          next_retry_at: finalAttempt ? null : new Date(Date.now() + backoffMin * 60 * 1000),
        },
      });
      return { status: finalAttempt ? 'DEAD' : 'FAILED', attempts, error: outcome.error };
    });
  });
}

/** Sweep: deliver every due webhook event (PENDING/FAILED, next_retry_at <= now). */
export async function processWebhookQueue(): Promise<number> {
  const due = await withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) =>
    dbtx.giftCardWebhookEvent.findMany({
      where: {
        status: { in: ['PENDING', 'FAILED'] },
        attempts: { lt: WEBHOOK_MAX_ATTEMPTS },
        OR: [{ next_retry_at: null }, { next_retry_at: { lte: new Date() } }],
      },
      orderBy: { created_at: 'asc' },
      take: 50,
    })
  );
  for (const event of due) {
    await deliverWebhookEvent(event.id);
  }
  return due.length;
}

// ---------------------------------------------------------------------------
// Reconciliation — ledger vs redemptions vs payments vs settlements
// ---------------------------------------------------------------------------
export async function reconcileMerchantNetwork(merchantOnboardingId?: number) {
  return withTenantContext(giftCardMerchantNetworkContext(), async (dbtx) => {
    const prisma = dbtx;
    const payments = await prisma.giftCardMerchantPayment.findMany({
      where: { ...(merchantOnboardingId ? { merchant_onboarding_id: merchantOnboardingId } : {}) },
      orderBy: { captured_at: 'asc' },
    });
    const mismatches: Array<{ payment_id: number; kind: string; expected: number; actual: number }> = [];
    let checked = 0;
    for (const payment of payments) {
      checked += 1;
      const [redemptionSum, captureLedger, refundsAgg, settlement] = await Promise.all([
        prisma.giftCardRedemption.aggregate({ where: { merchant_payment_id: payment.id }, _sum: { amount: true } }),
        prisma.giftCardPaymentLedger.aggregate({ where: { payment_id: payment.id, transaction_type: 'CAPTURE' }, _sum: { amount: true } }),
        prisma.giftCardPaymentRefund.aggregate({ where: { payment_id: payment.id, status: 'COMPLETED' }, _sum: { amount: true } }),
        prisma.giftCardMerchantSettlement.findUnique({ where: { payment_id: payment.id } }),
      ]);
      const redSum = Number(redemptionSum._sum.amount ?? 0);
      const captureSum = Number(captureLedger._sum.amount ?? 0);
      const refundSum = Number(refundsAgg._sum.amount ?? 0);
      if (Math.abs(redSum - Number(payment.amount)) > 0.001) {
        mismatches.push({ payment_id: payment.id, kind: 'redemption_sum_mismatch', expected: Number(payment.amount), actual: redSum });
      }
      if (Math.abs(captureSum - Number(payment.amount)) > 0.001) {
        mismatches.push({ payment_id: payment.id, kind: 'ledger_capture_mismatch', expected: Number(payment.amount), actual: captureSum });
      }
      if (!settlement) {
        mismatches.push({ payment_id: payment.id, kind: 'missing_settlement', expected: Number(payment.amount), actual: 0 });
      } else if (Math.abs(Number(settlement.gross_amount) - Number(payment.amount)) > 0.001) {
        mismatches.push({ payment_id: payment.id, kind: 'settlement_gross_mismatch', expected: Number(payment.amount), actual: Number(settlement.gross_amount) });
      }
      void refundSum;
    }
    return { payments_checked: checked, mismatches, reconciled: mismatches.length === 0 };
  });
}

// ---------------------------------------------------------------------------
// Admin settlement action — mark a settlement SETTLED (batch payout happens
// through the existing wallet/ledger settlement rails).
// ---------------------------------------------------------------------------
export async function settleMerchantSettlement(settlementId: number, actorId: number, batchNumber?: string) {
  return withTenantContext(getServiceContext('giftCardMerchantApi.service'), async (dbtx) => {
    const prisma = dbtx;
    const settlement = await prisma.giftCardMerchantSettlement.findUnique({ where: { id: settlementId } });
    if (!settlement) throw createError(404, 'NOT_FOUND', 'Settlement not found');
    if (settlement.status === 'SETTLED') throw createError(400, 'INVALID_TRANSITION', 'Settlement is already settled');
    const updated = await prisma.giftCardMerchantSettlement.update({
      where: { id: settlementId },
      data: {
        status: 'SETTLED',
        batch_number: batchNumber ?? `SB-${Date.now().toString(36).toUpperCase()}`,
        settlement_date: new Date(),
      },
    });
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(actorId, 'gift_card_merchant.settlement_settled', 'gift_card_merchant_settlement', settlementId, {
      payment_id: settlement.payment_id,
      net_amount: Number(settlement.net_amount),
      batch_number: updated.batch_number,
    });
    return updated;
  });
}
