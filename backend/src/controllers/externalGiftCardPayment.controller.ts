import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/externalGiftCardPayment.service.js';
import { successResponse } from '../utils/response.js';

export async function createPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ merchantId: z.number(), merchantReference: z.string(), idempotencyKey: z.string(), amount: z.number(), currency: z.string().optional(), environment: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createPaymentSession(d), 201);
  } catch (e) { next(e); }
}
export async function listPayments(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPaymentSessions(req.query.merchantId ? Number(req.query.merchantId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined, typeof req.query.environment === 'string' ? req.query.environment : undefined)); } catch (e) { next(e); }
}
export async function getPayment(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPaymentSessions().then(list => list.find(s => s.id === Number(req.params.id)) ?? null)); } catch (e) { next(e); }
}
export async function verifyCard(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ giftCardId: z.number(), code: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.verifyGiftCardForPayment(Number(req.params.id), d.giftCardId, d.code));
  } catch (e) { next(e); }
}
export async function authorizePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ riskScore: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.authorizePayment(Number(req.params.id), d.riskScore), 201);
  } catch (e) { next(e); }
}
export async function capturePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ wmpcFeePct: z.number().optional(), platformFeePct: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.capturePayment(Number(req.params.id), d.wmpcFeePct, d.platformFeePct));
  } catch (e) { next(e); }
}
export async function cancelPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ reason: z.string() }).parse(req.body);
    successResponse(res, await svc.cancelPayment(Number(req.params.id), d.reason));
  } catch (e) { next(e); }
}
export async function refundPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ amount: z.number(), restoreBalance: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.requestRefund(Number(req.params.id), d.amount, d.restoreBalance), 201);
  } catch (e) { next(e); }
}
export async function createSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ sessionId: z.number(), wmpcFeePct: z.number().optional(), platformFeePct: z.number().optional(), scheduleType: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createSettlement(d.sessionId, d.wmpcFeePct, d.platformFeePct, d.scheduleType), 201);
  } catch (e) { next(e); }
}
export async function listSettlements(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSettlements(req.query.merchantId ? Number(req.query.merchantId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function holdSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ reason: z.string(), notes: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.holdSettlement(Number(req.params.id), d.reason, d.notes, (req as any).user?.userId));
  } catch (e) { next(e); }
}
export async function releaseSettlement(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.releaseSettlement(Number(req.params.id), (req as any).user?.userId)); } catch (e) { next(e); }
}
export async function settleSettlement(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.settleBatch(Number(req.params.id))); } catch (e) { next(e); }
}
export async function upsertSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ merchantId: z.number(), scheduleType: z.string(), dayOfWeek: z.number().optional(), timeOfDay: z.string().optional(), minAmount: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.upsertScheduleConfig(d.merchantId, d.scheduleType, d.dayOfWeek, d.timeOfDay, d.minAmount), 201);
  } catch (e) { next(e); }
}
export async function listSchedules(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listScheduleConfigs()); } catch (e) { next(e); }
}
export async function openChargeback(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ sessionId: z.number(), reason: z.string(), amount: z.number(), merchantId: z.number() }).parse(req.body);
    successResponse(res, await svc.openChargeback(d.sessionId, d.reason, d.amount, d.merchantId), 201);
  } catch (e) { next(e); }
}
export async function resolveChargeback(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ status: z.string() }).parse(req.body);
    successResponse(res, await svc.resolveChargeback(Number(req.params.id), d.status));
  } catch (e) { next(e); }
}
export async function listChargebacks(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listChargebacks(req.query.merchantId ? Number(req.query.merchantId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function listAttempts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAttempts(req.query.sessionId ? Number(req.query.sessionId) : undefined, req.query.giftCardId ? Number(req.query.giftCardId) : undefined)); } catch (e) { next(e); }
}
export async function updateOnboarding(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ merchantId: z.number(), allowedDomains: z.array(z.string()).optional(), allowedApplications: z.array(z.string()).optional(), rateLimit: z.number().optional(), oauthEnabled: z.boolean().optional(), settlementSchedule: z.string().optional(), settlementConfig: z.record(z.string(), z.unknown()).optional(), kycStatus: z.string().optional(), businessRegistration: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.updateOnboardingConfig(d.merchantId, d));
  } catch (e) { next(e); }
}
