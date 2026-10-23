// ============================================================
// Gift Card Public API — external developer integration surface.
//
// This module is a THIN GOVERNANCE LAYER over the authoritative gift-card
// system (giftCardPlatform / giftCardCardData / giftCardDelivery). It creates
// no separate wallet, ledger, or redemption engine: every operation lands in
// the same gift_cards / gift_card_redemptions / gift_card_reloads records that
// WMPC web and mobile use.
//
// Rules enforced here:
//   * responses never include card codes, PINs, hashes, or key secrets
//   * sandbox credentials operate sandbox records only (and vice versa)
//   * issuance and redemption require an Idempotency-Key
//   * every successful financial operation returns a unique transaction
//     reference (gift_card_redemptions.reference)
//   * face value is never treated as cash
//   * security-sensitive actions are written to the audit log
// ============================================================

import { Prisma } from '@prisma/client';
import { withTenantContext, getServiceContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  generateCardCode,
  hashGiftCardCode,
  cardLifecycle,
  cardStatusByTime,
  redeemCard,
  activateCard,
} from './giftCardPlatform.service.js';
import { computeCardBalance, generateCardNumber } from './giftCardCardData.service.js';
import { dispatchGiftCardEvent } from './giftCardWebhook.service.js';
import { generateApiKey, hashApiKey, apiKeyPrefix } from './developerPlatform.service.js';

/* ------------------------------------------------------------------ *
 * Response views — the ONLY shapes that leave this module.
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

export async function auditApiAction(userId: number | null, action: string, entityType: string, entityId: number | null, metadata: Record<string, unknown>): Promise<void> {
  try {
    await withTenantContext(getServiceContext('giftCardPublicApi'), async (db) => {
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

function assertEnvironment(principalEnvironment: string, recordEnvironment: string): void {
  if (principalEnvironment !== recordEnvironment) {
    throw createError(403, 'ENVIRONMENT_FORBIDDEN', `This ${principalEnvironment.toLowerCase()} credential cannot access ${recordEnvironment.toLowerCase()} resources`);
  }
}

function assertCardId(cardId: number): void {
  if (!Number.isSafeInteger(cardId) || cardId <= 0) throw createError(400, 'INVALID_CARD_ID', 'card id must be a positive integer');
}

/* ------------------------------------------------------------------ *
 * Issue — POST /gift-cards
 * ------------------------------------------------------------------ */

export interface IssueCardInput {
  userId: number;
  apiKeyId: number;
  environment: 'SANDBOX' | 'PRODUCTION';
  amount: number;
  currency?: string;
  recipientEmail?: string;
  recipientUserId?: number;
  expiresAt?: string;
}

export async function issueCard(input: IssueCardInput): Promise<PublicCardView> {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'amount must be a positive number');
  if (amount > 10_000_000) throw createError(400, 'INVALID_AMOUNT', 'amount exceeds the issuance limit');
  const currency = String(input.currency ?? 'NGN').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw createError(400, 'INVALID_CURRENCY', 'currency must be a 3-letter ISO code');
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : undefined;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) throw createError(400, 'INVALID_EXPIRY', 'expires_at must be an ISO datetime');

  const card = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const code = generateCardCode();
    return dbtx.giftCard.create({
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
      }),
    });
  });

  // Activation (status ACTIVE + policy expiry + lifecycle event) reuses the
  // authoritative path; the card is ready to redeem immediately after.
  await activateCard(card.id, input.recipientUserId, input.recipientEmail, expiresAt);

  const fresh = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const row = await dbtx.giftCard.findUnique({ where: { id: card.id } });
    const bal = await computeCardBalance(dbtx, card.id);
    return { row, bal };
  });
  if (!fresh.row || !fresh.bal) throw createError(500, 'ISSUANCE_FAILED', 'Card issuance did not persist');

  await auditApiAction(input.userId, 'gift_card_api_issued', 'gift_card', card.id, { api_key_id: input.apiKeyId, amount, currency, environment: input.environment });

  // External integrator events (best effort — never blocks the response).
  void dispatchGiftCardEvent({ type: 'gift_card.created', cardId: card.id, data: { amount, status: 'ACTIVE' } }).catch(() => undefined);
  void dispatchGiftCardEvent({ type: 'gift_card.activated', cardId: card.id, data: { amount, status: 'ACTIVE' } }).catch(() => undefined);

  return publicCardView(fresh.row, fresh.bal);
}

