import {
  GiftCardTradeQuoteStatus,
  GiftCardTradeReconciliationStatus,
  GiftCardTradeStatus,
  Prisma,
  WalletTransactionCategory,
} from '@prisma/client';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import {
  getServiceContext,
  withTenantContext,
  withTenantId,
} from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { notify } from '../notification.service.js';
import { creditWalletExactInTx } from '../wallet.service.js';
import { bookGiftCardProceedsSettled } from '../marketplaceFunding.service.js';
import { assertGiftCardTradingReleaseEnabled, getGiftCardTradingReleaseGate } from './releaseGate.js';
import { assertGiftCardTradingProviderApproved, isGiftCardTradingProviderApproved } from './commercialApproval.js';
import { isCommercialActivityAllowed, type CommercialApprovalRecord } from '../commercialEligibility.js';
import {
  compareMoney2,
  computeQuoteBreakdown,
  formatMinor2,
  parsePositiveMinor2,
  parsePositiveRate4,
} from './decimalMoney.js';
import {
  assertNoForbiddenAccountCredentials,
  computeCardCodeFingerprint,
  decryptSensitivePayload,
  encryptSensitivePayload,
  maskCardCode,
  sanitizeForAuditAndLogs,
} from './securityCrypto.js';
import {
  createProviderAdapter,
  mapExternalStatusToInternal,
  type GiftCardTradingProviderAdapter,
  type NormalizedProviderRedemptionResult,
  type ProviderTransportConfig,
} from './providerAdapter.js';

const prisma = new PrismaClient(prismaClientOptions());
const PLATFORM_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: null,
  serviceIdentity: 'gift-card-trading.platform',
};

export const TRADE_FINAL_STATUSES = new Set<GiftCardTradeStatus>([
  'REJECTED', 'SETTLED', 'FAILED', 'CANCELLED', 'DISPUTED',
]);

const PROVIDER_TRADE_TRANSITIONS: Record<GiftCardTradeStatus, ReadonlySet<GiftCardTradeStatus>> = {
  PENDING_SUBMISSION: new Set(['SUBMITTED', 'UNDER_REVIEW', 'VERIFICATION_PENDING', 'VERIFIED', 'REJECTED', 'FAILED', 'DISPUTED', 'CANCELLED', 'PROCESSING', 'SETTLEMENT_PENDING', 'SETTLED']),
  SUBMITTED: new Set(['UNDER_REVIEW', 'VERIFICATION_PENDING', 'VERIFIED', 'REJECTED', 'FAILED', 'DISPUTED', 'CANCELLED', 'PROCESSING', 'SETTLEMENT_PENDING', 'SETTLED']),
  UNDER_REVIEW: new Set(['SUBMITTED', 'VERIFICATION_PENDING', 'VERIFIED', 'REJECTED', 'FAILED', 'DISPUTED', 'CANCELLED', 'PROCESSING', 'SETTLEMENT_PENDING', 'SETTLED']),
  VERIFICATION_PENDING: new Set(['UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'FAILED', 'DISPUTED', 'CANCELLED', 'PROCESSING', 'SETTLEMENT_PENDING', 'SETTLED']),
  VERIFIED: new Set(['PROCESSING', 'SETTLEMENT_PENDING', 'REJECTED', 'FAILED', 'DISPUTED', 'CANCELLED', 'SETTLED']),
  PROCESSING: new Set(['SETTLEMENT_PENDING', 'SETTLED', 'FAILED', 'DISPUTED']),
  SETTLEMENT_PENDING: new Set(['SETTLED', 'FAILED', 'DISPUTED']),
  SETTLED: new Set(),
  REJECTED: new Set(),
  FAILED: new Set(),
  DISPUTED: new Set(),
  CANCELLED: new Set(),
};

export function canTransitionProviderTradeStatus(from: GiftCardTradeStatus, to: GiftCardTradeStatus): boolean {
  return from === to || PROVIDER_TRADE_TRANSITIONS[from].has(to);
}

function userContext(tenantId: number, userId: number): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: null,
    tenantRole: null,
    serviceIdentity: 'gift-card-trading.customer',
  };
}

function providerContext(): RequestContext {
  return getServiceContext('gift-card-trading.provider', { ...PLATFORM_CONTEXT });
}

export async function resolveCustomerTenant(userId: number): Promise<number> {
  const user = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { id: true, tenant_id: true, account_status: true } }),
  );
  if (!user || user.account_status !== 'ACTIVE') {
    throw createError(403, 'CUSTOMER_NOT_ELIGIBLE', 'An active WMPC account is required');
  }
  if (user.tenant_id == null) {
    throw createError(403, 'CUSTOMER_TENANT_REQUIRED', 'Customer account is not assigned to an active WMPC tenant');
  }
  return user.tenant_id;
}

function requireId(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw createError(400, 'INVALID_ID', `${label} must be a positive integer`);
  }
  return value;
}

function ensureFreshRate(product: {
  exchange_rate: Prisma.Decimal | null;
  rate_updated_at: Date | null;
  rate_max_age_seconds: number;
}): void {
  if (!product.exchange_rate || !product.rate_updated_at) {
    throw createError(503, 'RATE_UNAVAILABLE', 'No current provider-sourced or audited admin rate is available');
  }
  const maxAgeMs = Math.max(1, product.rate_max_age_seconds) * 1000;
  if (Date.now() - product.rate_updated_at.getTime() > maxAgeMs) {
    throw createError(503, 'RATE_STALE', 'The gift card exchange rate is stale; quotes are temporarily unavailable');
  }
}

export function isProviderCapabilityEligible(adapter: GiftCardTradingProviderAdapter): boolean {
  return adapter.capabilities.canQuote && adapter.capabilities.canVerify && adapter.capabilities.canRedeem && adapter.capabilities.canSettle && !adapter.capabilities.manualReviewOnly;
}

async function markProviderHealthy(providerId: number): Promise<void> {
  await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.update({
      where: { id: providerId },
      data: { health_status: 'HEALTHY', consecutive_failures: 0, circuit_open_until: null, last_health_check_at: new Date(), last_error: null },
    }),
  );
}

async function markProviderFailure(providerId: number, error: unknown): Promise<void> {
  await withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const provider = await tx.giftCardTradeProvider.findUnique({ where: { id: providerId } });
    if (!provider) return;
    const failures = provider.consecutive_failures + 1;
    const opened = failures >= 3;
    await tx.giftCardTradeProvider.update({
      where: { id: providerId },
      data: {
        consecutive_failures: failures,
        health_status: opened ? 'OUTAGE' : 'DEGRADED',
        circuit_open_until: opened ? new Date(Date.now() + 60_000) : provider.circuit_open_until,
        last_health_check_at: new Date(),
        last_error: sanitizeForAuditAndLogs((error as Error).message).slice(0, 300),
      },
    });
  });
}

function safeProviderResponse(response: NormalizedProviderRedemptionResult) {
  return sanitizeForAuditAndLogs({
    providerReference: response.providerReference,
    providerStatus: response.providerStatus,
    mappedStatus: response.mappedStatus,
    approvedCardAmount: response.approvedCardAmount,
    settlementReference: response.settlementReference,
    settlementAmountNgn: response.settlementAmountNgn,
    rejectionReason: response.rejectionReason,
    resubmissionAllowed: response.resubmissionAllowed,
    resubmissionInstructions: response.resubmissionInstructions,
    payload: response.sanitizedPayload,
  }) as Prisma.InputJsonValue;
}

export async function listSupportedProducts() {
  // An empty catalogue is safer and friendlier than advertising products while
  // the independently approved release switch is closed.
  if (!getGiftCardTradingReleaseGate().enabled) return [];
  return withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const rows = await tx.giftCardTradeProduct.findMany({
      where: {
        is_enabled: true,
        availability_status: 'AVAILABLE',
        provider: {
          is_enabled: true,
          health_status: 'HEALTHY',
          OR: [{ circuit_open_until: null }, { circuit_open_until: { lte: new Date() } }],
        },
      },
      include: { provider: true },
      orderBy: [{ brand: 'asc' }, { country: 'asc' }, { currency: 'asc' }],
    });
    return rows.filter((product) =>
      isGiftCardTradingProviderApproved(product.provider, 'SELL', product.country, new Date(), 'NGN'),
    ).map((product) => {
      const rateFresh = Boolean(
        product.exchange_rate &&
        product.rate_updated_at &&
        Date.now() - product.rate_updated_at.getTime() <= product.rate_max_age_seconds * 1000,
      );
      return {
      id: product.id,
      providerCode: product.provider.code,
      brand: product.brand,
      name: product.name,
      category: product.category,
      country: product.country,
      currency: product.currency,
      cardType: product.card_type,
      cardFormat: product.card_format,
      minValue: product.min_value.toString(),
      maxValue: product.max_value.toString(),
      fixedDenominations: product.fixed_denominations,
      allowVariableDenomination: product.allow_variable_denomination,
      rateSource: product.rate_source,
      exchangeRate: rateFresh ? product.exchange_rate?.toFixed(4) ?? null : null,
      rateUpdatedAt: rateFresh ? product.rate_updated_at : null,
      rateFresh,
      requiresCode: product.requires_code,
      requiresPin: product.requires_pin,
      requiresImage: product.requires_image,
      requiresReceipt: product.requires_receipt,
      issuerTermsSummary: product.issuer_terms_summary,
      submissionInstructions: product.submission_instructions,
      availabilityStatus: product.availability_status,
      serviceFeeType: product.service_fee_type,
      serviceFeePercent: product.service_fee_percent.toFixed(4),
      serviceFeeFlatNgn: product.service_fee_flat_ngn.toFixed(2),
      rateMaxAgeSeconds: product.rate_max_age_seconds,
      quoteTtlSeconds: product.quote_ttl_seconds,
      };
    });
  });
}

