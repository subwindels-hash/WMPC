import { withTenantId } from '../../config/database.js';
/**
 * WMPC WhatsApp Commerce Channel — Meta Cloud API gateway.
 *
 * Thin transport to the official WhatsApp Business Cloud API. It never holds
 * commerce state and never injects prices/secrets. Secrets (access token) are
 * loaded from the existing WMPC SecretEntry store via the config service.
 */
import { createError } from '../../middleware/errorHandler.js';
import type { WhatsAppMediaType } from './whatsApp.constants.js';
import { getWhatsAppFullConfig } from './whatsApp.config.service.js';

const GRAPH_BASE = 'https://graph.facebook.com/v19.0';

interface SendResult {
  messageId?: string;
  providerMessageId?: string;
}

/** Retrieve the WhatsApp Media API URL from config. */
async function mediaUrl(): Promise<string> {
  const cfg = await getWhatsAppFullConfig();
  if (!cfg.phoneNumberId) throw createError(503, 'WHATSAPP_NOT_CONFIGURED', 'WhatsApp phone number ID is not configured');
  return `${GRAPH_BASE}/${cfg.phoneNumberId}`;
}

/** Build authorization header from the stored access token (never logged). */
async function authHeader(): Promise<string> {
  const cfg = await getWhatsAppFullConfig();
  if (!cfg.accessToken) throw createError(503, 'WHATSAPP_NOT_CONFIGURED', 'WhatsApp access token is not configured');
  return `Bearer ${cfg.accessToken}`;
}

async function post(path: string, body: Record<string, unknown>): Promise<SendResult> {
  const base = await mediaUrl();
  const headers = { Authorization: await authHeader(), 'Content-Type': 'application/json' };
  // Real Meta call. If it fails (no network / invalid creds) we surface a typed
  // error so callers can degrade gracefully instead of crashing the webhook.
  const res = await fetch(`${base}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw createError(502, 'WHATSAPP_SEND_FAILED', `WhatsApp API ${res.status}: ${text.slice(0, 200)}`);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  const id = json?.messages?.[0]?.id ?? json?.message_id;
  return { messageId: id, providerMessageId: id };
}

/** Send a plain text message to a WhatsApp user. */
export async function sendText(to: string, text: string): Promise<SendResult> {
  return post('messages', {
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { preview_url: true, body: text },
  });
}

/** Send a template message (official templates; params interpolated by Meta). */
export async function sendTemplate(to: string, templateName: string, params: string[] = [], language = 'en_US'): Promise<SendResult> {
  return post('messages', {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: language },
      ...(params.length ? { components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: p })) }] } : {}),
    },
  });
}

/** Send a media message (product image). URL points at authoritative WMPC media. */
export async function sendMedia(to: string, link: string, type: WhatsAppMediaType, caption?: string): Promise<SendResult> {
  return post('messages', {
    messaging_product: 'whatsapp',
    to,
    type,
    [type]: { link, caption },
  });
}

/** Send an interactive URL-button message (used for the secure payment link). */
export async function sendInteractiveButton(to: string, title: string, buttonText: string, url: string): Promise<SendResult> {
  return post('messages', {
    messaging_product: 'whatsapp',
    to,
    type: 'interactive',
    interactive: {
      type: 'button',
      header: { type: 'text', text: title },
      body: { text: 'Complete your secure WMPC payment.' },
      action: { buttons: [{ type: 'url', text: buttonText, url }] },
    },
  });
}

/**
 * Retrieve a media object (image/audio) from WhatsApp by media id so it can be
 * processed by the existing WMPC image/voice pipelines.
 */
export async function retrieveMedia(mediaId: string): Promise<{ url: string; mimeType: string }> {
  const headers = { Authorization: await authHeader() };
  const res = await fetch(`${GRAPH_BASE}/${mediaId}`, { headers });
  if (!res.ok) throw createError(502, 'WHATSAPP_MEDIA_FETCH_FAILED', `Could not fetch media ${mediaId}`);
  const json = (await res.json()) as Record<string, any>;
  return { url: json?.url, mimeType: json?.mime_type ?? '' };
}

/** Download a remote media URL into a buffer (for image/voice processing). */
export async function downloadMedia(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { Authorization: await authHeader() } });
  if (!res.ok) throw createError(502, 'WHATSAPP_MEDIA_DOWNLOAD_FAILED', 'Could not download media');
  return Buffer.from(await res.arrayBuffer());
}

/** Validate the webhook verify (hub.challenge) flow against the stored token. */
export async function verifyWebhookChallenge(mode: string, token: string, challenge: string): Promise<string | null> {
  const cfg = await getWhatsAppFullConfig();
  if (mode === 'subscribe' && token && cfg.verifyToken && token === cfg.verifyToken) {
    return challenge;
  }
  return null;
}