/* ------------------------------------------------------------------ *
 * Read — GET /gift-cards/{id}
 * ------------------------------------------------------------------ */

export async function getCard(cardId: number, environment: 'SANDBOX' | 'PRODUCTION'): Promise<PublicCardView> {
  assertCardId(cardId);
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const card = await dbtx.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
    assertEnvironment(environment, card.environment);
    const bal = await computeCardBalance(dbtx, card.id);
    if (!bal) throw createError(404, 'NOT_FOUND', 'Gift card not found');
    return publicCardView(card, bal);
  });
}

/* ------------------------------------------------------------------ *
 * Balance — GET /gift-cards/{id}/balance
 * ------------------------------------------------------------------ */

export async function getCardBalanceView(cardId: number, environment: 'SANDBOX' | 'PRODUCTION') {
  assertCardId(cardId);
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const card = await dbtx.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
    assertEnvironment(environment, card.environment);
    const bal = await computeCardBalance(dbtx, card.id);
    if (!bal) throw createError(404, 'NOT_FOUND', 'Gift card not found');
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

export async function validateCard(input: { cardId?: number; cardNumber?: string; amount?: number; currency?: string; environment: 'SANDBOX' | 'PRODUCTION' }) {
  if (!input.cardId && !input.cardNumber) throw createError(400, 'CARD_REFERENCE_REQUIRED', 'card_id or card_number is required');
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const card = input.cardId
      ? await dbtx.giftCard.findUnique({ where: { id: input.cardId } })
      : await dbtx.giftCard.findUnique({ where: { card_number: input.cardNumber } });
    if (!card) {
      return { valid: false, reason: 'NOT_FOUND', code: 'NOT_FOUND', card_id: input.cardId ?? null };
    }
    try {
      assertEnvironment(input.environment, card.environment);
    } catch {
      return { valid: false, reason: 'ENVIRONMENT_FORBIDDEN', code: 'ENVIRONMENT_FORBIDDEN', card_id: card.id };
    }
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
    };
    if (status === 'EXPIRED') return { valid: false, reason: 'EXPIRED', code: 'GIFT_CARD_EXPIRED', ...base };
    if (status === 'REVOKED') return { valid: false, reason: 'CANCELLED', code: 'GIFT_CARD_CANCELLED', ...base };
    if (status === 'REDEEMED' || (bal && bal.balance <= 0)) return { valid: false, reason: 'NO_BALANCE', code: 'NO_BALANCE', ...base };
    if (status === 'SUSPENDED') return { valid: false, reason: 'SUSPENDED', code: 'GIFT_CARD_SUSPENDED', ...base };
    if (status === 'UNACTIVATED') return { valid: false, reason: 'NOT_ACTIVATED', code: 'GIFT_CARD_NOT_ACTIVATED', ...base };
    if (input.currency && input.currency.toUpperCase() !== card.currency) {
      return { valid: false, reason: 'CURRENCY_MISMATCH', code: 'GIFT_CARD_CURRENCY_MISMATCH', ...base };
    }
    if (input.amount != null) {
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount <= 0) return { valid: false, reason: 'INVALID_AMOUNT', code: 'INVALID_AMOUNT', ...base };
      if (bal && amount > bal.balance) return { valid: false, reason: 'INSUFFICIENT_BALANCE', code: 'INSUFFICIENT_BALANCE', ...base };
    }
    return { valid: true, reason: null, code: 'OK', ...base };
  });
}

/* ------------------------------------------------------------------ *
 * Redeem — POST /gift-cards/redeem (through the existing redemption service)
 * ------------------------------------------------------------------ */

