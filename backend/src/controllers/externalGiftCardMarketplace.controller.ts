import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import * as svc from '../services/externalGiftCardMarketplace.service.js';
import { getProvider } from '../services/externalGiftCardMarketplace.service.js';

// ============================================================
// External Gift Card Marketplace — API (SEPARATE system).
// §14 surface: providers, catalog, brands, products, orders,
// my-gift-cards, webhooks. Provider credentials are never exposed.
// ============================================================

// ---- Public catalog ----

export async function listCatalog(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      brandId: z.coerce.number().int().optional(),
      country: z.string().max(4).optional(),
      currency: z.string().max(4).optional(),
      category: z.string().max(40).optional(),
      search: z.string().max(120).optional(),
      popular: z.coerce.boolean().optional(),
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).parse(req.query);
    successResponse(res, await svc.listCatalogProducts(data));
  } catch (e) { next(e); }
}

export async function listBrands(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ category: z.string().max(40).optional(), search: z.string().max(120).optional(), limit: z.coerce.number().int().min(1).max(200).optional() }).parse(req.query);
    successResponse(res, await svc.listBrands(data));
  } catch (e) { next(e); }
}

export async function getProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await svc.getCatalogProduct(Number(req.params.id));
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Gift card product not found');
    successResponse(res, product);
  } catch (e) { next(e); }
}

export async function quote(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ amount: z.coerce.number().positive() }).parse(req.query);
    successResponse(res, await svc.quotePrice(Number(req.params.id), data.amount));
  } catch (e) { next(e); }
}

export async function facets(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.catalogFacets()); } catch (e) { next(e); }
}

// ---- Customer orders ----

const createOrderSchema = z.object({
  productId: z.coerce.number().int().positive(),
  denomination: z.coerce.number().positive(),
  idempotencyKey: z.string().min(8).max(128),
  recipient: z.string().max(200).optional(),
  deliveryMethod: z.enum(['EMAIL', 'SMS', 'CODE']).optional(),
  wmpcOrderId: z.coerce.number().int().optional(),
});

export async function createOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createOrderSchema.parse(req.body);
    const order = await svc.createExternalGiftCardOrder({
      customerId: req.user.userId,
      productId: data.productId,
      denomination: data.denomination,
      idempotencyKey: data.idempotencyKey,
      recipient: data.recipient,
      deliveryMethod: data.deliveryMethod,
      wmpcOrderId: data.wmpcOrderId ?? null,
    });
    successResponse(res, order, 201);
  } catch (e) { next(e); }
}

export async function getOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const order = await svc.getMyExternalGiftCard(req.user.userId, String(req.params.orderRef));
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    successResponse(res, order);
  } catch (e) { next(e); }
}

export async function myGiftCards(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.listMyExternalGiftCards(req.user.userId, Number(req.query.limit) || 50));
  } catch (e) { next(e); }
}

// ---- Webhooks (provider → WMPC) ----

export async function webhook(req: Request, res: Response, next: NextFunction) {
  try {
    const providerCode = String(req.params.provider).toLowerCase();
    const provider = await getProviderByCode(providerCode);
    if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    const result = await svc.processProviderWebhook(provider.id, String(req.rawBody ?? ''), {
      'x-egc-signature': req.headers['x-egc-signature'] as string | undefined,
      'x-provider-signature': req.headers['x-provider-signature'] as string | undefined,
      'content-type': req.headers['content-type'] as string | undefined,
    });
    // Providers expect a fast 200 ack even for duplicate/ignored events.
    successResponse(res, { received: true, result });
  } catch (e) { next(e); }
}

async function getProviderByCode(code: string) {
  const providers = await svc.listProviders();
  return providers.find((p) => p.code === code) ?? null;
}

// ---- Admin ----

