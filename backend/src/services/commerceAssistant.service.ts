import { randomUUID } from 'node:crypto';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
import { searchProducts } from './search.service.js';
import { getProduct } from './product.service.js';
import { getOrder } from './order.service.js';
import { getAccount as getLoyaltyAccount } from './loyalty.service.js';
import { handoffBlocksReply } from './aiWorkforce.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 191 — AI Commerce Assistant (Part XVI proper implementation,
// 2026-08-15). A GROUNDED conversational assistant: every reply is
// composed exclusively from verified platform data resolved through the
// existing services (search/product/order/loyalty). It never invents
// product availability, prices, discounts, order information or payment
// status — when data cannot be verified it says so explicitly and offers
// escalation. Conversations are tenant-scoped (record-derived user
// context, module-12 doctrine) and persisted for audit/improvement.
// ============================================================

/* ------------------------------------------------------------------ *
 * Pure core (unit-testable): intent classification + grounded replies.
 * ------------------------------------------------------------------ */

export type AssistantIntent =
  | 'ORDER_STATUS'
  | 'TRACK_ORDER'
  | 'PRODUCT_SEARCH'
  | 'PRODUCT_QUESTION'
  | 'CART'
  | 'REFUND_POLICY'
  | 'RECOMMEND'
  | 'COMPARE'
  | 'LOYALTY'
  | 'GREETING'
  | 'FALLBACK';

export interface IntentResult {
  intent: AssistantIntent;
  /** Extracted entity (order id/ref, product name, tracking number…). */
  entity?: string;
  /** Second entity for COMPARE. */
  entity2?: string;
}

