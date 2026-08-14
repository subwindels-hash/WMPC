/**
 * WMPC Telegram Commerce Channel — webhook engine.
 *
 * Every inbound Telegram update passes through the EXISTING WMPC webhook
 * infrastructure (WebhookInboundEvent via paymentIntentEngine.ingestWebhook)
 * which guarantees signature/secret verification, idempotency (no event
 * processed twice), event logging, retry/failure handling and an audit trail.
 *
 * Injects `deps` so the orchestration is testable without Telegram network/DB.
 */
import { withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import {
  classifyTelegramUpdate,
  extractTelegramIdentity,
  isDuplicateEventKey,
  verifyWebhookSecret,
  webhookEventKey,
  webhookProvider,
} from './telegram.utils.js';
import { TELEGRAM_WEBHOOK_EVENT_TYPES } from './telegram.constants.js';
import type { TelegramReply, TelegramReplyMessage } from './telegram.assistant.service.js';

export interface WebhookSender {
  sendText: (
    chatId: string | number,
    text: string,
    opts?: { replyMarkup?: Record<string, unknown> }
  ) => Promise<unknown>;
  sendPhoto: (
    chatId: string | number,
    photoUrl: string,
    caption?: string,
    opts?: { replyMarkup?: Record<string, unknown> }
  ) => Promise<unknown>;
  answerCallbackQuery: (id: string, text?: string, showAlert?: boolean) => Promise<unknown>;
  answerInlineQuery: (id: string, results: Array<Record<string, unknown>>) => Promise<unknown>;
  answerPreCheckoutQuery: (id: string, ok: boolean, errorMessage?: string) => Promise<unknown>;
}

export interface WebhookDeps {
  getWebhookSecret: () => Promise<string | undefined>;
  isEnabled: () => Promise<boolean>;
  ingest: (input: {
    provider: string;
    eventId?: string;
    eventType?: string;
    signatureValid: boolean;
    payload: Record<string, unknown>;
  }) => Promise<{ id: number }>;
  markProcessed: (eventId: number) => Promise<unknown>;
  markFailed: (eventId: number) => Promise<unknown>;
  assistant: {
    handleInbound: (input: {
      telegramUserId: string;
      chatId?: string;
      text?: string;
      mediaType?: 'photo' | 'voice' | 'audio';
      mediaBuffer?: Buffer;
      audioBase64?: string;
      language?: string;
      lastProductId?: number;
      callbackData?: string;
      callbackQueryId?: string;
      inlineQuery?: string;
      inlineQueryId?: string;
      startParam?: string;
      preCheckoutQueryId?: string;
      firstName?: string;
      username?: string;
      webAppData?: string;
    }) => Promise<TelegramReply>;
  };
  sender: WebhookSender;
  downloadByFileId: (fileId: string) => Promise<Buffer>;
}

export interface ProcessResult {
  eventId: string;
  status: 'PROCESSED' | 'DUPLICATE' | 'SKIPPED_INVALID_SIGNATURE' | 'SKIPPED_DISABLED' | 'FAILED';
  error?: string;
}

/** Extract a normalized inbound event from a Telegram Update. */
export function extractUpdate(update: Record<string, any>): {
  updateId: string;
  identity: ReturnType<typeof extractTelegramIdentity>;
  kind: string | null;
} {
  return {
    updateId: webhookEventKey(update),
    identity: extractTelegramIdentity(update),
    kind: classifyTelegramUpdate(update),
  };
}

/** Send a composed TelegramReply through the gateway. */
export async function sendReply(
  sender: WebhookSender,
  chatId: string | number | null,
  reply: TelegramReply
): Promise<void> {
  for (const m of reply.messages) {
    try {
      await sendOne(sender, chatId, m);
    } catch {
      // A failed outbound message must not stop the remaining ones.
    }
  }
}

async function sendOne(
  sender: WebhookSender,
  chatId: string | number | null,
  m: TelegramReplyMessage
): Promise<void> {
  switch (m.kind) {
    case 'answer_callback':
      if (m.callbackQueryId) await sender.answerCallbackQuery(m.callbackQueryId, m.callbackText, m.showAlert);
      break;
    case 'answer_inline':
      if (m.inlineQueryId) await sender.answerInlineQuery(m.inlineQueryId, m.inlineResults ?? []);
      break;
    case 'answer_pre_checkout':
      if (m.preCheckoutQueryId) {
        await sender.answerPreCheckoutQuery(m.preCheckoutQueryId, Boolean(m.preCheckoutOk), m.preCheckoutError);
      }
      break;
    case 'photo':
      if (chatId != null && m.photoUrl) {
        await sender.sendPhoto(chatId, m.photoUrl, m.caption, {
          replyMarkup: m.keyboard ? { inline_keyboard: m.keyboard } : undefined,
        });
      }
      break;
    case 'inline_keyboard':
      if (chatId != null && m.text) {
        await sender.sendText(chatId, m.text, {
          replyMarkup: m.keyboard ? { inline_keyboard: m.keyboard } : undefined,
        });
      }
      break;
    case 'text':
    default:
      if (chatId != null && m.text) await sender.sendText(chatId, m.text);
  }
}

function safeEventType(update: Record<string, any>): string | undefined {
  const t = classifyTelegramUpdate(update);
  return t && (TELEGRAM_WEBHOOK_EVENT_TYPES as readonly string[]).includes(t) ? t : undefined;
}

/**
 * Process a full Telegram webhook Update. Returns per-update results with
 * idempotency guarantees (a retried update_id returns DUPLICATE).
 */
export async function processTelegramWebhook(input: {
  secretHeader?: string;
  payload: Record<string, any>;
  deps: WebhookDeps;
}): Promise<ProcessResult[]> {
  const { secretHeader, payload, deps } = input;

  const enabled = await deps.isEnabled();
  if (!enabled) {
    return [{ eventId: webhookEventKey(payload), status: 'SKIPPED_DISABLED' }];
  }

  const expectedSecret = await deps.getWebhookSecret();
  const signatureValid = verifyWebhookSecret(secretHeader, expectedSecret);

  const eventId = webhookEventKey(payload);
  const results: ProcessResult[] = [];
  const seen = new Set<string>();

  if (isDuplicateEventKey(seen, eventId)) {
    return [{ eventId, status: 'DUPLICATE' }];
  }
  seen.add(eventId);

  let record: { id: number };
  try {
    record = await deps.ingest({
      provider: webhookProvider(),
      eventId,
      eventType: safeEventType(payload),
      signatureValid,
      payload,
    });
  } catch (e: any) {
    if (e?.statusCode === 409) {
      return [{ eventId, status: 'DUPLICATE' }];
    }
    return [{ eventId, status: 'FAILED', error: e?.message }];
  }

  if (!signatureValid) {
    results.push({ eventId, status: 'SKIPPED_INVALID_SIGNATURE' });
    return results;
  }

  try {
    const inbound = await buildAssistantInput(payload, deps);
    if (!inbound.telegramUserId && !inbound.inlineQueryId && !inbound.preCheckoutQueryId) {
      await deps.markProcessed(record.id);
      return [{ eventId, status: 'PROCESSED' }];
    }
    const reply = await deps.assistant.handleInbound(inbound);
    const chatId = inbound.chatId ?? inbound.telegramUserId;
    await sendReply(deps.sender, chatId, reply);
    await deps.markProcessed(record.id);
    results.push({ eventId, status: 'PROCESSED' });
  } catch (e: any) {
    await deps.markFailed(record.id).catch(() => null);
    // Graceful user-facing fallback when possible
    try {
      const identity = extractTelegramIdentity(payload);
      if (identity.chatId) {
        await deps.sender.sendText(
          identity.chatId,
          '⚠️ WMPC is temporarily unavailable. Please try again shortly.'
        );
      }
    } catch {
      /* ignore */
    }
    results.push({ eventId, status: 'FAILED', error: e?.message });
  }
  return results;
}

/** Resolve text/media/callback into the assistant input shape. */
async function buildAssistantInput(update: Record<string, any>, deps: WebhookDeps) {
  const identity = extractTelegramIdentity(update);
  const base = {
    telegramUserId: identity.telegramUserId ?? '',
    chatId: identity.chatId ?? undefined,
    firstName: identity.firstName,
    username: identity.username,
    language: identity.languageCode,
  };

  // Inline query
  if (update.inline_query) {
    return {
      ...base,
      telegramUserId: normalizeId(update.inline_query.from?.id) || base.telegramUserId,
      inlineQuery: update.inline_query.query ?? '',
      inlineQueryId: String(update.inline_query.id),
    };
  }

  // Pre-checkout
  if (update.pre_checkout_query) {
    return {
      ...base,
      telegramUserId: normalizeId(update.pre_checkout_query.from?.id) || base.telegramUserId,
      preCheckoutQueryId: String(update.pre_checkout_query.id),
    };
  }

  // Callback query
  if (update.callback_query) {
    return {
      ...base,
      telegramUserId: normalizeId(update.callback_query.from?.id) || base.telegramUserId,
      chatId: update.callback_query.message?.chat?.id != null
        ? String(update.callback_query.message.chat.id)
        : base.chatId,
      callbackData: update.callback_query.data ?? '',
      callbackQueryId: String(update.callback_query.id),
    };
  }

  const msg = update.message ?? update.edited_message;
  if (!msg) {
    return base;
  }

  // Successful payment status (informational — WMPC payment engine is source of truth)
  if (msg.successful_payment) {
    return {
      ...base,
      text: `payment_success:${msg.successful_payment.telegram_payment_charge_id ?? ''}`,
    };
  }

  // Web App data
  if (msg.web_app_data?.data) {
    return { ...base, webAppData: String(msg.web_app_data.data) };
  }

  // Photo
  if (msg.photo && Array.isArray(msg.photo) && msg.photo.length) {
    const largest = msg.photo[msg.photo.length - 1];
    const fileId = largest?.file_id;
    if (fileId) {
      const buffer = await deps.downloadByFileId(fileId);
      return { ...base, mediaType: 'photo' as const, mediaBuffer: buffer, text: msg.caption ?? '' };
    }
  }

  // Voice / audio
  if (msg.voice?.file_id || msg.audio?.file_id) {
    const fileId = msg.voice?.file_id ?? msg.audio?.file_id;
    const buffer = await deps.downloadByFileId(fileId);
    return {
      ...base,
      mediaType: msg.voice ? ('voice' as const) : ('audio' as const),
      audioBase64: buffer.toString('base64'),
    };
  }

  // Text / commands / deep links
  if (msg.text) {
    const text = String(msg.text);
    // /start payload
    const startMatch = text.match(/^\/start(?:@\w+)?(?:\s+(.+))?$/i);
    if (startMatch) {
      return { ...base, text: '/start', startParam: startMatch[1]?.trim() };
    }
    return { ...base, text };
  }

  return base;
}

function normalizeId(id: unknown): string {
  return id != null ? String(id).replace(/[^\d]/g, '') : '';
}

/** Default deps wiring real WMPC services + Telegram Bot API gateway. */
export async function createRealWebhookDeps(): Promise<WebhookDeps> {
  return withTenantContext(getServiceContext('telegram.telegram.webhook.service'), async (dbtx) => {
    const prisma = dbtx;

    const config = await import('./telegram.config.service.js');
    const gateway = await import('./telegram.gateway.service.js');
    const { createRealAssistant } = await import('./telegram.assistant.service.js');
    const { ingestWebhook, markWebhookProcessed } = await import('../paymentIntentEngine.service.js');
    const assistant = await createRealAssistant();
    return {
      getWebhookSecret: async () => (await config.getTelegramFullConfig()).webhookSecret,
      isEnabled: async () => (await config.getTelegramPublicConfig()).enabled,
      ingest: ingestWebhook as unknown as WebhookDeps['ingest'],
      markProcessed: markWebhookProcessed as unknown as WebhookDeps['markProcessed'],
      markFailed: async (eventId: number) =>
        prisma.webhookInboundEvent.update({ where: { id: eventId }, data: { status: 'FAILED' } }),
      assistant,
      sender: {
        sendText: gateway.sendText,
        sendPhoto: gateway.sendPhoto,
        answerCallbackQuery: gateway.answerCallbackQuery,
        answerInlineQuery: gateway.answerInlineQuery,
        answerPreCheckoutQuery: gateway.answerPreCheckoutQuery,
      },
      downloadByFileId: gateway.downloadByFileId,
    };
  });
}

export { createError };
