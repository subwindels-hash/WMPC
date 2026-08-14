/**
 * WMPC Telegram Commerce Channel — Bot API gateway.
 *
 * Thin transport to the official Telegram Bot API. It never holds commerce
 * state and never injects prices/secrets. Secrets (bot token) are loaded from
 * the existing WMPC SecretEntry store via the config service.
 */
import { createError } from '../../middleware/errorHandler.js';
import { getTelegramFullConfig } from './telegram.config.service.js';

const API_BASE = 'https://api.telegram.org';

interface SendResult {
  messageId?: number;
  ok: boolean;
  raw?: Record<string, any>;
}

async function botToken(): Promise<string> {
  const cfg = await getTelegramFullConfig();
  if (!cfg.botToken) throw createError(503, 'TELEGRAM_NOT_CONFIGURED', 'Telegram bot token is not configured');
  return cfg.botToken;
}

async function apiCall(method: string, body?: Record<string, unknown>): Promise<Record<string, any>> {
  const token = await botToken();
  const res = await fetch(`${API_BASE}/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || json.ok === false) {
    const desc = String(json?.description ?? res.statusText ?? 'unknown').slice(0, 200);
    throw createError(502, 'TELEGRAM_SEND_FAILED', `Telegram API ${method}: ${desc}`);
  }
  return json;
}

/** Send a plain text message. */
export async function sendText(
  chatId: string | number,
  text: string,
  opts?: { replyMarkup?: Record<string, unknown>; parseMode?: 'HTML' | 'Markdown' | 'MarkdownV2' }
): Promise<SendResult> {
  const json = await apiCall('sendMessage', {
    chat_id: chatId,
    text,
    disable_web_page_preview: false,
    ...(opts?.parseMode ? { parse_mode: opts.parseMode } : {}),
    ...(opts?.replyMarkup ? { reply_markup: opts.replyMarkup } : {}),
  });
  return { ok: true, messageId: json?.result?.message_id, raw: json };
}

/** Send a photo (product image from authoritative WMPC media URL). */
export async function sendPhoto(
  chatId: string | number,
  photoUrl: string,
  caption?: string,
  opts?: { replyMarkup?: Record<string, unknown> }
): Promise<SendResult> {
  const json = await apiCall('sendPhoto', {
    chat_id: chatId,
    photo: photoUrl,
    caption: caption?.slice(0, 1024),
    ...(opts?.replyMarkup ? { reply_markup: opts.replyMarkup } : {}),
  });
  return { ok: true, messageId: json?.result?.message_id, raw: json };
}

/** Answer a callback query (button press). */
export async function answerCallbackQuery(callbackQueryId: string, text?: string, showAlert = false): Promise<SendResult> {
  const json = await apiCall('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text: text?.slice(0, 200),
    show_alert: showAlert,
  });
  return { ok: true, raw: json };
}

/** Answer an inline query with product results. */
export async function answerInlineQuery(
  inlineQueryId: string,
  results: Array<Record<string, unknown>>,
  cacheTime = 30
): Promise<SendResult> {
  const json = await apiCall('answerInlineQuery', {
    inline_query_id: inlineQueryId,
    results,
    cache_time: cacheTime,
    is_personal: true,
  });
  return { ok: true, raw: json };
}

/** Answer pre-checkout query (Telegram Payments). Always defer to WMPC verification. */
export async function answerPreCheckoutQuery(preCheckoutQueryId: string, ok: boolean, errorMessage?: string): Promise<SendResult> {
  const json = await apiCall('answerPreCheckoutQuery', {
    pre_checkout_query_id: preCheckoutQueryId,
    ok,
    ...(ok ? {} : { error_message: errorMessage ?? 'Payment could not be verified by WMPC.' }),
  });
  return { ok: true, raw: json };
}

/** Set webhook URL + optional secret_token. */
export async function setWebhook(url: string, secretToken?: string): Promise<SendResult> {
  const json = await apiCall('setWebhook', {
    url,
    allowed_updates: [
      'message',
      'edited_message',
      'callback_query',
      'inline_query',
      'chosen_inline_result',
      'pre_checkout_query',
      'my_chat_member',
    ],
    drop_pending_updates: false,
    ...(secretToken ? { secret_token: secretToken } : {}),
  });
  return { ok: true, raw: json };
}

/** Delete webhook. */
export async function deleteWebhook(): Promise<SendResult> {
  const json = await apiCall('deleteWebhook', { drop_pending_updates: false });
  return { ok: true, raw: json };
}

/** getMe — test bot connection without exposing the token. */
export async function getMe(): Promise<{ id: number; username?: string; first_name?: string; can_join_groups?: boolean }> {
  const json = await apiCall('getMe');
  return {
    id: json?.result?.id,
    username: json?.result?.username,
    first_name: json?.result?.first_name,
    can_join_groups: json?.result?.can_join_groups,
  };
}

/** getWebhookInfo — status for Super Admin health. */
export async function getWebhookInfo(): Promise<Record<string, any>> {
  const json = await apiCall('getWebhookInfo');
  return json?.result ?? {};
}

/**
 * Retrieve a file path from Telegram by file_id, then download bytes for
 * image/voice processing through existing WMPC pipelines.
 */
export async function getFile(fileId: string): Promise<{ filePath: string; fileSize?: number }> {
  const json = await apiCall('getFile', { file_id: fileId });
  const filePath = json?.result?.file_path;
  if (!filePath) throw createError(502, 'TELEGRAM_MEDIA_FETCH_FAILED', `Could not resolve file ${fileId}`);
  return { filePath, fileSize: json?.result?.file_size };
}

/** Download a Telegram file into a buffer. */
export async function downloadFile(filePath: string): Promise<Buffer> {
  const token = await botToken();
  const res = await fetch(`${API_BASE}/file/bot${token}/${filePath}`);
  if (!res.ok) throw createError(502, 'TELEGRAM_MEDIA_DOWNLOAD_FAILED', 'Could not download Telegram media');
  return Buffer.from(await res.arrayBuffer());
}

/** Convenience: resolve file_id → Buffer. */
export async function downloadByFileId(fileId: string): Promise<Buffer> {
  const { filePath } = await getFile(fileId);
  return downloadFile(filePath);
}

/** Send inline keyboard helper. */
export async function sendTextWithKeyboard(
  chatId: string | number,
  text: string,
  keyboard: Array<Array<{ text: string; callback_data?: string; url?: string; web_app?: { url: string } }>>
): Promise<SendResult> {
  return sendText(chatId, text, {
    replyMarkup: { inline_keyboard: keyboard },
  });
}
