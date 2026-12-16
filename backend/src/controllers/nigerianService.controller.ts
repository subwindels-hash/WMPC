import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as ng from '../services/nigerianService.service.js';
import { NIGERIAN_PROVIDER_NAMES } from '../services/nigeria-providers/index.js';
import { getVtpassPublicConfig, saveVtpassConfig } from '../services/nigeria-providers/vtpass.config.js';
import { getVtpassBalance, listVtpassVariations, verifyVtpassCustomer } from '../services/nigeria-providers/vtpass.provider.js';
import { getTwilioPublicConfig, saveTwilioConfig } from '../services/nigeria-providers/twilio.config.js';
import { testTwilioConnection } from '../services/nigeria-providers/twilio.provider.js';
import { getVonagePublicConfig, saveVonageConfig } from '../services/nigeria-providers/vonage.config.js';
import { testVonageConnection } from '../services/nigeria-providers/vonage.provider.js';
import { getAiraloPublicConfig, saveAiraloConfig } from '../services/nigeria-providers/airalo.config.js';
import { testAiraloConnection } from '../services/nigeria-providers/airalo.provider.js';
import { getTruphonePublicConfig, saveTruphoneConfig } from '../services/nigeria-providers/truphone.config.js';
import { testTruphoneConnection } from '../services/nigeria-providers/truphone.provider.js';
import { getHerosmsPublicConfig, saveHerosmsConfig } from '../services/nigeria-providers/herosms.config.js';
import { testHerosmsConnection } from '../services/nigeria-providers/herosms.provider.js';
import { processTruphoneServiceWebhook, processTwilioServiceWebhook, processVonageServiceWebhook } from '../services/nigerianServiceWebhook.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const quoteSchema = z.object({
  catalogId: z.number().int().positive().optional(),
  serviceType: z.enum(ng.NIGERIAN_SERVICE_TYPES),
  productCode: z.string().trim().min(1).max(200).optional(),
  destination: z.string().trim().min(1).max(255).optional(),
  amount: z.number().positive().max(20_000_000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function listCatalog(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.listCatalog({ enabledOnly: true })); } catch (error) { next(error); }
}

export async function quote(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.getPurchaseQuote(quoteSchema.parse(req.body))); } catch (error) { next(error); }
}

export async function providerWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const provider = String(req.params.provider ?? '').toUpperCase();
    const rawBody = req.rawBody ?? (Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body ?? ''));
    if (provider === 'TWILIO') {
      successResponse(res, await processTwilioServiceWebhook({ rawBody, signature: req.get('x-twilio-signature') ?? undefined }));
      return;
    }
    if (provider === 'VONAGE') {
      successResponse(res, await processVonageServiceWebhook({ rawBody, authorization: req.get('authorization') ?? undefined }));
      return;
    }
    if (provider === 'TRUPHONE' || provider === '1GLOBAL') {
      successResponse(res, await processTruphoneServiceWebhook({ rawBody, authorization: req.get('authorization') ?? undefined }));
      return;
    }
    throw createError(400, 'WEBHOOK_PROVIDER_UNSUPPORTED', `${provider} has no verifiable webhook contract; use polling`);
  } catch (error) { next(error); }
}

const purchaseSchema = quoteSchema.extend({
  destination: z.string().trim().min(1).max(255),
  units: z.string().trim().min(1).max(100).optional(),
  paymentMethod: z.enum(['WALLET']).default('WALLET'),
  idempotencyKey: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function purchase(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = purchaseSchema.parse(req.body);
    const idempotencyKey = data.idempotencyKey ?? req.get('Idempotency-Key');
    if (!idempotencyKey) {
      throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Send an Idempotency-Key header for every service purchase');
    }
    successResponse(res, await ng.purchaseService(req.user.userId, { ...data, idempotencyKey }), 201);
  } catch (error) { next(error); }
}

const gatewayPurchaseSchema = quoteSchema.extend({
  destination: z.string().trim().min(1).max(255),
  units: z.string().trim().min(1).max(100).optional(),
  gateway: z.enum(ng.NIGERIAN_SERVICE_GATEWAYS),
  idempotencyKey: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function gatewayCheckout(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = gatewayPurchaseSchema.parse(req.body);
    const idempotencyKey = data.idempotencyKey ?? req.get('Idempotency-Key');
    if (!idempotencyKey) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Send an Idempotency-Key header for every gateway checkout');
    successResponse(res, await ng.createGatewayServiceCheckout(req.user.userId, { ...data, idempotencyKey }), 201);
  } catch (error) { next(error); }
}

export async function confirmGatewayPayment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.confirmGatewayServicePayment(req.user.userId, Number(req.params.id)));
  } catch (error) { next(error); }
}

