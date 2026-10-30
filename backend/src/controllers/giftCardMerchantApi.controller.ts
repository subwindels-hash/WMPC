import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/giftCardMerchantApi.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import type { GiftCardMerchantPrincipal } from '../middleware/giftCardMerchantAuth.middleware.js';

function merchant(req: Request): GiftCardMerchantPrincipal {
  const m = (req as unknown as { giftCardMerchant?: GiftCardMerchantPrincipal }).giftCardMerchant;
  if (!m) throw createError(401, 'MERCHANT_AUTH_REQUIRED', 'Merchant authentication required');
  return m;
}

// ---- Merchant-facing ----
export async function createIntent(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    const d = z.object({
      amount: z.number().positive(),
      currency: z.string().min(3).max(3).optional(),
      merchant_reference: z.string().min(1).max(128),
      order_id: z.string().max(128).optional(),
      customer_reference: z.string().max(128).optional(),
      description: z.string().max(500).optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
      idempotency_key: z.string().min(8).max(128),
    }).parse(req.body);
    successResponse(res, await svc.createPaymentIntent({
      merchantOnboardingId: m.onboardingId,
      environment: m.environment,
      amount: d.amount,
      currency: d.currency ?? 'NGN',
      merchantReference: d.merchant_reference,
      orderId: d.order_id,
      customerReference: d.customer_reference,
      description: d.description,
      metadata: d.metadata,
      idempotencyKey: d.idempotency_key,
    }), 201);
  } catch (e) { next(e); }
}

export async function authorizePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    const d = z.object({
      intent_id: z.number().int().positive(),
      code: z.string().min(1).max(64),
      amount: z.number().positive(),
      currency: z.string().min(3).max(3).optional(),
      idempotency_key: z.string().min(8).max(128),
      customer_reference: z.string().max(128).optional(),
      pin: z.string().max(6).optional(),
    }).parse(req.body);
    successResponse(res, await svc.authorizePayment({
      intentId: d.intent_id,
      merchantOnboardingId: m.onboardingId,
      code: d.code,
      amount: d.amount,
      currency: d.currency,
      idempotencyKey: d.idempotency_key,
      customerReference: d.customer_reference,
      ipAddress: req.ip,
      pin: d.pin,
    }));
  } catch (e) { next(e); }
}

export async function capturePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    const d = z.object({
      amount: z.number().positive().optional(),
      idempotency_key: z.string().min(8).max(128),
    }).parse(req.body);
    successResponse(res, await svc.capturePayment({
      intentId: Number(req.params.intentId),
      merchantOnboardingId: m.onboardingId,
      amount: d.amount,
      idempotencyKey: d.idempotency_key,
    }));
  } catch (e) { next(e); }
}

export async function voidAuthorization(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    const d = z.object({ idempotency_key: z.string().min(8).max(128) }).parse(req.body);
    successResponse(res, await svc.voidAuthorization({
      intentId: Number(req.params.intentId),
      merchantOnboardingId: m.onboardingId,
      idempotencyKey: d.idempotency_key,
    }));
  } catch (e) { next(e); }
}

export async function getPaymentStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    successResponse(res, await svc.getPaymentStatus(Number(req.params.intentId), m.onboardingId));
  } catch (e) { next(e); }
}

export async function refundPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    const d = z.object({
      amount: z.number().positive().optional(),
      reason: z.string().max(280).optional(),
      idempotency_key: z.string().min(8).max(128),
    }).parse(req.body);
    successResponse(res, await svc.refundPayment({
      paymentId: Number(req.params.paymentId),
      merchantOnboardingId: m.onboardingId,
      amount: d.amount,
      reason: d.reason,
      idempotencyKey: d.idempotency_key,
    }));
  } catch (e) { next(e); }
}

export async function listMyIntents(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    successResponse(res, await svc.listMerchantIntents(m.onboardingId, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}

export async function listMyPayments(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    successResponse(res, await svc.listMerchantPayments(m.onboardingId, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}

export async function listMyWebhookEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const m = merchant(req);
    successResponse(res, await svc.listMerchantWebhookEvents(m.onboardingId));
  } catch (e) { next(e); }
}

// ---- Admin-facing ----
export async function issueCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.issueMerchantCredentials(Number(req.params.onboardingId)));
  } catch (e) { next(e); }
}
export async function adminListIntents(req: Request, res: Response, next: NextFunction) {
  try {
    const mid = typeof req.query.merchantOnboardingId === 'string' ? Number(req.query.merchantOnboardingId) : undefined;
    successResponse(res, await svc.listAllIntents(Number.isFinite(mid as number) ? mid : undefined, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function adminListPayments(req: Request, res: Response, next: NextFunction) {
  try {
    const mid = typeof req.query.merchantOnboardingId === 'string' ? Number(req.query.merchantOnboardingId) : undefined;
    successResponse(res, await svc.listMerchantPayments(Number.isFinite(mid as number) ? mid : undefined, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function adminListRefunds(req: Request, res: Response, next: NextFunction) {
  try {
    const mid = typeof req.query.merchantOnboardingId === 'string' ? Number(req.query.merchantOnboardingId) : undefined;
    successResponse(res, await svc.listMerchantRefunds(Number.isFinite(mid as number) ? mid : undefined));
  } catch (e) { next(e); }
}
export async function adminListSettlements(req: Request, res: Response, next: NextFunction) {
  try {
    const mid = typeof req.query.merchantOnboardingId === 'string' ? Number(req.query.merchantOnboardingId) : undefined;
    successResponse(res, await svc.listMerchantSettlements(Number.isFinite(mid as number) ? mid : undefined, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function adminListLedger(req: Request, res: Response, next: NextFunction) {
  try {
    const mid = typeof req.query.merchantOnboardingId === 'string' ? Number(req.query.merchantOnboardingId) : undefined;
    const cid = typeof req.query.giftCardId === 'string' ? Number(req.query.giftCardId) : undefined;
    successResponse(res, await svc.listMerchantLedger(Number.isFinite(mid as number) ? mid : undefined, Number.isFinite(cid as number) ? cid : undefined));
  } catch (e) { next(e); }
}
export async function adminListWebhookEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const mid = Number(req.query.merchantOnboardingId);
    if (!Number.isFinite(mid)) throw createError(400, 'MERCHANT_REQUIRED', 'merchantOnboardingId query param is required');
    successResponse(res, await svc.listMerchantWebhookEvents(mid));
  } catch (e) { next(e); }
}
export async function reconcile(req: Request, res: Response, next: NextFunction) {
  try {
    const mid = typeof req.query.merchantOnboardingId === 'string' ? Number(req.query.merchantOnboardingId) : undefined;
    successResponse(res, await svc.reconcileMerchantNetwork(Number.isFinite(mid as number) ? mid : undefined));
  } catch (e) { next(e); }
}
export async function settleMerchantSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ batch_number: z.string().max(64).optional() }).parse(req.body ?? {});
    successResponse(res, await svc.settleMerchantSettlement(Number(req.params.settlementId), (req as any).user?.userId, d.batch_number));
  } catch (e) { next(e); }
}
export async function processWebhookQueue(req: Request, res: Response, next: NextFunction) {
  try {
    const processed = await svc.processWebhookQueue();
    successResponse(res, { processed });
  } catch (e) { next(e); }
}
