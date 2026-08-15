import { PrismaClient, AiCommerceAssistantMessageRole, AiCommerceAssistantSessionStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { randomUUID } from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 191 — AI Commerce Assistant
// Intelligent assistant for product discovery, recommendations,
// order tracking, checkout assistance, and general commerce support.
// ============================================================

export function aiCommerceAssistantPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'aiCommerceAssistant.service',
    requestId: undefined,
  };
}

// ---- Intent Detection ----

export interface DetectedIntent {
  intent: string;
  confidence: number;
  entities?: Record<string, unknown>;
}

/**
 * Detect the customer's intent from their message using keyword/rules.
 * This is the deterministic fallback; an LLM provider can be wired for
 * more accurate intent detection (see setCommerceAssistantProvider below).
 */
export function detectIntent(message: string): DetectedIntent {
  const msg = message.toLowerCase().trim();

  // Product discovery / shopping
  if (/(recommend|suggestion|gift|present|birthday|anniversary|what.*(buy|get))/i.test(msg))
    return { intent: 'product_recommendation', confidence: 85, entities: {} };

  if (/(search|find|looking for|need|want|where.*(buy|get))/i.test(msg))
    return { intent: 'product_search', confidence: 80, entities: {} };

  if (/(compare|difference between|vs|versus|which.*better)/i.test(msg))
    return { intent: 'product_comparison', confidence: 75, entities: {} };

  if (/(price|cost|how much|cheap|expensive|budget|affordable)/i.test(msg))
    return { intent: 'pricing_inquiry', confidence: 80, entities: {} };

  // Cart & checkout
  if (/(add.*cart|buy|purchase|order.*now|checkout)/i.test(msg))
    return { intent: 'checkout_assistance', confidence: 85, entities: {} };

  if (/(cart|shopping bag|basket|checkout)/i.test(msg))
    return { intent: 'cart_assistance', confidence: 80, entities: {} };

  // Order support
  if (/(order.*status|track.*order|where.*(order|package)|shipping|delivery)/i.test(msg))
    return { intent: 'order_tracking', confidence: 90, entities: {} };

  if (/(return|refund|exchange|cancel.*order)/i.test(msg))
    return { intent: 'returns_refunds', confidence: 85, entities: {} };

  // Account & payments
  if (/(payment|pay|wallet|balance|voucher)/i.test(msg))
    return { intent: 'payment_assistance', confidence: 75, entities: {} };

  if (/(gift.*card|voucher|coupon|discount|promo)/i.test(msg))
    return { intent: 'gift_card_promo', confidence: 80, entities: {} };

  // Vendor support
  if (/(sales|revenue|analytics|performance|dashboard.*vendor)/i.test(msg))
    return { intent: 'vendor_analytics', confidence: 85, entities: {} };

  if (/(inventory|stock|restock|product.*list)/i.test(msg))
    return { intent: 'vendor_inventory', confidence: 80, entities: {} };

  if (/(customer.*(question|message|support)|help.*customer)/i.test(msg))
    return { intent: 'customer_support', confidence: 75, entities: {} };

  // General
  if (/(help|hello|hi|hey|what.*do|how.*work|capabilities)/i.test(msg))
    return { intent: 'greeting', confidence: 95, entities: {} };

  if (/(contact|speak.*(human|agent|person)|escalate|support.*ticket)/i.test(msg))
    return { intent: 'escalation', confidence: 90, entities: {} };

  return { intent: 'general', confidence: 50, entities: {} };
}

// ---- LLM Provider Seam ----

export type CommerceAssistantProvider = (prompt: {
  message: string;
  intent: DetectedIntent;
  conversationHistory: Array<{ role: string; content: string }>;
  context?: {
    role: string;
    contextType: string;
    userId: number;
    recentProducts?: unknown[];
    activeCart?: unknown;
    recentOrders?: unknown[];
  };
}) => Promise<string>;

let llmProvider: CommerceAssistantProvider | null = null;

/** Wire a real LLM provider for the commerce assistant. Returns previous provider. */
export function setCommerceAssistantProvider(provider: CommerceAssistantProvider | null): CommerceAssistantProvider | null {
  const previous = llmProvider;
  llmProvider = provider;
  return previous;
}