export async function resumeGatewayService(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.resumeMyGatewayService(req.user.userId, Number(req.params.id)));
  } catch (error) { next(error); }
}

const vtpassVerifySchema = z.object({
  serviceType: z.enum(ng.NIGERIAN_SERVICE_TYPES),
  productCode: z.string().trim().min(1).max(200),
  destination: z.string().trim().min(1).max(255),
});

export async function verifyVtpassDestination(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await verifyVtpassCustomer(vtpassVerifySchema.parse(req.body)));
  } catch (error) { next(error); }
}

export async function searchPhoneNumbers(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const query = z.object({
      // SANDBOX accepted because the catalog seeds a SANDBOX VIRTUAL_NUMBER
      // product; without it the sandbox purchase/release path had no reachable
      // search step (the service layer 501'd).
      provider: z.enum(['TWILIO', 'VONAGE', 'SANDBOX', 'HEROSMS']).default('TWILIO'),
      country: z.string().trim().length(2),
      type: z.string().trim().max(30).optional(),
      contains: z.string().trim().max(30).optional(),
      features: z.string().trim().max(30).optional(),
      limit: z.coerce.number().int().min(1).max(50).optional(),
    }).parse(req.query);
    successResponse(res, await ng.searchCommunicationNumbers(query));
  } catch (error) { next(error); }
}

export async function listEsimPackages(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    // SANDBOX accepted because the catalog seeds a SANDBOX ESIM product; a
    // service-layer branch is unreachable if the enum rejects the value first.
    const query = z.object({ provider: z.enum(['AIRALO', 'TRUPHONE', 'SANDBOX']), country: z.string().trim().length(2).optional(), limit: z.coerce.number().int().min(1).max(500).optional() }).parse(req.query);
    successResponse(res, await ng.listEsimPackages(query));
  } catch (error) { next(error); }
}

export async function esimUsage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.getEsimUsage(req.user.userId, Number(req.params.id)));
  } catch (error) { next(error); }
}

export async function esimInstructions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const language = z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/).default('en').parse(req.query.language);
    successResponse(res, await ng.getEsimInstructions(req.user.userId, Number(req.params.id), language));
  } catch (error) { next(error); }
}

export async function verifyOtp(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { code } = z.object({ code: z.string().regex(/^[A-Za-z0-9]{4,10}$/) }).parse(req.body);
    successResponse(res, await ng.verifyServiceOtp(req.user.userId, Number(req.params.id), code));
  } catch (error) { next(error); }
}

export async function releaseNumber(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.releaseVirtualNumber(req.user.userId, Number(req.params.id)));
  } catch (error) { next(error); }
}

export async function assignNumber(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = z.object({ assignedUserId: z.number().int().positive().optional(), forwardTo: z.string().max(64).optional(), note: z.string().max(280).optional() }).parse(req.body);
    successResponse(res, await ng.assignVirtualNumber(req.user.userId, Number(req.params.id), d));
  } catch (error) { next(error); }
}
export async function renewNumber(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = z.object({ months: z.number().int().min(1).max(24) }).parse(req.body);
    successResponse(res, await ng.renewVirtualNumber(req.user.userId, Number(req.params.id), d.months));
  } catch (error) { next(error); }
}
export async function suspendNumber(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = z.object({ reason: z.string().max(280).optional() }).parse(req.body ?? {});
    successResponse(res, await ng.suspendVirtualNumber(req.user.userId, Number(req.params.id), d.reason));
  } catch (error) { next(error); }
}
export async function resumeNumber(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.resumeVirtualNumber(req.user.userId, Number(req.params.id)));
  } catch (error) { next(error); }
}

