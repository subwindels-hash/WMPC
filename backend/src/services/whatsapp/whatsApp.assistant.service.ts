import { withTenantId } from '../../config/database.js';
/**
 * WMPC WhatsApp Commerce Channel — AI shopping assistant.
 *
 * Reuses the existing WMPC AI customer-care + search + commerce services. It
 * understands customer intent (search, image/voice search, cart, checkout,
 * payment, order tracking, support) and returns a `WhatsAppReply` that the
 * webhook engine sends through the Meta gateway. Commerce facts (prices,
 * availability, totals) always come from authoritative WMPC services.
 *
 * The assistant is built by `createAssistant(deps)` so the full flow can be
 * exercised end-to-end in tests with injected adapters.
 */
import {
  classifyIntent,
  formatCartSummary,
  formatMoney,
  formatOrderStatus,
  formatPaymentRequest,
  formatProductListing,
  resolveProductImage,
  trimText,
} from './whatsApp.utils.js';
import { WHATSAPP_ANALYTICS } from './whatsApp.constants.js';

// ---------------------------------------------------------------------------
// Reply model (rendered + sent by the webhook engine, not by the assistant)
// ---------------------------------------------------------------------------
export interface WhatsAppReplyMessage {
  kind: 'text' | 'media' | 'template' | 'interactive_button';
  text?: string;
  link?: string;
  mediaType?: 'image' | 'audio';
  caption?: string;
  templateName?: string;
  params?: string[];
  buttonText?: string;
  buttonUrl?: string;
}

export interface WhatsAppReply {
  messages: WhatsAppReplyMessage[];
  intent?: string;
  aiResolved?: boolean;
  escalateToHuman?: boolean;
}

export interface CareContext {
  conversationId: number;
  history: Array<{ from: string; text: string }>;
}

/** Commerce/communication adapters the assistant depends on (injectable). */
export interface WhatsAppAssistantDeps {
  searchProducts: (message: string, opts?: { limit?: number }) => Promise<{ items: Array<Record<string, any>> }>;
  imageSearch: (buffer: Buffer, opts?: { limit?: number }) => Promise<Array<Record<string, any>>>;
  voiceSearch: (audioBase64: string, language?: string) => Promise<{ transcript: string; query: string }>;
  assistantSearch: (query: string, opts?: { limit?: number }) => Promise<{
    query: string;
    matches: Array<{ product_id: number; name: string; price: string; currency: string; average_rating: number; rating_count: number; sales_count: number; image?: string | null; score: number; reason: string }>;
    total: number;
  }>;
  getProduct: (productId: number) => Promise<Record<string, any> | null>;
  addToCart: (waId: string, productId: number, quantity: number) => Promise<{ items: Array<Record<string, any>> }>;
  getCart: (waId: string) => Promise<{ cart: any }>;
  checkout: (waId: string, input: { shippingAddress?: any; notes?: string; currency?: string }) => Promise<{
    orders: Array<{ order: Record<string, any>; intent: Record<string, any> | null }>;
    total: number;
  }>;
  initiatePayment: (waId: string, input: { checkout?: any }) => Promise<{
    total: number;
    currency: string;
    link: string;
    orderRefs: string[];
  }>;
  trackOrder: (waId: string, orderNumber?: string) => Promise<Record<string, any>>;
  identity: {
    resolveOrCreateIdentity: (waId: string) => Promise<{ waId: string; userId: number; provisional: boolean; verified: boolean }>;
    requireVerifiedIdentity: (waId: string) => Promise<number>;
  };
  care: {
    getOrCreateContext: (waId: string) => Promise<CareContext>;
    append: (conversationId: number, message: { from: string; text: string; intent?: string }) => Promise<void>;
    route: (message: string) => Promise<{ department: string; confidence: number; reasons: string[] }>;
    escalate: (conversationId: number | undefined, reason: string, history: Array<{ from: string; text: string }>) => Promise<void>;
  };
  notifyVendor: (order: Record<string, any>) => Promise<void>;
  trackAnalytics: (eventType: string, metadata?: Record<string, unknown>, userId?: number | null) => Promise<void>;
}

