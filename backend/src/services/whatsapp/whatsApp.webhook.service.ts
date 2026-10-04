import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
/**
 * WMPC WhatsApp Commerce Channel — webhook engine.
 *
 * Every inbound WhatsApp event passes through the EXISTING WMPC webhook
 * infrastructure (WebhookInboundEvent via paymentIntentEngine.ingestWebhook)
 * which guarantees signature verification, idempotency (no event processed
 * twice), event logging, retry/failure handling and an audit trail.
 *
 * Injects `deps` so the orchestration is testable without Meta network/DB.
 */
import { createError } from '../../middleware/errorHandler.js';
import { classifyWebhookMessage, isDuplicateEventKey, verifyWebhookSignature, webhookProvider } from './whatsApp.utils.js';
import { WHATSAPP_WEBHOOK_EVENT_TYPES } from './whatsApp.constants.js';
import type { WhatsAppReply, WhatsAppReplyMessage } from './whatsApp.assistant.service.js';

export interface WebhookSender {
  sendText: (to: string, text: string) => Promise<unknown>;
  sendMedia: (to: string, link: string, type: 'image' | 'audio', caption?: string) => Promise<unknown>;
  sendInteractiveButton: (to: string, title: string, buttonText: string, url: string) => Promise<unknown>;
}

export interface WebhookDeps {
  getAppSecret: () => Promise<string | undefined>;
  ingest: (input: { provider: string; eventId?: string; eventType?: string; signatureValid: boolean; payload: Record<string, unknown> }) => Promise<{ id: number }>;
  markProcessed: (eventId: number) => Promise<unknown>;
  markFailed: (eventId: number) => Promise<unknown>;
  assistant: {
    handleInbound: (input: {
      waId: string;
      text?: string;
      mediaType?: 'image' | 'audio';
      mediaBuffer?: Buffer;
      audioBase64?: string;
      language?: string;
      lastProductId?: number;
    }) => Promise<WhatsAppReply>;
  };
  sender: WebhookSender;
  retrieveMedia: (mediaId: string) => Promise<{ url: string; mimeType: string }>;
  downloadMedia: (url: string) => Promise<Buffer>;
}

export interface ProcessResult {
  eventId: string;
  status: 'PROCESSED' | 'DUPLICATE' | 'SKIPPED_INVALID_SIGNATURE' | 'FAILED';
  error?: string;
}

/** Extract inbound WhatsApp messages from a Cloud API payload. */
export function extractMessages(payload: Record<string, any>): Array<{ message: Record<string, any>; waId: string }> {
  const out: Array<{ message: Record<string, any>; waId: string }> = [];
  const entries = payload?.entry ?? [];
  for (const entry of entries) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value ?? {};
      const contacts = value?.contacts ?? [];
      for (const contact of contacts) {
        const waId = contact?.wa_id ?? contact?.profile?.name;
        if (!waId) continue;
        for (const msg of value?.messages ?? []) {
          out.push({ message: msg, waId: String(waId) });
        }
      }
    }
  }
  return out;
}

/** Send a composed WhatsAppReply through the gateway, one message at a time. */
export async function sendReply(sender: WebhookSender, to: string, reply: WhatsAppReply): Promise<void> {
  for (const m of reply.messages) {
    try {
      await sendOne(sender, to, m);
    } catch {
      // A failed outbound message must not stop the remaining ones.
    }
  }
}

async function sendOne(sender: WebhookSender, to: string, m: WhatsAppReplyMessage): Promise<void> {
  switch (m.kind) {
    case 'media':
      if (m.link) await sender.sendMedia(to, m.link, m.mediaType ?? 'image', m.caption);
      break;
    case 'interactive_button':
      if (m.buttonText && m.buttonUrl) await sender.sendInteractiveButton(to, m.text ?? 'WMPC', m.buttonText, m.buttonUrl);
      break;
    case 'template':
      // Template delivery handled by config; default to text fallback.
      if (m.text) await sender.sendText(to, m.text);
      break;
    case 'text':
    default:
      if (m.text) await sender.sendText(to, m.text);
  }
}

/** Build the event type for a message (validated against the known set). */
function safeEventType(message: Record<string, any>): string | undefined {
  const t = classifyWebhookMessage(message);
  return t && (WHATSAPP_WEBHOOK_EVENT_TYPES as readonly string[]).includes(t) ? t : undefined;
}

/**
 * Process a full WhatsApp webhook payload. Returns per-message results with
 * idempotency guarantees (a retried event id returns DUPLICATE, never a repeat).
 */
