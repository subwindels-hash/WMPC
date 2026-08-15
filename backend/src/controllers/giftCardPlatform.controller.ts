import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/giftCardPlatform.service.js';
import * as delivery from '../services/giftCardDelivery.service.js';
import { successResponse } from '../utils/response.js';

export async function createTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), slug: z.string(), design: z.record(z.unknown()).optional(), denominations: z.array(z.number()).optional(), currency: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createTemplate(d.name, d.slug, d.design, d.denominations, d.currency), 201);
  } catch (e) { next(e); }
}
export async function listTemplates(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTemplates()); } catch (e) { next(e); }
}
export async function createBatch(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ templateId: z.number().optional(), quantity: z.number(), denominations: z.array(z.number()).optional() }).parse(req.body);
    successResponse(res, await svc.createBatch(d.templateId, d.quantity, d.denominations, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function listBatches(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listBatches(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function listCards(req: Request, res: Response, next: NextFunction) {
  try {
    const batchId = typeof req.query.batchId === 'string' ? Number(req.query.batchId) : undefined;
    const ownerId = typeof req.query.ownerId === 'string' ? Number(req.query.ownerId) : undefined;
    successResponse(res, await svc.listCards(
      typeof req.query.status === 'string' ? req.query.status : undefined,
      Number.isFinite(batchId as number) ? batchId : undefined,
      Number.isFinite(ownerId as number) ? ownerId : undefined,
      typeof req.query.search === 'string' ? req.query.search : undefined,
    ));
  } catch (e) { next(e); }
}
export async function activateCard(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ recipientEmail: z.string().optional(), expiresAt: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.activateCard(Number(req.params.id), d.recipientEmail, d.expiresAt ? new Date(d.expiresAt) : undefined));
  } catch (e) { next(e); }
}
export async function addLifecycleEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ event: z.string(), actor: z.string().optional(), metadata: z.record(z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.addLifecycleEvent(Number(req.params.id), d.event, d.actor, d.metadata), 201);
  } catch (e) { next(e); }
}
export async function createListing(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ templateId: z.number(), title: z.string(), price: z.number(), stock: z.number().optional(), sellerId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createListing(d.templateId, d.title, d.price, d.stock, d.sellerId), 201);
  } catch (e) { next(e); }
}
export async function listListings(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listListings()); } catch (e) { next(e); }
}
export async function createDistribution(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ cardId: z.number(), channel: z.string(), recipient: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createDistribution(d.cardId, d.channel, d.recipient), 201);
  } catch (e) { next(e); }
}
// STEP 283 -- actually deliver. `createDistribution` only records intent;
// these endpoints perform the send and advance the distribution row.
export async function deliverDistribution(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await delivery.deliverDistribution(Number(req.params.id)));
  } catch (e) { next(e); }
}
export async function processQueuedDistributions(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ limit: z.number().int().positive().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await delivery.processQueuedDistributions(d.limit ?? 50));
  } catch (e) { next(e); }
}
// End-to-end issue: activate + distribute + send in one call.
export async function issueAndDeliver(req: Request, res: Response, next: NextFunction) {
  try {
    // The card id comes from the path; accepting a body cardId too would let
    // the two disagree and issue the wrong card.
    const cardId = Number(req.params.id);
    const d = z.object({
      channel: z.string(),
      recipient: z.string().optional(),
      expiresAt: z.string().optional(),
    }).parse(req.body);
    successResponse(res, await delivery.issueAndDeliver({
      cardId,
      channel: d.channel,
      recipient: d.recipient,
      expiresAt: d.expiresAt ? new Date(d.expiresAt) : undefined,
    }), 201);
  } catch (e) { next(e); }
}
export async function redeem(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ cardId: z.number(), orderId: z.number().optional(), amount: z.number() }).parse(req.body);
    successResponse(res, await svc.redeemCard(d.cardId, d.orderId, (req as any).user?.userId, d.amount), 201);
  } catch (e) { next(e); }
}
export async function createCorporateProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), budget: z.number(), purpose: z.string().optional(), orgId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createCorporateProgram(d.name, d.budget, d.purpose, d.orgId), 201);
  } catch (e) { next(e); }
}
export async function listCorporatePrograms(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCorporatePrograms()); } catch (e) { next(e); }
}
export async function runSecurityCheck(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ cardId: z.number(), checkType: z.string(), riskScore: z.number().optional(), action: z.string().optional(), result: z.record(z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.runSecurityCheck(d.cardId, d.checkType, d.riskScore, d.action, d.result), 201);
  } catch (e) { next(e); }
}
export async function createAiRecommendation(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ occasion: z.string().optional(), budget: z.number(), pastGifts: z.array(z.number()).optional() }).parse(req.body);
    successResponse(res, await svc.createAiRecommendation((req as any).user?.userId ?? 0, d.occasion, d.budget, d.pastGifts), 201);
  } catch (e) { next(e); }
}
export async function upsertAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ period: z.string(), issued: z.number(), redeemed: z.number(), revenue: z.number() }).parse(req.body);
    successResponse(res, await svc.upsertAnalytics(d.period, d.issued, d.redeemed, d.revenue), 201);
  } catch (e) { next(e); }
}
export async function listAnalytics(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAnalytics()); } catch (e) { next(e); }
}
export async function registerProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), providerType: z.string(), config: z.record(z.unknown()).optional(), isSandbox: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.registerProvider(d.name, d.providerType, d.config, d.isSandbox), 201);
  } catch (e) { next(e); }
}
export async function listProviders(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listProviders(typeof req.query.providerType === 'string' ? req.query.providerType : undefined)); } catch (e) { next(e); }
}
export async function createExternalOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ providerId: z.number(), amount: z.number(), currency: z.string().optional(), webhookToken: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createExternalOrder(d.providerId, d.amount, d.currency, d.webhookToken), 201);
  } catch (e) { next(e); }
}
export async function listExternalOrders(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listExternalOrders(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function settleExternalOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ platformFeePct: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.settleExternalOrder(Number(req.params.id), d.platformFeePct ?? 2));
  } catch (e) { next(e); }
}