// ---- Deterministic Response Generation ----

export function generateDeterministicResponse(
  message: string,
  intent: DetectedIntent,
  context?: {
    role: string;
    contextType: string;
    userId: number;
  }
): string {
  const greetings: Record<string, string> = {
    greeting: '👋 Hello! I\'m your WMPC Commerce Assistant. I can help you find products, track orders, compare items, assist with checkout, and much more. How can I help you today?',
    product_search: 'I can help you find products! Try searching with keywords like "running shoes under ₦50,000" or "affordable smartphones". You can also browse by category or use the search bar above.',
    product_recommendation: 'I\'d love to help you find the perfect product! Tell me more about what you\'re looking for — budget, preferences, or occasion — and I\'ll suggest the best options.',
    product_comparison: 'I can help compare products! Which items are you interested in? Tell me the names or categories and I\'ll break down the differences for you.',
    pricing_inquiry: 'For pricing information, you can search for a specific product and I\'ll show you the current prices. We also have promotions and discounts available — check the Deals section!',
    checkout_assistance: 'I can help you complete your purchase! Would you like to review your cart, apply a coupon, or proceed to checkout?',
    cart_assistance: 'You can view your cart by clicking the cart icon. I can help you add items, remove items, or proceed to checkout when you\'re ready.',
    order_tracking: 'I can help track your order! Please provide your order number or I can look up your recent orders if you\'re logged in.',
    returns_refunds: 'I can help with returns and refunds. Please check our Return Policy section first. If you need further assistance, I can escalate this to our support team.',
    payment_assistance: 'For payment questions, we support multiple payment methods including Paystack, Flutterwave, cards, bank transfers, and wallet payments. What would you like to know?',
    gift_card_promo: 'We have gift cards, coupons, and promotions available! You can browse gift cards in our Gift Card section or check active promotions in the Deals page.',
    vendor_analytics: 'As a vendor, you can view your analytics in the Vendor Dashboard. I can help you understand your sales trends, customer insights, and product performance.',
    vendor_inventory: 'You can manage your inventory from the Vendor Dashboard. I can help you identify low-stock items or products that need attention.',
    customer_support: 'For customer support queries, I can help you find relevant information or escalate to a human agent if needed.',
    escalation: 'I understand you\'d like to speak with a human agent. Let me transfer you to our support team. Please hold while I arrange this.',
    general: 'I\'m your WMPC Commerce Assistant. How can I help you today? You can ask me about products, orders, recommendations, or any other commerce-related questions.',
  };

  return greetings[intent.intent] ?? greetings.general;
}

// ---- Session Management ----

export async function createSession(input: {
  userId: number;
  role?: string;
  contextType?: string;
  metadata?: Record<string, unknown>;
}) {
  return withTenantContext(getServiceContext('aiCommerceAssistant.service'), async (dbtx) => {
    const prisma = dbtx;
    const session = await prisma.aiCommerceAssistantSession.create({
      data: withTenantId({
        user_id: input.userId,
        session_key: randomUUID(),
        role: input.role ?? 'CUSTOMER',
        context_type: input.contextType ?? 'shopping_assistant',
        metadata: (input.metadata ?? {}) as never,
      }),
    });
    return session;
  });
}

export async function getSession(sessionId: number, userId: number) {
  return withTenantContext(aiCommerceAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const session = await prisma.aiCommerceAssistantSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: { orderBy: { created_at: 'asc' }, take: 100 },
        feedback: true,
      },
    });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Session not found');
    if (session.user_id !== userId) throw createError(403, 'FORBIDDEN', 'You do not have access to this session');
    return session;
  });
}

export async function getSessionByKey(sessionKey: string, userId: number) {
  return withTenantContext(aiCommerceAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const session = await prisma.aiCommerceAssistantSession.findUnique({
      where: { session_key: sessionKey },
      include: {
        messages: { orderBy: { created_at: 'asc' }, take: 100 },
        feedback: true,
      },
    });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Session not found');
    if (session.user_id !== userId) throw createError(403, 'FORBIDDEN', 'You do not have access to this session');
    return session;
  });
}