export async function adminGetReloadlyConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    const { loadConfig } = await import('../services/nigeria-providers/reloadly.config.js');
    const config = await loadConfig();
    successResponse(res, {
      enabled: config.enabled, environment: config.environment, timeoutMs: config.timeoutMs,
      configured: config.configured, hasClientId: Boolean(config.clientId), hasClientSecret: Boolean(config.clientSecret),
    });
  } catch (error) { next(error); }
}
export async function adminSaveReloadlyConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const { saveConfig } = await import('../services/nigeria-providers/reloadly.config.js');
    const d = z.object({ enabled: z.boolean(), environment: z.enum(['sandbox', 'live']), clientId: z.string().max(200).optional(), clientSecret: z.string().max(400).optional(), timeoutMs: z.number().int().min(1000).max(60000).optional() }).parse(req.body);
    const config = await saveConfig((req as any).user?.userId ?? 0, { ...d, clientId: d.clientId ?? '', clientSecret: d.clientSecret ?? '' });
    successResponse(res, { enabled: config.enabled, environment: config.environment, configured: config.configured });
  } catch (error) { next(error); }
}
export async function adminTestReloadly(_req: Request, res: Response, next: NextFunction) {
  try {
    const { loadConfig } = await import('../services/nigeria-providers/reloadly.config.js');
    // Never send a real top-up from a connection-test button.
    const config = await loadConfig();
    successResponse(res, { configured: config.configured, enabled: config.enabled, connectionTested: false, message: 'Configuration check only; no provider transaction was submitted.' });
  } catch (error) { next(error); }
}

export async function adminGetGdsConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    const { loadConfig } = await import('../services/nigeria-providers/gds.config.js');
    const config = await loadConfig();
    successResponse(res, {
      enabled: config.enabled, environment: config.environment, baseUrl: config.baseUrl,
      timeoutMs: config.timeoutMs, configured: config.configured,
      hasClientId: Boolean(config.clientId), hasClientSecret: Boolean(config.clientSecret),
    });
  } catch (error) { next(error); }
}
export async function adminSaveGdsConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const { saveConfig } = await import('../services/nigeria-providers/gds.config.js');
    const d = z.object({ enabled: z.boolean(), environment: z.enum(['sandbox', 'live']), clientId: z.string().max(200).optional(), clientSecret: z.string().max(400).optional(), baseUrl: z.string().url().max(300).optional(), timeoutMs: z.number().int().min(1000).max(60000).optional() }).parse(req.body);
    const config = await saveConfig((req as any).user?.userId ?? 0, { ...d, clientId: d.clientId ?? '', clientSecret: d.clientSecret ?? '' });
    successResponse(res, { enabled: config.enabled, environment: config.environment, configured: config.configured });
  } catch (error) { next(error); }
}
export async function adminTestGds(req: Request, res: Response, next: NextFunction) {
  try {
    const { loadConfig } = await import('../services/nigeria-providers/gds.config.js');
    const config = await loadConfig();
    const { searchFlightsViaGds } = await import('../services/flightBooking.service.js');
    const offers = await searchFlightsViaGds({ origin: 'LOS', destination: 'ABV', date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) });
    successResponse(res, { environment: config.environment, offers: offers.length, sample: offers[0]?.flightNumber ?? null });
  } catch (error) { next(error); }
}

export async function listMyOrders(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.listMyOrders(req.user.userId));
  } catch (error) { next(error); }
}

export async function pollStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.pollOrderStatus(Number(req.params.id), req.user.userId));
  } catch (error) { next(error); }
}

export async function orderLogs(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.getOrderLogs(Number(req.params.id), req.user.userId));
  } catch (error) { next(error); }
}

export async function adminListCatalog(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.listCatalog({})); } catch (error) { next(error); }
}

