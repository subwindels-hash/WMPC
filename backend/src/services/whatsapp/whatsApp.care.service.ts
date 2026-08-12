/**
 * WMPC WhatsApp Commerce Channel — AI customer care + vendor notification.
 *
 * Reuses the EXISTING WMPC customer-care conversation store
 * (CustomerCareConversation) for WhatsApp conversations so a human agent sees
 * the full history, and the existing notification system for vendor alerts.
 * No second support inbox, no second notification system.
 */
import { createError } from '../../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { normalizeWaId } from './whatsApp.utils.js';
import { resolveOrCreateIdentity } from './whatsApp.identity.service.js';

export interface CareContext {
  conversationId: number;
  history: Array<{ from: string; text: string }>;
}

/** Get (or create) the persistent customer-care conversation for a wa_id. */
export async function getOrCreateContext(waIdRaw: string): Promise<CareContext> {
  // Module 47 — get-or-CREATE writer (already ambient). Nested
  // resolveOrCreateIdentity reuses this tenant tx.
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('whatsapp.whatsApp.care.service'), async (dbtx) => {
  const prisma = dbtx;

  const waId = normalizeWaId(waIdRaw);
  const { userId } = await resolveOrCreateIdentity(waId);
  const sessionKey = `wa:${waId}`;
  let conv = await prisma.customerCareConversation.findUnique({ where: { session_key: sessionKey } });
  if (!conv) {
    conv = await prisma.customerCareConversation.create({
      data: withTenantId({ session_key: sessionKey, customer_user_id: userId, department: 'MARKETPLACE', status: 'OPEN' }),
    });
  }
  const messages = (conv.messages as unknown as Array<{ from: string; text: string }>) ?? [];
  return { conversationId: conv.id, history: messages.map((m) => ({ from: m.from, text: m.text })) };
  });}

/** Append a message to the persistent conversation history. */
export async function appendCareMessage(conversationId: number, message: { from: string; text: string; intent?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('whatsapp.whatsApp.care.service'), async (dbtx) => {
  const prisma = dbtx;
  const conv = await prisma.customerCareConversation.findUnique({ where: { id: conversationId } });
  if (!conv) throw createError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  const messages = [...(((conv.messages as unknown) as Array<Record<string, unknown>>) ?? [])];
  messages.push({ from: message.from, text: message.text, intent: message.intent, ts: new Date().toISOString() });
  await prisma.customerCareConversation.update({ where: { id: conversationId }, data: { messages: messages as never } });
  });}

/** Route a support message to a WMPC AI agent department (reuses care workforce). */
export async function routeMessage(message: string): Promise<{ department: string; confidence: number; reasons: string[] }> {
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

/** Escalate a WhatsApp conversation to a human agent (full history attached). */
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
    aiAnalysis: { source: 'whatsapp' },
  });
}

/**
 * Notify a vendor of a new WMPC order through the existing notification system.
 * This is called only after verified order creation — WhatsApp does not bypass
 * fulfillment/notification rules.
 */
export async function notifyVendor(order: Record<string, any>): Promise<void> {
  const { notify } = await import('../notification.service.js');
  const vendorUserId = order.vendor_id;
  const orderNumber = order.order_number ?? `WMPC-${order.id}`;
  await notify(vendorUserId, {
    type: 'ORDER',
    title: 'New WMPC order received.',
    body: `New WMPC order received. Order #${orderNumber}. Please prepare the customer's order.`,
    channels: ['IN_APP', 'EMAIL'],
    data: { entityType: 'order', entityId: order.id },
  });
}