export async function processWhatsAppWebhook(input: {
  rawBody?: Buffer | string;
  signatureHeader?: string;
  payload: Record<string, any>;
  deps: WebhookDeps;
}): Promise<ProcessResult[]> {
  const { rawBody, signatureHeader, payload, deps } = input;
  const appSecret = await deps.getAppSecret();
  // Fail CLOSED. This used to treat a missing rawBody as a valid signature,
  // so any path that did not capture the exact bytes silently disabled Meta
  // signature verification altogether.
  const signatureValid =
    rawBody !== undefined && verifyWebhookSignature(rawBody, signatureHeader, appSecret ?? '');
  const messages = extractMessages(payload);
  const results: ProcessResult[] = [];
  const seen = new Set<string>();

  for (const { message, waId } of messages) {
    const eventId = String(message?.id ?? `gen-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    if (isDuplicateEventKey(seen, eventId)) {
      results.push({ eventId, status: 'DUPLICATE' });
      continue;
    }
    seen.add(eventId);

    let record: { id: number };
    try {
      record = await deps.ingest({
        provider: webhookProvider(),
        eventId,
        eventType: safeEventType(message),
        signatureValid,
        payload,
      });
    } catch (e: any) {
      if (e?.statusCode === 409) {
        results.push({ eventId, status: 'DUPLICATE' });
        continue;
      }
      results.push({ eventId, status: 'FAILED', error: e?.message });
      continue;
    }

    if (!signatureValid) {
      // Logged as FAILED already by ingest; do not process.
      results.push({ eventId, status: 'SKIPPED_INVALID_SIGNATURE' });
      continue;
    }

    try {
      const inbound = await buildAssistantInput(message, waId, deps);
      const reply = await deps.assistant.handleInbound(inbound);
      await sendReply(deps.sender, waId, reply);
      await deps.markProcessed(record.id);
      results.push({ eventId, status: 'PROCESSED' });
    } catch (e: any) {
      await deps.markFailed(record.id).catch(() => null);
      results.push({ eventId, status: 'FAILED', error: e?.message });
    }
  }
  return results;
}

/** Resolve text/media into the assistant input shape (fetches media securely). */
async function buildAssistantInput(message: Record<string, any>, waId: string, deps: WebhookDeps) {
  const type = message?.type;
  const base = { waId };
  if (type === 'text') {
    return { ...base, text: message?.text?.body ?? '' };
  }
  if (type === 'image') {
    const mediaId = message?.image?.id;
    if (mediaId) {
      const { url } = await deps.retrieveMedia(mediaId);
      const buffer = await deps.downloadMedia(url);
      return { ...base, mediaType: 'image' as const, mediaBuffer: buffer };
    }
    return { ...base, text: '' };
  }
  if (type === 'audio' || type === 'voice') {
    const mediaId = message?.audio?.id ?? message?.voice?.id;
    if (mediaId) {
      const { url } = await deps.retrieveMedia(mediaId);
      const buffer = await deps.downloadMedia(url);
      return { ...base, mediaType: 'audio' as const, audioBase64: buffer.toString('base64') };
    }
    return { ...base, text: '' };
  }
  if (type === 'interactive') {
    const buttonId = message?.interactive?.button_reply?.id ?? message?.interactive?.list_reply?.id ?? '';
    // Reply context ("add this") — include the referenced message product id if present.
    const context = message?.context?.from ? message.context : undefined;
    return { ...base, text: buttonId || 'menu', lastProductId: context ? Number(context.message_id) : undefined };
  }
  if (type === 'button') {
    return { ...base, text: message?.button?.text ?? 'menu' };
  }
  return { ...base, text: '' };
}

/** Default deps wiring real WMPC services + Meta gateway. */
export async function createRealWebhookDeps(): Promise<WebhookDeps> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('whatsapp.whatsApp.webhook.service'), async (dbtx) => {
  const prisma = dbtx;

  const config = await import('./whatsApp.config.service.js');
  const gateway = await import('./whatsApp.gateway.service.js');
  const { createRealAssistant } = await import('./whatsApp.assistant.service.js');
  const { ingestWebhook, markWebhookProcessed } = await import('../paymentIntentEngine.service.js');
  const assistant = await createRealAssistant();
  return {
    getAppSecret: async () => (await config.getWhatsAppFullConfig()).appSecret,
    ingest: ingestWebhook as unknown as WebhookDeps['ingest'],
    markProcessed: markWebhookProcessed as unknown as WebhookDeps['markProcessed'],
    markFailed: async (eventId: number) => prisma.webhookInboundEvent.update({ where: { id: eventId }, data: { status: 'FAILED' } }),
    assistant,
    sender: {
      sendText: gateway.sendText,
      sendMedia: gateway.sendMedia,
      sendInteractiveButton: gateway.sendInteractiveButton,
    },
    retrieveMedia: gateway.retrieveMedia,
    downloadMedia: gateway.downloadMedia,
  };
  });}

export { createError };