// ---- Session 25 Batch 2 — Step 290 v4.8 merchant onboarding ----

export async function createOnboarding(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ merchantId: z.number(), businessName: z.string(), contactEmail: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createOnboarding(d.merchantId, d.businessName, d.contactEmail), 201);
  } catch (e) { next(e); }
}
export async function updateOnboarding(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ status: z.string() }).parse(req.body);
    successResponse(res, await svc.updateOnboardingStatus(Number(req.params.id), d.status, (req as any).user?.userId));
  } catch (e) { next(e); }
}
export async function listOnboardings(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listOnboardings(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}

// ---- Super Admin console reads (Session 35) ----
export async function listRedemptions(req: Request, res: Response, next: NextFunction) {
  try {
    const cardId = typeof req.query.cardId === 'string' ? Number(req.query.cardId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listRedemptions(Number.isFinite(cardId as number) ? cardId : undefined, status));
  } catch (e) { next(e); }
}
export async function listDistributions(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.listDistributions(typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function listSecurityChecks(req: Request, res: Response, next: NextFunction) {
  try {
    const cardId = typeof req.query.cardId === 'string' ? Number(req.query.cardId) : undefined;
    successResponse(res, await svc.listSecurityChecks(Number.isFinite(cardId as number) ? cardId : undefined));
  } catch (e) { next(e); }
}
export async function adminSummary(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.adminSummary());
  } catch (e) { next(e); }
}

// ---- First-party ownership, transfer & admin controls (session 35) ----
export async function transferGiftCard(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ toUserId: z.number().int().positive(), message: z.string().max(280).optional() }).parse(req.body);
    const fromUserId = (req as any).user?.userId;
    if (!fromUserId) throw Object.assign(new Error('Authentication required'), { status: 401 });
    successResponse(res, await svc.transferGiftCard({ cardId: Number(req.params.id), fromUserId, toUserId: d.toUserId, message: d.message }), 201);
  } catch (e) { next(e); }
}
export async function acceptTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) throw Object.assign(new Error('Authentication required'), { status: 401 });
    successResponse(res, await svc.acceptGiftCardTransfer(Number(req.params.id), userId));
  } catch (e) { next(e); }
}
export async function declineTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) throw Object.assign(new Error('Authentication required'), { status: 401 });
    successResponse(res, await svc.declineGiftCardTransfer(Number(req.params.id), userId));
  } catch (e) { next(e); }
}
export async function listMyTransfers(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) throw Object.assign(new Error('Authentication required'), { status: 401 });
    successResponse(res, await svc.listTransfers(undefined, userId));
  } catch (e) { next(e); }
}
export async function lockCard(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ reason: z.string().max(280).optional() }).parse(req.body ?? {});
    successResponse(res, await svc.lockGiftCard(Number(req.params.id), (req as any).user?.userId, d.reason));
  } catch (e) { next(e); }
}
export async function unlockCard(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.unlockGiftCard(Number(req.params.id), (req as any).user?.userId));
  } catch (e) { next(e); }
}
export async function cancelCard(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ reason: z.string().max(280).optional() }).parse(req.body ?? {});
    successResponse(res, await svc.cancelGiftCard(Number(req.params.id), (req as any).user?.userId, d.reason));
  } catch (e) { next(e); }
}
export async function listTransfersAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const cardId = typeof req.query.cardId === 'string' ? Number(req.query.cardId) : undefined;
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listTransfers(Number.isFinite(cardId as number) ? cardId : undefined, Number.isFinite(userId as number) ? userId : undefined, status));
  } catch (e) { next(e); }
}
export async function listAttemptsAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const cardId = typeof req.query.cardId === 'string' ? Number(req.query.cardId) : undefined;
    const success = req.query.success === 'true' ? true : req.query.success === 'false' ? false : undefined;
    successResponse(res, await svc.listRedemptionAttempts(Number.isFinite(cardId as number) ? cardId : undefined, success));
  } catch (e) { next(e); }
}