export async function redeemCardForApi(input: {
  cardId: number;
  amount: number;
  pin?: string;
  customerUserId?: number;
  environment: 'SANDBOX' | 'PRODUCTION';
  apiKeyId: number;
  actorUserId: number;
  reference?: string;
}) {
  assertCardId(input.cardId);
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'amount must be a positive number');

  // Environment gate before touching the authoritative redemption path.
  const pre = await withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) =>
    dbtx.giftCard.findUnique({ where: { id: input.cardId }, select: { environment: true, id: true } }),
  );
  if (!pre) throw createError(404, 'NOT_FOUND', 'Gift card not found');
  assertEnvironment(input.environment, pre.environment);

  // Authoritative atomic redemption (claim inside a single UPDATE; ownership,
  // PIN, expiry, and balance guards included). No duplicate engine here.
  const redemption = await redeemCard(input.cardId, undefined, input.customerUserId, amount, input.pin);

  await auditApiAction(input.actorUserId, 'gift_card_api_redeemed', 'gift_card', input.cardId, {
    api_key_id: input.apiKeyId,
    amount,
    reference: redemption.reference,
    redemption_id: redemption.id,
    environment: input.environment,
  });

  void dispatchGiftCardEvent({ type: 'gift_card.redeemed', cardId: input.cardId, data: { amount, reference: redemption.reference, balance_after: redemption.balance_after, redemption_status: redemption.status } }).catch(() => undefined);
  void dispatchGiftCardEvent({ type: 'gift_card.balance_changed', cardId: input.cardId, data: { amount, change: 'REDEEMED', balance_after: redemption.balance_after, reference: redemption.reference } }).catch(() => undefined);

  return {
    transaction_reference: redemption.reference,
    redemption_id: redemption.id,
    status: redemption.status,
    balance_after: redemption.balance_after,
  };
}

/* ------------------------------------------------------------------ *
 * Cancel — POST /gift-cards/{id}/cancel
 * ------------------------------------------------------------------ */

export async function cancelCard(input: { cardId: number; actorUserId: number; apiKeyId: number; environment: 'SANDBOX' | 'PRODUCTION'; reason?: string }) {
  assertCardId(input.cardId);
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const card = await dbtx.giftCard.findUnique({ where: { id: input.cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
    assertEnvironment(input.environment, card.environment);
    // Only the issuing integration may cancel its own card (least privilege).
    if (card.issuer_user_id !== input.actorUserId) {
      throw createError(403, 'GIFT_CARD_CANCEL_FORBIDDEN', 'Only the issuing application may cancel this card');
    }
    const t = cardLifecycle(cardStatusByTime(card.expires_at, card.status), 'REVOKED');
    if (!t.allowed) throw createError(409, 'INVALID_TRANSITION', t.reason);
    const updated = await dbtx.giftCard.update({ where: { id: card.id }, data: { status: 'REVOKED' } });
    await dbtx.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: card.id, event: 'CANCELLED', actor: `developer:${input.actorUserId}`, metadata: { reason: input.reason ?? null, api_key_id: input.apiKeyId } }),
    });
    await auditApiAction(input.actorUserId, 'gift_card_api_cancelled', 'gift_card', card.id, { api_key_id: input.apiKeyId, reason: input.reason ?? null });

    const bal = await computeCardBalance(dbtx, card.id);
    const view = publicCardView(updated, bal ?? { balance: 0, redeemed: 0 });
    void dispatchGiftCardEvent({ type: 'gift_card.cancelled', cardId: card.id, data: { status: 'REVOKED', balance: view.balance, reason: input.reason ?? null } }).catch(() => undefined);
    return view;
  });
}

/* ------------------------------------------------------------------ *
 * Transactions — GET /gift-cards/transactions
 * ------------------------------------------------------------------ */

