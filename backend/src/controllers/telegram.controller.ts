import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { numberParam } from '../utils/queryParams.js';
import { createError } from '../middleware/errorHandler.js';
import {
  getTelegramPublicConfig,
  saveTelegramConfig,
  telegramHealth,
  disconnectTelegramBot,
} from '../services/telegram/telegram.config.service.js';
import { processTelegramWebhook, createRealWebhookDeps } from '../services/telegram/telegram.webhook.service.js';
import { telegramCommerceMetrics } from '../services/telegram/telegram.analytics.service.js';
import { verifyMiniAppInitData, parseMiniAppInitData } from '../services/telegram/telegram.utils.js';
import { linkIdentity, resolveOrCreateIdentity } from '../services/telegram/telegram.identity.service.js';

/**
 * POST /api/v1/integrations/telegram/webhook
 * Also mounted at /api/v1/telegram/webhook for parity with WhatsApp.
 * Inbound Telegram Bot API updates.
 */
export async function webhookEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
    // Always 200 quickly so Telegram does not retry aggressively on app errors
    // we already handle internally with FAILED status.
    if (!payload || (payload.update_id == null && !payload.message && !payload.callback_query && !payload.inline_query)) {
      return res.status(200).json({ success: true, received: true });
    }
    const secretHeader = (req.headers['x-telegram-bot-api-secret-token'] as string | undefined) ?? undefined;
    const deps = await createRealWebhookDeps();
    const results = await processTelegramWebhook({ secretHeader, payload, deps });
    successResponse(res, { received: results.length, results });
  } catch (error) {
    // Never expose stack traces to Telegram; acknowledge to stop hammering.
    try {
      res.status(200).json({
        success: false,
        error: { code: 'TELEGRAM_WEBHOOK_ERROR', message: 'WMPC is temporarily unavailable. Please try again shortly.' },
      });
    } catch {
      next(error);
    }
  }
}

/** GET /telegram/admin/config — public (secret-free) Telegram config. */
export async function getConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await getTelegramPublicConfig());
  } catch (error) {
    next(error);
  }
}

const configSchema = z.object({
  botUsername: z.string().optional(),
  botDisplayName: z.string().optional(),
  environment: z.enum(['sandbox', 'production']).optional(),
  webhookUrl: z.string().url().optional(),
  miniAppUrl: z.string().url().optional(),
  deepLinkBase: z.string().optional(),
  enabled: z.boolean().optional(),
  features: z
    .object({
      aiShopping: z.boolean().optional(),
      imageSearch: z.boolean().optional(),
      voiceShopping: z.boolean().optional(),
      miniApp: z.boolean().optional(),
      inlineSearch: z.boolean().optional(),
      checkout: z.boolean().optional(),
      notifications: z.boolean().optional(),
      promotions: z.boolean().optional(),
      vendorTools: z.boolean().optional(),
      aiCustomerCare: z.boolean().optional(),
    })
    .optional(),
  paymentProviders: z.array(z.string()).optional(),
  supportedCountries: z.array(z.string()).optional(),
  supportedCurrencies: z.array(z.string()).optional(),
  templates: z.record(z.string(), z.string()).optional(),
  paymentLinkTtlSeconds: z.number().int().positive().optional(),
  // Secrets accepted on write, never returned on read.
  botToken: z.string().optional(),
  webhookSecret: z.string().optional(),
});

/** POST /telegram/admin/config — Super Admin/Admin updates (audited). */
export async function updateConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const data = configSchema.parse(req.body);
    const config = await saveTelegramConfig(data, req.user?.userId);
    successResponse(res, config);
  } catch (error) {
    next(error);
  }
}

/** POST /telegram/admin/disconnect — disable channel. */
export async function disconnect(req: Request, res: Response, next: NextFunction) {
  try {
    const config = await disconnectTelegramBot(req.user?.userId);
    successResponse(res, config);
  } catch (error) {
    next(error);
  }
}

/** GET /telegram/admin/health — webhook health + delivery stats. */
export async function health(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await telegramHealth());
  } catch (error) {
    next(error);
  }
}

/** POST /telegram/admin/test-connection — call getMe without exposing token. */
export async function testConnection(_req: Request, res: Response, next: NextFunction) {
  try {
    const gateway = await import('../services/telegram/telegram.gateway.service.js');
    const me = await gateway.getMe();
    let webhookInfo: Record<string, any> = {};
    try {
      webhookInfo = await gateway.getWebhookInfo();
    } catch {
      webhookInfo = {};
    }
    successResponse(res, {
      ok: true,
      bot: { id: me.id, username: me.username, firstName: me.first_name },
      webhook: {
        url: webhookInfo.url ? '[configured]' : '',
        pendingUpdateCount: webhookInfo.pending_update_count,
        lastErrorMessage: webhookInfo.last_error_message ? 'see server logs' : undefined,
        hasCustomCertificate: webhookInfo.has_custom_certificate,
      },
    });
  } catch (error) {
    next(error);
  }
}

