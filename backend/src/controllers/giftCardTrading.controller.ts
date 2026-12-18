import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as trading from '../services/giftCardTrading/giftCardTrading.service.js';
import * as withdrawals from '../services/giftCardTrading/withdrawal.service.js';
import * as giftCardPolicy from '../services/giftCardTrading/giftCardPolicy.service.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { numberParam } from '../utils/queryParams.js';

function userId(req: Request): number {
  if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}

const currencyCode = z.string().regex(/^[A-Za-z]{3}$/).transform((v) => v.toUpperCase());
const gatewaySchema = z.enum(['PAYSTACK', 'FLUTTERWAVE']).default('PAYSTACK');
const providerPathSchema = z.string().min(1).max(200).refine((path) => path.startsWith('/') && !path.startsWith('//') && !path.includes('..') && !path.includes('\\') && !path.includes('?') && !path.includes('#'), 'Provider paths must be safe relative API paths');
const providerJsonPathSchema = z.string().min(1).max(200).refine((path) => path.split('.').length <= 12 && path.split('.').every((part) => /^(?:[A-Za-z][A-Za-z0-9_-]*|\\d+)$/.test(part) && !['__proto__', 'prototype', 'constructor'].includes(part)), 'Provider JSON field mapping path is invalid');
const providerFieldNameSchema = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,79}$/);
const providerRequestFieldMapSchema = z.record(providerFieldNameSchema, providerFieldNameSchema);
const providerResponseFieldMapSchema = z.record(providerFieldNameSchema, providerJsonPathSchema);
const transportConfigSchema = z.object({
  authMode: z.enum(['BEARER', 'API_KEY_HEADER', 'BASIC', 'OAUTH2_CLIENT_CREDENTIALS']).optional(),
  apiKeyHeader: z.string().regex(/^[A-Za-z0-9-]{1,80}$/).optional(),
  oauthTokenUrl: z.string().url().optional(),
  oauthAudience: z.string().max(300).optional(),
  signRequests: z.boolean().optional(),
  paths: z.object({
    health: providerPathSchema.optional(), products: providerPathSchema.optional(), quotes: providerPathSchema.optional(),
    redemptions: providerPathSchema.optional(), redemptionStatus: providerPathSchema.optional(),
  }).strict().optional(),
  requestFields: z.object({ quote: providerRequestFieldMapSchema.optional(), redemption: providerRequestFieldMapSchema.optional() }).strict().optional(),
  responseFields: z.object({
    catalogItemsPath: providerJsonPathSchema.optional(), catalog: providerResponseFieldMapSchema.optional(),
    quote: providerResponseFieldMapSchema.optional(), redemption: providerResponseFieldMapSchema.optional(),
    webhook: providerResponseFieldMapSchema.optional(),
  }).strict().optional(),
  webhook: z.object({
    signatureHeader: z.string().regex(/^[A-Za-z0-9-]{1,80}$/).optional(),
    timestampHeader: z.string().regex(/^[A-Za-z0-9-]{1,80}$/).optional(),
    signedMessage: z.enum(['TIMESTAMP_DOT_BODY', 'RAW_BODY']).optional(),
    signatureEncoding: z.enum(['HEX', 'BASE64']).optional(),
  }).strict().optional(),
}).strict().superRefine((config, ctx) => {
  if (config.authMode === 'API_KEY_HEADER' && !config.apiKeyHeader) ctx.addIssue({ code: 'custom', message: 'apiKeyHeader is required for API_KEY_HEADER authentication', path: ['apiKeyHeader'] });
  if (config.authMode === 'OAUTH2_CLIENT_CREDENTIALS' && !config.oauthTokenUrl) ctx.addIssue({ code: 'custom', message: 'oauthTokenUrl is required for OAuth client credentials', path: ['oauthTokenUrl'] });
});
const commercialApprovalSchema = z.object({
  nigerianMerchantAccepted: z.boolean(),
  apiAccessApproved: z.boolean(),
  marketplaceResaleApproved: z.boolean(),
  legalReviewApproved: z.boolean(),
  paymentProcessingApproved: z.boolean(),
  permittedActivities: z.array(z.enum(['BUY', 'SELL', 'EXCHANGE', 'BULK'])).min(1),
  approvedCountries: z.array(z.string().regex(/^[A-Za-z]{2}$/)).min(1),
  settlementCurrencies: z.array(z.string().regex(/^[A-Za-z]{3}$/)).min(1),
  providerConfirmationReference: z.string().trim().min(1).max(500),
  legalReviewReference: z.string().trim().min(1).max(500),
  paymentApprovalReference: z.string().trim().min(1).max(500),
  providerConfirmationDate: z.string().datetime(),
  reviewExpiresAt: z.string().datetime().optional(),
});