export async function createQuote(input: { userId: number; productId: number; cardAmount: string | number }) {
  assertGiftCardTradingReleaseEnabled();
  const userId = requireId(input.userId, 'userId');
  const productId = requireId(input.productId, 'productId');
  const amount = parsePositiveMinor2(input.cardAmount, 'cardAmount');

  const product = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProduct.findUnique({
      where: { id: productId },
      include: { provider: true },
    }),
  );
  if (!product || !product.is_enabled || product.availability_status !== 'AVAILABLE') {
    throw createError(404, 'PRODUCT_UNAVAILABLE', 'This gift card type is not currently available');
  }
  if (!product.provider.is_enabled || product.provider.health_status !== 'HEALTHY') {
    throw createError(503, 'PROVIDER_UNAVAILABLE', 'This provider is not healthy; new quotes are paused');
  }
  assertGiftCardTradingProviderApproved(product.provider, 'SELL', product.country, 'NGN');
  if (product.provider.circuit_open_until && product.provider.circuit_open_until > new Date()) {
    throw createError(503, 'PROVIDER_CIRCUIT_OPEN', 'This provider is temporarily paused after consecutive errors');
  }
  if (amount < parsePositiveMinor2(product.min_value, 'minValue') || amount > parsePositiveMinor2(product.max_value, 'maxValue')) {
    throw createError(400, 'AMOUNT_OUT_OF_RANGE', 'Card value is outside the configured minimum and maximum');
  }
  if (!product.allow_variable_denomination && Array.isArray(product.fixed_denominations)) {
    const denoms = product.fixed_denominations as unknown[];
    if (!denoms.some((value) => compareMoney2(String(value), formatMinor2(amount)) === 0)) {
      throw createError(400, 'DENOMINATION_NOT_SUPPORTED', 'This exact denomination is not supported');
    }
  }

  const adapter = await createProviderAdapter(product.provider);
  if (!isProviderCapabilityEligible(adapter)) {
    throw createError(503, 'BUYBACK_CAPABILITY_UNAVAILABLE', 'The configured provider is not authorized and capable of quoting, verifying, and settling submitted gift cards');
  }
  if (!product.external_product_code) {
    throw createError(503, 'PROVIDER_PRODUCT_CODE_MISSING', 'This product has no provider-issued product identifier and cannot be quoted');
  }
  let supported;
  try {
    supported = await adapter.listSupportedProducts();
    await markProviderHealthy(product.provider_id);
  } catch (error) {
    await markProviderFailure(product.provider_id, error);
    throw error;
  }
  const providerProduct = supported.find((item) =>
    item.externalProductCode === product.external_product_code &&
    item.brand.toUpperCase() === product.brand.toUpperCase() &&
    item.country.toUpperCase() === product.country.toUpperCase() &&
    item.currency.toUpperCase() === product.currency.toUpperCase() &&
    item.cardType.toUpperCase() === product.card_type.toUpperCase(),
  );
  if (!providerProduct) {
    throw createError(503, 'PROVIDER_PRODUCT_UNSUPPORTED', 'The configured provider does not currently support this exact brand, region, currency, and card type');
  }
  if (compareMoney2(product.min_value.toString(), providerProduct.minValue) < 0 || compareMoney2(product.max_value.toString(), providerProduct.maxValue) > 0) {
    throw createError(503, 'PROVIDER_LIMIT_MISMATCH', 'WMPC product limits exceed the provider-reported denomination limits');
  }

  let rate: string;
  let providerQuoteRef: string | null = null;
  let providerExpiry: Date | null = null;
  let providerGross: string | null = null;
  if (product.rate_source === 'PROVIDER') {
    let providerQuote;
    try {
      providerQuote = await adapter.getQuote({
        externalProductCode: product.external_product_code,
        brand: product.brand,
        country: product.country,
        currency: product.currency,
        cardType: product.card_type,
        cardAmount: formatMinor2(amount),
      });
      await markProviderHealthy(product.provider_id);
    } catch (error) {
      await markProviderFailure(product.provider_id, error);
      throw error;
    }
    if (!providerQuote?.exchangeRate) {
      throw createError(503, 'PROVIDER_QUOTE_UNAVAILABLE', 'Provider did not return a valid current quote');
    }
    rate = providerQuote.exchangeRate;
    providerQuoteRef = providerQuote.providerQuoteRef ?? null;
    providerExpiry = providerQuote.expiresAt ?? null;
    providerGross = providerQuote.grossAmountNgn ?? null;
  } else {
    ensureFreshRate(product);
    rate = product.exchange_rate!.toString();
  }

  const breakdown = computeQuoteBreakdown({
    cardAmount: formatMinor2(amount),
    exchangeRate: rate,
    serviceFeeType: product.service_fee_type as 'PERCENT' | 'FLAT' | 'HYBRID',
    serviceFeePercent: product.service_fee_percent.toString(),
    serviceFeeFlatNgn: product.service_fee_flat_ngn.toString(),
    minFeeNgn: product.min_fee_ngn.toString(),
    maxFeeNgn: product.max_fee_ngn?.toString() ?? null,
  });
  if (providerGross && compareMoney2(providerGross, breakdown.grossAmountNgn) !== 0) {
    throw createError(502, 'PROVIDER_QUOTE_MISMATCH', 'Provider quote gross value does not match WMPC decimal-safe rate calculation');
  }
  const now = new Date();
  const ttlAt = new Date(now.getTime() + Math.max(30, Math.min(product.quote_ttl_seconds, 3600)) * 1000);
  const expiresAt = providerExpiry && providerExpiry < ttlAt ? providerExpiry : ttlAt;
  if (expiresAt <= now) {
    throw createError(503, 'PROVIDER_QUOTE_EXPIRED', 'Provider returned an already expired quote');
  }
  const tenantId = await resolveCustomerTenant(userId);
  const quoteUid = `WMPC-GCQ-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
  const snapshot = {
    schemaVersion: 1,
    quoteUid,
    productId: product.id,
    providerCode: product.provider.code,
    brand: product.brand,
    name: product.name,
    country: product.country,
    currency: product.currency,
    cardType: product.card_type,
    cardFormat: product.card_format,
    rateSource: product.rate_source,
    providerQuoteRef,
    quotedRate: breakdown.quotedRate,
    cardAmount: breakdown.cardAmount,
    grossAmountNgn: breakdown.grossAmountNgn,
    feeAmountNgn: breakdown.feeAmountNgn,
    netPayoutNgn: breakdown.netPayoutNgn,
    feeType: product.service_fee_type,
    feePercent: product.service_fee_percent.toString(),
    feeFlatNgn: product.service_fee_flat_ngn.toString(),
    expiresAt: expiresAt.toISOString(),
    issuerTermsSummary: product.issuer_terms_summary,
    submissionInstructions: product.submission_instructions,
  };

  const quote = await withTenantContext(userContext(tenantId, userId), (tx) =>
    tx.giftCardTradeQuote.create({
      data: withTenantId({
        quote_uid: quoteUid,
        user_id: userId,
        product_id: product.id,
        provider_id: product.provider_id,
        provider_quote_ref: providerQuoteRef,
        card_amount: breakdown.cardAmount,
        card_currency: product.currency,
        quoted_rate: breakdown.quotedRate,
        gross_amount_ngn: breakdown.grossAmountNgn,
        fee_amount_ngn: breakdown.feeAmountNgn,
        net_payout_ngn: breakdown.netPayoutNgn,
        expires_at: expiresAt,
        snapshot: snapshot as Prisma.InputJsonValue,
      }),
    }),
  );
  return {
    id: quote.id,
    quoteUid: quote.quote_uid,
    productId: product.id,
    brand: product.brand,
    country: product.country,
    cardCurrency: quote.card_currency,
    cardAmount: quote.card_amount.toFixed(2),
    exchangeRate: quote.quoted_rate.toFixed(4),
    grossAmountNgn: quote.gross_amount_ngn.toFixed(2),
    feesNgn: quote.fee_amount_ngn.toFixed(2),
    netPayoutNgn: quote.net_payout_ngn.toFixed(2),
    expiresAt: quote.expires_at,
    snapshot: quote.snapshot,
  };
}

export interface SubmitGiftCardRedemptionInput {
  userId: number;
  quoteUid: string;
  idempotencyKey: string;
  authorizedConfirmed: boolean;
  code?: string;
  pin?: string;
  imageUrl?: string;
  receiptUrl?: string;
  purchaseReference?: string;
  ipAddress?: string;
  extraCredentials?: Record<string, unknown>;
}

export async function submitRedemption(input: SubmitGiftCardRedemptionInput) {
  assertGiftCardTradingReleaseEnabled();
  const userId = requireId(input.userId, 'userId');
  if (!input.authorizedConfirmed) {
    throw createError(400, 'CARD_AUTHORIZATION_REQUIRED', 'Confirm you own or are authorized to submit this gift card');
  }
  if (!input.idempotencyKey || input.idempotencyKey.length < 10 || input.idempotencyKey.length > 128) {
    throw createError(400, 'INVALID_IDEMPOTENCY_KEY', 'A 10–128 character Idempotency-Key header is required');
  }
  assertNoForbiddenAccountCredentials(input.extraCredentials);

  const tenantId = await resolveCustomerTenant(userId);
  const productSnapshot = await withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const quote = await tx.giftCardTradeQuote.findUnique({
      where: { quote_uid: input.quoteUid },
      include: { product: true, provider: true },
    });
    if (!quote || quote.user_id !== userId) {
      throw createError(404, 'QUOTE_NOT_FOUND', 'Gift card quote was not found');
    }
    return quote;
  });
  const product = productSnapshot.product;
  const provider = productSnapshot.provider;
  if (!product.is_enabled || product.availability_status !== 'AVAILABLE' || !provider.is_enabled || provider.health_status !== 'HEALTHY') {
    throw createError(503, 'TRADING_PAUSED', 'Gift card submissions are currently paused');
  }
  assertGiftCardTradingProviderApproved(provider, 'SELL', product.country, 'NGN');
  if (product.requires_code && !input.code?.trim()) {
    throw createError(400, 'CARD_CODE_REQUIRED', 'This gift card product requires a card code');
  }
  if (product.requires_pin && !input.pin?.trim()) {
    throw createError(400, 'CARD_PIN_REQUIRED', 'This gift card product requires a PIN');
  }
  if (product.requires_image && !input.imageUrl?.trim()) {
    throw createError(400, 'CARD_IMAGE_REQUIRED', 'Upload a gift card image as evidence');
  }
  if (product.requires_receipt && !input.receiptUrl?.trim()) {
    throw createError(400, 'PURCHASE_RECEIPT_REQUIRED', 'Upload the purchase receipt as evidence');
  }
  if ((input.code && input.code.length > 256) || (input.pin && input.pin.length > 64)) {
    throw createError(400, 'CARD_CREDENTIAL_TOO_LONG', 'Gift card credential is larger than the supported limit');
  }

  const adapter = await createProviderAdapter(provider);
  if (!isProviderCapabilityEligible(adapter)) {
    throw createError(503, 'BUYBACK_CAPABILITY_UNAVAILABLE', 'This provider cannot verify and financially settle submitted gift cards');
  }

  const quoteSnapshot = productSnapshot.snapshot as Record<string, unknown>;
  const codeFingerprint = input.code
    ? computeCardCodeFingerprint(product.brand, product.currency, input.code)
    : null;
  const sensitive: Record<string, unknown> = {
    ...(input.code ? { code: input.code } : {}),
    ...(input.pin ? { pin: input.pin } : {}),
    ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
    ...(input.receiptUrl ? { receiptUrl: input.receiptUrl } : {}),
    ...(input.extraCredentials ?? {}),
  };
  const encryptedCredentials = Object.keys(sensitive).length ? encryptSensitivePayload(sensitive) : null;
  const redemptionUid = `WMPC-GCR-${crypto.randomBytes(10).toString('hex').toUpperCase()}`;

  const redemption = await withTenantContext(userContext(tenantId, userId), async (tx) => {
    const replay = await tx.giftCardTradeRedemption.findUnique({ where: { idempotency_key: input.idempotencyKey } });
    if (replay) {
      if (replay.user_id !== userId || replay.quote_id !== productSnapshot.id) {
        throw createError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'This idempotency key was used for a different transaction');
      }
      return replay;
    }
    const ownedQuote = await tx.giftCardTradeQuote.findUnique({ where: { id: productSnapshot.id } });
    if (!ownedQuote || ownedQuote.user_id !== userId) {
      throw createError(404, 'QUOTE_NOT_FOUND', 'Gift card quote was not found');
    }
    if (ownedQuote.status !== 'ACTIVE' || ownedQuote.expires_at <= new Date()) {
      if (ownedQuote.status === 'ACTIVE') {
        await tx.giftCardTradeQuote.update({ where: { id: ownedQuote.id }, data: { status: 'EXPIRED' } });
      }
      throw createError(409, 'QUOTE_EXPIRED', 'This quote expired. Request and accept a new quote before submitting.');
    }
    if (codeFingerprint) {
      const duplicate = await tx.giftCardTradeRedemption.findFirst({
        where: { code_fingerprint: codeFingerprint },
        select: { id: true, status: true },
      });
      if (duplicate) {
        throw createError(409, 'DUPLICATE_CARD_CODE', 'This gift card code has already been submitted to WMPC');
      }
    }
    const claim = await tx.giftCardTradeQuote.updateMany({
      where: { id: ownedQuote.id, user_id: userId, status: 'ACTIVE', expires_at: { gt: new Date() } },
      data: { status: 'CONSUMED', accepted_at: new Date() },
    });
    if (claim.count !== 1) {
      throw createError(409, 'QUOTE_CLAIM_RACE', 'This quote has already been submitted or expired');
    }

    const created = await tx.giftCardTradeRedemption.create({
      data: withTenantId({
        redemption_uid: redemptionUid,
        user_id: userId,
        product_id: product.id,
        provider_id: provider.id,
        quote_id: ownedQuote.id,
        idempotency_key: input.idempotencyKey,
        code_fingerprint: codeFingerprint,
        active_code_fingerprint: codeFingerprint,
        encrypted_credentials: encryptedCredentials,
        masked_code: maskCardCode(input.code),
        evidence_metadata: sanitizeForAuditAndLogs({
          imageSubmitted: Boolean(input.imageUrl),
          receiptSubmitted: Boolean(input.receiptUrl),
          extraFieldNames: Object.keys(input.extraCredentials ?? {}),
        }) as Prisma.InputJsonValue,
        purchase_reference: input.purchaseReference?.slice(0, 120),
        country: product.country,
        card_type: product.card_type,
        card_currency: product.currency,
        authorized_confirmed: true,
        authorized_confirmed_at: new Date(),
        requested_card_amount: ownedQuote.card_amount,
        quoted_rate: ownedQuote.quoted_rate,
        applied_rate: ownedQuote.quoted_rate,
        gross_amount_ngn: ownedQuote.gross_amount_ngn,
        fee_amount_ngn: ownedQuote.fee_amount_ngn,
        net_payout_ngn: ownedQuote.net_payout_ngn,
        status: 'PENDING_SUBMISSION',
        quote_snapshot: ownedQuote.snapshot as Prisma.InputJsonValue,
        ip_address: input.ipAddress?.slice(0, 64),
      }),
    });
    await tx.giftCardTradeStatusEvent.create({
      data: withTenantId({
        redemption_id: created.id,
        previous_status: null,
        new_status: 'PENDING_SUBMISSION',
        source: 'CUSTOMER',
        actor_id: userId,
        correlation_id: redemptionUid,
        reason: 'Submission persisted before provider dispatch',
      }),
    });
    return created;
  });

  // Idempotency replay returns only the caller's own already-persisted row and
  // never resubmits raw credentials to a provider.
  if (redemption.redemption_uid !== redemptionUid) {
    return publicRedemptionDetails(redemption, false);
  }

  const credentials = encryptedCredentials ? decryptSensitivePayload<{
    code?: string; pin?: string; imageUrl?: string; receiptUrl?: string;
  }>(encryptedCredentials) : {};
  let providerResponse: NormalizedProviderRedemptionResult;
  try {
    providerResponse = await adapter.submitRedemption({
      redemptionUid,
      idempotencyKey: input.idempotencyKey,
      externalProductCode: product.external_product_code,
      brand: product.brand,
      country: product.country,
      currency: product.currency,
      cardType: product.card_type,
      cardAmount: productSnapshot.card_amount.toString(),
      quotedRate: productSnapshot.quoted_rate.toString(),
      expectedNetPayoutNgn: productSnapshot.net_payout_ngn.toString(),
      providerQuoteRef: productSnapshot.provider_quote_ref,
      code: credentials.code,
      pin: credentials.pin,
      imageUrl: credentials.imageUrl,
      receiptUrl: credentials.receiptUrl,
      purchaseReference: input.purchaseReference,
    });
  } catch (error) {
    // Preserve the durable initial submission, but never claim provider success.
    await withTenantContext(userContext(tenantId, userId), async (tx) => {
      await tx.giftCardTradeStatusEvent.create({
        data: withTenantId({
          redemption_id: redemption.id,
          previous_status: 'PENDING_SUBMISSION',
          new_status: 'PENDING_SUBMISSION',
          source: 'PROVIDER_API',
          actor_id: null,
          correlation_id: redemptionUid,
          reason: 'Provider dispatch failed; transaction remains safely pending for reconciliation',
          sanitized_payload: sanitizeForAuditAndLogs({
            code: (error as { code?: string }).code ?? 'PROVIDER_ERROR',
            message: (error as Error).message,
          }) as Prisma.InputJsonValue,
        }),
      });
    });
    await markProviderFailure(provider.id, error);
    throw error;
  }

  await markProviderHealthy(provider.id);
  const updated = await applyProviderOutcome({
    redemptionId: redemption.id,
    tenantId,
    userId,
    source: 'PROVIDER_API',
    result: providerResponse,
  });
  return publicRedemptionDetails(updated, false);
}

function publicRedemptionDetails(redemption: {
  id: number;
  redemption_uid: string;
  status: GiftCardTradeStatus;
  provider_status: string | null;
  provider_reference: string | null;
  settlement_reference: string | null;
  requested_card_amount: Prisma.Decimal;
  approved_card_amount: Prisma.Decimal | null;
  gross_amount_ngn: Prisma.Decimal;
  fee_amount_ngn: Prisma.Decimal;
  net_payout_ngn: Prisma.Decimal;
  settlement_amount_ngn: Prisma.Decimal | null;
  rejection_reason: string | null;
  resubmission_allowed: boolean;
  resubmission_instructions: string | null;
  created_at: Date;
  updated_at: Date;
}, replay: boolean) {
  return {
    id: redemption.id,
    redemptionId: redemption.redemption_uid,
    status: redemption.status,
    providerStatus: redemption.provider_status,
    providerReference: redemption.provider_reference,
    settlementReference: redemption.settlement_reference,
    requestedCardAmount: redemption.requested_card_amount.toFixed(2),
    approvedCardAmount: redemption.approved_card_amount?.toFixed(2) ?? null,
    grossAmountNgn: redemption.gross_amount_ngn.toFixed(2),
    feeAmountNgn: redemption.fee_amount_ngn.toFixed(2),
    quotedNetPayoutNgn: redemption.net_payout_ngn.toFixed(2),
    confirmedSettlementNgn: redemption.settlement_amount_ngn?.toFixed(2) ?? null,
    rejectionReason: redemption.rejection_reason,
    resubmissionAllowed: redemption.resubmission_allowed,
    resubmissionInstructions: redemption.resubmission_instructions,
    createdAt: redemption.created_at,
    updatedAt: redemption.updated_at,
    idempotentReplay: replay,
  };
}

export async function applyProviderOutcome(input: {
  redemptionId: number;
  tenantId: number;
  userId: number;
  source: string;
  result: NormalizedProviderRedemptionResult;
}) {
  const updated = await withTenantContext(userContext(input.tenantId, input.userId), async (tx) => {
    const current = await tx.giftCardTradeRedemption.findUnique({ where: { id: input.redemptionId } });
    if (!current) throw createError(404, 'REDEMPTION_NOT_FOUND', 'Gift card redemption not found');
    if (TRADE_FINAL_STATUSES.has(current.status)) return current;

    const nextStatus = input.result.mappedStatus;
    if (!canTransitionProviderTradeStatus(current.status, nextStatus)) {
      await tx.giftCardTradeStatusEvent.create({
        data: withTenantId({
          redemption_id: current.id,
          previous_status: current.status,
          new_status: current.status,
          provider_status: input.result.providerStatus,
          source: input.source,
          correlation_id: current.redemption_uid,
          reason: `Ignored contradictory provider status ${input.result.providerStatus}; no backwards or terminal-state transition is permitted`,
          sanitized_payload: safeProviderResponse(input.result),
        }),
      });
      return current;
    }
    if (nextStatus === 'SETTLED') {
      const reference = input.result.settlementReference?.trim();
      const amount = input.result.settlementAmountNgn;
      if (!reference || !amount || compareMoney2(amount, current.net_payout_ngn.toString()) !== 0) {
        const reason = !reference || !amount
          ? 'Provider settlement confirmation lacked a settlement reference or amount'
          : 'Provider-confirmed settlement amount differs from the immutable accepted quote';
        const disputed = await tx.giftCardTradeRedemption.update({
          where: { id: current.id },
          data: {
            status: 'DISPUTED',
            provider_status: input.result.providerStatus,
            provider_reference: input.result.providerReference,
            settlement_reference: reference ?? null,
            settlement_amount_ngn: amount ?? null,
            rejection_reason: reason,
            active_code_fingerprint: null,
            encrypted_credentials: null,
            credentials_purged_at: new Date(),
          },
        });
        await tx.giftCardTradeStatusEvent.create({
          data: withTenantId({
            redemption_id: current.id,
            previous_status: current.status,
            new_status: 'DISPUTED',
            provider_status: input.result.providerStatus,
            source: input.source,
            correlation_id: current.redemption_uid,
            reason,
            sanitized_payload: safeProviderResponse(input.result),
          }),
        });
        await tx.giftCardTradeReconciliation.create({
          data: withTenantId({
            reconciliation_uid: `WMPC-GCRCN-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
            redemption_id: current.id,
            provider_reference: input.result.providerReference,
            settlement_reference: reference ?? null,
            expected_amount_ngn: current.net_payout_ngn,
            reported_amount_ngn: amount ?? null,
            status: amount == null ? 'UNSETTLED_CREDIT' : 'AMOUNT_MISMATCH',
            discrepancy_type: reason,
            discrepancy_amount_ngn: amount == null ? '0' : undefined,
          }),
        });
        return disputed;
      }

      const wallet = await tx.wallet.upsert({
        where: { user_id: current.user_id },
        update: {},
        create: withTenantId({ user_id: current.user_id, currency: 'NGN' }),
      });
      const walletReference = `WMPC-GCTR-${current.redemption_uid}`;
      const existingLedger = await tx.walletLedger.findUnique({ where: { reference: walletReference } });
      if (existingLedger && existingLedger.wallet_id !== wallet.id) {
        throw createError(409, 'LEDGER_REFERENCE_CONFLICT', 'Gift card settlement ledger reference belongs to a different wallet');
      }
      const walletCredit = existingLedger
        ? { balanceAfter: Number(existingLedger.balance_after) }
        : await creditWalletExactInTx(tx, wallet.id, current.net_payout_ngn.toString(), walletReference, {
            category: 'GIFT_CARD_REDEMPTION' as WalletTransactionCategory,
            description: `Confirmed gift card settlement ${current.redemption_uid}`,
            relatedEntity: 'gift_card_trade_redemption',
            relatedEntityId: current.id,
            metadata: {
              contra: 'provider_confirmed_cash_settlement',
              providerReference: input.result.providerReference,
              settlementReference: reference,
              redemptionUid: current.redemption_uid,
            },
          });
      const settled = await tx.giftCardTradeRedemption.update({
        where: { id: current.id },
        data: {
          status: 'SETTLED',
          provider_status: input.result.providerStatus,
          provider_reference: input.result.providerReference,
          settlement_reference: reference,
          settlement_amount_ngn: amount,
          approved_card_amount: input.result.approvedCardAmount ?? current.requested_card_amount,
          verified_at: current.verified_at ?? new Date(),
          settled_at: new Date(),
          wallet_credited_at: new Date(),
          completed_at: new Date(),
          wallet_ledger_id: existingLedger?.id ?? undefined,
          active_code_fingerprint: null,
          encrypted_credentials: null,
          credentials_purged_at: new Date(),
        },
      });
      if (!existingLedger) {
        const ledger = await tx.walletLedger.findUnique({ where: { reference: walletReference }, select: { id: true } });
        if (ledger) {
          await tx.giftCardTradeRedemption.update({ where: { id: settled.id }, data: { wallet_ledger_id: ledger.id } });
        }
      }
      await tx.giftCardTradeStatusEvent.create({
        data: withTenantId({
          redemption_id: current.id,
          previous_status: current.status,
          new_status: 'SETTLED',
          provider_status: input.result.providerStatus,
          source: input.source,
          correlation_id: current.redemption_uid,
          reason: `Provider settlement ${reference} confirmed; wallet credit ${formatMinor2(parsePositiveMinor2(current.net_payout_ngn.toString()))}`,
          sanitized_payload: safeProviderResponse(input.result),
        }),
      });
      await tx.giftCardTradeReconciliation.create({
        data: withTenantId({
          reconciliation_uid: `WMPC-GCRCN-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
          redemption_id: current.id,
          provider_reference: input.result.providerReference,
          settlement_reference: reference,
          expected_amount_ngn: current.net_payout_ngn,
          reported_amount_ngn: amount,
          ledger_amount_ngn: current.net_payout_ngn,
          wallet_ledger_id: existingLedger?.id ?? undefined,
          status: 'MATCHED',
          discrepancy_amount_ngn: '0.00',
        }),
      });
      void walletCredit;
      return settled;
    }

    const data: Prisma.GiftCardTradeRedemptionUpdateInput = {
      status: nextStatus,
      provider_status: input.result.providerStatus,
      provider_reference: input.result.providerReference,
      approved_card_amount: input.result.approvedCardAmount ?? undefined,
      verified_at: ['VERIFIED', 'PROCESSING', 'SETTLEMENT_PENDING'].includes(nextStatus)
        ? current.verified_at ?? new Date()
        : undefined,
      rejection_reason: input.result.rejectionReason ?? undefined,
      resubmission_allowed: Boolean(input.result.resubmissionAllowed),
      resubmission_instructions: input.result.resubmissionInstructions ?? undefined,
      ...(TRADE_FINAL_STATUSES.has(nextStatus)
        ? { active_code_fingerprint: null, encrypted_credentials: null, credentials_purged_at: new Date() }
        : {}),
    };
    const result = await tx.giftCardTradeRedemption.update({ where: { id: current.id }, data });
    await tx.giftCardTradeStatusEvent.create({
      data: withTenantId({
        redemption_id: current.id,
        previous_status: current.status,
        new_status: nextStatus,
        provider_status: input.result.providerStatus,
        source: input.source,
        correlation_id: current.redemption_uid,
        reason: input.result.rejectionReason ?? null,
        sanitized_payload: safeProviderResponse(input.result),
      }),
    });
    return result;
  });

  if (updated.status === 'SETTLED') {
    // Provider-confirmed proceeds fund the centralized payout pool. Idempotent
    // by redemption uid: a replayed settlement webhook books once.
    try {
      await bookGiftCardProceedsSettled({
        redemptionUid: updated.redemption_uid,
        netNgn: Number(updated.net_payout_ngn.toString()),
        currency: 'NGN',
        tenantId: updated.tenant_id,
      });
    } catch (error) {
      console.error('[GiftCardTrading] proceeds funding booking failed; withdrawal funding stays blocked until repaired:', (error as Error).message);
    }
    try {
      await notify(input.userId, {
        type: 'WALLET',
        title: 'Gift card redemption settled',
        body: `₦${updated.net_payout_ngn.toString()} has been credited to your WMPC Wallet.`,
        data: { kind: 'gift_card_trade', redemptionId: updated.redemption_uid, reference: updated.settlement_reference },
        channels: ['IN_APP', 'EMAIL'],
      });
    } catch { /* notification is best-effort, the ledger is authoritative */ }
  }
  return updated;
}

export async function processProviderWebhook(input: {
  providerCode: string;
  rawBody: Buffer | string;
  headers: Record<string, string | string[] | undefined>;
}) {
  const provider = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.findUnique({ where: { code: input.providerCode } }),
  );
  if (!provider || !provider.is_enabled) {
    throw createError(404, 'PROVIDER_UNAVAILABLE', 'Gift card trading provider is not configured');
  }
  const adapter = await createProviderAdapter(provider);
  if (!adapter.capabilities.canWebhook) {
    throw createError(400, 'PROVIDER_WEBHOOK_UNSUPPORTED', 'This provider does not support gift card trade webhooks');
  }
  let event;
  try {
    event = adapter.verifyAndParseWebhook(input.rawBody, input.headers);
  } catch (error) {
    const raw = Buffer.isBuffer(input.rawBody) ? input.rawBody : Buffer.from(String(input.rawBody));
    const digest = crypto.createHash('sha256').update(raw).digest('hex');
    try {
      await withTenantContext(providerContext(), (tx) => tx.giftCardTradeWebhookEvent.create({
        data: withTenantId({
          provider_id: provider.id,
          provider_code: provider.code,
          event_id: `rejected-${digest}`,
          event_type: 'INVALID_SIGNATURE_OR_REPLAY',
          signature_valid: false,
          replay_window_ok: false,
          processing_status: 'REJECTED',
          sanitized_payload: { bodySha256: digest },
          error_message: String((error as { code?: string }).code ?? 'INVALID_WEBHOOK'),
        }),
      }));
    } catch (recordError) {
      if ((recordError as { code?: string }).code !== 'P2002') throw recordError;
    }
    throw error;
  }
  const rawEvent = Buffer.isBuffer(input.rawBody) ? input.rawBody.toString('utf8') : String(input.rawBody);
  let webhook;
  try {
    webhook = await withTenantContext(providerContext(), (tx) =>
      tx.giftCardTradeWebhookEvent.create({
        data: withTenantId({
          provider_id: provider.id,
          provider_code: provider.code,
          event_id: event.eventId,
          event_type: event.eventType,
          signature_valid: true,
          replay_window_ok: event.replayWindowOk,
          processing_status: 'RECEIVED',
          sanitized_payload: event.sanitizedPayload as Prisma.InputJsonValue,
          event_timestamp: event.eventTimestamp,
        }),
      }),
    );
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      return { accepted: true, duplicate: true, status: 'DUPLICATE' };
    }
    throw error;
  }
  void rawEvent; // Raw webhook bytes are deliberately never persisted or logged.

  const redemption = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeRedemption.findFirst({
      where: { provider_reference: event.providerReference },
      select: { id: true, user_id: true, redemption_uid: true },
    }),
  );
  if (!redemption) {
    await withTenantContext(providerContext(), (tx) =>
      tx.giftCardTradeWebhookEvent.update({
        where: { id: webhook.id },
        data: { processing_status: 'FAILED', error_message: 'Unknown provider reference', processed_at: new Date() },
      }),
    );
    throw createError(404, 'REDEMPTION_NOT_FOUND', 'Webhook provider reference does not match a redemption');
  }
  const tenantId = await resolveCustomerTenant(redemption.user_id);
  const result: NormalizedProviderRedemptionResult = {
    providerReference: event.providerReference,
    providerStatus: event.providerStatus,
    mappedStatus: event.mappedStatus,
    approvedCardAmount: event.approvedCardAmount,
    settlementReference: event.settlementReference,
    settlementAmountNgn: event.settlementAmountNgn,
    rejectionReason: event.rejectionReason,
    resubmissionAllowed: event.resubmissionAllowed,
    resubmissionInstructions: event.resubmissionInstructions,
    sanitizedPayload: event.sanitizedPayload,
  };
  try {
    const updated = await applyProviderOutcome({
      redemptionId: redemption.id,
      tenantId,
      userId: redemption.user_id,
      source: 'PROVIDER_WEBHOOK',
      result,
    });
    await withTenantContext(providerContext(), (tx) =>
      tx.giftCardTradeWebhookEvent.update({
        where: { id: webhook.id },
        data: { redemption_id: redemption.id, processing_status: 'PROCESSED', processed_at: new Date() },
      }),
    );
    return { accepted: true, duplicate: false, redemption: publicRedemptionDetails(updated, false) };
  } catch (error) {
    await withTenantContext(providerContext(), (tx) =>
      tx.giftCardTradeWebhookEvent.update({
        where: { id: webhook.id },
        data: {
          redemption_id: redemption.id,
          processing_status: 'FAILED',
          error_message: sanitizeForAuditAndLogs((error as Error).message),
          processed_at: new Date(),
        },
      }),
    );
    throw error;
  }
}

export async function listMyRedemptions(userId: number) {
  const tenantId = await resolveCustomerTenant(userId);
  return withTenantContext(userContext(tenantId, userId), async (tx) => {
    const rows = await tx.giftCardTradeRedemption.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    return rows.map((row) => publicRedemptionDetails(row, false));
  });
}

export async function getMyRedemption(userId: number, redemptionUid: string) {
  const tenantId = await resolveCustomerTenant(userId);
  const row = await withTenantContext(userContext(tenantId, userId), (tx) =>
    tx.giftCardTradeRedemption.findFirst({ where: { redemption_uid: redemptionUid, user_id: userId } }),
  );
  if (!row) throw createError(404, 'REDEMPTION_NOT_FOUND', 'Gift card redemption not found');
  const events = await withTenantContext(userContext(tenantId, userId), (tx) =>
    tx.giftCardTradeStatusEvent.findMany({
      where: { redemption_id: row.id },
      orderBy: { created_at: 'asc' },
      select: {
        previous_status: true,
        new_status: true,
        source: true,
        reason: true,
        created_at: true,
      },
    }),
  );
  return { ...publicRedemptionDetails(row, false), events };
}

export async function listAdminProviders() {
  const rows = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.findMany({ orderBy: { created_at: 'desc' } }),
  );
  return Promise.all(rows.map(async (provider) => {
    const [secrets, adapter] = await Promise.all([
      import('./providerAdapter.js').then(({ describeProviderSecretsFromVault }) => describeProviderSecretsFromVault(provider.secret_key_prefix)),
      createProviderAdapter(provider),
    ]);
    return {
      ...provider,
      commercialApproval: ((provider.capabilities ?? {}) as Record<string, unknown>).commercialApproval ?? null,
      transportConfig: ((provider.capabilities ?? {}) as Record<string, unknown>).transportConfig ?? null,
      commercialSellApproved: isGiftCardTradingProviderApproved(provider, 'SELL'),
      hasApiKey: Boolean(secrets.apiKey?.isActive && secrets.apiKey.readable),
      apiKeyMasked: secrets.apiKey?.masked ?? null,
      hasApiSecret: Boolean(secrets.apiSecret?.isActive && secrets.apiSecret.readable),
      apiSecretMasked: secrets.apiSecret?.masked ?? null,
      hasWebhookSecret: Boolean(secrets.webhookSecret?.isActive && secrets.webhookSecret.readable),
      webhookSecretMasked: secrets.webhookSecret?.masked ?? null,
      capabilities: adapter.capabilities,
    };
  }));
}

export async function adminCreateOrUpdateProvider(input: {
  id?: number;
  code: string;
  name: string;
  providerType: 'BUYBACK_API' | 'RATE_DISCOVERY' | 'CONTROLLED_DESK';
  environment: 'SANDBOX' | 'PRODUCTION';
  baseUrl?: string | null;
  isEnabled?: boolean;
  capabilities?: Record<string, boolean>;
  secretKeyPrefix?: string;
  timeoutMs?: number;
  capabilityAttestation?: string;
  commercialApproval?: CommercialApprovalRecord;
  transportConfig?: ProviderTransportConfig;
  actorId: number;
}) {
  if (!/^[a-z][a-z0-9_-]{1,39}$/.test(input.code)) {
    throw createError(400, 'INVALID_PROVIDER_CODE', 'Provider code must match [a-z][a-z0-9_-]{1,39}');
  }
  const existingProvider = input.id
    ? await withTenantContext(PLATFORM_CONTEXT, (tx) => tx.giftCardTradeProvider.findUnique({ where: { id: input.id! } }))
    : null;
  if (input.id && !existingProvider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  const existingCapabilities = (existingProvider?.capabilities ?? {}) as Record<string, unknown>;
  const operationalCapabilities = input.capabilities ?? existingCapabilities as Record<string, boolean>;
  const commercialApproval = input.commercialApproval ?? existingCapabilities.commercialApproval;
  const transportConfig = input.transportConfig ?? existingCapabilities.transportConfig;
  const nextCapabilities: Record<string, unknown> = {
    ...operationalCapabilities,
    ...(commercialApproval ? { commercialApproval } : {}),
    ...(transportConfig ? { transportConfig } : {}),
  };
  const declaresFinancialCapabilities = Boolean(
    nextCapabilities.canQuote || nextCapabilities.canVerify || nextCapabilities.canRedeem || nextCapabilities.canSettle,
  );
  const withoutCommercialApproval = (value: Record<string, unknown>) => Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'commercialApproval'));
  const capabilitiesChanged = JSON.stringify(withoutCommercialApproval(nextCapabilities)) !== JSON.stringify(withoutCommercialApproval(existingCapabilities));
  const transportConfigChanged = JSON.stringify(transportConfig ?? null) !== JSON.stringify(existingCapabilities.transportConfig ?? null);
  const enablingNow = Boolean(input.isEnabled && !existingProvider?.is_enabled);
  const willBeEnabled = input.isEnabled ?? existingProvider?.is_enabled ?? false;
  if (input.environment === 'PRODUCTION' && willBeEnabled && !isCommercialActivityAllowed(commercialApproval, 'SELL')) {
    throw createError(403, 'PROVIDER_COMMERCIAL_APPROVAL_REQUIRED', 'A production buyback provider must have approved Nigerian merchant/API, SELL activity, legal and payment evidence before it can be enabled');
  }
  if ((capabilitiesChanged || enablingNow || (!existingProvider && declaresFinancialCapabilities)) &&
      (declaresFinancialCapabilities || input.isEnabled) &&
      (input.capabilityAttestation?.trim().length ?? 0) < 40) {
    throw createError(400, 'CAPABILITY_ATTESTATION_REQUIRED', 'Document the authorized provider contract and settlement guarantee before changing or enabling financial capabilities');
  }
  if (input.providerType === 'BUYBACK_API' && input.isEnabled && !(
    nextCapabilities.canQuote &&
    nextCapabilities.canVerify &&
    nextCapabilities.canRedeem &&
    nextCapabilities.canSettle &&
    (nextCapabilities.canWebhook || nextCapabilities.canPollStatus) &&
    !nextCapabilities.manualReviewOnly
  )) {
    throw createError(400, 'PROVIDER_CAPABILITY_REQUIRED', 'Enablement requires explicit quote, verification, redemption, confirmed settlement, and webhook-or-polling capabilities');
  }
  const keyPrefix = input.secretKeyPrefix?.trim() || existingProvider?.secret_key_prefix || `gift-card-trading.provider.${input.code}`;
  const row = await withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const data = {
      name: input.name,
      provider_type: input.providerType,
      environment: input.environment,
      base_url: input.baseUrl ?? existingProvider?.base_url ?? null,
      is_enabled: input.isEnabled ?? existingProvider?.is_enabled ?? false,
      capabilities: nextCapabilities as Prisma.InputJsonValue,
      secret_key_prefix: keyPrefix,
      timeout_ms: Math.max(1000, Math.min(input.timeoutMs ?? existingProvider?.timeout_ms ?? 10000, 60000)),
      health_status: existingProvider?.health_status ?? 'UNCONFIGURED',
    };
    return input.id
      ? tx.giftCardTradeProvider.update({ where: { id: input.id }, data })
      : tx.giftCardTradeProvider.create({ data: withTenantId({ code: input.code, ...data }) });
  });
  await recordAdminAudit(input.actorId, 'gift_card_trade_provider_configured', 'gift_card_trade_provider', row.id, {
    code: row.code,
    providerType: row.provider_type,
    environment: row.environment,
    enabled: row.is_enabled,
    baseUrl: row.base_url,
    capabilities: input.capabilities ?? {},
    commercialApproval: commercialApproval ?? null,
    transportConfig: transportConfig ?? null,
    capabilityAttestation: input.capabilityAttestation?.slice(0, 1000) ?? null,
    // Never store or include credentials in audit metadata.
  });
  return row;
}

export async function configureProviderSecrets(input: {
  providerId: number;
  actorId: number;
  apiKey?: string | null;
  apiSecret?: string | null;
  webhookSecret?: string | null;
}) {
  const provider = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.findUnique({ where: { id: input.providerId } }),
  );
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  const { saveProviderSecretsToVault } = await import('./providerAdapter.js');
  await saveProviderSecretsToVault(provider.secret_key_prefix, input.actorId, input);
  await recordAdminAudit(input.actorId, 'gift_card_trade_provider_secrets_updated', 'gift_card_trade_provider', provider.id, {
    providerCode: provider.code,
    apiKeyChanged: input.apiKey !== undefined,
    apiSecretChanged: input.apiSecret !== undefined,
    webhookSecretChanged: input.webhookSecret !== undefined,
  });
  return (await listAdminProviders()).find((item) => item.id === provider.id);
}

export async function testProviderHealth(providerId: number, actorId: number) {
  const provider = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.findUnique({ where: { id: providerId } }),
  );
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  assertGiftCardTradingProviderApproved(provider, 'SELL');
  const adapter = await createProviderAdapter(provider);
  const result = await adapter.checkHealth();
  await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.update({
      where: { id: providerId },
      data: {
        health_status: result.status,
        consecutive_failures: result.healthy ? 0 : { increment: 1 },
        circuit_open_until: result.healthy
          ? null
          : result.status === 'OUTAGE'
            ? new Date(Date.now() + 60_000)
            : undefined,
        last_health_check_at: new Date(),
        last_error: result.healthy ? null : result.message.slice(0, 300),
      },
    }),
  );
  await recordAdminAudit(actorId, 'gift_card_trade_provider_health_check', 'gift_card_trade_provider', providerId, {
    status: result.status,
    latencyMs: result.latencyMs,
    healthy: result.healthy,
    capabilities: result.capabilities,
  });
  return result;
}

export async function adminUpsertProduct(input: {
  id?: number;
  providerId: number;
  externalProductCode?: string | null;
  brand: string;
  name: string;
  country: string;
  currency: string;
  cardType: string;
  cardFormat?: string;
  minValue: string;
  maxValue: string;
  fixedDenominations?: string[];
  allowVariableDenomination?: boolean;
  rateSource: 'PROVIDER' | 'ADMIN_TABLE';
  exchangeRate?: string | null;
  requiresCode?: boolean;
  requiresPin?: boolean;
  requiresImage?: boolean;
  requiresReceipt?: boolean;
  manualReviewOnly?: boolean;
  serviceFeeType: 'PERCENT' | 'FLAT' | 'HYBRID';
  serviceFeePercent: string;
  serviceFeeFlatNgn: string;
  minFeeNgn: string;
  maxFeeNgn?: string | null;
  rateMaxAgeSeconds: number;
  quoteTtlSeconds: number;
  submissionInstructions?: string | null;
  issuerTermsSummary?: string | null;
  enabled: boolean;
  actorId: number;
  reason: string;
}) {
  if (!input.reason.trim()) throw createError(400, 'AUDIT_REASON_REQUIRED', 'A reason is required for catalogue or rate changes');
  const minValue = formatMinor2(parsePositiveMinor2(input.minValue, 'minValue'));
  const maxValue = formatMinor2(parsePositiveMinor2(input.maxValue, 'maxValue'));
  if (compareMoney2(minValue, maxValue) > 0) throw createError(400, 'INVALID_LIMITS', 'Maximum card value must be at least the minimum value');
  const provider = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.findUnique({ where: { id: input.providerId } }),
  );
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  const adapter = await createProviderAdapter(provider);
  if (input.enabled && (!provider.is_enabled || provider.health_status !== 'HEALTHY' || (provider.circuit_open_until && provider.circuit_open_until > new Date()))) {
    throw createError(400, 'PROVIDER_NOT_HEALTHY', 'Cannot enable a product while its provider is disabled, unhealthy, or circuit-open');
  }
  if (input.enabled && !input.externalProductCode?.trim()) {
    throw createError(400, 'PROVIDER_PRODUCT_CODE_REQUIRED', 'Cannot enable a product without the exact provider-issued product code');
  }
  if (input.enabled && input.manualReviewOnly) {
    throw createError(400, 'MANUAL_REVIEW_PRODUCT_DISABLED', 'Manual-review-only product cannot be customer-enabled until an auditable review and settlement workflow is configured');
  }
  if (input.enabled && !isProviderCapabilityEligible(adapter)) {
    throw createError(400, 'PROVIDER_NOT_SETTLEMENT_CAPABLE', 'Cannot enable this product: provider has not declared quote, buyback and confirmed-settlement capabilities');
  }
  if (input.rateSource === 'ADMIN_TABLE' && input.exchangeRate == null) {
    throw createError(400, 'ADMIN_RATE_REQUIRED', 'An explicitly maintained exchange rate is required');
  }
  const rate = input.exchangeRate?.trim() || null;
  if (rate) parsePositiveRate4(rate, 'exchangeRate');
  computeQuoteBreakdown({
    cardAmount: minValue,
    exchangeRate: rate ?? '1.0000',
    serviceFeeType: input.serviceFeeType,
    serviceFeePercent: input.serviceFeePercent,
    serviceFeeFlatNgn: input.serviceFeeFlatNgn,
    minFeeNgn: input.minFeeNgn,
    maxFeeNgn: input.maxFeeNgn ?? null,
  });
  const previous = input.id
    ? await withTenantContext(PLATFORM_CONTEXT, (tx) => tx.giftCardTradeProduct.findUnique({ where: { id: input.id! } }))
    : null;
  const data = {
    provider_id: input.providerId,
    external_product_code: input.externalProductCode ?? null,
    brand: input.brand.trim(),
    name: input.name.trim(),
    country: input.country.trim().toUpperCase(),
    currency: input.currency.trim().toUpperCase(),
    card_type: input.cardType.trim().toUpperCase(),
    card_format: input.cardFormat ?? 'DIGITAL',
    min_value: minValue,
    max_value: maxValue,
    fixed_denominations: input.fixedDenominations as unknown as Prisma.InputJsonValue,
    allow_variable_denomination: input.allowVariableDenomination ?? true,
    rate_source: input.rateSource,
    exchange_rate: rate,
    rate_updated_at: rate ? new Date() : null,
    rate_max_age_seconds: Math.max(60, Math.min(input.rateMaxAgeSeconds, 86400)),
    quote_ttl_seconds: Math.max(30, Math.min(input.quoteTtlSeconds, 3600)),
    service_fee_type: input.serviceFeeType,
    service_fee_percent: input.serviceFeePercent,
    service_fee_flat_ngn: input.serviceFeeFlatNgn,
    min_fee_ngn: input.minFeeNgn,
    max_fee_ngn: input.maxFeeNgn ?? null,
    requires_code: input.requiresCode ?? true,
    requires_pin: input.requiresPin ?? false,
    requires_image: input.requiresImage ?? false,
    requires_receipt: input.requiresReceipt ?? false,
    manual_review_only: input.manualReviewOnly ?? false,
    submission_instructions: input.submissionInstructions ?? null,
    issuer_terms_summary: input.issuerTermsSummary ?? null,
    is_enabled: input.enabled,
    availability_status: input.enabled ? 'AVAILABLE' : 'DISABLED',
  };
  const result = await withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    if (input.id) {
      return tx.giftCardTradeProduct.update({ where: { id: input.id }, data });
    }
    return tx.giftCardTradeProduct.create({ data: withTenantId(data) });
  });
  const rateChanged = Boolean(rate && previous?.exchange_rate?.toString() !== rate);
  const feesChanged = Boolean(
    !previous ||
    previous.service_fee_percent.toString() !== input.serviceFeePercent ||
    previous.service_fee_flat_ngn.toString() !== input.serviceFeeFlatNgn,
  );
  if (rateChanged || feesChanged) {
    await withTenantContext(PLATFORM_CONTEXT, async (tx) => {
      await tx.giftCardTradeRateHistory.create({
        data: withTenantId({
          product_id: result.id,
          previous_rate: previous?.exchange_rate ?? null,
          new_rate: rate ?? previous?.exchange_rate?.toString() ?? null,
          previous_fee_percent: previous?.service_fee_percent ?? null,
          new_fee_percent: input.serviceFeePercent,
          previous_fee_flat: previous?.service_fee_flat_ngn ?? null,
          new_fee_flat: input.serviceFeeFlatNgn,
          source: input.rateSource === 'PROVIDER' ? 'PROVIDER_SYNC' : 'ADMIN_UPDATE',
          changed_by: input.actorId,
          reason: input.reason.slice(0, 500),
        }),
      });
    });
  }
  await recordAdminAudit(input.actorId, 'gift_card_trade_product_configured', 'gift_card_trade_product', result.id, {
    brand: result.brand,
    country: result.country,
    currency: result.currency,
    cardType: result.card_type,
    rateSource: result.rate_source,
    exchangeRate: result.exchange_rate?.toString() ?? null,
    enabled: result.is_enabled,
    reason: input.reason.slice(0, 500),
  });
  return result;
}

export async function adminSyncProviderProducts(providerId: number, actorId: number) {
  const provider = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.findUnique({ where: { id: providerId } }),
  );
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  assertGiftCardTradingProviderApproved(provider, 'SELL');
  const adapter = await createProviderAdapter(provider);
  const catalog = await adapter.listSupportedProducts();
  const synced: Array<{ brand: string; country: string; currency: string; status: string }> = [];
  await withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    for (const item of catalog) {
      // Provider catalog sync never enables an item or invents a rate. A value
      // is displayed only after an explicit provider-sourced or audited admin rate.
      const existing = await tx.giftCardTradeProduct.findFirst({
        where: {
          provider_id: provider.id,
          brand: item.brand,
          country: item.country,
          currency: item.currency,
          card_type: item.cardType,
        },
      });
      // Exchange rates have four decimal places, not two. Normalize in
      // fixed scale so provider-sourced FX values retain the documented scale.
      const normalizedProviderRate = item.exchangeRate
        ? (() => {
            const units = parsePositiveRate4(item.exchangeRate, 'exchangeRate');
            const whole = units / 10_000n;
            const fraction = (units % 10_000n).toString().padStart(4, '0');
            return `${whole}.${fraction}`;
          })()
        : null;
      const mayUseProviderRate = existing?.rate_source !== 'ADMIN_TABLE';
      const rateChanged = Boolean(normalizedProviderRate && mayUseProviderRate && existing?.exchange_rate?.toString() !== normalizedProviderRate);
      const data = {
        external_product_code: item.externalProductCode,
        name: item.name,
        min_value: item.minValue,
        max_value: item.maxValue,
        ...(normalizedProviderRate && mayUseProviderRate ? { exchange_rate: normalizedProviderRate, rate_updated_at: new Date() } : {}),
        fixed_denominations: item.fixedDenominations as unknown as Prisma.InputJsonValue,
        allow_variable_denomination: item.allowVariableDenomination ?? true,
        requires_code: item.requiresCode ?? true,
        requires_pin: item.requiresPin ?? false,
        requires_image: item.requiresImage ?? false,
        requires_receipt: item.requiresReceipt ?? false,
        issuer_terms_summary: item.issuerTermsSummary ?? null,
        submission_instructions: item.submissionInstructions ?? null,
        is_enabled: existing?.is_enabled ?? false,
        availability_status: existing?.availability_status ?? 'DISABLED',
      };
      const syncedProduct = existing
        ? await tx.giftCardTradeProduct.update({ where: { id: existing.id }, data })
        : await tx.giftCardTradeProduct.create({
            data: withTenantId({
              provider_id: provider.id,
              brand: item.brand,
              country: item.country,
              currency: item.currency,
              card_type: item.cardType,
              card_format: item.cardFormat ?? 'DIGITAL',
              rate_source: 'PROVIDER',
              rate_max_age_seconds: 3600,
              quote_ttl_seconds: 300,
              service_fee_type: 'PERCENT',
              service_fee_percent: '0',
              service_fee_flat_ngn: '0',
              ...data,
            }),
          });
      if (rateChanged && normalizedProviderRate) {
        await tx.giftCardTradeRateHistory.create({
          data: withTenantId({
            product_id: syncedProduct.id,
            previous_rate: existing?.exchange_rate ?? null,
            new_rate: normalizedProviderRate,
            previous_fee_percent: existing?.service_fee_percent ?? syncedProduct.service_fee_percent,
            new_fee_percent: syncedProduct.service_fee_percent,
            previous_fee_flat: existing?.service_fee_flat_ngn ?? syncedProduct.service_fee_flat_ngn,
            new_fee_flat: syncedProduct.service_fee_flat_ngn,
            source: 'PROVIDER_SYNC',
            changed_by: actorId,
            reason: 'Provider catalogue sync returned an explicit exchange rate',
          }),
        });
      }
      synced.push({ brand: item.brand, country: item.country, currency: item.currency, status: existing ? 'UPDATED_DISABLED_OR_CONFIGURED' : 'CREATED_DISABLED' });
    }
    await tx.giftCardTradeProvider.update({ where: { id: provider.id }, data: { last_sync_at: new Date() } });
  });
  await recordAdminAudit(actorId, 'gift_card_trade_catalog_synced', 'gift_card_trade_provider', provider.id, {
    productsSeen: catalog.length,
    productsCreatedDisabled: synced.filter((s) => s.status === 'CREATED_DISABLED').length,
  });
  return { providerCode: provider.code, products: synced, count: synced.length };
}

export async function listAdminProducts() {
  return withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProduct.findMany({
      include: { provider: { select: { id: true, code: true, name: true, is_enabled: true, health_status: true } } },
      orderBy: [{ brand: 'asc' }, { country: 'asc' }, { currency: 'asc' }],
      take: 500,
    }),
  );
}

export async function listAdminRedemptions(input: {
  search?: string;
  status?: GiftCardTradeStatus;
  limit?: number;
}) {
  const take = Math.max(1, Math.min(input.limit ?? 100, 500));
  return withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const rows = await tx.giftCardTradeRedemption.findMany({
      where: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.search
          ? {
              OR: [
                { redemption_uid: { contains: input.search, mode: 'insensitive' } },
                { provider_reference: { contains: input.search, mode: 'insensitive' } },
                { user: { email: { contains: input.search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      orderBy: { created_at: 'desc' },
      take,
      select: {
        id: true,
        redemption_uid: true,
        user_id: true,
        status: true,
        provider_status: true,
        provider_reference: true,
        settlement_reference: true,
        requested_card_amount: true,
        approved_card_amount: true,
        gross_amount_ngn: true,
        fee_amount_ngn: true,
        net_payout_ngn: true,
        settlement_amount_ngn: true,
        masked_code: true,
        flagged_for_review: true,
        rejection_reason: true,
        created_at: true,
        updated_at: true,
        product: { select: { brand: true, country: true, currency: true, card_type: true } },
        user: { select: { email: true, first_name: true, last_name: true } },
      },
    });
    return rows;
  });
}

export async function listAdminReconciliation() {
  return withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const rows = await tx.giftCardTradeReconciliation.findMany({
      orderBy: { created_at: 'desc' },
      take: 500,
      include: {
        redemption: {
          select: {
            redemption_uid: true,
            status: true,
            provider_reference: true,
            settlement_reference: true,
            wallet_ledger_id: true,
          },
        },
      },
    });
    return rows;
  });
}

export async function runRedemptionReconciliation() {
  return withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const rows = await tx.giftCardTradeRedemption.findMany({
      where: { status: { notIn: ['REJECTED', 'FAILED', 'CANCELLED'] } },
      take: 500,
      orderBy: { updated_at: 'asc' },
    });
    const reports: Array<{ redemptionUid: string; status: string; reconciliation: string }> = [];
    for (const redemption of rows) {
      const ledgerRows = await tx.walletLedger.findMany({
        where: { reference: `WMPC-GCTR-${redemption.redemption_uid}` },
        select: { id: true, amount: true, type: true, category: true },
      });
      let reconciliation: GiftCardTradeReconciliationStatus = 'MATCHED';
      if (redemption.status === 'SETTLED' && ledgerRows.length === 0) reconciliation = 'MISSING_LEDGER';
      if (ledgerRows.length > 1) reconciliation = 'DUPLICATE_LEDGER';
      if (redemption.status === 'SETTLED' && ledgerRows.length === 1 && compareMoney2(ledgerRows[0]!.amount.toString(), redemption.net_payout_ngn.toString()) !== 0) {
        reconciliation = 'AMOUNT_MISMATCH';
      }
      if (redemption.status !== 'SETTLED' && ledgerRows.length) reconciliation = 'UNSETTLED_CREDIT';
      if (['PENDING_SUBMISSION', 'SUBMITTED', 'UNDER_REVIEW', 'VERIFICATION_PENDING', 'VERIFIED', 'PROCESSING', 'SETTLEMENT_PENDING'].includes(redemption.status) && Date.now() - redemption.updated_at.getTime() > 30 * 60 * 1000) {
        reconciliation = 'STUCK_TRANSACTION';
      }
      if (reconciliation !== 'MATCHED') {
        const existingReport = await tx.giftCardTradeReconciliation.findFirst({
          where: { redemption_id: redemption.id, status: reconciliation, resolved_at: null },
          orderBy: { created_at: 'desc' },
        });
        const reportData = {
          provider_reference: redemption.provider_reference,
          settlement_reference: redemption.settlement_reference,
          expected_amount_ngn: redemption.net_payout_ngn,
          reported_amount_ngn: redemption.settlement_amount_ngn,
          ledger_amount_ngn: ledgerRows[0]?.amount ?? null,
          wallet_ledger_id: ledgerRows[0]?.id ?? null,
          status: reconciliation,
          discrepancy_type: reconciliation,
          discrepancy_amount_ngn: ledgerRows[0] ? '0.00' : undefined,
          notes: 'Detected by the idempotent gift-card settlement reconciliation sweep',
        };
        if (existingReport) {
          await tx.giftCardTradeReconciliation.update({ where: { id: existingReport.id }, data: reportData });
        } else {
          await tx.giftCardTradeReconciliation.create({
            data: withTenantId({
              reconciliation_uid: `WMPC-GCRCN-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
              redemption_id: redemption.id,
              ...reportData,
            }),
          });
        }
      }
      reports.push({ redemptionUid: redemption.redemption_uid, status: redemption.status, reconciliation });
    }
    return { checked: reports.length, mismatches: reports.filter((r) => r.reconciliation !== 'MATCHED'), reports };
  });
}