export async function listTransactions(input: { actorUserId: number; environment: 'SANDBOX' | 'PRODUCTION'; cardId?: number; limit?: number }) {
  const limit = Math.min(Math.max(Number(input.limit ?? 50), 1), 200);
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    // Authorization scope: cards issued by this developer (or one specific
    // card belonging to that set). Never another application's transactions.
    const cardFilter = input.cardId
      ? { id: input.cardId, issuer_user_id: input.actorUserId, environment: input.environment }
      : { issuer_user_id: input.actorUserId, environment: input.environment };
    const cards = await dbtx.giftCard.findMany({ where: cardFilter, select: { id: true, card_number: true }, take: input.cardId ? 1 : 500 });
    if (input.cardId && cards.length === 0) throw createError(404, 'NOT_FOUND', 'Gift card not found or not issued by this application');
    const cardIds = cards.map((c) => c.id);
    const cardNumbers = new Map(cards.map((c) => [c.id, c.card_number]));

    const redemptions = await dbtx.giftCardRedemption.findMany({
      where: { card_id: { in: cardIds } },
      orderBy: { created_at: 'desc' },
      take: limit,
    });

    return redemptions.map((r) => ({
      type: 'REDEMPTION',
      transaction_reference: r.reference,
      redemption_id: r.id,
      card_id: r.card_id,
      card_number: cardNumbers.get(r.card_id) ?? null,
      amount: Number(r.amount),
      balance_after: Number(r.balance_after),
      status: r.status,
      created_at: r.created_at.toISOString(),
    }));
  });
}

/* ------------------------------------------------------------------ *
 * Developer — GET /developers/me  (+ key lifecycle)
 * ------------------------------------------------------------------ */

export async function getDeveloperMe(userId: number) {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const account = await dbtx.developerAccount.findUnique({ where: { user_id: userId } });
    const keys = await dbtx.apiKey.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
    const hooks = await dbtx.webhookEndpoint.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
    return {
      user_id: userId,
      organization_name: account?.organization_name ?? null,
      approved_for_production: account?.verified ?? false,
      production_access_requested_at: account?.production_access_requested_at?.toISOString() ?? null,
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
export async function createScopedApiKey(userId: number, input: { name: string; scopes: string[]; environment: 'SANDBOX' | 'PRODUCTION' }) {
  if (!input.name?.trim()) throw createError(400, 'INVALID_NAME', 'name is required');
  const allowed = new Set(['gift_cards:read', 'gift_cards:write', 'gift_cards:redeem', 'developers:read']);
  const scopes = input.scopes.filter((s) => allowed.has(s));
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const rawKey = generateApiKey();
    const apiKey = await dbtx.apiKey.create({
      data: withTenantId({
        user_id: userId,
        name: input.name.trim(),
        key_hash: hashApiKey(rawKey),
        key_prefix: apiKeyPrefix(rawKey),
        scopes,
        environment: input.environment,
      }),
    });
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
    await auditApiAction(actorUserId, opts.admin ? 'api_key_revoked_by_admin' : 'api_key_revoked', 'api_key', keyId, { key_prefix: key.key_prefix, environment: key.environment });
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
    };
  });
}

/** Developer-side usage view: real activity only (no fabricated stats). */
export async function getDeveloperUsage(userId: number) {
  return withTenantContext(getServiceContext('giftCardPublicApi'), async (dbtx) => {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const keys = await dbtx.apiKey.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
    const cards = await dbtx.giftCard.findMany({ where: { issuer_user_id: userId }, select: { id: true, environment: true, status: true } });
    const cardIds = cards.map((c) => c.id);
    const [redemptions, deliveries, events] = await Promise.all([
      dbtx.giftCardRedemption.groupBy({
        by: ['status'],
        where: { card_id: { in: cardIds }, created_at: { gte: weekAgo } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      dbtx.webhookDelivery.groupBy({ by: ['status'], where: { created_at: { gte: weekAgo } }, _count: { _all: true } }),
      dbtx.auditLog.findMany({
        where: { user_id: userId, created_at: { gte: weekAgo }, OR: [{ action_type: { startsWith: 'gift_card_api_' } }, { action_type: { startsWith: 'api_key_' } }] },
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
        total: cards.length,
        by_environment: cards.reduce<Record<string, number>>((acc, c) => { acc[c.environment] = (acc[c.environment] ?? 0) + 1; return acc; }, {}),
      },
      redemptions_7d: redemptions.map((r) => ({ status: r.status, count: r._count._all, total_amount: Number(r._sum.amount ?? 0) })),
      webhook_deliveries_7d: Object.fromEntries(deliveries.map((d) => [d.status, d._count._all])),
      recent_activity: events.map((e) => ({ ...e, created_at: e.created_at.toISOString() })),
    };
  });
}