const WELCOME = `👋 Welcome to WMPC on WhatsApp!
I can help you shop the WMPC marketplace:
• "Show me red sneakers under ₦50,000" — search
• "Recommend a good headset" — AI assistant
• Send a photo — find similar products
• Send a voice note — search by voice
• "Add it to my cart" — manage your cart
• "Checkout" — pay securely
• "Where is my order?" — track orders
Type "menu" anytime, or "agent" to talk to a human.`;

function menu(): WhatsAppReplyMessage[] {
  return [
    {
      kind: 'text',
      text:
        'WMPC WhatsApp Menu:\n\n' +
        '🛍️ Search — describe a product\n' +
        '✨ AI assistant — "recommend a laptop"\n' +
        '📷 Image search — send a photo\n' +
        '🎙️ Voice search — send a voice note\n' +
        '🛒 View cart — "show my cart"\n' +
        '💳 Checkout & Pay — "checkout"\n' +
        '📦 Track order — "where is my order"\n' +
        '🆘 Support — "I need help"\n' +
        '👤 Human agent — "agent"',
    },
  ];
}

export function createAssistant(deps: WhatsAppAssistantDeps) {
  /** Record intent + escalate/failure analytics; never throws. */
  async function track(eventType: string, metadata?: Record<string, unknown>, userId?: number | null) {
    try {
      await deps.trackAnalytics(eventType, metadata, userId);
    } catch {
      /* non-fatal */
    }
  }

  async function buildSearchReply(waId: string, query: string, mode: 'text' | 'voice' | 'image') {
    const eventType =
      mode === 'voice'
        ? WHATSAPP_ANALYTICS.voiceSearch
        : mode === 'image'
          ? WHATSAPP_ANALYTICS.imageSearch
          : WHATSAPP_ANALYTICS.productSearch;
    const messages: WhatsAppReplyMessage[] = [];

    if (mode === 'voice') {
      messages.push({ kind: 'text', text: `I understood: "${query}". Searching WMPC…` });
    } else if (mode === 'image') {
      messages.push({ kind: 'text', text: 'Here are similar products on WMPC.' });
    }

    const items = (await deps.searchProducts(query, { limit: 8 })).items;
    const identity = await deps.identity.resolveOrCreateIdentity(waId);
    await track(eventType, { query, results: items.length, mode }, identity.userId);

    if (!items.length) {
      messages.push({ kind: 'text', text: `I couldn't find anything for "${query}". Try different keywords or a lower price.` });
      return { messages, intent: 'SEARCH', aiResolved: true };
    }
    messages.push({ kind: 'text', text: `I found ${items.length} product(s) on WMPC.` });
    for (const p of items.slice(0, 5)) {
      const img = resolveProductImage(p.images);
      if (img) messages.push({ kind: 'media', mediaType: 'image', link: img, caption: `${p.name}` });
      messages.push({ kind: 'text', text: formatProductListing(p) });
    }
    return { messages, intent: 'SEARCH', aiResolved: true };
  }

  async function buildCartReply(waId: string): Promise<WhatsAppReply> {
    const { cart } = await deps.getCart(waId);
    await track(WHATSAPP_ANALYTICS.viewCart, { items: (cart.items ?? []).length });
    return {
      messages: [{ kind: 'text', text: formatCartSummary(cart) }],
      intent: 'VIEW_CART',
      aiResolved: true,
    };
  }

  async function buildCheckoutReply(waId: string): Promise<WhatsAppReply> {
    await deps.identity.requireVerifiedIdentity(waId); // sensitive → verified only
    const checkout = await deps.checkout(waId, {});
    await track(WHATSAPP_ANALYTICS.checkoutStart, { orders: checkout.orders.length, total: checkout.total });
    const payment = await deps.initiatePayment(waId, { checkout });
    const text = formatPaymentRequest({
      currency: payment.currency,
      subtotal: payment.total,
      total: payment.total,
      link: payment.link,
    });
    return {
      messages: [
        { kind: 'text', text: `Your WMPC total is ${payment.currency}.` },
        { kind: 'text', text },
        { kind: 'interactive_button', buttonText: 'Pay Now', buttonUrl: payment.link },
      ],
      intent: 'CHECKOUT',
      aiResolved: true,
    };
  }

  async function buildPayReply(waId: string): Promise<WhatsAppReply> {
    // If a checkout isn't already in progress, build from current cart.
    await deps.identity.requireVerifiedIdentity(waId);
    const payment = await deps.initiatePayment(waId, {});
    await track(WHATSAPP_ANALYTICS.paymentAttempt, { total: payment.total });
    const text = formatPaymentRequest({ currency: payment.currency, subtotal: payment.total, total: payment.total, link: payment.link });
    return {
      messages: [
        { kind: 'text', text },
        { kind: 'interactive_button', buttonText: 'Pay Now', buttonUrl: payment.link },
      ],
      intent: 'PAY',
      aiResolved: true,
    };
  }

  async function buildTrackReply(waId: string, orderNumber?: string): Promise<WhatsAppReply> {
    const order = await deps.trackOrder(waId, orderNumber);
    await track(WHATSAPP_ANALYTICS.orderTracked, { order: order.order_number ?? order.id });
    return { messages: [{ kind: 'text', text: formatOrderStatus(order) }], intent: 'TRACK_ORDER', aiResolved: true };
  }

  async function buildSupportReply(waId: string, message: string): Promise<WhatsAppReply> {
    const ctx = await deps.care.getOrCreateContext(waId);
    await deps.care.append(ctx.conversationId, { from: waId, text: message, intent: 'CUSTOMER_SUPPORT' });
    const routed = await deps.care.route(message);
    await track(WHATSAPP_ANALYTICS.support, { department: routed.department, confidence: routed.confidence });
    const reply: WhatsAppReply = {
      messages: [
        {
          kind: 'text',
          text: `I've opened a support case (${routed.department.toLowerCase()}) for you. A WMPC support specialist will follow up. Type "agent" to reach a human now.`,
        },
      ],
      intent: 'CUSTOMER_SUPPORT',
      aiResolved: true,
    };
    if (routed.confidence < 0.5) {
      await deps.care.escalate(ctx.conversationId, 'LOW_CONFIDENCE', ctx.history);
      reply.escalateToHuman = true;
      reply.messages.push({ kind: 'text', text: 'Escalating to a human agent — the full conversation is attached.' });
    }
    return reply;
  }

  async function buildHumanReply(waId: string): Promise<WhatsAppReply> {
    const ctx = await deps.care.getOrCreateContext(waId);
    await deps.care.escalate(ctx.conversationId, 'HUMAN_REQUESTED', ctx.history);
    await track(WHATSAPP_ANALYTICS.escalation, {});
    return {
      messages: [{ kind: 'text', text: 'A human agent has been notified. The full conversation history is available to them.' }],
      intent: 'HUMAN',
      aiResolved: false,
      escalateToHuman: true,
    };
  }

  async function handleAddToCart(waId: string, message: string, lastProductId?: number): Promise<WhatsAppReply> {
    const match = message.match(/\b(\d+)\b/);
    const productId = lastProductId ?? (match ? Number(match[1]) : null);
    if (!productId) {
      return { messages: [{ kind: 'text', text: 'Which product? Send its number (e.g. "Add product 7") or share the product page.' }], intent: 'ADD_TO_CART', aiResolved: true };
    }
    await deps.addToCart(waId, productId, 1);
    await track(WHATSAPP_ANALYTICS.addToCart, { productId });
    const { cart } = await deps.getCart(waId);
    return { messages: [{ kind: 'text', text: `Added to your cart.\n${formatCartSummary(cart)}` }], intent: 'ADD_TO_CART', aiResolved: true };
  }

  /** Session 36 Module 4 (§19) — natural-language discovery via the SAME §18
   *  assistant engine (scored REAL products + reasons). */
  async function buildAssistantReply(waId: string, message: string): Promise<WhatsAppReply> {
    const query = message.replace(/^(recommend|suggest)\s*/i, '').trim();
    const result = await deps.assistantSearch(query, { limit: 5 });
    await track(WHATSAPP_ANALYTICS.assistantSearch, { query, mode: 'assistant', matches: result.total }, (await deps.identity.resolveOrCreateIdentity(waId)).userId);
    const messages: WhatsAppReplyMessage[] = [];
    if (!result.matches.length) {
      messages.push({ kind: 'text', text: `I couldn't match "${query}" to any real product. Try rephrasing or asking for a category.` });
      return { messages, intent: 'AI_ASSISTANT', aiResolved: true };
    }
    messages.push({ kind: 'text', text: `✨ AI assistant — ${result.total} real product(s) matched "${query}"` });
    for (const m of result.matches) {
      if (m.image) messages.push({ kind: 'media', mediaType: 'image', link: m.image, caption: m.name });
      messages.push({ kind: 'text', text: `🛍️ ${m.name}\n💰 ${formatMoney(Number(m.price), m.currency ?? 'NGN')}\n🎯 ${m.reason}` });
    }
    return { messages, intent: 'AI_ASSISTANT', aiResolved: true };
  }

  /** Main entry: process one inbound WhatsApp message into a reply. */
  async function handleInbound(input: {
    waId: string;
    text?: string;
    mediaType?: 'image' | 'audio';
    mediaBuffer?: Buffer;
    audioBase64?: string;
    language?: string;
    lastProductId?: number;
  }): Promise<WhatsAppReply> {
    const { waId, text = '', mediaType, mediaBuffer, audioBase64, language } = input;
    const identity = await deps.identity.resolveOrCreateIdentity(waId);
    await track(WHATSAPP_ANALYTICS.conversation, { mediaType }, identity.userId);

    // Image inbound → lookalike search through the WMPC vision pipeline.
    if (mediaType === 'image' && mediaBuffer) {
      await track(WHATSAPP_ANALYTICS.imageSearch, {}, identity.userId);
      const candidates = await deps.imageSearch(mediaBuffer, { limit: 5 });
      const messages: WhatsAppReplyMessage[] = [{ kind: 'text', text: 'Here are similar/matching products on WMPC (not an exact-match guarantee).' }];
      for (const c of candidates) {
        const p = c.product ?? c;
        const img = resolveProductImage(p.images ?? p.image_url);
        if (img) messages.push({ kind: 'media', mediaType: 'image', link: img, caption: p.name ?? 'Similar product' });
        messages.push({ kind: 'text', text: formatProductListing(p) });
      }
      if (!candidates.length) messages.push({ kind: 'text', text: 'No similar products found. Try a different photo.' });
      return { messages, intent: 'IMAGE_SEARCH', aiResolved: true };
    }

    // Voice inbound → STT → AI understanding → WMPC search.
    if (mediaType === 'audio' && audioBase64) {
      const { transcript, query } = await deps.voiceSearch(audioBase64, language);
      const messages: WhatsAppReplyMessage[] = [{ kind: 'text', text: `Voice understood: "${transcript}"` }];
      const result = await deps.searchProducts(query || transcript, { limit: 5 });
      await track(WHATSAPP_ANALYTICS.voiceSearch, { transcript, results: result.items.length }, identity.userId);
      if (!result.items.length) {
        messages.push({ kind: 'text', text: `No products found for "${transcript}".` });
        return { messages, intent: 'VOICE_SEARCH', aiResolved: true };
      }
      messages.push({ kind: 'text', text: `I found ${result.items.length} product(s) on WMPC.` });
      for (const p of result.items.slice(0, 5)) {
        const img = resolveProductImage(p.images);
        if (img) messages.push({ kind: 'media', mediaType: 'image', link: img, caption: p.name });
        messages.push({ kind: 'text', text: formatProductListing(p) });
      }
      return { messages, intent: 'VOICE_SEARCH', aiResolved: true };
    }

    // Text intent.
    const intent = classifyIntent(text);
    switch (intent) {
      case 'HELLO':
        return { messages: [{ kind: 'text', text: WELCOME }], intent, aiResolved: true };
      case 'MENU':
        return { messages: menu(), intent, aiResolved: true };
      case 'AI_ASSISTANT':
        return buildAssistantReply(waId, text);
      case 'VIEW_CART':
        return buildCartReply(waId);
      case 'CHECKOUT':
        return buildCheckoutReply(waId);
      case 'PAY':
        return buildPayReply(waId);
      case 'TRACK_ORDER': {
        const orderMatch = text.match(/#?([A-Za-z]*[-]?\d{3,})/i);
        return buildTrackReply(waId, orderMatch ? orderMatch[1] : undefined);
      }
      case 'HUMAN':
        return buildHumanReply(waId);
      case 'CUSTOMER_SUPPORT':
        return buildSupportReply(waId, text);
      case 'ADD_TO_CART':
        return handleAddToCart(waId, text, input.lastProductId);
      case 'PRODUCT_DETAILS': {
        const match = text.match(/\b(\d{2,})\b/);
        if (!match) return { messages: [{ kind: 'text', text: 'Share a product number and I will pull up its details.' }], intent, aiResolved: true };
        const p = await deps.getProduct(Number(match[1]));
        if (!p) return { messages: [{ kind: 'text', text: 'Product not found.' }], intent, aiResolved: true };
        const img = resolveProductImage(p.images);
        const msgs: WhatsAppReplyMessage[] = [];
        if (img) msgs.push({ kind: 'media', mediaType: 'image', link: img, caption: p.name });
        msgs.push({ kind: 'text', text: formatProductListing(p) });
        msgs.push({ kind: 'text', text: trimText(`Details: ${p.description ?? ''} | Stock: ${p.stock ?? 0}`, 600) });
        return { messages: msgs, intent, aiResolved: true };
      }
      case 'SEARCH':
      default:
        return buildSearchReply(waId, text, 'text');
    }
  }

  return { handleInbound };
}

/** Wire the real WMPC services into the assistant. */
export async function createRealAssistant(): Promise<ReturnType<typeof createAssistant>> {
  const { searchWmpcProducts, imageSearchWmpc, voiceSearchWmpc, assistantSearchWmpc, getWmpcProduct, addToWmpcCart, getWmpcCart, checkoutWmpc, initiateWhatsAppPayment, trackWmpcOrder } =
    await import('./whatsApp.shopping.service.js');
  const identity = await import('./whatsApp.identity.service.js');
  const analytics = await import('./whatsApp.analytics.service.js');
  const care = await import('./whatsApp.care.service.js');
  const { notifyVendor } = await import('./whatsApp.care.service.js');

  return createAssistant({
    searchProducts: searchWmpcProducts,
    imageSearch: imageSearchWmpc,
    voiceSearch: voiceSearchWmpc,
    assistantSearch: assistantSearchWmpc,
    getProduct: getWmpcProduct,
    addToCart: addToWmpcCart,
    getCart: getWmpcCart,
    checkout: checkoutWmpc,
    initiatePayment: initiateWhatsAppPayment,
    trackOrder: trackWmpcOrder,
    identity: {
      resolveOrCreateIdentity: identity.resolveOrCreateIdentity,
      requireVerifiedIdentity: identity.requireVerifiedIdentity,
    },
    care: {
      getOrCreateContext: care.getOrCreateContext,
      append: care.appendCareMessage,
      route: care.routeMessage,
      escalate: care.escalateConversation,
    },
    notifyVendor,
    trackAnalytics: analytics.trackWhatsAppEvent,
  });
}