// ---- Gift Card → WMPC Wallet settlement (session 35) ----
export async function redeemToWallet(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ idempotency_key: z.string().min(8).max(128) }).parse(req.body);
    const userId = (req as any).user?.userId;
    if (!userId) throw Object.assign(new Error('Authentication required'), { status: 401 });
    const svcWallet = await import('../services/giftCardWalletRedemption.service.js');
    successResponse(res, await svcWallet.redeemGiftCardToWallet({ cardId: Number(req.params.id), userId, idempotencyKey: d.idempotency_key }));
  } catch (e) { next(e); }
}
export async function listMyCards(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user?.userId;
    if (!userId) throw Object.assign(new Error('Authentication required'), { status: 401 });
    const svcWallet = await import('../services/giftCardWalletRedemption.service.js');
    successResponse(res, await svcWallet.listMyGiftCards(userId));
  } catch (e) { next(e); }
}
export async function listWalletRedemptionsAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const cardId = typeof req.query.cardId === 'string' ? Number(req.query.cardId) : undefined;
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const svcWallet = await import('../services/giftCardWalletRedemption.service.js');
    successResponse(res, await svcWallet.listWalletRedemptions(
      Number.isFinite(cardId as number) ? cardId : undefined,
      Number.isFinite(userId as number) ? userId : undefined,
      status,
    ));
  } catch (e) { next(e); }
}
export async function reconcileWalletRedemptionsAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const cardId = typeof req.query.cardId === 'string' ? Number(req.query.cardId) : undefined;
    const svcWallet = await import('../services/giftCardWalletRedemption.service.js');
    successResponse(res, await svcWallet.reconcileWalletRedemptions(Number.isFinite(cardId as number) ? cardId : undefined));
  } catch (e) { next(e); }
}
export async function reverseWalletRedemptionAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ reason: z.string().max(280).optional() }).parse(req.body ?? {});
    const svcWallet = await import('../services/giftCardWalletRedemption.service.js');
    successResponse(res, await svcWallet.reverseWalletRedemption(Number(req.params.id), (req as any).user?.userId, d.reason));
  } catch (e) { next(e); }
}

// ---- Complete card information & expiration surface (session 35) ----
export async function getCardInfo(req: Request, res: Response, next: NextFunction) {
  try {
    const svc = await import('../services/giftCardCardData.service.js');
    const user = (req as any).user;
    successResponse(res, await svc.getCardInfo(Number(req.params.id), user?.userId, user?.role ?? user?.roleName));
  } catch (e) { next(e); }
}
export async function getCardBalance(req: Request, res: Response, next: NextFunction) {
  try {
    const svc = await import('../services/giftCardCardData.service.js');
    const user = (req as any).user;
    successResponse(res, await svc.getCardBalance(Number(req.params.id), user?.userId, user?.role ?? user?.roleName));
  } catch (e) { next(e); }
}
export async function getCardTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const svc = await import('../services/giftCardCardData.service.js');
    const user = (req as any).user;
    successResponse(res, await svc.getCardTransactions(Number(req.params.id), user?.userId, user?.role ?? user?.roleName));
  } catch (e) { next(e); }
}
export async function getCardQrPng(req: Request, res: Response, next: NextFunction) {
  try {
    const svc = await import('../services/giftCardCardData.service.js');
    const user = (req as any).user;
    const info = await svc.getCardInfo(Number(req.params.id), user?.userId, user?.role ?? user?.roleName);
    const QRCode = (await import('qrcode')).default;
    const png = await QRCode.toBuffer(info.qr_payload, { width: 320, margin: 2, errorCorrectionLevel: 'M' });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(png);
  } catch (e) { next(e); }
}
export async function getGiftCardPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const svc = await import('../services/giftCardCardData.service.js');
    successResponse(res, await svc.giftCardPolicy());
  } catch (e) { next(e); }
}
export async function updateGiftCardPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      expiration_months: z.number().int().min(1).max(240).nullable().optional(),
      allow_no_expiration: z.boolean().optional(),
      terms: z.record(z.string().max(1000)).optional(),
    }).parse(req.body ?? {});
    const svc = await import('../services/giftCardCardData.service.js');
    successResponse(res, await svc.updateGiftCardPolicy((req as any).user?.userId, {
      expiration_months: d.expiration_months,
      allow_no_expiration: d.allow_no_expiration,
      terms: d.terms as Partial<Record<string, string>> | undefined,
    }));
  } catch (e) { next(e); }
}