const externalProviderPath = z.string().min(1).max(200).refine((path) => path.startsWith('/') && !path.startsWith('//') && !path.includes('..') && !path.includes('\\') && !path.includes('?') && !path.includes('#'), 'Provider path must be a safe relative API path');
const externalJsonPath = z.string().min(1).max(200).refine((path) => path.split('.').length <= 12 && path.split('.').every((part) => /^(?:[A-Za-z][A-Za-z0-9_-]*|\d+)$/.test(part) && !['__proto__', 'prototype', 'constructor'].includes(part)), 'JSON mapping path is invalid');
const providerField = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,79}$/);
const providerConfigSchema = z.object({
  adapter: z.literal('REST_GIFT_CARD_V1'),
  transport: z.object({
    authMode: z.enum(['BEARER', 'API_KEY_HEADER', 'BASIC', 'OAUTH2_CLIENT_CREDENTIALS']).optional(),
    apiKeyHeader: z.string().regex(/^[A-Za-z0-9-]{1,80}$/).optional(),
    oauthTokenUrl: z.string().url().optional(), oauthAudience: z.string().max(300).optional(),
    paths: z.object({ health: externalProviderPath.optional(), brands: externalProviderPath.optional(), products: externalProviderPath.optional(), orders: externalProviderPath.optional(), orderStatus: externalProviderPath.optional() }).strict().optional(),
    requestFields: z.record(providerField, providerField).optional(),
    responseFields: z.object({
      brandsPath: externalJsonPath.optional(), productsPath: externalJsonPath.optional(),
      brand: z.record(providerField, externalJsonPath).optional(), product: z.record(providerField, externalJsonPath).optional(), order: z.record(providerField, externalJsonPath).optional(),
      webhook: z.record(providerField, externalJsonPath).optional(),
    }).strict().optional(),
    webhook: z.object({
      signatureHeader: z.string().regex(/^[A-Za-z0-9-]{1,80}$/).optional(), timestampHeader: z.string().regex(/^[A-Za-z0-9-]{1,80}$/).optional(),
      signedMessage: z.enum(['TIMESTAMP_DOT_BODY', 'RAW_BODY']).optional(), signatureEncoding: z.enum(['HEX', 'BASE64']).optional(),
    }).strict().optional(),
  }).strict().optional(),
}).strict().superRefine((config, ctx) => {
  if (config.transport?.authMode === 'API_KEY_HEADER' && !config.transport.apiKeyHeader) ctx.addIssue({ code: 'custom', message: 'apiKeyHeader is required for API_KEY_HEADER mode', path: ['transport', 'apiKeyHeader'] });
  if (config.transport?.authMode === 'OAUTH2_CLIENT_CREDENTIALS' && !config.transport.oauthTokenUrl) ctx.addIssue({ code: 'custom', message: 'oauthTokenUrl is required for OAuth', path: ['transport', 'oauthTokenUrl'] });
});
const providerSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  mode: z.enum(['SANDBOX', 'PRODUCTION']).optional(),
  baseUrl: z.string().url().optional(),
  isActive: z.boolean().optional(),
  config: providerConfigSchema.optional(),
});

const credentialsSchema = z.object({
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  apiKey: z.string().optional(),
  webhookSecret: z.string().optional(),
});

const pricingSchema = z.object({
  id: z.coerce.number().int().optional(),
  providerId: z.coerce.number().int().optional().nullable(),
  brandId: z.coerce.number().int().optional().nullable(),
  country: z.string().max(4).optional().nullable(),
  currency: z.string().max(4).optional().nullable(),
  markupType: z.enum(['FIXED', 'PERCENT']),
  markupValue: z.coerce.number().min(0),
  platformFee: z.coerce.number().min(0).optional(),
  discountPct: z.coerce.number().min(0).max(100).optional(),
  priority: z.coerce.number().int().optional(),
  isEnabled: z.boolean().optional(),
});

export async function adminProviders(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, (await svc.listProviders()).map((p) => {
      const config = p.config && typeof p.config === 'object' && !Array.isArray(p.config) ? p.config as Record<string, unknown> : {};
      const commercialApproval = config.commercialApproval ?? null;
      return {
        id: p.id, code: p.code, name: p.name, mode: p.mode, is_active: p.is_active, status: p.status,
        last_health_check_at: p.last_health_check_at, created_at: p.created_at, commercial_approval: commercialApproval,
        launch_approved_for_buy: svc.isEgcProviderLaunchApproved(p, 'BUY'),
      };
    }));
  } catch (e) { next(e); }
}

export async function adminUpsertProvider(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = providerSchema.parse(req.body);
    successResponse(res, await svc.upsertProvider({ ...data, actorId: req.user.userId }), 201);
  } catch (e) { next(e); }
}

export async function adminProviderCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = credentialsSchema.parse(req.body);
    successResponse(res, await svc.configureProviderCredentials(Number(req.params.id), data, req.user.userId));
  } catch (e) { next(e); }
}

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

export async function adminProviderCommercialApproval(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = commercialApprovalSchema.parse(req.body);
    successResponse(res, await svc.recordProviderCommercialApproval(Number(req.params.id), data, req.user.userId));
  } catch (e) { next(e); }
}

export async function adminTestConnection(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.testProviderConnection(Number(req.params.id))); } catch (e) { next(e); }
}

export async function adminSyncCatalog(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.syncCatalog(Number(req.params.id), req.user.userId));
  } catch (e) { next(e); }
}

export async function adminPricing(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPricingRules()); } catch (e) { next(e); }
}

export async function adminUpsertPricing(req: Request, res: Response, next: NextFunction) {
  try {
    const data = pricingSchema.parse(req.body);
    successResponse(res, await svc.upsertPricingRule(data), 201);
  } catch (e) { next(e); }
}

export async function adminOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ status: z.string().max(20).optional(), providerId: z.coerce.number().int().optional(), search: z.string().max(120).optional(), page: z.coerce.number().int().min(1).optional(), limit: z.coerce.number().int().min(1).max(100).optional() }).parse(req.query);
    successResponse(res, await svc.adminListOrders(data));
  } catch (e) { next(e); }
}

export async function adminSyncs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.adminListSyncs(Number(req.query.limit) || 20)); } catch (e) { next(e); }
}

export async function adminMonitoring(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.egcMonitoringSummary()); } catch (e) { next(e); }
}

export { getProvider };