// Customer-facing catalogue and quote lifecycle.
export async function products(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await trading.listSupportedProducts()); } catch (error) { next(error); }
}

export async function createQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      productId: z.number().int().positive(),
      cardAmount: z.union([z.string().min(1).max(30), z.number().finite()]),
    }).strict().parse(req.body);
    successResponse(res, await trading.createQuote({ userId: userId(req), ...body }), 201);
  } catch (error) { next(error); }
}

export async function submitRedemption(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      quoteUid: z.string().min(10).max(80),
      authorizedConfirmed: z.literal(true),
      code: z.string().trim().min(4).max(256).optional(),
      pin: z.string().trim().min(1).max(64).optional(),
      imageUrl: z.string().url().max(2048).optional(),
      receiptUrl: z.string().url().max(2048).optional(),
      purchaseReference: z.string().trim().max(120).optional(),
    }).strict().parse(req.body);
    const key = req.get('Idempotency-Key');
    if (!key) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header is required');
    successResponse(res, await trading.submitRedemption({
      ...body,
      userId: userId(req),
      idempotencyKey: key,
      ipAddress: req.ip,
    }), 201);
  } catch (error) { next(error); }
}

export async function myRedemptions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await trading.listMyRedemptions(userId(req))); } catch (error) { next(error); }
}

export async function myRedemption(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await trading.getMyRedemption(userId(req), req.params.id)); } catch (error) { next(error); }
}

// Payout beneficiary verification and existing wallet withdrawal authority.
export async function banks(req: Request, res: Response, next: NextFunction) {
  try {
    const gateway = gatewaySchema.parse(req.query.gateway ?? 'PAYSTACK');
    successResponse(res, await withdrawals.listPayoutBanks(gateway));
  } catch (error) { next(error); }
}

export async function addBankAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      gateway: gatewaySchema,
      bankCode: z.string().trim().min(1).max(20),
      bankName: z.string().trim().min(2).max(100),
      accountNumber: z.string().regex(/^\d{10}$/),
      makeDefault: z.boolean().optional(),
      previousAccountNumber: z.string().min(1).max(128).optional(),
      previousAccountVerificationToken: z.string().min(1).max(2048).optional(),
      stepUpToken: z.string().min(1).max(2048).optional(),
    }).strict().parse(req.body);
    successResponse(res, await withdrawals.addVerifiedBankAccount({
      userId: userId(req),
      ...body,
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    }), 201);
  } catch (error) { next(error); }
}

export async function myBankAccounts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await withdrawals.listMyBankAccounts(userId(req))); } catch (error) { next(error); }
}

export async function initiateWithdrawal(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      bankAccountId: z.number().int().positive(),
      amountNgn: z.union([z.string().min(1).max(30), z.number().finite()]),
      feeNgn: z.union([z.string().min(1).max(30), z.number().finite()]).optional(),
      gateway: gatewaySchema.optional(),
    }).strict().parse(req.body);
    const key = req.get('Idempotency-Key');
    if (!key) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key header is required');
    successResponse(res, await withdrawals.initiateWalletWithdrawal({ ...body, userId: userId(req), idempotencyKey: key }), 202);
  } catch (error) { next(error); }
}

export async function myWithdrawals(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await withdrawals.listMyWithdrawals(userId(req))); } catch (error) { next(error); }
}

export async function verifyWithdrawal(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await withdrawals.verifyWithdrawalStatus({ userId: userId(req), withdrawalUid: req.params.id })); } catch (error) { next(error); }
}

// The gift card provider webhook is public, but its HMAC signature, event ID,
// time window, and provider capability are verified by the adapter before DB mutation.
export async function providerWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = (req as Request & { rawBody?: string }).rawBody;
    if (!raw) throw createError(400, 'RAW_BODY_REQUIRED', 'Webhook raw body was not captured');
    successResponse(res, await trading.processProviderWebhook({
      providerCode: req.params.provider,
      rawBody: raw,
      headers: req.headers as Record<string, string | string[] | undefined>,
    }));
  } catch (error) { next(error); }
}

