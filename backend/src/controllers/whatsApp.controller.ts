import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { getWhatsAppPublicConfig, saveWhatsAppConfig, whatsAppHealth } from '../services/whatsapp/whatsApp.config.service.js';
import { verifyWebhookChallenge } from '../services/whatsapp/whatsApp.gateway.service.js';
import { processWhatsAppWebhook, createRealWebhookDeps } from '../services/whatsapp/whatsApp.webhook.service.js';
import { whatsAppCommerceMetrics } from '../services/whatsapp/whatsApp.analytics.service.js';

/** GET /whatsapp/webhook — Meta subscription verification (hub.challenge). */
export async function webhookVerify(req: Request, res: Response, next: NextFunction) {
  try {
    const mode = String(req.query['hub.mode'] ?? '');
    const token = String(req.query['hub.verify_token'] ?? '');
    const challenge = String(req.query['hub.challenge'] ?? '');
    const ok = await verifyWebhookChallenge(mode, token, challenge);
    if (!ok) throw createError(403, 'WEBHOOK_VERIFY_FAILED', 'Webhook verification token mismatch');
    res.status(200).type('text/plain').send(ok);
  } catch (error) {
    next(error);
  }
}

/** POST /whatsapp/webhook — inbound WhatsApp events. */
export async function webhookEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = req.body as Record<string, any>;
    if (!payload || !Array.isArray(payload?.entry)) {
      // Not a message payload (e.g. a status-only ping) — acknowledge.
      return res.status(200).json({ success: true, received: true });
    }
    const signature = req.headers['x-hub-signature-256'] as string | undefined;
    const deps = await createRealWebhookDeps();
    const results = await processWhatsAppWebhook({ rawBody: req.rawBody, signatureHeader: signature, payload, deps });
    successResponse(res, { received: results.length, results });
  } catch (error) {
    next(error);
  }
}

/** GET /whatsapp/admin/config — public (secret-free) WhatsApp config. */
export async function getConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await getWhatsAppPublicConfig());
  } catch (error) {
    next(error);
  }
}

const configSchema = z.object({
  businessAccountId: z.string().optional(),
  phoneNumberId: z.string().optional(),
  environment: z.enum(['sandbox', 'production']).optional(),
  webhookUrl: z.string().url().optional(),
  enabled: z.boolean().optional(),
  features: z
    .object({ aiShopping: z.boolean().optional(), imageSearch: z.boolean().optional(), voiceShopping: z.boolean().optional() })
    .optional(),
  paymentProviders: z.array(z.string()).optional(),
  supportedCountries: z.array(z.string()).optional(),
  supportedCurrencies: z.array(z.string()).optional(),
  templates: z.record(z.string(), z.string()).optional(),
  paymentLinkTtlSeconds: z.number().int().positive().optional(),
  // Secrets are accepted on write but never returned on read.
  accessToken: z.string().optional(),
  appSecret: z.string().optional(),
  verifyToken: z.string().optional(),
});

/** POST /whatsapp/admin/config — Super Admin/Admin updates (audited). */
export async function updateConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const data = configSchema.parse(req.body);
    const config = await saveWhatsAppConfig(data, req.user?.userId);
    successResponse(res, config);
  } catch (error) {
    next(error);
  }
}

/** GET /whatsapp/admin/health — webhook health + delivery stats. */
export async function health(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await whatsAppHealth());
  } catch (error) {
    next(error);
  }
}

/** GET /whatsapp/admin/analytics — WhatsApp commerce metrics. */
export async function analytics(req: Request, res: Response, next: NextFunction) {
  try {
    const days = Math.min(Number(req.query.days ?? 30), 365);
    successResponse(res, await whatsAppCommerceMetrics({ days }));
  } catch (error) {
    next(error);
  }
}

/** GET /whatsapp/admin/usage — raw recent WhatsApp webhook events. */
export async function usage(req: Request, res: Response, next: NextFunction) {
  try {
    const { listWebhookEvents } = await import('../services/paymentIntentEngine.service.js');
    const events = await listWebhookEvents('whatsapp');
    successResponse(res, events);
  } catch (error) {
    next(error);
  }
}

/** Session 36 Module 4 (§19) — resume/pay a bot-created checkout (payment
 *  landing page /checkout/wa). Same rails as web checkout → Module 2
 *  entitlement dispatch fires automatically. */
const resumeCheckoutSchema = z.object({
  waId: z.string().min(4).max(40),
});

export async function resumeCheckout(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { waId } = resumeCheckoutSchema.parse(req.body);
    const { resumeWmpcCheckout } = await import('../services/whatsapp/whatsApp.shopping.service.js');
    const result = await resumeWmpcCheckout({ waId, authUserId: req.user.userId });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}