export async function adminTransitionRedemption(input: {
  redemptionUid: string;
  nextStatus: Extract<GiftCardTradeStatus, 'UNDER_REVIEW' | 'DISPUTED' | 'CANCELLED'>;
  actorId: number;
  reason: string;
  rejectionReason?: string;
  resubmissionAllowed?: boolean;
  resubmissionInstructions?: string;
}) {
  if (!input.reason.trim()) throw createError(400, 'AUDIT_REASON_REQUIRED', 'A reason is required');
  const redemption = await withTenantContext(PLATFORM_CONTEXT, async (tx) => {
    const current = await tx.giftCardTradeRedemption.findUnique({ where: { redemption_uid: input.redemptionUid } });
    if (!current) throw createError(404, 'REDEMPTION_NOT_FOUND', 'Redemption not found');
    if (TRADE_FINAL_STATUSES.has(current.status)) throw createError(409, 'FINANCIAL_STATUS_IMMUTABLE', 'A terminal gift card redemption cannot be manually changed');
    if (input.nextStatus === 'CANCELLED' && (current.status !== 'PENDING_SUBMISSION' || current.provider_reference)) {
      throw createError(409, 'CANCELLATION_NOT_PERMITTED', 'A submission already dispatched to a provider cannot be cancelled through the admin status endpoint');
    }
    const updated = await tx.giftCardTradeRedemption.update({
      where: { id: current.id },
      data: {
        status: input.nextStatus,
        rejection_reason: input.rejectionReason ?? input.reason,
        resubmission_allowed: input.resubmissionAllowed ?? false,
        resubmission_instructions: input.resubmissionInstructions,
        active_code_fingerprint: input.nextStatus === 'CANCELLED' ? null : current.active_code_fingerprint,
        encrypted_credentials: input.nextStatus === 'CANCELLED' ? null : current.encrypted_credentials,
        credentials_purged_at: input.nextStatus === 'CANCELLED' ? new Date() : undefined,
        cancelled_at: input.nextStatus === 'CANCELLED' ? new Date() : undefined,
      },
    });
    await tx.giftCardTradeStatusEvent.create({
      data: withTenantId({
        redemption_id: current.id,
        previous_status: current.status,
        new_status: input.nextStatus,
        source: 'ADMIN',
        actor_id: input.actorId,
        correlation_id: current.redemption_uid,
        reason: input.reason.slice(0, 500),
      }),
    });
    return updated;
  });
  await recordAdminAudit(input.actorId, 'gift_card_trade_redemption_transition', 'gift_card_trade_redemption', redemption.id, {
    redemptionUid: redemption.redemption_uid,
    nextStatus: input.nextStatus,
    reason: input.reason.slice(0, 500),
  });
  return publicRedemptionDetails(redemption, false);
}

export async function getProviderForWebhook(providerCode: string) {
  return withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeProvider.findUnique({ where: { code: providerCode } }),
  );
}
