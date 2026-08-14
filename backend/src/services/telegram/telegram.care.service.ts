/**
 * WMPC Telegram Commerce Channel — AI customer care + vendor notification.
 *
 * Reuses the EXISTING WMPC customer-care conversation store
 * (CustomerCareConversation) for Telegram conversations so a human agent sees
 * the full history, and the existing notification system for vendor alerts.
 * No second support inbox, no second notification system.
 */
import { createError } from '../../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { normalizeTelegramUserId } from './telegram.utils.js';
import { resolveOrCreateIdentity } from './telegram.identity.service.js';

export interface CareContext {
  conversationId: number;
  history: Array<{ from: string; text: string }>;
}

/** Get (or create) the persistent customer-care conversation for a telegram user. */
export async function getOrCreateContext(telegramUserIdRaw: string): Promise<CareContext> {
  return withTenantContext(getServiceContext('telegram.telegram.care.service'), async (dbtx) => {
    const prisma = dbtx;

    const telegramUserId = normalizeTelegramUserId(telegramUserIdRaw);
    const { userId } = await resolveOrCreateIdentity(telegramUserId);
    const sessionKey = `tg:${telegramUserId}`;
    let conv = await prisma.customerCareConversation.findUnique({ where: { session_key: sessionKey } });
    if (!conv) {
      conv = await prisma.customerCareConversation.create({
        data: withTenantId({
          session_key: sessionKey,
          customer_user_id: userId,
          department: 'MARKETPLACE',
          status: 'OPEN',
        }),
      });
    }
    const messages = (conv.messages as unknown as Array<{ from: string; text: string }>) ?? [];
    return {
      conversationId: conv.id,
      history: messages.map((m) => ({ from: m.from, text: m.text })),
    };
  });
}

/** Append a message to the persistent conversation history. */
export async function appendCareMessage(
  conversationId: number,
  message: { from: string; text: string; intent?: string }
) {
  return withTenantContext(getServiceContext('telegram.telegram.care.service'), async (dbtx) => {
    const prisma = dbtx;
    const conv = await prisma.customerCareConversation.findUnique({ where: { id: conversationId } });
    if (!conv) throw createError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
    const messages = [...(((conv.messages as unknown) as Array<Record<string, unknown>>) ?? [])];
    messages.push({
      from: message.from,
      text: message.text,
      intent: message.intent,
      ts: new Date().toISOString(),
      channel: 'telegram',
    });
    await prisma.customerCareConversation.update({
      where: { id: conversationId },
      data: { messages: messages as never },
    });
  });
}

/** Route a support message to a WMPC AI agent department (reuses care workforce). */
export async function routeMessage(
  message: string
): Promise<{ department: string; confidence: number; reasons: string[] }> {
  const { routeCustomerMessage } = await import('../customerCareWorkforce.service.js');
  return routeCustomerMessage({
    message,
    language: 'en',
    region: 'NG',
    priority: 'NORMAL',
    agentLoads: {},
    profiles: [],
  });
}

/** Escalate a Telegram conversation to a human agent (full history attached). */
export async function escalateConversation(
  conversationId: number | undefined,
  reason: string,
  history: Array<{ from: string; text: string }>
) {
  const { createEscalation } = await import('../customerCareWorkforce.service.js');
  await createEscalation({
    conversationId,
    reason,
    history,
    aiAnalysis: { source: 'telegram' },
  });
}

/**
 * Notify a vendor of a new WMPC order through the existing notification system.
 * Called only after verified order creation — Telegram does not bypass
 * fulfillment/notification rules.
 */
export async function notifyVendor(order: Record<string, any>): Promise<void> {
  const { notify } = await import('../notification.service.js');
  const vendorUserId = order.vendor_id;
  const orderNumber = order.order_number ?? `WMPC-${order.id}`;
  await notify(vendorUserId, {
    type: 'ORDER',
    title: 'New WMPC order received (Telegram).',
    body: `New WMPC order received via Telegram. Order #${orderNumber}. Please prepare the customer's order.`,
    channels: ['IN_APP', 'EMAIL'],
    data: { entityType: 'order', entityId: order.id, channel: 'telegram' },
  });
}

/**
 * Send an authorized WMPC notification to a Telegram-linked user via the bot
 * gateway. Respects notification preferences when available.
 */
export async function sendTelegramNotification(
  userId: number,
  message: string
): Promise<{ sent: boolean; reason?: string }> {
  const { getTelegramPublicConfig } = await import('./telegram.config.service.js');
  const cfg = await getTelegramPublicConfig();
  if (!cfg.enabled || !cfg.features.notifications) {
    return { sent: false, reason: 'TELEGRAM_NOTIFICATIONS_DISABLED' };
  }
  // Resolve telegram user id from IdentityFederation
  const { withTenantContext, getServiceContext } = await import('../../config/database.js');
  const { TELEGRAM_IDENTITY_PROVIDER } = await import('./telegram.constants.js');
  const fed = await withTenantContext(getServiceContext('telegram.telegram.care.service'), async (dbtx) => {
    return dbtx.identityFederation.findFirst({
      where: { provider: TELEGRAM_IDENTITY_PROVIDER, user_id: userId },
    });
  });
  if (!fed?.external_id) return { sent: false, reason: 'NO_TELEGRAM_LINK' };
  try {
    const gateway = await import('./telegram.gateway.service.js');
    await gateway.sendText(fed.external_id, message);
    return { sent: true };
  } catch (e: any) {
    return { sent: false, reason: e?.message ?? 'SEND_FAILED' };
  }
}