const catalogSchema = z.object({
  serviceType: z.enum(ng.NIGERIAN_SERVICE_TYPES),
  provider: z.enum(NIGERIAN_PROVIDER_NAMES).optional(),
  label: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60).optional(),
  isEnabled: z.boolean().optional(),
  priceMarkup: z.number().min(0).max(100).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export async function adminUpsertCatalog(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.upsertCatalogEntry(req.user.userId, catalogSchema.parse(req.body)), 201);
  } catch (error) { next(error); }
}

export async function adminUsage(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.usageDashboard()); } catch (error) { next(error); }
}

export async function adminGetVtpassConfig(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await getVtpassPublicConfig()); } catch (error) { next(error); }
}

const vtpassConfigSchema = z.object({
  enabled: z.boolean().optional(),
  environment: z.enum(['sandbox', 'live']).optional(),
  timeoutMs: z.number().int().min(1_000).max(60_000).optional(),
  apiKey: z.string().trim().min(1).max(500).optional(),
  publicKey: z.string().trim().min(1).max(500).optional(),
  secretKey: z.string().trim().min(1).max(500).optional(),
});

export async function adminSaveVtpassConfig(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await saveVtpassConfig(req.user.userId, vtpassConfigSchema.parse(req.body)));
  } catch (error) { next(error); }
}

export async function adminTestVtpass(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, { connected: true, balance: await getVtpassBalance(), currency: 'NGN' }); } catch (error) { next(error); }
}

export async function adminVtpassVariations(req: Request, res: Response, next: NextFunction) {
  try {
    const serviceId = z.string().trim().min(1).max(100).parse(req.query.serviceId);
    successResponse(res, await listVtpassVariations(serviceId));
  } catch (error) { next(error); }
}

export async function adminGetTwilioConfig(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await getTwilioPublicConfig()); } catch (error) { next(error); }
}

const twilioConfigSchema = z.object({
  enabled: z.boolean().optional(),
  timeoutMs: z.number().int().min(1_000).max(60_000).optional(),
  senderNumber: z.string().trim().max(30).optional(),
  messagingServiceSid: z.string().trim().max(100).optional(),
  verifyServiceSid: z.string().trim().max(100).optional(),
  whatsappFrom: z.string().trim().max(30).optional(),
  voiceFrom: z.string().trim().max(30).optional(),
  voiceAnswerUrl: z.string().url().max(500).optional(),
  webhookUrl: z.string().url().max(500).optional(),
  accountSid: z.string().trim().max(100).optional(),
  authToken: z.string().trim().max(500).optional(),
});

export async function adminSaveTwilioConfig(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await saveTwilioConfig(req.user.userId, twilioConfigSchema.parse(req.body)));
  } catch (error) { next(error); }
}

export async function adminTestTwilio(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await testTwilioConnection()); } catch (error) { next(error); }
}

export async function adminGetVonageConfig(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await getVonagePublicConfig()); } catch (error) { next(error); }
}

const vonageConfigSchema = z.object({
  enabled: z.boolean().optional(), timeoutMs: z.number().int().min(1_000).max(60_000).optional(),
  senderId: z.string().trim().max(15).optional(), brand: z.string().trim().max(18).optional(),
  applicationId: z.string().trim().max(100).optional(), voiceFrom: z.string().trim().max(30).optional(),
  voiceAnswerUrl: z.string().url().max(500).optional(), webhookUrl: z.string().url().max(500).optional(), apiKey: z.string().trim().max(200).optional(),
  apiSecret: z.string().trim().max(500).optional(), privateKey: z.string().min(1).max(10_000).optional(), signatureSecret: z.string().min(8).max(500).optional(),
});

export async function adminSaveVonageConfig(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await saveVonageConfig(req.user.userId, vonageConfigSchema.parse(req.body)));
  } catch (error) { next(error); }
}

export async function adminTestVonage(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await testVonageConnection()); } catch (error) { next(error); }
}