/** POST /telegram/admin/set-webhook — register webhook URL with Telegram. */
export async function setWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        url: z.string().url().optional(),
      })
      .parse(req.body ?? {});
    const pub = await getTelegramPublicConfig();
    const url = body.url ?? pub.webhookUrl;
    if (!url) throw createError(400, 'WEBHOOK_URL_REQUIRED', 'Provide webhookUrl in config or body.url');
    const full = await import('../services/telegram/telegram.config.service.js').then((m) =>
      m.getTelegramFullConfig()
    );
    const gateway = await import('../services/telegram/telegram.gateway.service.js');
    await gateway.setWebhook(url, full.webhookSecret);
    // Persist URL if provided
    if (body.url) {
      await saveTelegramConfig({ webhookUrl: body.url }, req.user?.userId);
    }
    successResponse(res, { ok: true, url: '[set]' });
  } catch (error) {
    next(error);
  }
}

/** GET /telegram/admin/analytics — Telegram commerce metrics. */
export async function analytics(req: Request, res: Response, next: NextFunction) {
  try {
    // `Number('abc')` is NaN, which reached `new Date(NaN)` and surfaced as a
    // 500 "Invalid time value" on the analytics panel.
    const days = numberParam(req.query.days, 30, 1, 365);
    successResponse(res, await telegramCommerceMetrics({ days }));
  } catch (error) {
    next(error);
  }
}

/** GET /telegram/admin/usage — raw recent Telegram webhook events. */
export async function usage(_req: Request, res: Response, next: NextFunction) {
  try {
    const { listWebhookEvents } = await import('../services/paymentIntentEngine.service.js');
    const events = await listWebhookEvents('telegram');
    successResponse(res, events);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /telegram/mini-app/session
 * Validate Telegram WebApp initData and return a short-lived WMPC session context.
 * Never trusts client-supplied user ids without HMAC verification.
 */
export async function miniAppSession(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ initData: z.string().min(1) }).parse(req.body);
    const full = await import('../services/telegram/telegram.config.service.js').then((m) =>
      m.getTelegramFullConfig()
    );
    if (!full.enabled || full.features.miniApp === false) {
      throw createError(423, 'TELEGRAM_MINI_APP_DISABLED', 'Telegram Mini App is disabled');
    }
    if (!full.botToken || !verifyMiniAppInitData(body.initData, full.botToken)) {
      throw createError(401, 'INVALID_INIT_DATA', 'Telegram Mini App initData verification failed');
    }
    const parsed = parseMiniAppInitData(body.initData);
    if (!parsed.user?.id) throw createError(401, 'INVALID_INIT_DATA', 'Missing Telegram user in initData');
    // auth_date freshness (24h)
    if (parsed.auth_date && Date.now() / 1000 - parsed.auth_date > 86400) {
      throw createError(401, 'INIT_DATA_EXPIRED', 'Telegram Mini App initData expired');
    }
    const identity = await resolveOrCreateIdentity(parsed.user.id, {
      firstName: parsed.user.first_name,
      username: parsed.user.username,
    });
    const pub = await getTelegramPublicConfig();
    successResponse(res, {
      telegramUserId: identity.telegramUserId,
      userId: identity.userId,
      provisional: identity.provisional,
      verified: identity.verified,
      miniAppUrl: pub.miniAppUrl,
      features: pub.features,
      startParam: parsed.start_param,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /telegram/account/link
 * Authenticated WMPC user completes Telegram account linking (challenge from bot).
 */
export async function completeAccountLink(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z
      .object({
        telegramUserId: z.union([z.string(), z.number()]),
        challengeId: z.string().optional(),
      })
      .parse(req.body);
    const userId = req.user?.userId;
    if (!userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    await linkIdentity(body.telegramUserId, userId);
    const analytics = await import('../services/telegram/telegram.analytics.service.js');
    await analytics.trackTelegramEvent('tg_account_linked', { challengeId: body.challengeId }, userId).catch(() => null);
    successResponse(res, { linked: true, telegramUserId: String(body.telegramUserId), userId });
  } catch (error) {
    next(error);
  }
}

/**
 * Vendor Telegram tools — order/sales notification preferences (vendor-scoped).
 * Never exposes other vendors' data.
 */
export async function vendorTelegramConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const pub = await getTelegramPublicConfig();
    if (!pub.features.vendorTools) {
      throw createError(423, 'TELEGRAM_VENDOR_TOOLS_DISABLED', 'Vendor Telegram tools are disabled');
    }
    successResponse(res, {
      enabled: pub.enabled && pub.features.vendorTools,
      notifications: {
        orders: true,
        sales: true,
        inventory: true,
      },
      deepLinkBase: pub.deepLinkBase ?? (pub.botUsername ? `https://t.me/${pub.botUsername}` : undefined),
    });
  } catch (error) {
    next(error);
  }
}

/** Session 36 Module 4 (§19) — resume/pay a bot-created checkout (payment
 *  landing page /checkout/tg). Same rails as web checkout → Module 2
 *  entitlement dispatch fires automatically. */
const resumeCheckoutSchema = z.object({
  telegramUserId: z.string().min(4).max(40),
});

export async function resumeCheckout(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { telegramUserId } = resumeCheckoutSchema.parse(req.body);
    const { resumeTelegramCheckout } = await import('../services/telegram/telegram.shopping.service.js');
    const result = await resumeTelegramCheckout({ telegramUserId, authUserId: req.user.userId });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}
