import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/paymentIntentEngine.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function assertPaymentAdmin(req: Request): void {
  const role = req.user?.roleName;
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for payment engine console');
  }
}

function resolveScopedTenant(req: Request, explicitTenantId?: number): number | undefined {
  if (req.tenantId != null && req.user?.roleName !== 'SUPER_ADMIN') {
    if (explicitTenantId !== undefined && !Number.isNaN(explicitTenantId) && explicitTenantId !== req.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Cross-tenant access denied');
    }
    return req.tenantId;
  }
  return explicitTenantId !== undefined && !Number.isNaN(explicitTenantId) ? explicitTenantId : undefined;
}

export async function createIntent(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ intentKey: z.string(), tenantId: z.number().optional(), customerId: z.number().optional(), merchantId: z.number().optional(), orderId: z.number().optional(), productType: z.string().optional(), amount: z.number(), currency: z.string().optional(), paymentMethod: z.string().optional(), customerCountry: z.string().optional(), merchantCountry: z.string().optional(), riskLevel: z.string().optional(), metadata: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    if (req.user?.roleName === 'CUSTOMER' && d.customerId != null && d.customerId !== req.user.userId) {
      throw createError(403, 'FORBIDDEN', 'Cannot create a payment intent for another customer');
    }
    if (req.user?.roleName === 'VENDOR' && d.merchantId != null && d.merchantId !== req.user.userId) {
      throw createError(403, 'FORBIDDEN', 'Cannot create a payment intent for another merchant');
    }
    successResponse(res, await svc.createPaymentIntent({ ...d, tenantId }), 201);
  } catch (e) { next(e); }
}
export async function listIntents(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listIntents(tenantId, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ status: z.string() }).parse(req.body);
    successResponse(res, await svc.updateIntentStatus(Number(req.params.id), d.status));
  } catch (e) { next(e); }
}
export async function selectProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ provider: z.string(), reasons: z.array(z.string()), score: z.number() }).parse(req.body);
    successResponse(res, await svc.selectProvider(Number(req.params.id), d.provider, d.reasons, d.score), 201);
  } catch (e) { next(e); }
}
export async function recordAttempt(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ intentId: z.number(), attemptNumber: z.number(), provider: z.string(), idempotencyKey: z.string(), status: z.string().optional(), error: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.recordAttempt(d), 201);
  } catch (e) { next(e); }
}
export async function listAttempts(req: Request, res: Response, next: NextFunction) {
  try {
    assertPaymentAdmin(req);
    successResponse(res, await svc.listAttempts(req.query.intentId ? Number(req.query.intentId) : undefined, typeof req.query.provider === 'string' ? req.query.provider : undefined));
  } catch (e) { next(e); }
}
export async function upsertProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), provider: z.string(), isActive: z.boolean().optional(), countries: z.array(z.string()).optional(), currencies: z.array(z.string()).optional(), methods: z.array(z.string()).optional(), feePercent: z.number().optional(), fixedFee: z.number().optional(), settlementSupported: z.boolean().optional(), config: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.upsertProviderAccount({ ...d, tenantId }), 201);
  } catch (e) { next(e); }
}
export async function listProviders(req: Request, res: Response, next: NextFunction) {
  try {
    assertPaymentAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listProviderAccounts(tenantId, typeof req.query.provider === 'string' ? req.query.provider : undefined));
  } catch (e) { next(e); }
}
export async function recordHealth(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ provider: z.string(), period: z.string(), successRate: z.number(), failureRate: z.number(), avgLatencyMs: z.number().optional(), errorTypes: z.array(z.string()).optional(), availability: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.recordHealth(d), 201);
  } catch (e) { next(e); }
}
export async function listHealth(req: Request, res: Response, next: NextFunction) {
  try {
    assertPaymentAdmin(req);
    successResponse(res, await svc.listHealth(typeof req.query.provider === 'string' ? req.query.provider : undefined));
  } catch (e) { next(e); }
}
export async function createGeoRule(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), country: z.string().optional(), currency: z.string().optional(), paymentMethod: z.string().optional(), productType: z.string().optional(), transactionType: z.string().optional(), preferredProvider: z.string().optional(), priority: z.number().optional() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.createGeoRule({ ...d, tenantId }), 201);
  } catch (e) { next(e); }
}
export async function listGeoRules(req: Request, res: Response, next: NextFunction) {
  try {
    assertPaymentAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listGeoRules(tenantId));
  } catch (e) { next(e); }
}
export async function createReconciliation(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ intentId: z.number().optional(), providerTransactionId: z.string().optional(), wmpcAmount: z.number(), providerAmount: z.number(), notes: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createReconciliation(d), 201);
  } catch (e) { next(e); }
}
export async function listReconciliations(req: Request, res: Response, next: NextFunction) {
  try {
    assertPaymentAdmin(req);
    successResponse(res, await svc.listReconciliations(typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function createReconCase(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ recordId: z.number().optional(), tenantId: z.number().optional(), caseType: z.string(), detail: z.string().optional() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.createReconciliationCase({ ...d, tenantId }), 201);
  } catch (e) { next(e); }
}
export async function listReconCases(req: Request, res: Response, next: NextFunction) {
  try {
    assertPaymentAdmin(req);
    successResponse(res, await svc.listReconciliationCases(typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function resolveReconCase(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.resolveReconciliationCase(Number(req.params.id))); } catch (e) { next(e); }
}
export async function createDispute(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), intentId: z.number().optional(), provider: z.string().optional(), reason: z.string().optional(), amount: z.number(), deadlineDays: z.number().optional() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.createDispute({ ...d, tenantId }), 201);
  } catch (e) { next(e); }
}
export async function listDisputes(req: Request, res: Response, next: NextFunction) {
  try {
    assertPaymentAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listDisputes(tenantId, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function resolveDispute(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ status: z.string() }).parse(req.body);
    successResponse(res, await svc.resolveDispute(Number(req.params.id), d.status));
  } catch (e) { next(e); }
}
export async function ingestWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ provider: z.string(), eventId: z.string().optional(), eventType: z.string().optional(), signatureValid: z.boolean(), payload: z.record(z.string(), z.unknown()) }).parse(req.body);
    successResponse(res, await svc.ingestWebhook(d), 201);
  } catch (e) { next(e); }
}
export async function listWebhooks(req: Request, res: Response, next: NextFunction) {
  try {
    assertPaymentAdmin(req);
    successResponse(res, await svc.listWebhookEvents(typeof req.query.provider === 'string' ? req.query.provider : undefined, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function markWebhookProcessed(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.markWebhookProcessed(Number(req.params.id))); } catch (e) { next(e); }
}
export async function upsertCurrency(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ currency: z.string(), minorUnits: z.number(), decimals: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.upsertCurrencyRule(d.currency, d.minorUnits, d.decimals), 201);
  } catch (e) { next(e); }
}
export async function listCurrencies(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCurrencyRules()); } catch (e) { next(e); }
}