export async function payoutWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = (req as Request & { rawBody?: string }).rawBody;
    if (!raw) throw createError(400, 'RAW_BODY_REQUIRED', 'Webhook raw body was not captured');
    const gateway = z.enum(['PAYSTACK', 'FLUTTERWAVE']).parse(req.params.gateway);
    successResponse(res, await withdrawals.processPayoutWebhook({
      gateway,
      rawBody: raw,
      headers: req.headers as Record<string, string | string[] | undefined>,
    }));
  } catch (error) { next(error); }
}

// Privileged management controls. Role authorization is enforced by routes AND
// each action is separately audited in the service layer.
export async function adminProviders(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await trading.listAdminProviders()); } catch (error) { next(error); }
}

export async function adminSaveProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      id: z.number().int().positive().optional(),
      code: z.string().regex(/^[a-z][a-z0-9_-]{1,39}$/),
      name: z.string().trim().min(2).max(100),
      providerType: z.enum(['BUYBACK_API', 'RATE_DISCOVERY', 'CONTROLLED_DESK']),
      environment: z.enum(['SANDBOX', 'PRODUCTION']),
      baseUrl: z.string().url().nullable().optional(),
      isEnabled: z.boolean().optional(),
      capabilities: z.object({
        canQuote: z.boolean().optional(),
        canVerify: z.boolean().optional(),
        canRedeem: z.boolean().optional(),
        canSettle: z.boolean().optional(),
        canWebhook: z.boolean().optional(),
        canPollStatus: z.boolean().optional(),
        manualReviewOnly: z.boolean().optional(),
      }).strict().optional(),
      secretKeyPrefix: z.string().trim().min(5).max(120).optional(),
      timeoutMs: z.number().int().min(1000).max(60000).optional(),
      capabilityAttestation: z.string().trim().min(40).max(2000).optional(),
      commercialApproval: commercialApprovalSchema.optional(),
      transportConfig: transportConfigSchema.optional(),
    }).strict().parse(req.body);
    const actorId = userId(req);
    const pathId = req.params.id ? Number(req.params.id) : undefined;
    if (pathId && body.id && pathId !== body.id) throw createError(400, 'PROVIDER_ID_MISMATCH', 'Provider path id conflicts with body id');
    const saved = await trading.adminCreateOrUpdateProvider({ ...body, id: pathId ?? body.id, actorId });
    successResponse(res, saved, pathId || body.id ? 200 : 201);
  } catch (error) { next(error); }
}

export async function adminProviderSecrets(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      apiKey: z.string().max(500).nullable().optional(),
      apiSecret: z.string().max(500).nullable().optional(),
      webhookSecret: z.string().max(500).nullable().optional(),
    }).strict().refine((d) => Object.values(d).some((v) => v !== undefined), 'At least one secret field is required').parse(req.body);
    successResponse(res, await trading.configureProviderSecrets({ providerId: Number(req.params.id), actorId: userId(req), ...body }));
  } catch (error) { next(error); }
}

export async function adminTestProvider(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await trading.testProviderHealth(Number(req.params.id), userId(req))); } catch (error) { next(error); }
}

export async function adminSyncProvider(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await trading.adminSyncProviderProducts(Number(req.params.id), userId(req))); } catch (error) { next(error); }
}