export async function listUserSessions(userId: number, query: { page?: number; limit?: number; status?: string }) {
  return withTenantContext(aiCommerceAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where: Record<string, unknown> = { user_id: userId };
    if (query.status) where.status = query.status;

    const [items, total] = await Promise.all([
      prisma.aiCommerceAssistantSession.findMany({
        where,
        include: {
          messages: { orderBy: { created_at: 'desc' }, take: 1 },
          _count: { select: { messages: true } },
        },
        orderBy: { updated_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.aiCommerceAssistantSession.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function updateSessionStatus(
  sessionId: number,
  userId: number,
  status: AiCommerceAssistantSessionStatus
) {
  return withTenantContext(getServiceContext('aiCommerceAssistant.service'), async (dbtx) => {
    const prisma = dbtx;
    const session = await prisma.aiCommerceAssistantSession.findUnique({ where: { id: sessionId } });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Session not found');
    if (session.user_id !== userId) throw createError(403, 'FORBIDDEN', 'You do not have access to this session');

    const data: Record<string, unknown> = { status };
    if (status === 'CLOSED' || status === 'RESOLVED') data.ended_at = new Date();

    return prisma.aiCommerceAssistantSession.update({
      where: { id: sessionId },
      data: data as never,
    });
  });
}

export async function closeSession(sessionId: number, userId: number) {
  return updateSessionStatus(sessionId, userId, 'CLOSED');
}

// ---- Message Handling ----

export async function sendMessage(input: {
  sessionId: number;
  userId: number;
  role: AiCommerceAssistantMessageRole;
  content: string;
  metadata?: Record<string, unknown>;
}) {
  return withTenantContext(getServiceContext('aiCommerceAssistant.service'), async (dbtx) => {
    const prisma = dbtx;
    const session = await prisma.aiCommerceAssistantSession.findUnique({ where: { id: input.sessionId } });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Session not found');
    if (session.user_id !== input.userId) throw createError(403, 'FORBIDDEN', 'You do not have access to this session');
    if (session.status === 'CLOSED') throw createError(400, 'SESSION_CLOSED', 'This session has been closed');

    return prisma.aiCommerceAssistantMessage.create({
      data: withTenantId({
        session_id: input.sessionId,
        role: input.role,
        content: input.content,
        metadata: (input.metadata ?? {}) as never,
      }) as never,
    });
  });
}

export async function processUserMessage(input: {
  sessionId: number;
  userId: number;
  message: string;
}) {
  return withTenantContext(getServiceContext('aiCommerceAssistant.service'), async (dbtx) => {
    const prisma = dbtx;

    // Get session and validate access
    const session = await prisma.aiCommerceAssistantSession.findUnique({ where: { id: input.sessionId } });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Session not found');
    if (session.user_id !== input.userId) throw createError(403, 'FORBIDDEN', 'You do not have access to this session');
    if (session.status === 'CLOSED') throw createError(400, 'SESSION_CLOSED', 'This session has been closed');

    // Save user message
    const userMessage = await prisma.aiCommerceAssistantMessage.create({
      data: withTenantId({
        session_id: input.sessionId,
        role: 'USER',
        content: input.message,
      }) as never,
    });

    // Detect intent
    const intent = detectIntent(input.message);

    // Get conversation history for context
    const history = await prisma.aiCommerceAssistantMessage.findMany({
      where: { session_id: input.sessionId },
      orderBy: { created_at: 'asc' },
      take: 20,
    });

    // Gather context data based on role/conext
    let contextData: Record<string, unknown> = {};

    try {
      if (session.role === 'CUSTOMER') {
        // Fetch recent orders if applicable
        if (['order_tracking', 'returns_refunds'].includes(intent.intent)) {
          const orders = await prisma.order.findMany({
            where: { customer_id: input.userId },
            orderBy: { created_at: 'desc' },
            take: 5,
            select: { id: true, order_number: true, status: true, total: true, created_at: true },
          });
          contextData.recentOrders = orders;
        }

        // Fetch active cart
        if (['cart_assistance', 'checkout_assistance'].includes(intent.intent)) {
          const cart = await prisma.cart.findFirst({
            where: { user_id: input.userId },
            include: { items: { include: { product: { select: { id: true, name: true, price: true } } } } },
          });
          if (cart) contextData.activeCart = cart;
        }
      }
    } catch {
      // Best-effort context gathering; never fail the assistant due to context errors
    }

    // Generate response
    let responseText: string;
    let generated = false;

    if (llmProvider) {
      try {
        responseText = await llmProvider({
          message: input.message,
          intent,
          conversationHistory: history.map((m) => ({ role: m.role, content: m.content })),
          context: {
            role: session.role,
            contextType: session.context_type,
            userId: input.userId,
            ...(contextData.recentOrders ? { recentOrders: contextData.recentOrders as never[] } : {}),
            ...(contextData.activeCart ? { activeCart: contextData.activeCart } : {}),
          },
        });
        generated = true;
      } catch {
        responseText = generateDeterministicResponse(input.message, intent, {
          role: session.role,
          contextType: session.context_type,
          userId: input.userId,
        });
      }
    } else {
      responseText = generateDeterministicResponse(input.message, intent, {
        role: session.role,
        contextType: session.context_type,
        userId: input.userId,
      });
    }

    // Save assistant message
    const assistantMessage = await prisma.aiCommerceAssistantMessage.create({
      data: withTenantId({
        session_id: input.sessionId,
        role: 'ASSISTANT',
        content: responseText,
        metadata: {
          intent: intent.intent,
          confidence: intent.confidence,
          generated,
          context_count: Object.keys(contextData).length,
        } as never,
      }) as never,
    });

    // Update session status and timestamp
    await prisma.aiCommerceAssistantSession.update({
      where: { id: input.sessionId },
      data: { updated_at: new Date() },
    });

    return {
      userMessage,
      assistantMessage,
      intent,
      generated,
    };
  });
}

export async function listMessages(sessionId: number, userId: number, query: { page?: number; limit?: number }) {
  return withTenantContext(aiCommerceAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const session = await prisma.aiCommerceAssistantSession.findUnique({ where: { id: sessionId } });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Session not found');
    if (session.user_id !== userId) throw createError(403, 'FORBIDDEN', 'You do not have access to this session');

    const { page, limit, skip } = getPagination(query);
    const where = { session_id: sessionId };
    const [items, total] = await Promise.all([
      prisma.aiCommerceAssistantMessage.findMany({
        where,
        orderBy: { created_at: 'asc' },
        skip,
        take: limit,
      }),
      prisma.aiCommerceAssistantMessage.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

// ---- Feedback ----

export async function submitFeedback(input: {
  sessionId: number;
  messageId: number;
  userId: number;
  rating: number;
  comment?: string;
}) {
  return withTenantContext(getServiceContext('aiCommerceAssistant.service'), async (dbtx) => {
    const prisma = dbtx;
    const session = await prisma.aiCommerceAssistantSession.findUnique({ where: { id: input.sessionId } });
    if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Session not found');
    if (session.user_id !== input.userId) throw createError(403, 'FORBIDDEN', 'You do not have access to this session');

    return prisma.aiCommerceAssistantFeedback.create({
      data: withTenantId({
        session_id: input.sessionId,
        message_id: input.messageId,
        rating: input.rating,
        comment: input.comment,
      }) as never,
    });
  });
}

// ---- Admin ----

export async function adminListSessions(query: {
  page?: number;
  limit?: number;
  status?: string;
  userId?: number;
}) {
  return withTenantContext(aiCommerceAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.userId) where.user_id = query.userId;

    const [items, total] = await Promise.all([
      prisma.aiCommerceAssistantSession.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, first_name: true, last_name: true } },
          messages: { orderBy: { created_at: 'desc' }, take: 1 },
          _count: { select: { messages: true } },
        },
        orderBy: { updated_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.aiCommerceAssistantSession.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function adminGetSession(sessionId: number) {
  return withTenantContext(aiCommerceAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiCommerceAssistantSession.findUnique({
      where: { id: sessionId },
      include: {
        user: { select: { id: true, email: true, first_name: true, last_name: true } },
        messages: { orderBy: { created_at: 'asc' } },
        feedback: true,
      },
    });
  });
}