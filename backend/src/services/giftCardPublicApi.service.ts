// ============================================================
// Gift Card Public API — external developer integration surface.
//
// This module is a THIN GOVERNANCE LAYER over the authoritative gift-card
// system (giftCardPlatform / giftCardCardData / giftCardDelivery / wallet).
// It creates no separate wallet, ledger, or redemption engine: every
// operation lands in the same gift_cards / gift_card_redemptions /
// wallet_ledger records that WMPC web and mobile use.
//
// AUTHORIZATION MODEL (what an application may touch):
//   * ISSUER access — cards this developer account issued. Readable by id
//     (details, balance, transactions), redeemable, cancellable.
//   * HOLDER access — any other card in the credential's environment, but
//     ONLY when the integration presents the secret card `code` (and PIN when
//     one is set), exactly as a customer presents a card at checkout. Holder
//     access permits validate + redeem; never read-by-id, never cancel.
//     A card ASSIGNED to a WMPC account can only be redeemed by that account
//     inside WMPC — possession of the code is not authorization for it.
//   * Anything else is a uniform 404 (no id/number enumeration oracle).
//     Failed code look-ups are throttled per credential (code guessing).
//
// FINANCIAL RULES:
//   * production issuance is OFF until a super admin enables it, honours
//     per-card / per-day caps + allowed currencies, and is FUNDED from the
//     developer's own WMPC wallet (debit + ledger row in the SAME transaction
//     as the card) — face value is never minted from nothing
//   * cancellation refunds any outstanding balance to whoever funded the card
//   * reversals restore value to the card (never above face value), only for
//     redemptions performed by the same developer account, at most once in
//     total per redemption amount, within REVERSAL_WINDOW_DAYS
//   * every successful financial operation returns a unique transaction
//     reference (WGC-I issuance · WGC-R redemption · WGC-V reversal · WGC-X
//     cancellation)
//   * responses never include card codes, PINs, hashes, or key secrets —
//     the only exception is SANDBOX test-card provisioning (test data)
//   * face value is stored value for goods and services, never cash
// ============================================================

import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { withTenantContext, withFreshTenantContext, getServiceContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  generateCardCode,
  hashGiftCardCode,
  cardLifecycle,
  cardStatusByTime,
  redeemCard,
  activateCard,
  createDistribution,
} from './giftCardPlatform.service.js';
import { computeCardBalance, generateCardNumber, hashCardPin } from './giftCardCardData.service.js';
import { dispatchGiftCardEvent, type GiftCardWebhookInput } from './giftCardWebhook.service.js';
import { generateApiKey, hashApiKey, apiKeyPrefix } from './developerPlatform.service.js';

export type ApiEnvironment = 'SANDBOX' | 'PRODUCTION';

/** Sandbox issuance ceiling per card (test value only). */
export const SANDBOX_MAX_ISSUE_AMOUNT = 1_000_000;
/** Absolute per-card ceiling in any environment. */
export const ABSOLUTE_MAX_ISSUE_AMOUNT = 10_000_000;
/** Redemptions older than this can no longer be reversed through the API. */
export const REVERSAL_WINDOW_DAYS = 180;
/** Failed card-code look-ups allowed per credential per window. */
export const CODE_FAILURE_LIMIT = 10;
export const CODE_FAILURE_WINDOW_MS = 15 * 60 * 1000;

export const DEVELOPER_SCOPES = [
  'gift_cards:read',
  'gift_cards:write',
  'gift_cards:redeem',
  'gift_cards:refund',
  'developers:read',
  'sms:read',
  'sms:write',
] as const;

/* ------------------------------------------------------------------ *
 * References
 * ------------------------------------------------------------------ */