export async function adminUpsertProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      id: z.number().int().positive().optional(),
      providerId: z.number().int().positive(),
      externalProductCode: z.string().max(120).nullable().optional(),
      brand: z.string().trim().min(2).max(100),
      name: z.string().trim().min(2).max(160),
      country: z.string().regex(/^[A-Za-z]{2}$/),
      currency: currencyCode,
      cardType: z.string().trim().min(2).max(40),
      cardFormat: z.enum(['DIGITAL', 'PHYSICAL', 'BOTH']).optional(),
      minValue: z.union([z.string(), z.number().finite()]),
      maxValue: z.union([z.string(), z.number().finite()]),
      fixedDenominations: z.array(z.union([z.string(), z.number().finite()])).optional(),
      allowVariableDenomination: z.boolean().optional(),
      rateSource: z.enum(['PROVIDER', 'ADMIN_TABLE']),
      exchangeRate: z.union([z.string(), z.number().finite()]).nullable().optional(),
      requiresCode: z.boolean().optional(),
      requiresPin: z.boolean().optional(),
      requiresImage: z.boolean().optional(),
      requiresReceipt: z.boolean().optional(),
      manualReviewOnly: z.boolean().optional(),
      serviceFeeType: z.enum(['PERCENT', 'FLAT', 'HYBRID']),
      serviceFeePercent: z.union([z.string(), z.number().finite()]),
      serviceFeeFlatNgn: z.union([z.string(), z.number().finite()]),
      minFeeNgn: z.union([z.string(), z.number().finite()]),
      maxFeeNgn: z.union([z.string(), z.number().finite()]).nullable().optional(),
      rateMaxAgeSeconds: z.number().int().min(60).max(86400),
      quoteTtlSeconds: z.number().int().min(30).max(3600),
      submissionInstructions: z.string().max(2000).nullable().optional(),
      issuerTermsSummary: z.string().max(2000).nullable().optional(),
      enabled: z.boolean(),
      reason: z.string().trim().min(5).max(500),
    }).strict().parse(req.body);
    const pathId = req.params.id ? Number(req.params.id) : undefined;
    if (pathId && body.id && pathId !== body.id) throw createError(400, 'PRODUCT_ID_MISMATCH', 'Product path id conflicts with body id');
    successResponse(res, await trading.adminUpsertProduct({
      ...body,
      id: pathId ?? body.id,
      minValue: String(body.minValue),
      maxValue: String(body.maxValue),
      fixedDenominations: body.fixedDenominations?.map(String),
      exchangeRate: body.exchangeRate == null ? body.exchangeRate : String(body.exchangeRate),
      serviceFeePercent: String(body.serviceFeePercent),
      serviceFeeFlatNgn: String(body.serviceFeeFlatNgn),
      minFeeNgn: String(body.minFeeNgn),
      maxFeeNgn: body.maxFeeNgn == null ? body.maxFeeNgn : String(body.maxFeeNgn),
      actorId: userId(req),
    }), body.id ? 200 : 201);
  } catch (error) { next(error); }
}

export async function adminProducts(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await trading.listAdminProducts()); } catch (error) { next(error); }
}

export async function adminRedemptions(req: Request, res: Response, next: NextFunction) {
  try {
    const status = req.query.status ? z.nativeEnum((await import('@prisma/client')).GiftCardTradeStatus).parse(req.query.status) : undefined;
    successResponse(res, await trading.listAdminRedemptions({
      search: typeof req.query.search === 'string' ? req.query.search.slice(0, 160) : undefined,
      status,
      limit: numberParam(req.query.limit, 100, 1, 200),
    }));
  } catch (error) { next(error); }
}

export async function adminReconciliation(req: Request, res: Response, next: NextFunction) {
  try {
    const result = req.method === 'POST'
      ? await trading.runRedemptionReconciliation()
      : await trading.listAdminReconciliation();
    successResponse(res, result);
  } catch (error) { next(error); }
}

export async function adminTransition(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      nextStatus: z.enum(['UNDER_REVIEW', 'DISPUTED', 'CANCELLED']),
      reason: z.string().trim().min(5).max(500),
      rejectionReason: z.string().max(500).optional(),
      resubmissionAllowed: z.boolean().optional(),
      resubmissionInstructions: z.string().max(1000).optional(),
    }).strict().parse(req.body);
    successResponse(res, await trading.adminTransitionRedemption({ ...body, redemptionUid: req.params.id, actorId: userId(req) }));
  } catch (error) { next(error); }
}

export async function adminWithdrawals(req: Request, res: Response, next: NextFunction) {
  try {
    const status = req.query.status ? z.enum(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'REVERSED']).parse(req.query.status) : undefined;
    successResponse(res, await withdrawals.listAdminWithdrawals(status));
  } catch (error) { next(error); }
}

export async function adminReconcileWithdrawals(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await withdrawals.adminReconcileWithdrawals(userId(req))); } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Session 39 — instant redemption / withdrawal configuration & operations
// ------------------------------------------------------------------

export async function myWithdrawability(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await withdrawals.getMyWithdrawability(userId(req))); } catch (error) { next(error); }
}

export async function adminWithdrawalPolicy(_req: Request, res: Response, next: NextFunction) {
  try {
    const [policy, gate] = await Promise.all([
      giftCardPolicy.loadGiftCardPolicy({ fresh: true }),
      Promise.resolve(giftCardPolicy.getInstantWithdrawalReleaseGate()),
    ]);
    successResponse(res, {
      policy,
      releaseGate: gate,
      // Credentials are never returned; only whether a gateway can be used.
      customerView: giftCardPolicy.describeWithdrawalPolicy(policy),
    });
  } catch (error) { next(error); }
}