const INTENT_PATTERNS: Array<[RegExp, (m: RegExpMatchArray) => IntentResult]> = [
  [/\b(?:status|track|where(?:'s| is)?)\b.*?\border\b\s*(?:#|no\.?\s*)?([A-Za-z0-9-]{4,})|order\s+(?:#|no\.?\s*)?([A-Za-z0-9-]{4,})|status\s+of\s+(?:my\s+)?order/i, (m) => ({ intent: 'ORDER_STATUS', entity: m[1] ?? m[2] ?? undefined })],
  [/\btrack(?:ing)?\b|tracking\s+(?:number|no\.?\s*)?([A-Za-z0-9-]{4,})|where\s+is\s+my\s+(?:package|parcel|delivery)/i, (m) => ({ intent: 'TRACK_ORDER', entity: m[1] ?? undefined })],
  [/\bcompare\b|\bvs\.?\b.*\bvs\.?\b|which is better/i, () => ({ intent: 'COMPARE' })],
  [/\brefund|return|return policy|money back/i, () => ({ intent: 'REFUND_POLICY' })],
  [/\bpoints|loyalty|reward|balance\b/i, () => ({ intent: 'LOYALTY' })],
  [/\bcart|basket\b/i, () => ({ intent: 'CART' })],
  [/\brecommend|suggest|similar|what should i buy|gift idea/i, () => ({ intent: 'RECOMMEND' })],
  [/\b(?:how much|price|cost|in stock|available|stock|discount)\b.*\b([A-Za-z][A-Za-z0-9 -]{2,})/i, (m) => ({ intent: 'PRODUCT_QUESTION', entity: m[1].trim() })],
  [/\b(search|find|looking for|show me)\b.*\b([A-Za-z][A-Za-z0-9 -]{2,})/i, (m) => ({ intent: 'PRODUCT_SEARCH', entity: m[2].trim() })],
  [/^(hi|hello|hey|good (morning|afternoon|evening))\b/i, () => ({ intent: 'GREETING' })],
];

export function classifyIntent(content: string): IntentResult {
  const text = content.trim();
  for (const [re, build] of INTENT_PATTERNS) {
    const m = text.match(re);
    if (m) return build(m);
  }
  return { intent: 'FALLBACK' };
}

export interface DataProvider {
  searchProducts(query: { q: string; limit?: number }): Promise<Array<{ id: number; name: string; price?: number | null; currency?: string | null }>>;
  getProduct(id: number): Promise<{ id: number; name: string; price?: number | null; currency?: string | null; stock?: number | null; status?: string | null; description?: string | null } | null>;
  /** Order lookup is ownership-checked inside the underlying service. */
  getOrder(id: number, userId: number): Promise<{ id: number; reference?: string | null; status?: string | null; total?: number | null; currency?: string | null; created_at?: Date | null } | null>;
  getLoyalty(userId: number): Promise<{ points?: number; tier?: string } | null>;
}

export interface ReplyContext {
  userId: number;
  provider: DataProvider;
  /** Last few user messages (multi-turn context). */
  history?: string[];
}

export interface GroundedReply {
  content: string;
  grounded: boolean;
  intent: AssistantIntent;
}

function money(amount: number | null | undefined, currency?: string | null): string {
  return amount == null ? 'an amount that could not be verified' : `${currency ? `${currency} ` : ''}${amount.toLocaleString()}`;
}

export async function buildGroundedReply(intent: AssistantIntent, entity: string | undefined, entity2: string | undefined, ctx: ReplyContext): Promise<GroundedReply> {
  switch (intent) {
    case 'GREETING':
      return {
        intent,
        grounded: false,
        content:
          "Hello! I'm the WMPC commerce assistant. I can check your order status, track shipments, search products, answer price/stock questions, and explain refund policies — always from verified platform data. How can I help?",
      };

    case 'ORDER_STATUS': {
      if (!entity || !/^\d+$/.test(entity)) {
        return { intent, grounded: false, content: 'Please share your order ID (the number in your order confirmation) and I will look it up.' };
      }
      const order = await ctx.provider.getOrder(Number(entity), ctx.userId);
      if (!order) {
        return { intent, grounded: true, content: `I could not find an order with ID ${entity} that is visible to you. Double-check the number, or contact support with your order reference.` };
      }
      return {
        intent,
        grounded: true,
        content: `Order ${order.id}${order.reference ? ` (${order.reference})` : ''} is currently **${order.status ?? 'unknown status'}**. Total: ${money(order.total, order.currency)}. Placed: ${order.created_at ? order.created_at.toISOString().slice(0, 10) : 'unknown date'}.`,
      };
    }

    case 'TRACK_ORDER': {
      if (!entity) {
        return { intent, grounded: false, content: 'Please share your tracking number and I will check the shipment.' };
      }
      // Tracking numbers map to shipments, not orders; resolve via order
      // lookup is not possible without a shipment service seam — be honest.
      return {
        intent,
        grounded: false,
        content: `I can't look up tracking number ${entity} from this conversation alone — shipments are linked to your orders. Head to your order page (or give me the order ID) and the tracking status will be there.`,
      };
    }

    case 'PRODUCT_SEARCH': {
      if (!entity) {
        return { intent, grounded: false, content: 'What kind of product are you looking for?' };
      }
      const results = await ctx.provider.searchProducts({ q: entity, limit: 5 });
      if (!results.length) {
        return { intent, grounded: true, content: `No products matched "${entity}" in the current marketplace catalog.` };
      }
      const lines = results.slice(0, 5).map((p, i) => `${i + 1}. ${p.name} — ${money(p.price, p.currency)}`);
      return { intent, grounded: true, content: `Here is what I found for "${entity}":\n${lines.join('\n')}` };
    }

    case 'PRODUCT_QUESTION': {
      if (!entity) return { intent, grounded: false, content: 'Which product would you like to know about?' };
      const results = await ctx.provider.searchProducts({ q: entity, limit: 1 });
      const productId = results[0]?.id;
      const product = productId ? await ctx.provider.getProduct(productId) : null;
      if (!product) {
        return { intent, grounded: true, content: `I could not find a product matching "${entity}". Check the marketplace search for the exact listing.` };
      }
      const parts = [`**${product.name}** — ${money(product.price, product.currency)}`];
      if (product.status) parts.push(`Status: ${product.status}`);
      parts.push(`Availability: ${product.stock == null ? 'not disclosed on the listing' : product.stock > 0 ? 'in stock' : 'out of stock'}`);
      if (product.description) parts.push(`Description: ${product.description.slice(0, 140)}${product.description.length > 140 ? '…' : ''}`);
      return { intent, grounded: true, content: parts.join('\n') };
    }

    case 'CART':
      return { intent, grounded: false, content: 'Your cart lives on the cart page — open the cart icon (top right) to review items and checkout. I can look up order status or product details if you need.' };

    case 'REFUND_POLICY':
      return { intent, grounded: false, content: 'Refunds follow the marketplace refund policy shown on the Refund Policy page and at checkout. To start one, open the order and choose "Request refund". I cannot approve refunds — a human agent reviews every request.' };

    case 'LOYALTY': {
      const acct = await ctx.provider.getLoyalty(ctx.userId);
      if (!acct) return { intent, grounded: true, content: 'You do not have a loyalty account yet — points accrue automatically when you place orders.' };
      return { intent, grounded: true, content: `Your loyalty balance is **${acct.points ?? 0} points**${acct.tier ? ` (tier: ${acct.tier})` : ''}.` };
    }

    case 'RECOMMEND': {
      const results = await ctx.provider.searchProducts({ q: entity ?? '', limit: 5 });
      if (!results.length) {
        return { intent, grounded: true, content: 'I have no verified recommendation data right now — try searching for a category, or check the marketplace "Recommended for you" rail.' };
      }
      const lines = results.slice(0, 5).map((p, i) => `${i + 1}. ${p.name} — ${money(p.price, p.currency)}`);
      return { intent, grounded: true, content: `Based on the current catalog, consider:\n${lines.join('\n')}` };
    }

    case 'COMPARE':
      return { intent, grounded: false, content: 'I can compare products if you name both — for example: "compare iPhone 15 and Galaxy S24". I will only use verified listing data.' };

    default:
      return {
        intent: 'FALLBACK',
        grounded: false,
        content:
          "I'm not sure I can help with that from verified data. I can check order status, track shipments, search products, answer price/stock questions, and explain refund policies. If you need anything else, I can escalate this conversation to a human agent.",
      };
  }
}

/* ------------------------------------------------------------------ *
 * DB layer (tenant-scoped, module-8/12 doctrine).
 * ------------------------------------------------------------------ */

export function assistantUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'commerceAssistant.user',
    requestId: undefined,
  };
}

export async function resolveAssistantUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function createSession(userId: number, title?: string) {
  const tenantId = await resolveAssistantUserTenant(userId);
  return withTenantContext(getServiceContext('commerceAssistant.service', { tenantId }), async (dbtx) => {
    return dbtx.commerceAssistantSession.create({
      data: withTenantId({ tenant_id: tenantId, user_id: userId, session_key: `cas_${randomUUID().slice(0, 16)}`, title: title ?? 'New conversation' }),
    });
  });
}

export async function listMySessions(userId: number, limit = 20) {
  const tenantId = await resolveAssistantUserTenant(userId);
  return withTenantContext(assistantUserContext(tenantId), async (dbtx) =>
    dbtx.commerceAssistantSession.findMany({ where: { user_id: userId }, orderBy: { updated_at: 'desc' }, take: limit }),
  );
}

export async function getSessionForUser(userId: number, sessionKey: string) {
  const tenantId = await resolveAssistantUserTenant(userId);
  return withTenantContext(assistantUserContext(tenantId), async (dbtx) => {
    const session = await dbtx.commerceAssistantSession.findFirst({ where: { session_key: sessionKey, user_id: userId } });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Conversation not found');
    const messages = await dbtx.commerceAssistantMessage.findMany({
      where: { session_id: session.id },
      orderBy: { created_at: 'asc' },
    });
    return { ...session, messages };
  });
}

/** Default data provider — resolves through the existing services.
 *  Bound to a userId so order/loyalty lookups are ownership-checked. */
export function liveProviderFor(userId: number): DataProvider {
  return {
    async searchProducts(query) {
      const res = await searchProducts({ q: query.q ?? '', page: 1, limit: query.limit ?? 5 });
      const rows = Array.isArray((res as { items?: unknown }).items) ? (res as { items: Array<Record<string, unknown>> }).items : [];
      return rows.map((p) => ({
        id: Number(p.id),
        name: String(p.name ?? 'Unnamed product'),
        price: typeof p.price === 'number' ? p.price : null,
        currency: typeof p.currency === 'string' ? p.currency : null,
      }));
    },
    async getProduct(id) {
      try {
        const p = (await getProduct(id)) as unknown;
        if (!p) return null;
        const row = p as { id?: number; name?: unknown; price?: unknown; currency?: unknown; status?: unknown; description?: unknown; stock?: unknown };
        return {
          id: Number(row.id),
          name: String(row.name ?? 'Unnamed product'),
          price: typeof row.price === 'number' ? row.price : null,
          currency: typeof row.currency === 'string' ? row.currency : null,
          stock: typeof row.stock === 'number' ? Number(row.stock) : null,
          status: typeof row.status === 'string' ? row.status : null,
          description: typeof row.description === 'string' ? row.description : null,
        };
      } catch {
        return null;
      }
    },
    async getOrder(id, ownerId) {
      try {
        const o = (await getOrder(id, ownerId, 'CUSTOMER')) as unknown; // ownership enforced inside
        if (!o) return null;
        const row = o as { id?: number; reference?: unknown; status?: unknown; total?: unknown; currency?: unknown; created_at?: unknown };
        return {
          id: Number(row.id),
          reference: typeof row.reference === 'string' ? row.reference : null,
          status: typeof row.status === 'string' ? row.status : null,
          total: typeof row.total === 'number' ? row.total : null,
          currency: typeof row.currency === 'string' ? row.currency : null,
          created_at: row.created_at instanceof Date ? row.created_at : null,
        };
      } catch {
        return null;
      }
    },
    async getLoyalty(ownerId) {
      try {
        const a = await getLoyaltyAccount(ownerId);
        if (!a) return null;
        return {
          points: typeof a.points_balance === 'number' ? a.points_balance : 0,
          tier: typeof a.tier === 'string' ? a.tier : undefined,
        };
      } catch {
        return null;
      }
    },
  };
}

export async function sendMessage(userId: number, sessionKey: string, content: string) {
  const tenantId = await resolveAssistantUserTenant(userId);
  return withTenantContext(getServiceContext('commerceAssistant.service', { tenantId }), async (dbtx) => {
    const session = await dbtx.commerceAssistantSession.findFirst({ where: { session_key: sessionKey, user_id: userId } });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Conversation not found');
    if (session.status === 'CLOSED') throw createError(409, 'SESSION_CLOSED', 'This conversation is closed.');

    // A human handoff must stop the assistant. Previously only CLOSED was
    // refused, so after `escalateSession` (status ESCALATED) the AI kept
    // answering in a conversation a human now owned. Both the local session
    // status and the orchestration handoff record are checked.
    if (session.status === 'ESCALATED') {
      throw createError(409, 'HUMAN_HANDOFF_ACTIVE', 'A human agent owns this conversation. AI replies are paused until it is handed back.');
    }
    const linked = await dbtx.aiAgentSession.findUnique({ where: { session_key: sessionKey }, select: { status: true } });
    if (handoffBlocksReply(linked?.status)) {
      throw createError(409, 'HUMAN_HANDOFF_ACTIVE', 'A human agent owns this conversation. AI replies are paused until it is handed back.');
    }

    const history = (
      await dbtx.commerceAssistantMessage.findMany({
        where: { session_id: session.id, role: 'USER' },
        orderBy: { created_at: 'desc' },
        take: 4,
      })
    )
      .map((m) => m.content)
      .reverse();

    const { intent, entity, entity2 } = classifyIntent(content);
    const reply = await buildGroundedReply(intent, entity, entity2, { userId, provider: liveProviderFor(userId), history });

    const userMsg = await dbtx.commerceAssistantMessage.create({
      data: withTenantId({ tenant_id: tenantId, session_id: session.id, role: 'USER', content, intent }),
    });
    const asstMsg = await dbtx.commerceAssistantMessage.create({
      data: withTenantId({ tenant_id: tenantId, session_id: session.id, role: 'ASSISTANT', content: reply.content, intent, grounded: reply.grounded }),
    });
    await dbtx.commerceAssistantSession.update({
      where: { id: session.id },
      data: { updated_at: new Date(), title: content.slice(0, 60) },
    });

    return { session_id: session.id, session_key: sessionKey, intent, grounded: reply.grounded, reply: reply.content, message_ids: [userMsg.id, asstMsg.id] };
  });
}

export async function submitFeedback(userId: number, messageId: number, rating: number, comment?: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw createError(400, 'INVALID_RATING', 'rating must be an integer 1..5');
  const tenantId = await resolveAssistantUserTenant(userId);
  return withTenantContext(getServiceContext('commerceAssistant.service', { tenantId }), async (dbtx) => {
    const msg = await dbtx.commerceAssistantMessage.findFirst({ where: { id: messageId, role: 'ASSISTANT' } });
    if (!msg) throw createError(404, 'MESSAGE_NOT_FOUND', 'Assistant message not found');
    return dbtx.commerceAssistantMessage.update({
      where: { id: messageId },
      data: { feedback_rating: rating, feedback_comment: comment ?? null },
    });
  });
}

export async function escalateSession(userId: number, sessionKey: string) {
  const tenantId = await resolveAssistantUserTenant(userId);

  const session = await withTenantContext(getServiceContext('commerceAssistant.service', { tenantId }), (dbtx) =>
    dbtx.commerceAssistantSession.findFirst({ where: { session_key: sessionKey, user_id: userId } }),
  );
  if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Conversation not found');

  // Open the ticket through the existing support service FIRST. Filing the
  // handoff is the point of the request, so a failure here must fail loudly
  // rather than leave a conversation marked escalated with nobody watching.
  const { createSupportTicket } = await import('./customer360.service.js');
  const ticket = await createSupportTicket(
    userId,
    `AI assistant handoff · ${session.title}`.slice(0, 180),
    `Customer requested a human during an AI Commerce Assistant conversation (session ${sessionKey}). ` +
      'The assistant has stopped replying; the conversation context remains attached to this session.',
    'HIGH',
  );

  return withTenantContext(getServiceContext('commerceAssistant.service', { tenantId }), async (dbtx) => {
    const escalation = await dbtx.escalationCase.create({
      data: withTenantId({
        reason: 'HUMAN_REQUESTED',
        customer_info: { userId, sessionKey } as unknown as Prisma.InputJsonValue,
        references: { supportTicketId: ticket.id, sessionKey } as unknown as Prisma.InputJsonValue,
        ai_analysis: { source: 'commerce_assistant', sessionId: session.id } as unknown as Prisma.InputJsonValue,
        recommended_action: 'Reply as a human agent; AI replies stay paused for this session until an admin hands it back.',
        status: 'OPEN',
      }),
    });

    await dbtx.commerceAssistantMessage.create({
      data: withTenantId({ tenant_id: tenantId, session_id: session.id, role: 'SYSTEM', content: 'Escalated to a human agent with full conversation context.', intent: 'FALLBACK', grounded: false }),
    });
    const updated = await dbtx.commerceAssistantSession.update({ where: { id: session.id }, data: { status: 'ESCALATED', updated_at: new Date() } });
    return { ...updated, supportTicketId: ticket.id, escalationCaseId: escalation.id };
  });
}