function reference(prefix: 'I' | 'V' | 'X'): string {
  return `WGC-${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

/* ------------------------------------------------------------------ *
 * Response views — the ONLY card shapes that leave this module.
 * ------------------------------------------------------------------ */

export interface PublicCardView {
  id: number;
  card_number: string | null;
  status: string;
  amount: number;
  balance: number;
  redeemed_amount: number;
  currency: string;
  environment: string;
  issued_at: string | null;
  expires_at: string | null;
  activated_at: string | null;
  redeemed_at: string | null;
  created_at: string;
}

/** Sanitize a card row into the permitted public view. NEVER includes code. */
export function publicCardView(card: {
  id: number;
  card_number: string | null;
  status: string;
  amount: Prisma.Decimal | number;
  currency: string;
  environment: string;
  issued_at: Date | null;
  expires_at: Date | null;
  activated_at: Date | null;
  redeemed_at: Date | null;
  created_at: Date;
}, balance: { balance: number; redeemed: number }): PublicCardView {
  return {
    id: card.id,
    card_number: card.card_number,
    status: cardStatusByTime(card.expires_at, card.status),
    amount: Number(card.amount),
    balance: balance.balance,
    redeemed_amount: balance.redeemed,
    currency: card.currency,
    environment: card.environment,
    issued_at: card.issued_at?.toISOString() ?? null,
    expires_at: card.expires_at?.toISOString() ?? null,
    activated_at: card.activated_at?.toISOString() ?? null,
    redeemed_at: card.redeemed_at?.toISOString() ?? null,
    created_at: card.created_at.toISOString(),
  };
}

/**
 * Append an audit row in its OWN committed transaction: security evidence
 * (failed look-ups, denied operations) must survive the caller's rollback.
 */
export async function auditApiAction(userId: number | null, action: string, entityType: string, entityId: number | null, metadata: Record<string, unknown>): Promise<void> {
  try {
    await withFreshTenantContext(getServiceContext('giftCardPublicApi'), async (db) => {
      await db.auditLog.create({
        data: withTenantId({
          user_id: userId,
          role: 'DEVELOPER_API',
          action_type: action,
          entity_type: entityType,
          entity_id: entityId ?? undefined,
          metadata: metadata as Prisma.InputJsonValue,
        }),
      });
    });
  } catch {
    // Audit degradation must not fail financial flows.
  }
}

/** Fire webhooks strictly AFTER the business transaction has committed. */
function emit(events: GiftCardWebhookInput[]): void {
  void dispatchGiftCardEvents(events);
}

/** Dispatch events in order (used by other modules after their commit). Never throws. */
export async function dispatchGiftCardEvents(events: GiftCardWebhookInput[]): Promise<void> {
  for (const event of events) await dispatchGiftCardEvent(event).catch(() => undefined);
}

function assertEnvironment(principalEnvironment: string, recordEnvironment: string): void {
  if (principalEnvironment !== recordEnvironment) {
    throw createError(403, 'ENVIRONMENT_FORBIDDEN', `This ${principalEnvironment.toLowerCase()} credential cannot access ${recordEnvironment.toLowerCase()} resources`);
  }
}

function assertCardId(cardId: number): void {
  if (!Number.isSafeInteger(cardId) || cardId <= 0) throw createError(400, 'INVALID_CARD_ID', 'card id must be a positive integer');
}

const notFound = () => createError(404, 'NOT_FOUND', 'Gift card not found');

/* ------------------------------------------------------------------ *
 * Code-guessing shield (per credential)
 * ------------------------------------------------------------------ */

// Same single-instance assumption as the credential middleware's windows; a
// horizontally scaled deployment should back these with Redis.
const codeFailures = new Map<number, number[]>();

function assertCodeAttemptsAllowed(apiKeyId: number): void {
  const now = Date.now();
  const window = (codeFailures.get(apiKeyId) ?? []).filter((ts) => now - ts < CODE_FAILURE_WINDOW_MS);
  codeFailures.set(apiKeyId, window);
  if (window.length >= CODE_FAILURE_LIMIT) {
    throw createError(429, 'CODE_ATTEMPTS_EXCEEDED', 'Too many unrecognised gift card codes from this credential. Try again later.');
  }
}

async function recordCodeFailure(actor: ApiActor): Promise<void> {
  const window = codeFailures.get(actor.apiKeyId) ?? [];
  window.push(Date.now());
  codeFailures.set(actor.apiKeyId, window);
  await auditApiAction(actor.userId, 'gift_card_api_code_lookup_failed', 'api_key', actor.apiKeyId, {
    environment: actor.environment,
    failures_in_window: window.length,
  });
}

/** Test helper. */
export function resetCodeAttemptState(): void {
  codeFailures.clear();
}

/* ------------------------------------------------------------------ *
 * Card resolution (the single authorization choke point)
 * ------------------------------------------------------------------ */

export interface ApiActor {
  userId: number;
  apiKeyId: number;
  environment: ApiEnvironment;
}

export interface CardReference {
  cardId?: number;
  cardNumber?: string;
  code?: string;
}

type CardRow = Prisma.GiftCardGetPayload<Record<string, never>>;
export type CardAccess = 'ISSUER' | 'HOLDER';

/**
 * Resolve a card the credential is authorized to act on.
 *   allowHolder=false → only cards issued by this developer account.
 *   allowHolder=true  → also any card whose secret code is presented.
 * Unauthorized and nonexistent cards are indistinguishable (404).
 */
async function resolveCard(
  dbtx: Prisma.TransactionClient,
  actor: ApiActor,
  ref: CardReference,
  allowHolder: boolean,
): Promise<{ card: CardRow; access: CardAccess } | { failure: 'CODE_NOT_FOUND' }> {
  if (ref.code !== undefined) {
    if (!allowHolder) throw createError(400, 'CODE_NOT_ACCEPTED', 'This operation identifies cards by id only');
    assertCodeAttemptsAllowed(actor.apiKeyId);
    const code = ref.code.trim();
    const card = (await dbtx.giftCard.findFirst({ where: { code_hash: hashGiftCardCode(code) } }))
      ?? (await dbtx.giftCard.findUnique({ where: { code } }));
    if (!card || card.environment !== actor.environment || (ref.cardId !== undefined && ref.cardId !== card.id)) {
      return { failure: 'CODE_NOT_FOUND' };
    }
    return { card, access: card.issuer_user_id === actor.userId ? 'ISSUER' : 'HOLDER' };
  }

  if (ref.cardId === undefined && !ref.cardNumber) {
    throw createError(400, 'CARD_REFERENCE_REQUIRED', 'card_id, card_number or code is required');
  }
  if (ref.cardId !== undefined) assertCardId(ref.cardId);
  const card = ref.cardId !== undefined
    ? await dbtx.giftCard.findUnique({ where: { id: ref.cardId } })
    : await dbtx.giftCard.findUnique({ where: { card_number: ref.cardNumber } });
  // Read-by-reference is ISSUER-only: another application's (or a
  // customer's) card is reported exactly like a card that does not exist.
  if (!card || card.issuer_user_id !== actor.userId) throw notFound();
  assertEnvironment(actor.environment, card.environment);
  return { card, access: 'ISSUER' };
}

async function resolveOrThrow(dbtx: Prisma.TransactionClient, actor: ApiActor, ref: CardReference, allowHolder: boolean) {
  const resolved = await resolveCard(dbtx, actor, ref, allowHolder);
  if ('failure' in resolved) throw notFound();
  return resolved;
}

/* ------------------------------------------------------------------ *
 * Issue — POST /gift-cards
 * ------------------------------------------------------------------ */

export interface IssueCardInput {
  userId: number;
  apiKeyId: number;
  environment: ApiEnvironment;
  amount: number;
  currency?: string;
  recipientEmail?: string;
  recipientUserId?: number;
  expiresAt?: string;
}

export interface IssueCardResult extends PublicCardView {
  transaction_reference: string;
  funding: { source: 'DEVELOPER_WALLET' | 'SANDBOX'; amount_debited: number; wallet_balance_after: number | null };
  delivery: { channel: 'email'; status: string } | null;
}

function startOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function issueCard(input: IssueCardInput): Promise<IssueCardResult> {
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'amount must be a positive number');
  if (amount > ABSOLUTE_MAX_ISSUE_AMOUNT) throw createError(400, 'ISSUANCE_LIMIT_EXCEEDED', 'amount exceeds the platform issuance limit');
  const currency = String(input.currency ?? 'NGN').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw createError(400, 'INVALID_CURRENCY', 'currency must be a 3-letter ISO code');
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : undefined;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) throw createError(400, 'INVALID_EXPIRY', 'expires_at must be an ISO datetime');
  if (expiresAt && expiresAt.getTime() <= Date.now()) throw createError(400, 'INVALID_EXPIRY', 'expires_at must be in the future');
  const isProduction = input.environment === 'PRODUCTION';

  const issued = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    // Serialize issuance per developer so daily caps cannot be raced.
    await dbtx.$queryRawUnsafe('SELECT id FROM developer_accounts WHERE user_id = $1 FOR UPDATE', input.userId);
    const account = await dbtx.developerAccount.findUnique({ where: { user_id: input.userId } });

    let wallet: { id: number; balance: Prisma.Decimal; frozen_balance: Prisma.Decimal; currency: string; is_frozen: boolean } | null = null;
    if (isProduction) {
      // Configured issuance rules (super-admin managed).
      if (!account?.production_issuance_enabled) {
        throw createError(403, 'ISSUANCE_NOT_ENABLED', 'Production issuance has not been enabled for this developer account');
      }
      if (!(account.allowed_currencies ?? []).includes(currency)) {
        throw createError(400, 'CURRENCY_NOT_ALLOWED', `Issuance in ${currency} is not permitted for this account`);
      }
      if (account.max_issue_amount != null && amount > Number(account.max_issue_amount)) {
        throw createError(400, 'ISSUANCE_LIMIT_EXCEEDED', `amount exceeds the per-card issuance limit of ${Number(account.max_issue_amount)}`);
      }
      if (account.daily_issue_limit != null) {
        const today = await dbtx.giftCard.aggregate({
          where: { issuer_user_id: input.userId, environment: 'PRODUCTION', issuance_reference: { not: null }, created_at: { gte: startOfUtcDay() } },
          _sum: { amount: true },
        });
        const used = Number(today._sum.amount ?? 0);
        if (used + amount > Number(account.daily_issue_limit) + 0.001) {
          throw createError(403, 'DAILY_ISSUANCE_LIMIT_EXCEEDED', `Daily issuance limit of ${Number(account.daily_issue_limit)} would be exceeded (used ${used})`);
        }
      }
      // Funding: the face value comes out of the developer's WMPC wallet.
      wallet = await dbtx.wallet.findUnique({ where: { user_id: input.userId } });
      if (!wallet) throw createError(402, 'ISSUANCE_FUNDING_REQUIRED', 'Fund your WMPC wallet before issuing production gift cards');
      if (wallet.currency !== currency) {
        throw createError(400, 'CURRENCY_NOT_ALLOWED', `Your wallet is denominated in ${wallet.currency}; production cards must be issued in ${wallet.currency}`);
      }
      if (wallet.is_frozen) throw createError(403, 'WALLET_FROZEN', 'Your WMPC wallet is frozen');
      if (Number(wallet.balance) - Number(wallet.frozen_balance) < amount) {
        throw createError(402, 'INSUFFICIENT_FUNDS', 'Wallet balance is insufficient to fund this gift card');
      }
    } else if (amount > SANDBOX_MAX_ISSUE_AMOUNT) {
      throw createError(400, 'ISSUANCE_LIMIT_EXCEEDED', `Sandbox cards are limited to ${SANDBOX_MAX_ISSUE_AMOUNT}`);
    }

    if (input.recipientUserId != null) {
      const recipient = await dbtx.user.findUnique({ where: { id: input.recipientUserId }, select: { id: true } });
      if (!recipient) throw createError(400, 'INVALID_RECIPIENT', 'recipient_user_id does not identify a WMPC account');
    }

    const issuanceReference = reference('I');
    const code = generateCardCode();
    const card = await dbtx.giftCard.create({
      data: withTenantId({
        code,
        code_hash: hashGiftCardCode(code),
        card_number: generateCardNumber(),
        amount,
        currency,
        environment: input.environment,
        issuer_user_id: input.userId,
        recipient_email: input.recipientEmail ?? null,
        issued_at: new Date(),
        issuance_reference: issuanceReference,
        funding_source: isProduction ? 'DEVELOPER_WALLET' : 'SANDBOX',
      }),
    });

    let walletBalanceAfter: number | null = null;
    if (isProduction && wallet) {
      const { debitWalletInTx } = await import('./wallet.service.js');
      const debit = await debitWalletInTx(dbtx, wallet.id, amount, issuanceReference, {
        category: 'PURCHASE',
        description: `Gift card issuance ${card.card_number}`,
        relatedUserId: input.userId,
        relatedEntity: 'gift_card',
        relatedEntityId: card.id,
        metadata: { gift_card_issuance: true, api_key_id: input.apiKeyId, card_number: card.card_number },
      });
      walletBalanceAfter = debit.balanceAfter;
    }

    // Activation reuses the authoritative path INSIDE this transaction
    // (status ACTIVE + policy expiry + lifecycle event).
    await activateCard(card.id, input.recipientUserId, input.recipientEmail, expiresAt);
    await dbtx.giftCardLifecycleEvent.create({
      data: withTenantId({
        card_id: card.id,
        event: 'ISSUED',
        actor: `developer:${input.userId}`,
        metadata: { reference: issuanceReference, api_key_id: input.apiKeyId, funding_source: isProduction ? 'DEVELOPER_WALLET' : 'SANDBOX' } as Prisma.InputJsonValue,
      }),
    });

    const row = await dbtx.giftCard.findUnique({ where: { id: card.id } });
    const bal = await computeCardBalance(dbtx, card.id);
    if (!row || !bal) throw createError(500, 'ISSUANCE_FAILED', 'Card issuance did not persist');
    return { row, bal, issuanceReference, walletBalanceAfter };
  });

  await auditApiAction(input.userId, 'gift_card_api_issued', 'gift_card', issued.row.id, {
    api_key_id: input.apiKeyId, amount, currency, environment: input.environment,
    reference: issued.issuanceReference, funding_source: isProduction ? 'DEVELOPER_WALLET' : 'SANDBOX',
  });

  // Recipient delivery through the existing WMPC delivery service (the code
  // goes to the recipient, never back to the integrator). Sandbox never
  // sends real messages.
  let delivery: IssueCardResult['delivery'] = null;
  if (input.recipientEmail) {
    if (!isProduction) {
      delivery = { channel: 'email', status: 'SKIPPED_SANDBOX' };
    } else {
      try {
        const dist = await createDistribution(issued.row.id, 'email', input.recipientEmail);
        const { deliverDistribution } = await import('./giftCardDelivery.service.js');
        const outcome = await deliverDistribution(dist.id) as { status?: string; delivered?: boolean };
        delivery = { channel: 'email', status: outcome.status ?? (outcome.delivered ? 'SENT' : 'QUEUED') };
      } catch {
        delivery = { channel: 'email', status: 'QUEUED' };
      }
    }
  }

  emit([
    { type: 'gift_card.created', cardId: issued.row.id, data: { amount, status: 'ACTIVE', reference: issued.issuanceReference } },
    { type: 'gift_card.activated', cardId: issued.row.id, data: { amount, status: 'ACTIVE' } },
  ]);

  return {
    ...publicCardView(issued.row, issued.bal),
    transaction_reference: issued.issuanceReference,
    funding: {
      source: isProduction ? 'DEVELOPER_WALLET' : 'SANDBOX',
      amount_debited: isProduction ? amount : 0,
      wallet_balance_after: issued.walletBalanceAfter,
    },
    delivery,
  };
}

/* ------------------------------------------------------------------ *
 * Read — GET /gift-cards/{id}   ·   Balance — GET /gift-cards/{id}/balance
 * ------------------------------------------------------------------ */

export async function getCard(actor: ApiActor, cardId: number): Promise<PublicCardView> {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const { card } = await resolveOrThrow(dbtx, actor, { cardId }, false);
    const bal = await computeCardBalance(dbtx, card.id);
    if (!bal) throw notFound();
    return publicCardView(card, bal);
  });
}

export async function getCardBalanceView(actor: ApiActor, cardId: number) {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const { card } = await resolveOrThrow(dbtx, actor, { cardId }, false);
    const bal = await computeCardBalance(dbtx, card.id);
    if (!bal) throw notFound();
    return {
      card_id: card.id,
      card_number: card.card_number,
      balance: bal.balance,
      redeemed_amount: bal.redeemed,
      currency: card.currency,
      status: cardStatusByTime(card.expires_at, card.status),
      environment: card.environment,
    };
  });
}

/* ------------------------------------------------------------------ *
 * Validate — POST /gift-cards/validate (no mutation, no redemption)
 * ------------------------------------------------------------------ */

export async function validateCard(actor: ApiActor, input: CardReference & { amount?: number; currency?: string }) {
  if (input.cardId === undefined && !input.cardNumber && input.code === undefined) {
    throw createError(400, 'CARD_REFERENCE_REQUIRED', 'card_id, card_number or code is required');
  }
  const outcome = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    let resolved: Awaited<ReturnType<typeof resolveCard>>;
    try {
      resolved = await resolveCard(dbtx, actor, input, true);
    } catch (e) {
      if ((e as { code?: string }).code === 'NOT_FOUND') return { result: { valid: false, reason: 'NOT_FOUND', code: 'NOT_FOUND', card_id: null } };
      if ((e as { code?: string }).code === 'ENVIRONMENT_FORBIDDEN') return { result: { valid: false, reason: 'ENVIRONMENT_FORBIDDEN', code: 'ENVIRONMENT_FORBIDDEN', card_id: input.cardId ?? null } };
      throw e;
    }
    if ('failure' in resolved) return { codeFailure: true as const, result: { valid: false, reason: 'NOT_FOUND', code: 'NOT_FOUND', card_id: null } };

    const { card, access } = resolved;
    const bal = await computeCardBalance(dbtx, card.id);
    const status = cardStatusByTime(card.expires_at, card.status);
    const base = {
      card_id: card.id,
      card_number: card.card_number,
      status,
      raw_status: card.status,
      balance: bal?.balance ?? 0,
      currency: card.currency,
      environment: card.environment,
      expires_at: card.expires_at?.toISOString() ?? null,
      pin_required: Boolean(card.pin_hash),
      access,
    };
    if (status === 'EXPIRED') return { result: { valid: false, reason: 'EXPIRED', code: 'GIFT_CARD_EXPIRED', ...base } };
    if (status === 'REVOKED') return { result: { valid: false, reason: 'CANCELLED', code: 'GIFT_CARD_CANCELLED', ...base } };
    if (status === 'REDEEMED' || (bal && bal.balance <= 0)) return { result: { valid: false, reason: 'NO_BALANCE', code: 'NO_BALANCE', ...base } };
    if (status === 'SUSPENDED') return { result: { valid: false, reason: 'SUSPENDED', code: 'GIFT_CARD_SUSPENDED', ...base } };
    if (status === 'UNACTIVATED') return { result: { valid: false, reason: 'NOT_ACTIVATED', code: 'GIFT_CARD_NOT_ACTIVATED', ...base } };
    if (access === 'HOLDER' && card.owner_id != null) {
      return { result: { valid: false, reason: 'ASSIGNED_TO_ACCOUNT', code: 'GIFT_CARD_OWNERSHIP', ...base } };
    }
    if (input.currency && input.currency.toUpperCase() !== card.currency) {
      return { result: { valid: false, reason: 'CURRENCY_MISMATCH', code: 'GIFT_CARD_CURRENCY_MISMATCH', ...base } };
    }
    if (input.amount != null) {
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount <= 0) return { result: { valid: false, reason: 'INVALID_AMOUNT', code: 'INVALID_AMOUNT', ...base } };
      if (bal && amount > bal.balance) return { result: { valid: false, reason: 'INSUFFICIENT_BALANCE', code: 'INSUFFICIENT_BALANCE', ...base } };
    }
    return { result: { valid: true, reason: null, code: 'OK', ...base } };
  });
  if ('codeFailure' in outcome && outcome.codeFailure) await recordCodeFailure(actor);
  return outcome.result;
}

/* ------------------------------------------------------------------ *
 * Redeem — POST /gift-cards/redeem (through the existing redemption service)
 * ------------------------------------------------------------------ */

export async function redeemCardForApi(input: {
  cardId?: number;
  code?: string;
  amount: number;
  pin?: string;
  currency?: string;
  customerUserId?: number;
  environment: ApiEnvironment;
  apiKeyId: number;
  actorUserId: number;
}) {
  const actor: ApiActor = { userId: input.actorUserId, apiKeyId: input.apiKeyId, environment: input.environment };
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'amount must be a positive number');

  // Authorization BEFORE touching the authoritative redemption path.
  const resolved = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) =>
    resolveCard(dbtx, actor, { cardId: input.cardId, code: input.code }, true));
  if ('failure' in resolved) {
    await recordCodeFailure(actor);
    throw notFound();
  }
  const { card, access } = resolved;

  if (input.currency && input.currency.toUpperCase() !== card.currency) {
    throw createError(400, 'GIFT_CARD_CURRENCY_MISMATCH', `This card is denominated in ${card.currency}`);
  }
  // A card assigned to a WMPC account is redeemable only by that account
  // inside WMPC. Possession of the code does not authorize an integration.
  if (access === 'HOLDER' && card.owner_id != null) {
    await auditApiAction(actor.userId, 'gift_card_api_redeem_denied', 'gift_card', card.id, { api_key_id: actor.apiKeyId, reason: 'assigned_to_account' });
    throw createError(403, 'GIFT_CARD_OWNERSHIP', 'This gift card is assigned to a WMPC account and can only be redeemed by its owner');
  }
  // customer_user_id is only meaningful for cards this developer issued to
  // that account; it can never be used to impersonate another card's owner.
  const customerUserId = access === 'ISSUER' ? input.customerUserId : undefined;

  // Authoritative atomic redemption (row lock + conditional claim; PIN,
  // ownership, expiry, balance and velocity guards). No duplicate engine.
  const redemption = await redeemCard(card.id, undefined, customerUserId, amount, input.pin, { apiKeyId: actor.apiKeyId });

  await auditApiAction(actor.userId, 'gift_card_api_redeemed', 'gift_card', card.id, {
    api_key_id: actor.apiKeyId, amount, access, reference: redemption.reference,
    redemption_id: redemption.id, environment: actor.environment,
  });

  emit([
    { type: 'gift_card.redeemed', cardId: card.id, data: { amount, reference: redemption.reference, balance_after: redemption.balance_after, redemption_status: redemption.status } },
    { type: 'gift_card.balance_changed', cardId: card.id, data: { amount, change: 'REDEEMED', balance_after: redemption.balance_after, reference: redemption.reference } },
  ]);

  return {
    transaction_reference: redemption.reference,
    redemption_id: redemption.id,
    card_id: card.id,
    card_number: card.card_number,
    amount,
    currency: card.currency,
    status: redemption.status,
    balance_after: redemption.balance_after,
  };
}

/* ------------------------------------------------------------------ *
 * Reverse — POST /gift-cards/redemptions/{reference}/reverse
 * ------------------------------------------------------------------ */

export async function reverseRedemption(input: { actor: ApiActor; reference: string; amount?: number; reason?: string }) {
  const { actor } = input;
  const requested = input.amount != null ? Math.round(Number(input.amount) * 100) / 100 : undefined;
  if (requested !== undefined && (!Number.isFinite(requested) || requested <= 0)) {
    throw createError(400, 'INVALID_AMOUNT', 'amount must be a positive number');
  }
  const notFoundRedemption = () => createError(404, 'NOT_FOUND', 'Redemption not found');

  const result = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const original = await dbtx.giftCardRedemption.findUnique({ where: { reference: input.reference } });
    if (!original || Number(original.amount) <= 0 || original.reversal_of_id != null || original.api_key_id == null) throw notFoundRedemption();
    // Only redemptions performed by THIS developer account are reversible.
    const performedBy = await dbtx.apiKey.findUnique({ where: { id: original.api_key_id }, select: { user_id: true } });
    if (!performedBy || performedBy.user_id !== actor.userId) throw notFoundRedemption();

    // Serialize with every other balance change on this card.
    await dbtx.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', original.card_id);
    const card = await dbtx.giftCard.findUnique({ where: { id: original.card_id } });
    if (!card || card.environment !== actor.environment) throw notFoundRedemption();

    if (Date.now() - original.created_at.getTime() > REVERSAL_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
      throw createError(409, 'REVERSAL_WINDOW_EXPIRED', `Redemptions can be reversed within ${REVERSAL_WINDOW_DAYS} days`);
    }
    const status = cardStatusByTime(card.expires_at, card.status);
    if (status === 'REVOKED') throw createError(409, 'GIFT_CARD_CANCELLED', 'Value cannot be restored to a cancelled card');
    if (status === 'EXPIRED') throw createError(409, 'GIFT_CARD_EXPIRED', 'Value cannot be restored to an expired card');
    if (status === 'SUSPENDED') throw createError(409, 'GIFT_CARD_SUSPENDED', 'The card is suspended pending review');

    const prior = await dbtx.giftCardRedemption.aggregate({ where: { reversal_of_id: original.id }, _sum: { amount: true } });
    const alreadyReversed = Math.round(-Number(prior._sum.amount ?? 0) * 100) / 100;
    const reversible = Math.round((Number(original.amount) - alreadyReversed) * 100) / 100;
    if (reversible <= 0) throw createError(409, 'ALREADY_REVERSED', 'This redemption has already been fully reversed');
    const amount = requested ?? reversible;
    if (amount > reversible + 0.001) {
      throw createError(400, 'REVERSAL_EXCEEDS_REDEMPTION', `At most ${reversible} of this redemption can still be reversed`);
    }

    const bal = await computeCardBalance(dbtx, card.id);
    const balanceAfter = Math.round(((bal?.balance ?? 0) + amount) * 100) / 100;
    if (balanceAfter > Number(card.amount) + 0.001) {
      throw createError(409, 'REVERSAL_EXCEEDS_FACE_VALUE', 'A reversal can never raise the balance above the card value');
    }

    const reversalReference = reference('V');
    // Negative redemption row restores value through the SAME balance ledger
    // (amount − Σ redemptions) the marketplace and merchant network use.
    const row = await dbtx.giftCardRedemption.create({
      data: withTenantId({
        card_id: card.id,
        user_id: original.user_id,
        amount: -amount,
        balance_after: balanceAfter,
        status: 'COMPLETED',
        reference: reversalReference,
        api_key_id: actor.apiKeyId,
        reversal_of_id: original.id,
      }),
    });
    if (card.status === 'REDEEMED') {
      await dbtx.giftCard.update({ where: { id: card.id }, data: { status: 'ACTIVE', redeemed_at: null } });
    }
    await dbtx.giftCardLifecycleEvent.create({
      data: withTenantId({
        card_id: card.id,
        event: 'REFUNDED',
        actor: `developer:${actor.userId}`,
        metadata: { reference: reversalReference, reversal_of: original.reference, amount, reason: input.reason ?? null, api_key_id: actor.apiKeyId } as Prisma.InputJsonValue,
      }),
    });
    return {
      transaction_reference: reversalReference,
      reversal_id: row.id,
      reversal_of: original.reference,
      card_id: card.id,
      card_number: card.card_number,
      amount,
      currency: card.currency,
      reversed_total: Math.round((alreadyReversed + amount) * 100) / 100,
      status: alreadyReversed + amount >= Number(original.amount) - 0.001 ? 'REVERSED' : 'PARTIALLY_REVERSED',
      balance_after: balanceAfter,
    };
  });

  await auditApiAction(actor.userId, 'gift_card_api_reversed', 'gift_card', result.card_id, {
    api_key_id: actor.apiKeyId, amount: result.amount, reference: result.transaction_reference,
    reversal_of: result.reversal_of, reason: input.reason ?? null, environment: actor.environment,
  });
  emit([
    { type: 'gift_card.refunded', cardId: result.card_id, data: { amount: result.amount, reference: result.transaction_reference, reversal_of: result.reversal_of, balance_after: result.balance_after } },
    { type: 'gift_card.balance_changed', cardId: result.card_id, data: { amount: result.amount, change: 'REFUNDED', balance_after: result.balance_after, reference: result.transaction_reference } },
  ]);
  return result;
}

/* ------------------------------------------------------------------ *
 * Cancel — POST /gift-cards/{id}/cancel
 * ------------------------------------------------------------------ */

export async function cancelCard(input: { cardId: number; actorUserId: number; apiKeyId: number; environment: ApiEnvironment; reason?: string }) {
  const actor: ApiActor = { userId: input.actorUserId, apiKeyId: input.apiKeyId, environment: input.environment };
  assertCardId(input.cardId);

  const result = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    await dbtx.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', input.cardId);
    // Only the issuing integration may cancel (anything else is a 404).
    const { card } = await resolveOrThrow(dbtx, actor, { cardId: input.cardId }, false);
    // Stored value assigned to a WMPC account belongs to that customer; only
    // WMPC administrators may cancel it (and the owner is then refunded).
    if (card.owner_id != null && card.owner_id !== actor.userId) {
      throw createError(409, 'GIFT_CARD_ASSIGNED', 'This card is assigned to a WMPC account; contact WMPC support to cancel it');
    }
    const t = cardLifecycle(cardStatusByTime(card.expires_at, card.status), 'REVOKED');
    if (!t.allowed) throw createError(409, 'INVALID_TRANSITION', t.reason);

    const bal = await computeCardBalance(dbtx, card.id);
    const outstanding = Math.max(0, bal?.balance ?? 0);
    const cancelReference = reference('X');
    let refunded = 0;
    if (card.funding_source === 'DEVELOPER_WALLET' && outstanding > 0) {
      const { ensureWallet, creditWalletInTx } = await import('./wallet.service.js');
      const wallet = (await dbtx.wallet.findUnique({ where: { user_id: actor.userId } })) ?? (await ensureWallet(actor.userId));
      await creditWalletInTx(dbtx, wallet.id, outstanding, cancelReference, {
        category: 'REFUND',
        description: `Gift card ${card.card_number} cancelled — unredeemed balance returned to issuer`,
        relatedUserId: actor.userId,
        relatedEntity: 'gift_card',
        relatedEntityId: card.id,
        metadata: { gift_card_cancellation: true, api_key_id: actor.apiKeyId, issuance_reference: card.issuance_reference },
      });
      refunded = outstanding;
    }

    const updated = await dbtx.giftCard.update({ where: { id: card.id }, data: { status: 'REVOKED' } });
    await dbtx.giftCardLifecycleEvent.create({
      data: withTenantId({
        card_id: card.id,
        event: 'CANCELLED',
        actor: `developer:${actor.userId}`,
        metadata: { reason: input.reason ?? null, api_key_id: actor.apiKeyId, reference: cancelReference, refunded_amount: refunded, voided_balance: outstanding } as Prisma.InputJsonValue,
      }),
    });
    return {
      ...publicCardView(updated, bal ?? { balance: 0, redeemed: 0 }),
      transaction_reference: cancelReference,
      voided_balance: outstanding,
      refunded_amount: refunded,
      refunded_to: refunded > 0 ? 'DEVELOPER_WALLET' as const : null,
    };
  });

  await auditApiAction(actor.userId, 'gift_card_api_cancelled', 'gift_card', result.id, {
    api_key_id: actor.apiKeyId, reason: input.reason ?? null, reference: result.transaction_reference, refunded_amount: result.refunded_amount,
  });
  emit([{ type: 'gift_card.cancelled', cardId: result.id, data: { status: 'REVOKED', voided_balance: result.voided_balance, reference: result.transaction_reference, reason: input.reason ?? null } }]);
  return result;
}

/* ------------------------------------------------------------------ *
 * Transactions — GET /gift-cards/transactions
 * ------------------------------------------------------------------ */

export interface TransactionRow {
  type: 'ISSUANCE' | 'REDEMPTION' | 'REVERSAL' | 'REFUND' | 'CANCELLATION';
  transaction_reference: string | null;
  card_id: number;
  card_number: string | null;
  amount: number;
  balance_after: number | null;
  status: string;
  redemption_id: number | null;
  reversal_of: string | null;
  created_at: string;
}

/**
 * Unified, authorized history: issuance, redemptions (incl. holder-code
 * redemptions this developer performed on other cards), reversals, merchant
 * refunds on issued cards, and cancellations. Newest first; page with
 * `before` (the previous page's last created_at).
 */
export async function listTransactions(input: { actorUserId: number; environment: ApiEnvironment; cardId?: number; limit?: number; before?: string }): Promise<{ items: TransactionRow[]; next_before: string | null }> {
  const limit = Math.min(Math.max(Number(input.limit ?? 50) || 50, 1), 200);
  const before = input.before ? new Date(input.before) : null;
  if (before && Number.isNaN(before.getTime())) throw createError(400, 'INVALID_CURSOR', 'before must be an ISO datetime');
  if (input.cardId !== undefined) assertCardId(input.cardId);

  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    if (input.cardId !== undefined) {
      const visible = await dbtx.$queryRawUnsafe<Array<{ ok: number }>>(
        `SELECT 1 AS ok FROM gift_cards gc
          WHERE gc.id = $1 AND gc.environment = $3
            AND (gc.issuer_user_id = $2 OR EXISTS (
              SELECT 1 FROM gift_card_redemptions r JOIN api_keys k ON k.id = r.api_key_id
               WHERE r.card_id = gc.id AND k.user_id = $2))`,
        input.cardId, input.actorUserId, input.environment,
      );
      if (visible.length === 0) throw createError(404, 'NOT_FOUND', 'Gift card not found or not visible to this application');
    }

    const rows = await dbtx.$queryRawUnsafe<Array<{
      type: TransactionRow['type']; transaction_reference: string | null; card_id: number; card_number: string | null;
      amount: number; balance_after: number | null; status: string; redemption_id: number | null; reversal_of: string | null; created_at: Date;
    }>>(
      `SELECT * FROM (
         SELECT 'ISSUANCE'::text AS type, gc.issuance_reference AS transaction_reference, gc.id AS card_id, gc.card_number,
                gc.amount::float8 AS amount, gc.amount::float8 AS balance_after, 'COMPLETED'::text AS status,
                NULL::int AS redemption_id, NULL::text AS reversal_of, gc.created_at
           FROM gift_cards gc
          WHERE gc.issuer_user_id = $1 AND gc.environment = $2 AND gc.issuance_reference IS NOT NULL
         UNION ALL
         SELECT CASE WHEN r.reversal_of_id IS NOT NULL THEN 'REVERSAL' WHEN r.amount < 0 THEN 'REFUND' ELSE 'REDEMPTION' END,
                r.reference, r.card_id, gc.card_number, ABS(r.amount)::float8, r.balance_after::float8, r.status,
                r.id, orig.reference, r.created_at
           FROM gift_card_redemptions r
           JOIN gift_cards gc ON gc.id = r.card_id
           LEFT JOIN gift_card_redemptions orig ON orig.id = r.reversal_of_id
          WHERE gc.environment = $2
            AND (gc.issuer_user_id = $1 OR r.api_key_id IN (SELECT id FROM api_keys WHERE user_id = $1))
         UNION ALL
         SELECT 'CANCELLATION', e.metadata->>'reference', gc.id, gc.card_number,
                COALESCE((e.metadata->>'refunded_amount')::float8, 0), NULL::float8, 'COMPLETED',
                NULL::int, NULL::text, e.created_at
           FROM gift_card_lifecycle_events e
           JOIN gift_cards gc ON gc.id = e.card_id
          WHERE gc.issuer_user_id = $1 AND gc.environment = $2 AND e.event = 'CANCELLED'
            AND e.metadata->>'reference' IS NOT NULL
       ) t
       WHERE ($3::int IS NULL OR t.card_id = $3)
         AND ($4::timestamp IS NULL OR t.created_at < $4::timestamp)
       ORDER BY t.created_at DESC, t.transaction_reference DESC
       LIMIT $5`,
      input.actorUserId, input.environment, input.cardId ?? null, before, limit,
    );

    const items: TransactionRow[] = rows.map((r) => ({
      type: r.type,
      transaction_reference: r.transaction_reference,
      card_id: Number(r.card_id),
      card_number: r.card_number,
      amount: Number(r.amount),
      balance_after: r.balance_after == null ? null : Number(r.balance_after),
      status: r.status,
      redemption_id: r.redemption_id == null ? null : Number(r.redemption_id),
      reversal_of: r.reversal_of,
      created_at: new Date(r.created_at).toISOString(),
    }));
    return { items, next_before: items.length === limit ? items[items.length - 1].created_at : null };
  });
}

/* ------------------------------------------------------------------ *
 * Sandbox test cards — POST /gift-cards/sandbox/test-cards
 * ------------------------------------------------------------------ */

export const SANDBOX_TEST_PIN = '1234';

interface TestCardSpec {
  scenario: string;
  amount: number;
  currency?: string;
  status?: string;
  expired?: boolean;
  pin?: boolean;
  assigned?: boolean;
  expect: string;
}

const TEST_CARD_SPECS: TestCardSpec[] = [
  { scenario: 'ACTIVE', amount: 50_000, expect: 'Redeem succeeds: partial (PARTIAL) then the remainder (COMPLETED). Reverse a redemption to restore value.' },
  { scenario: 'LOW_BALANCE', amount: 100, expect: 'Redeeming more than 100 fails with INSUFFICIENT_BALANCE; validate reports it without side effects.' },
  { scenario: 'EXPIRED', amount: 5_000, expired: true, expect: 'Validate → GIFT_CARD_EXPIRED; redeem fails with GIFT_CARD_EXPIRED.' },
  { scenario: 'CANCELLED', amount: 5_000, status: 'REVOKED', expect: 'Validate → GIFT_CARD_CANCELLED; redeem is refused.' },
  { scenario: 'SUSPENDED', amount: 5_000, status: 'SUSPENDED', expect: 'Validate → GIFT_CARD_SUSPENDED; redeem is refused.' },
  { scenario: 'PIN_PROTECTED', amount: 5_000, pin: true, expect: `Redeem requires pin "${SANDBOX_TEST_PIN}"; a missing or wrong PIN fails with GIFT_CARD_PIN_REQUIRED / GIFT_CARD_PIN_INVALID.` },
  { scenario: 'USD_CURRENCY', amount: 100, currency: 'USD', expect: 'Validate or redeem with currency "NGN" → GIFT_CARD_CURRENCY_MISMATCH.' },
  { scenario: 'ASSIGNED_TO_ACCOUNT', amount: 5_000, assigned: true, expect: 'Redeem without customer_user_id fails with GIFT_CARD_OWNERSHIP; with customer_user_id = your user id it succeeds. Cancellation is refused (GIFT_CARD_ASSIGNED) unless the owner is you.' },
];

export async function provisionSandboxTestCards(actor: ApiActor) {
  if (actor.environment !== 'SANDBOX') {
    throw createError(403, 'SANDBOX_ONLY', 'Test cards can only be provisioned with a sandbox credential');
  }
  const created = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const recent = await dbtx.giftCard.count({
      where: { issuer_user_id: actor.userId, environment: 'SANDBOX', created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });
    if (recent > 2_000) throw createError(429, 'SANDBOX_QUOTA_EXCEEDED', 'Sandbox card quota reached for the last 24 hours');

    const now = Date.now();
    const out = [];
    for (const spec of TEST_CARD_SPECS) {
      const code = generateCardCode('WMPC-TEST');
      const issuanceReference = reference('I');
      const card = await dbtx.giftCard.create({
        data: withTenantId({
          code,
          code_hash: hashGiftCardCode(code),
          pin_hash: spec.pin ? hashCardPin(SANDBOX_TEST_PIN) : null,
          card_number: generateCardNumber(),
          amount: spec.amount,
          currency: spec.currency ?? 'NGN',
          environment: 'SANDBOX',
          status: spec.status ?? 'ACTIVE',
          owner_id: spec.assigned ? actor.userId : null,
          issuer_user_id: actor.userId,
          issued_at: new Date(now),
          activated_at: new Date(now),
          expires_at: spec.expired ? new Date(now - 24 * 60 * 60 * 1000) : new Date(now + 365 * 24 * 60 * 60 * 1000),
          issuance_reference: issuanceReference,
          funding_source: 'SANDBOX',
        }),
      });
      await dbtx.giftCardLifecycleEvent.create({
        data: withTenantId({ card_id: card.id, event: 'ISSUED', actor: `developer:${actor.userId}`, metadata: { reference: issuanceReference, sandbox_test_card: spec.scenario } as Prisma.InputJsonValue }),
      });
      out.push({
        scenario: spec.scenario,
        card_id: card.id,
        card_number: card.card_number,
        // SANDBOX TEST DATA ONLY — production codes are never returned.
        code,
        pin: spec.pin ? SANDBOX_TEST_PIN : null,
        amount: spec.amount,
        currency: spec.currency ?? 'NGN',
        owner_user_id: spec.assigned ? actor.userId : null,
        expected: spec.expect,
      });
    }
    return out;
  });
  await auditApiAction(actor.userId, 'gift_card_api_sandbox_test_cards', 'api_key', actor.apiKeyId, { count: created.length });
  return {
    environment: 'SANDBOX',
    note: 'Sandbox test data. These codes have no monetary value and only work with sandbox credentials. Use X-WMPC-Simulate to exercise service errors.',
    cards: created,
  };
}

/* ------------------------------------------------------------------ *
 * Developer — GET /developers/me  (+ key lifecycle)
 * ------------------------------------------------------------------ */

function accountAccessView(account: {
  verified: boolean; api_access_enabled: boolean; sandbox_access_enabled: boolean; production_issuance_enabled: boolean;
  max_issue_amount: Prisma.Decimal | null; daily_issue_limit: Prisma.Decimal | null; allowed_currencies: string[];
} | null) {
  return {
    api_access_enabled: account?.api_access_enabled ?? true,
    sandbox_access_enabled: account?.sandbox_access_enabled ?? true,
    production_access_approved: account?.verified ?? false,
    production_issuance: {
      enabled: account?.production_issuance_enabled ?? false,
      max_card_amount: account?.max_issue_amount != null ? Number(account.max_issue_amount) : null,
      daily_limit: account?.daily_issue_limit != null ? Number(account.daily_issue_limit) : null,
      allowed_currencies: account?.allowed_currencies ?? ['NGN'],
      funding_source: 'DEVELOPER_WALLET',
    },
    sandbox_issuance: { max_card_amount: SANDBOX_MAX_ISSUE_AMOUNT },
  };
}

export async function getDeveloperMe(userId: number, current?: { apiKeyId: number; environment: ApiEnvironment; scopes: string[] }) {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const account = await dbtx.developerAccount.findUnique({ where: { user_id: userId } });
    const keys = await dbtx.apiKey.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
    const hooks = await dbtx.webhookEndpoint.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
    return {
      user_id: userId,
      organization_name: account?.organization_name ?? null,
      approved_for_production: account?.verified ?? false,
      production_access_requested_at: account?.production_access_requested_at?.toISOString() ?? null,
      access: accountAccessView(account),
      current_credential: current ? { api_key_id: current.apiKeyId, environment: current.environment, scopes: current.scopes } : null,
      api_keys: keys.map((k) => ({
        id: k.id,
        name: k.name,
        key_prefix: k.key_prefix,
        scopes: k.scopes,
        environment: k.environment,
        is_active: k.is_active,
        rate_limit_per_min: k.rate_limit_per_min,
        quota_per_day: k.quota_per_day,
        rotated_at: k.rotated_at?.toISOString() ?? null,
        last_used_at: k.last_used_at?.toISOString() ?? null,
        created_at: k.created_at.toISOString(),
      })),
      webhooks: hooks.map((h) => ({ id: h.id, url: h.url, events: h.events, is_active: h.is_active, created_at: h.created_at.toISOString() })),
    };
  });
}

/** Rotate an API key in place — the new secret is returned exactly once. */
export async function rotateApiKey(userId: number, keyId: number) {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const key = await dbtx.apiKey.findUnique({ where: { id: keyId } });
    if (!key || key.user_id !== userId) throw createError(404, 'NOT_FOUND', 'API key not found');
    if (!key.is_active) throw createError(409, 'KEY_REVOKED', 'A revoked key cannot be rotated');
    const rawKey = generateApiKey();
    const updated = await dbtx.apiKey.update({
      where: { id: keyId },
      data: { key_hash: hashApiKey(rawKey), key_prefix: apiKeyPrefix(rawKey), rotated_at: new Date() },
    });
    await auditApiAction(userId, 'api_key_rotated', 'api_key', keyId, { key_prefix: updated.key_prefix, environment: updated.environment });
    return {
      apiKey: {
        id: updated.id,
        name: updated.name,
        key_prefix: updated.key_prefix,
        scopes: updated.scopes,
        environment: updated.environment,
        is_active: updated.is_active,
        rotated_at: updated.rotated_at?.toISOString() ?? null,
      },
      rawKey, // shown ONCE
    };
  });
}

/** Create a scoped developer API key (sandbox or production). */
export async function createScopedApiKey(userId: number, input: { name: string; scopes: string[]; environment: ApiEnvironment }) {
  if (!input.name?.trim()) throw createError(400, 'INVALID_NAME', 'name is required');
  const allowed = new Set<string>(DEVELOPER_SCOPES);
  const unknown = input.scopes.filter((s) => !allowed.has(s));
  if (unknown.length) throw createError(400, 'INVALID_SCOPE', `Unknown scope(s): ${unknown.join(', ')}`);
  const scopes = [...new Set(input.scopes)];
  if (scopes.length === 0) throw createError(400, 'INVALID_SCOPE', 'Select at least one scope');
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const account = await dbtx.developerAccount.findUnique({ where: { user_id: userId } });
    if (account && !account.api_access_enabled) throw createError(403, 'API_ACCESS_DISABLED', 'API access has been disabled for this developer account');
    const rawKey = generateApiKey();
    const apiKey = await dbtx.apiKey.create({
      data: withTenantId({
        user_id: userId,
        name: input.name.trim().slice(0, 120),
        key_hash: hashApiKey(rawKey),
        key_prefix: apiKeyPrefix(rawKey),
        scopes,
        environment: input.environment,
      }),
    });
    // Every key holder is a registered developer application.
    if (!account) {
      await dbtx.developerAccount.create({ data: withTenantId({ user_id: userId }) });
    }
    await auditApiAction(userId, 'api_key_created', 'api_key', apiKey.id, { scopes, environment: input.environment, key_prefix: apiKey.key_prefix });
    return {
      apiKey: {
        id: apiKey.id,
        name: apiKey.name,
        key_prefix: apiKey.key_prefix,
        scopes: apiKey.scopes,
        environment: apiKey.environment,
        is_active: apiKey.is_active,
        created_at: apiKey.created_at.toISOString(),
      },
      rawKey, // shown ONCE
    };
  });
}

/** Instant revocation (also used by super-admin compromise response). */
export async function revokeScopedApiKey(actorUserId: number, keyId: number, opts: { admin?: boolean } = {}) {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const key = await dbtx.apiKey.findUnique({ where: { id: keyId } });
    if (!key || (!opts.admin && key.user_id !== actorUserId)) throw createError(404, 'NOT_FOUND', 'API key not found');
    const updated = await dbtx.apiKey.update({ where: { id: keyId }, data: { is_active: false } });
    await auditApiAction(actorUserId, opts.admin ? 'api_key_revoked_by_admin' : 'api_key_revoked', 'api_key', keyId, { key_prefix: key.key_prefix, environment: key.environment, owner_user_id: key.user_id });
    return { id: updated.id, is_active: updated.is_active };
  });
}

/**
 * Request production access — puts the developer application in the
 * super-admin approval queue. Production credentials stay blocked until an
 * admin approves (see developerApiAuth's PRODUCTION_ACCESS_NOT_APPROVED gate).
 */
export async function requestProductionAccess(userId: number, input: { organizationName?: string }) {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const account = await dbtx.developerAccount.upsert({
      where: { user_id: userId },
      create: withTenantId({
        user_id: userId,
        organization_name: input.organizationName ?? null,
        production_access_requested_at: new Date(),
      }),
      update: {
        ...(input.organizationName ? { organization_name: input.organizationName } : {}),
        production_access_requested_at: new Date(),
      },
    });
    await auditApiAction(userId, 'production_access_requested', 'developer_account', account.id, {
      organization_name: account.organization_name,
      approved_for_production: account.verified,
    });
    return {
      user_id: userId,
      organization_name: account.organization_name,
      production_access_requested_at: account.production_access_requested_at?.toISOString() ?? null,
      approved_for_production: account.verified,
      access: accountAccessView(account),
    };
  });
}

/** Developer-side usage view: real activity only (no fabricated stats). */
export async function getDeveloperUsage(userId: number) {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const keys = await dbtx.apiKey.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
    const keyIds = keys.map((k) => k.id);
    const endpoints = await dbtx.webhookEndpoint.findMany({ where: { user_id: userId }, select: { id: true } });
    const endpointIds = endpoints.map((e) => e.id);
    const cardsByEnv = await dbtx.giftCard.groupBy({ by: ['environment'], where: { issuer_user_id: userId }, _count: { _all: true } });
    const [redemptions, deliveries, events] = await Promise.all([
      // Redemptions performed by THIS developer's credentials only.
      keyIds.length
        ? dbtx.giftCardRedemption.groupBy({
          by: ['status'],
          where: { api_key_id: { in: keyIds }, amount: { gt: 0 }, created_at: { gte: weekAgo } },
          _count: { _all: true },
          _sum: { amount: true },
        })
        : Promise.resolve([] as Array<{ status: string; _count: { _all: number }; _sum: { amount: Prisma.Decimal | null } }>),
      // Deliveries to THIS developer's endpoints only (never platform-wide).
      endpointIds.length
        ? dbtx.webhookDelivery.groupBy({ by: ['status'], where: { endpoint_id: { in: endpointIds }, created_at: { gte: weekAgo } }, _count: { _all: true } })
        : Promise.resolve([] as Array<{ status: string; _count: { _all: number } }>),
      dbtx.auditLog.findMany({
        where: { user_id: userId, created_at: { gte: weekAgo }, OR: [{ action_type: { startsWith: 'gift_card_api_' } }, { action_type: { startsWith: 'api_key_' } }, { action_type: { startsWith: 'webhook_' } }] },
        orderBy: { created_at: 'desc' },
        take: 50,
        select: { action_type: true, entity_type: true, entity_id: true, created_at: true },
      }),
    ]);
    return {
      api_keys: keys.map((k) => ({
        id: k.id, name: k.name, key_prefix: k.key_prefix, environment: k.environment,
        is_active: k.is_active, last_used_at: k.last_used_at?.toISOString() ?? null,
        rate_limit_per_min: k.rate_limit_per_min, quota_per_day: k.quota_per_day,
      })),
      cards_issued: {
        total: cardsByEnv.reduce((sum, row) => sum + row._count._all, 0),
        by_environment: Object.fromEntries(cardsByEnv.map((row) => [row.environment, row._count._all])),
      },
      redemptions_7d: redemptions.map((r) => ({ status: r.status, count: r._count._all, total_amount: Number(r._sum.amount ?? 0) })),
      webhook_deliveries_7d: Object.fromEntries(deliveries.map((d) => [d.status, d._count._all])),
      recent_activity: events.map((e) => ({ ...e, created_at: e.created_at.toISOString() })),
    };
  });
}