export async function adminSaveWithdrawalPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      redemption_enabled: z.boolean().optional(),
      instant_withdrawals_enabled: z.boolean().optional(),
      confirmInstantWithdrawals: z.boolean().optional(),
      allowed_brands: z.array(z.string().min(1).max(60)).max(200).optional(),
      allowed_countries: z.array(z.string().length(2)).max(250).optional(),
      payout_gateways: z.array(z.enum(['PAYSTACK', 'FLUTTERWAVE'])).optional(),
      paused_globally: z.boolean().optional(),
      paused_gateways: z.array(z.enum(['PAYSTACK', 'FLUTTERWAVE'])).optional(),
      pause_reason: z.string().max(300).nullable().optional(),
      min_withdrawal_ngn: z.number().positive().optional(),
      max_withdrawal_ngn: z.number().positive().nullable().optional(),
      daily_withdrawal_limit_ngn: z.number().positive().nullable().optional(),
      daily_withdrawal_count_limit: z.number().int().positive().max(1000).optional(),
      fee_type: z.enum(['NONE', 'FLAT', 'PERCENT']).optional(),
      fee_flat_ngn: z.number().min(0).optional(),
      fee_percent: z.number().min(0).max(100).optional(),
      fee_min_ngn: z.number().min(0).optional(),
      fee_max_ngn: z.number().positive().nullable().optional(),
      fee_bearer: z.enum(['CUSTOMER', 'PLATFORM']).optional(),
      settlement_hold_minutes: z.number().int().min(0).max(10_080).optional(),
      review_threshold_ngn: z.number().positive().nullable().optional(),
      review_new_beneficiary: z.boolean().optional(),
      max_withdrawals_per_hour: z.number().int().positive().max(100).optional(),
      processing_target_seconds: z.number().int().min(15).max(3600).optional(),
      provider_confirmation_target_seconds: z.number().int().min(30).max(86_400).optional(),
      reason: z.string().min(3).max(300).optional(),
    }).strict().parse(req.body);
    const { reason, ...changes } = body;
    const policy = await giftCardPolicy.saveGiftCardPolicy({ ...changes, actorId: userId(req), reason });
    await recordAdminAudit(userId(req), 'gift_card_withdrawal_policy_updated', 'platform_setting', null, {
      changes,
      reason: reason ?? null,
      policyVersion: policy.version,
    });
    successResponse(res, { policy, customerView: giftCardPolicy.describeWithdrawalPolicy(policy) });
  } catch (error) { next(error); }
}

export async function adminWithdrawalSummary(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await withdrawals.getWithdrawalOperationsSummary()); } catch (error) { next(error); }
}

export async function adminWithdrawalQueue(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      status: z.enum(['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'REVERSED']).optional(),
      reviewStatus: z.enum(['NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED']).optional(),
      gateway: z.enum(['PAYSTACK', 'FLUTTERWAVE']).optional(),
      suspicious: z.coerce.boolean().optional(),
      limit: z.coerce.number().int().min(1).max(500).optional(),
    }).strict().parse(req.query);
    successResponse(res, await withdrawals.listAdminWithdrawalQueue({
      status: query.status,
      reviewStatus: query.reviewStatus,
      gateway: query.gateway,
      onlySuspicious: query.suspicious,
      limit: query.limit,
    }));
  } catch (error) { next(error); }
}

export async function adminReviewWithdrawal(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      note: z.string().min(3).max(500).optional(),
    }).strict().parse(req.body);
    successResponse(res, await withdrawals.adminReviewWithdrawal({
      actorId: userId(req),
      withdrawalUid: req.params.id,
      decision: body.decision,
      note: body.note,
    }));
  } catch (error) { next(error); }
}

export async function adminRetryWithdrawal(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await withdrawals.retryWithdrawalDispatch({ actorId: userId(req), withdrawalUid: req.params.id }));
  } catch (error) { next(error); }
}

export async function adminWithdrawalPause(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      pausedGlobally: z.boolean().optional(),
      pausedGateways: z.array(z.enum(['PAYSTACK', 'FLUTTERWAVE'])).optional(),
      reason: z.string().min(3).max(300).optional(),
    }).strict().parse(req.body);
    successResponse(res, await withdrawals.setWithdrawalPause({ actorId: userId(req), ...body }));
  } catch (error) { next(error); }
}

/** Run one worker pass on demand (staging verification / incident recovery). */
export async function adminProcessWithdrawals(req: Request, res: Response, next: NextFunction) {
  try {
    const summary = await withdrawals.processPendingWithdrawals({ limit: 25 });
    await recordAdminAudit(userId(req), 'wallet_withdrawal_worker_run', 'wallet_withdrawal', null, summary as unknown as Record<string, unknown>);
    successResponse(res, summary);
  } catch (error) { next(error); }
}