export async function adminGetAiraloConfig(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await getAiraloPublicConfig()); } catch (error) { next(error); }
}
const airaloConfigSchema = z.object({ enabled: z.boolean().optional(), environment: z.enum(['sandbox', 'production']).optional(), timeoutMs: z.number().int().min(1000).max(60000).optional(), brandSettingsName: z.string().trim().max(100).optional(), clientId: z.string().trim().max(500).optional(), clientSecret: z.string().trim().max(1000).optional() });
export async function adminSaveAiraloConfig(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await saveAiraloConfig(req.user.userId, airaloConfigSchema.parse(req.body))); } catch (error) { next(error); }
}
export async function adminTestAiralo(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await testAiraloConnection()); } catch (error) { next(error); }
}

export async function adminGetTruphoneConfig(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await getTruphonePublicConfig()); } catch (error) { next(error); }
}
const truphoneConfigSchema = z.object({ enabled: z.boolean().optional(), timeoutMs: z.number().int().min(1000).max(60000).optional(), activationMode: z.enum(['first_usage', 'immediate']).optional(), webhookUrl: z.string().url().max(500).optional(), clientId: z.string().trim().max(500).optional(), clientSecret: z.string().trim().max(1000).optional(), webhookUsername: z.string().trim().max(200).optional(), webhookPassword: z.string().trim().max(500).optional() });
export async function adminSaveTruphoneConfig(req: Request, res: Response, next: NextFunction) {
  try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); successResponse(res, await saveTruphoneConfig(req.user.userId, truphoneConfigSchema.parse(req.body))); } catch (error) { next(error); }
}
export async function adminTestTruphone(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await testTruphoneConnection()); } catch (error) { next(error); }
}

const herosmsPublic = async () => {
  const config = await getHerosmsPublicConfig();
  return { enabled: config.enabled, timeoutMs: config.timeoutMs, configured: config.configured, hasApiKey: config.hasApiKey };
};
export async function adminGetHerosmsConfig(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await herosmsPublic()); } catch (error) { next(error); }
}
const herosmsConfigSchema = z.object({ enabled: z.boolean().optional(), timeoutMs: z.number().int().min(1000).max(60000).optional(), apiKey: z.string().trim().min(1).max(500).optional() });
export async function adminSaveHerosmsConfig(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    await saveHerosmsConfig(req.user.userId, herosmsConfigSchema.parse(req.body));
    successResponse(res, await herosmsPublic());
  } catch (error) { next(error); }
}
export async function adminTestHerosms(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await testHerosmsConnection();
    successResponse(res, { message: `HeroSMS account reachable; balance ${result.balance}`, connected: result.connected, balance: result.balance });
  } catch (error) { next(error); }
}

export async function adminRunReconciliation(req: Request, res: Response, next: NextFunction) {
  try {
    const { limit } = z.object({ limit: z.number().int().min(1).max(200).optional() }).parse(req.body ?? {});
    successResponse(res, await ng.runServiceReconciliationSweep({ limit }));
  } catch (error) { next(error); }
}

export async function adminReconciliationDashboard(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.serviceReconciliationDashboard()); } catch (error) { next(error); }
}

// ---- Provider health feed + go-live certification (2026-08-19) ----

const topUpSchema = z.object({
  packageCode: z.string().min(1).max(120),
  amount: z.number().positive().max(20_000_000),
  idempotencyKey: z.string().min(8).max(128),
});

export async function topUpResource(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = Number(req.params.id);
    successResponse(res, await ng.topUpServiceResource(req.user.userId, id, topUpSchema.parse(req.body)), 201);
  } catch (error) { next(error); }
}

export async function adminProviderRefund(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 120) : 'admin_requested';
    successResponse(res, await ng.requestProviderRefund(req.user.userId, Number(req.params.id), reason));
  } catch (error) { next(error); }
}

export async function adminProviderHealth(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.nigerianProviderHealthSnapshot()); } catch (error) { next(error); }
}

export async function adminRunHealthRollup(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await ng.runNigerianProviderHealthRollup({
      windowMinutes: req.body?.windowMinutes ? Number(req.body.windowMinutes) : undefined,
    }));
  } catch (error) { next(error); }
}

export async function adminCertificationReport(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.certificationReport()); } catch (error) { next(error); }
}
