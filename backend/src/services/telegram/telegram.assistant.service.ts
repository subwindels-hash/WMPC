/**
 * WMPC Telegram Commerce Channel — AI shopping assistant.
 *
 * Reuses the existing WMPC AI customer-care + search + commerce services. It
 * understands customer intent (search, image/voice search, cart, checkout,
 * payment, order tracking, support, account linking) and returns a
 * `TelegramReply` that the webhook engine sends through the Bot API gateway.
 * Commerce facts (prices, availability, totals) always come from authoritative
 * WMPC services — never invented.
 *
 * The assistant is built by `createAssistant(deps)` so the full flow can be
 * exercised end-to-end in tests with injected adapters.
 */
import {
  classifyIntent,
  formatCartSummary,
  formatOrderStatus,
  formatPaymentRequest,
  formatProductListing,
  formatWelcomeMessage,
  mainMenuKeyboard,
  parseDeepLinkPayload,
  productActionKeyboard,
  resolveProductImage,
  trimText,
} from './telegram.utils.js';
import { TELEGRAM_ANALYTICS } from './telegram.constants.js';

// ---------------------------------------------------------------------------
// Reply model (rendered + sent by the webhook engine, not by the assistant)
// ---------------------------------------------------------------------------
export interface TelegramReplyMessage {
  kind: 'text' | 'photo' | 'inline_keyboard' | 'answer_callback' | 'answer_inline' | 'answer_pre_checkout';
  text?: string;
  photoUrl?: string;
  caption?: string;
  keyboard?: Array<Array<{ text: string; callback_data?: string; url?: string; web_app?: { url: string } }>>;
  callbackQueryId?: string;
  callbackText?: string;
  showAlert?: boolean;
  inlineQueryId?: string;
  inlineResults?: Array<Record<string, unknown>>;
  preCheckoutQueryId?: string;
  preCheckoutOk?: boolean;
  preCheckoutError?: string;
}

export interface TelegramReply {
  messages: TelegramReplyMessage[];
  intent?: string;
  aiResolved?: boolean;
  escalateToHuman?: boolean;
}

/**
 * Normalized inbound shape handed to the assistant by the webhook engine.
 *
 * Declared once here and reused by `handleInbound` and by the webhook's
 * `WebhookDeps` + `buildAssistantInput`. The builder previously had no return
 * annotation, so TypeScript inferred a *union* of the nine per-update-kind
 * object literals it returns; reading a discriminating field such as
 * `inlineQueryId` off that union failed to compile (TS2339) because the field
 * is absent from the other members. A single optional-field type collapses the
 * union and stops the three declaration sites from drifting apart.
 */
export interface TelegramAssistantInput {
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
}

export interface CareContext {
  conversationId: number;
  history: Array<{ from: string; text: string }>;
}

/** Commerce/communication adapters the assistant depends on (injectable). */
export interface TelegramAssistantDeps {
  searchProducts: (message: string, opts?: { limit?: number }) => Promise<{ items: Array<Record<string, any>> }>;
  imageSearch: (buffer: Buffer, opts?: { limit?: number }) => Promise<Array<Record<string, any>>>;
  voiceSearch: (audioBase64: string, language?: string) => Promise<{ transcript: string; query: string }>;
  assistantSearch: (query: string, opts?: { limit?: number }) => Promise<{
    query: string;
    matches: Array<{ product_id: number; name: string; price: string; currency: string; average_rating: number; rating_count: number; sales_count: number; image?: string | null; score: number; reason: string }>;
    total: number;
  }>;
  getProduct: (productId: number) => Promise<Record<string, any> | null>;
  addToCart: (telegramUserId: string, productId: number, quantity: number) => Promise<{ items: Array<Record<string, any>> }>;
  removeFromCart?: (telegramUserId: string, productId: number) => Promise<{ items: Array<Record<string, any>> }>;
  getCart: (telegramUserId: string) => Promise<{ cart: any }>;
  checkout: (
    telegramUserId: string,
    input: { shippingAddress?: any; notes?: string; currency?: string }
  ) => Promise<{
    orders: Array<{ order: Record<string, any>; intent: Record<string, any> | null }>;
    total: number;
  }>;
  initiatePayment: (
    telegramUserId: string,
    input: { checkout?: any }
  ) => Promise<{
    total: number;
    currency: string;
    link: string;
    orderRefs: string[];
  }>;
  trackOrder: (telegramUserId: string, orderNumber?: string) => Promise<Record<string, any>>;
  inlineSearch?: (query: string, opts?: { limit?: number }) => Promise<Array<Record<string, unknown>>>;
  identity: {
    resolveOrCreateIdentity: (
      telegramUserId: string,
      meta?: { firstName?: string; username?: string; chatId?: string }
    ) => Promise<{ telegramUserId: string; userId: number; provisional: boolean; verified: boolean }>;
    requireVerifiedIdentity: (telegramUserId: string) => Promise<number>;
    createAccountLinkChallenge: (telegramUserId: string) => Promise<{
      challengeId: string;
      expiresInSeconds: number;
      instructions: string;
    }>;
    getLinkedAccount: (telegramUserId: string) => Promise<{
      linked: boolean;
      provisional: boolean;
      verified: boolean;
      userId?: number;
      emailMasked?: string;
    }>;
    unlinkIdentity?: (telegramUserId: string, userId: number) => Promise<void>;
  };
  care: {
    getOrCreateContext: (telegramUserId: string) => Promise<CareContext>;
    append: (conversationId: number, message: { from: string; text: string; intent?: string }) => Promise<void>;
    route: (message: string) => Promise<{ department: string; confidence: number; reasons: string[] }>;
    escalate: (
      conversationId: number | undefined,
      reason: string,
      history: Array<{ from: string; text: string }>
    ) => Promise<void>;
  };
  notifyVendor: (order: Record<string, any>) => Promise<void>;
  trackAnalytics: (eventType: string, metadata?: Record<string, unknown>, userId?: number | null) => Promise<void>;
  getConfig?: () => Promise<{
    botDisplayName?: string;
    miniAppUrl?: string;
    features: Record<string, boolean>;
  }>;
}

function menuMessages(miniAppUrl?: string): TelegramReplyMessage[] {
  const keyboard = mainMenuKeyboard();
  if (miniAppUrl) {
    keyboard.push([{ text: '📱 Open Mini App', web_app: { url: miniAppUrl } } as any]);
  }
  return [
    {
      kind: 'inline_keyboard',
      text:
        'WMPC Telegram Menu:\n\n' +
        '🛍 Search — describe a product\n' +
        '📸 Image search — send a photo\n' +
        '🎤 Voice search — send a voice note\n' +
        '🛒 View cart — /cart\n' +
        '💳 Checkout & Pay — /checkout\n' +
        '📦 Track order — /orders\n' +
        '🔗 Link account — /link\n' +
        '🆘 Support — type "support" or "agent"',
      keyboard,
    },
  ];
}

export function createAssistant(deps: TelegramAssistantDeps) {
  async function track(eventType: string, metadata?: Record<string, unknown>, userId?: number | null) {
    try {
      await deps.trackAnalytics(eventType, metadata, userId);
    } catch {
      /* non-fatal */
    }
  }

  async function cfg() {
    try {
      return (await deps.getConfig?.()) ?? { features: {} as Record<string, boolean> };
    } catch {
      return { features: {} as Record<string, boolean> };
    }
  }

  async function buildSearchReply(telegramUserId: string, query: string, mode: 'text' | 'voice' | 'image') {
    const eventType =
      mode === 'voice'
        ? TELEGRAM_ANALYTICS.voiceSearch
        : mode === 'image'
          ? TELEGRAM_ANALYTICS.imageSearch
          : TELEGRAM_ANALYTICS.productSearch;
    const messages: TelegramReplyMessage[] = [];

    if (mode === 'voice') {
      messages.push({ kind: 'text', text: `I understood: "${query}". Searching WMPC…` });
    } else if (mode === 'image') {
      messages.push({ kind: 'text', text: 'Here are similar products on WMPC.' });
    }

    const result = await deps.searchProducts(query, { limit: 8 });
    const items = result.items ?? [];
    const identity = await deps.identity.resolveOrCreateIdentity(telegramUserId);
    await track(eventType, { query, results: items.length, mode }, identity.userId);

    if (!items.length) {
      messages.push({
        kind: 'text',
        text: `I couldn't find anything for "${query}". Try different keywords or a lower price.`,
      });
      return { messages, intent: 'SEARCH', aiResolved: true };
    }
    messages.push({ kind: 'text', text: `I found ${items.length} product(s) on WMPC.` });
    for (const p of items.slice(0, 5)) {
      const img = resolveProductImage(p.images);
      const listing = formatProductListing(p);
      const kb = p.id ? productActionKeyboard(Number(p.id)) : undefined;
      if (img) {
        messages.push({
          kind: 'photo',
          photoUrl: img,
          caption: listing.slice(0, 1024),
          keyboard: kb,
        });
      } else {
        messages.push({ kind: 'inline_keyboard', text: listing, keyboard: kb });
      }
    }
    return { messages, intent: 'SEARCH', aiResolved: true };
  }

  async function buildCartReply(telegramUserId: string): Promise<TelegramReply> {
    const { cart } = await deps.getCart(telegramUserId);
    await track(TELEGRAM_ANALYTICS.viewCart, { items: (cart.items ?? []).length });
    const total = Number(cart.total ?? 0);
    // Derive total from items if cart.total is missing
    const derived =
      total ||
      (cart.items ?? []).reduce(
        (s: number, it: any) => s + Number(it.unitPrice ?? it.unit_price ?? 0) * Number(it.quantity ?? 1),
        0
      );
    return {
      messages: [
        {
          kind: 'inline_keyboard',
          text: formatCartSummary({ ...cart, total: derived }),
          keyboard: [
            [
              { text: '💳 Checkout', callback_data: 'menu:checkout' },
              { text: '🛍 Keep shopping', callback_data: 'menu:shop' },
            ],
          ],
        },
      ],
      intent: 'VIEW_CART',
      aiResolved: true,
    };
  }

  async function buildCheckoutReply(telegramUserId: string): Promise<TelegramReply> {
    const c = await cfg();
    if (c.features.checkout === false) {
      return {
        messages: [{ kind: 'text', text: 'Telegram checkout is currently disabled by Super Admin.' }],
        intent: 'CHECKOUT',
        aiResolved: true,
      };
    }
    await deps.identity.requireVerifiedIdentity(telegramUserId);
    const checkout = await deps.checkout(telegramUserId, {});
    await track(TELEGRAM_ANALYTICS.checkoutStart, { orders: checkout.orders.length, total: checkout.total });
    for (const o of checkout.orders) {
      try {
        await deps.notifyVendor(o.order);
        await track(TELEGRAM_ANALYTICS.orderCreated, {
          order: o.order.order_number,
          total: o.order.total_amount,
        });
      } catch {
        /* non-fatal */
      }
    }
    const payment = await deps.initiatePayment(telegramUserId, { checkout });
    const text = formatPaymentRequest({
      currency: payment.currency,
      subtotal: payment.total,
      total: payment.total,
      link: payment.link,
    });
    const orderLines = checkout.orders
      .map((o) => `📦 Order #${o.order.order_number ?? o.order.id}`)
      .join('\n');
    return {
      messages: [
        {
          kind: 'text',
          text: `✅ Checkout complete.\n${orderLines}\n\nPayment successful path begins after you pay securely below. Vendor will be notified once WMPC verifies payment.`,
        },
        {
          kind: 'inline_keyboard',
          text,
          keyboard: [[{ text: '🔒 Pay Securely', url: payment.link }]],
        },
      ],
      intent: 'CHECKOUT',
      aiResolved: true,
    };
  }

  async function buildPayReply(telegramUserId: string): Promise<TelegramReply> {
    await deps.identity.requireVerifiedIdentity(telegramUserId);
    const payment = await deps.initiatePayment(telegramUserId, {});
    await track(TELEGRAM_ANALYTICS.paymentAttempt, { total: payment.total });
    const text = formatPaymentRequest({
      currency: payment.currency,
      subtotal: payment.total,
      total: payment.total,
      link: payment.link,
    });
    return {
      messages: [
        {
          kind: 'inline_keyboard',
          text,
          keyboard: [[{ text: '🔒 Pay Securely', url: payment.link }]],
        },
      ],
      intent: 'PAY',
      aiResolved: true,
    };
  }

  async function buildTrackReply(telegramUserId: string, orderNumber?: string): Promise<TelegramReply> {
    const order = await deps.trackOrder(telegramUserId, orderNumber);
    await track(TELEGRAM_ANALYTICS.orderTracked, { order: order.order_number ?? order.id });
    return {
      messages: [
        {
          kind: 'inline_keyboard',
          text: formatOrderStatus(order),
          keyboard: [
            [
              { text: '📦 Track again', callback_data: 'menu:orders' },
              { text: '💬 Support', callback_data: 'menu:support' },
            ],
          ],
        },
      ],
      intent: 'TRACK_ORDER',
      aiResolved: true,
    };
  }

  async function buildSupportReply(telegramUserId: string, message: string): Promise<TelegramReply> {
    const ctx = await deps.care.getOrCreateContext(telegramUserId);
    await deps.care.append(ctx.conversationId, { from: telegramUserId, text: message, intent: 'CUSTOMER_SUPPORT' });
    const routed = await deps.care.route(message);
    await track(TELEGRAM_ANALYTICS.support, { department: routed.department, confidence: routed.confidence });
    const reply: TelegramReply = {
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
      reply.messages.push({
        kind: 'text',
        text: 'Escalating to a human agent — the full conversation is attached.',
      });
    }
    return reply;
  }

  async function buildHumanReply(telegramUserId: string): Promise<TelegramReply> {
    const ctx = await deps.care.getOrCreateContext(telegramUserId);
    await deps.care.escalate(ctx.conversationId, 'HUMAN_REQUESTED', ctx.history);
    await track(TELEGRAM_ANALYTICS.escalation, {});
    return {
      messages: [
        {
          kind: 'text',
          text: 'A human agent has been notified. The full conversation history is available to them.',
        },
      ],
      intent: 'HUMAN',
      aiResolved: false,
      escalateToHuman: true,
    };
  }

  async function handleAddToCart(
    telegramUserId: string,
    message: string,
    lastProductId?: number
  ): Promise<TelegramReply> {
    const match = message.match(/\b(\d+)\b/);
    const productId = lastProductId ?? (match ? Number(match[1]) : null);
    if (!productId) {
      return {
        messages: [
          {
            kind: 'text',
            text: 'Which product? Send its number (e.g. "Add product 7") or tap Add to Cart on a listing.',
          },
        ],
        intent: 'ADD_TO_CART',
        aiResolved: true,
      };
    }
    await deps.addToCart(telegramUserId, productId, 1);
    await track(TELEGRAM_ANALYTICS.addToCart, { productId });
    const { cart } = await deps.getCart(telegramUserId);
    const derived = (cart.items ?? []).reduce(
      (s: number, it: any) => s + Number(it.unitPrice ?? it.unit_price ?? 0) * Number(it.quantity ?? 1),
      0
    );
    return {
      messages: [
        {
          kind: 'inline_keyboard',
          text: `Added to your cart.\n${formatCartSummary({ ...cart, total: Number(cart.total ?? derived) })}`,
          keyboard: [
            [
              { text: '💳 Checkout', callback_data: 'menu:checkout' },
              { text: '🛒 View cart', callback_data: 'menu:cart' },
            ],
          ],
        },
      ],
      intent: 'ADD_TO_CART',
      aiResolved: true,
    };
  }

  async function handleCallback(telegramUserId: string, data: string, callbackQueryId?: string): Promise<TelegramReply> {
    const ack: TelegramReplyMessage[] = callbackQueryId
      ? [{ kind: 'answer_callback', callbackQueryId, callbackText: 'OK' }]
      : [];

    if (data === 'menu:cart' || data === 'menu:view_cart') {
      const r = await buildCartReply(telegramUserId);
      return { ...r, messages: [...ack, ...r.messages] };
    }
    if (data === 'menu:checkout') {
      try {
        const r = await buildCheckoutReply(telegramUserId);
        return { ...r, messages: [...ack, ...r.messages] };
      } catch (e: any) {
        return {
          messages: [
            ...ack,
            {
              kind: 'text',
              text: e?.message?.includes('Verify') || e?.code === 'TELEGRAM_VERIFICATION_REQUIRED'
                ? 'Please link & verify your WMPC account first. Use /link'
                : e?.message ?? 'Checkout unavailable. Please try again.',
            },
          ],
          intent: 'CHECKOUT',
          aiResolved: true,
        };
      }
    }
    if (data === 'menu:orders') {
      try {
        const r = await buildTrackReply(telegramUserId);
        return { ...r, messages: [...ack, ...r.messages] };
      } catch {
        return {
          messages: [...ack, { kind: 'text', text: 'You have no orders yet. Search for products to get started.' }],
          intent: 'TRACK_ORDER',
          aiResolved: true,
        };
      }
    }
    if (data === 'menu:support' || data === 'menu:help') {
      const r = await buildSupportReply(telegramUserId, 'I need help');
      return { ...r, messages: [...ack, ...r.messages] };
    }
    if (data === 'menu:link') {
      const challenge = await deps.identity.createAccountLinkChallenge(telegramUserId);
      return {
        messages: [...ack, { kind: 'text', text: challenge.instructions }],
        intent: 'LINK_ACCOUNT',
        aiResolved: true,
      };
    }
    if (data === 'menu:account') {
      const linked = await deps.identity.getLinkedAccount(telegramUserId);
      const text = linked.linked
        ? `👤 WMPC Account linked\nEmail: ${linked.emailMasked ?? '••••'}\nStatus: Verified ✅`
        : linked.provisional
          ? '👤 Provisional Telegram session (not fully linked).\nUse /link to connect your WMPC account.'
          : '👤 No WMPC account linked yet.\nUse /link to connect.';
      return { messages: [...ack, { kind: 'text', text }], intent: 'ACCOUNT', aiResolved: true };
    }
    if (data === 'menu:wallet') {
      return {
        messages: [
          ...ack,
          {
            kind: 'text',
            text: '💰 WMPC Wallet is available after you link your account. Use /link, then open the Mini App or web app for full wallet details.',
          },
        ],
        intent: 'WALLET',
        aiResolved: true,
      };
    }
    if (data === 'menu:wishlist' || data === 'menu:deals' || data === 'menu:shop' || data === 'menu:search') {
      const prompts: Record<string, string> = {
        'menu:wishlist': '❤️ Send "wishlist" after linking your account, or open the Mini App.',
        'menu:deals': '🔥 Tell me a category (e.g. "phones on sale") and I will search WMPC deals.',
        'menu:shop': '🛍 What are you looking for? e.g. "phones under ₦500,000"',
        'menu:search': '🔎 Type a product description to search the WMPC catalog.',
      };
      return {
        messages: [...ack, { kind: 'text', text: prompts[data] }],
        intent: 'MENU',
        aiResolved: true,
      };
    }
    if (data.startsWith('cart:add:')) {
      const productId = Number(data.split(':')[2]);
      const r = await handleAddToCart(telegramUserId, '', productId);
      return { ...r, messages: [...ack, ...r.messages] };
    }
    if (data.startsWith('cart:buy:')) {
      const productId = Number(data.split(':')[2]);
      await deps.addToCart(telegramUserId, productId, 1);
      try {
        const r = await buildCheckoutReply(telegramUserId);
        return { ...r, messages: [...ack, ...r.messages] };
      } catch (e: any) {
        return {
          messages: [
            ...ack,
            { kind: 'text', text: e?.message ?? 'Unable to buy now. Link your account with /link first.' },
          ],
          intent: 'CHECKOUT',
          aiResolved: true,
        };
      }
    }
    if (data.startsWith('wish:add:')) {
      return {
        messages: [
          ...ack,
          { kind: 'text', text: '❤️ Wishlist is available in the Mini App and web app for your linked WMPC account.' },
        ],
        intent: 'WISHLIST',
        aiResolved: true,
      };
    }
    if (data.startsWith('share:product:')) {
      const productId = data.split(':')[2];
      return {
        messages: [
          ...ack,
          { kind: 'text', text: `Share this product: product_${productId} (forward or use Mini App share).` },
        ],
        intent: 'PRODUCT_DETAILS',
        aiResolved: true,
      };
    }
    if (data.startsWith('ask:product:') || data.startsWith('vendor:view:')) {
      const productId = Number(data.split(':')[2]);
      const p = await deps.getProduct(productId);
      if (!p) {
        return { messages: [...ack, { kind: 'text', text: 'Product not found.' }], intent: 'PRODUCT_DETAILS', aiResolved: true };
      }
      return {
        messages: [
          ...ack,
          {
            kind: 'text',
            text: `${formatProductListing(p)}\n\n${trimText(p.description ?? '', 400)}`,
          },
        ],
        intent: 'PRODUCT_DETAILS',
        aiResolved: true,
      };
    }
    return {
      messages: [...ack, { kind: 'text', text: 'Unknown action. Type /menu for options.' }],
      intent: 'MENU',
      aiResolved: true,
    };
  }

  async function handleDeepLink(telegramUserId: string, startParam: string): Promise<TelegramReply> {
    await track(TELEGRAM_ANALYTICS.deepLink, { startParam });
    const parsed = parseDeepLinkPayload(startParam);
    if (parsed.type === 'product' && parsed.value) {
      const p = await deps.getProduct(Number(parsed.value));
      if (!p) {
        return { messages: [{ kind: 'text', text: 'Product not found or no longer available.' }], intent: 'PRODUCT_DETAILS', aiResolved: true };
      }
      await track(TELEGRAM_ANALYTICS.productView, { productId: p.id });
      const img = resolveProductImage(p.images);
      const listing = formatProductListing(p);
      const kb = productActionKeyboard(Number(p.id));
      const messages: TelegramReplyMessage[] = img
        ? [{ kind: 'photo', photoUrl: img, caption: listing.slice(0, 1024), keyboard: kb }]
        : [{ kind: 'inline_keyboard', text: listing, keyboard: kb }];
      return { messages, intent: 'PRODUCT_DETAILS', aiResolved: true };
    }
    if (parsed.type === 'order' && parsed.value) {
      // Private order info only for the authorized linked user.
      try {
        return await buildTrackReply(telegramUserId, parsed.value);
      } catch {
        return {
          messages: [{ kind: 'text', text: 'Order not found or you are not authorized to view it.' }],
          intent: 'TRACK_ORDER',
          aiResolved: true,
        };
      }
    }
    if (parsed.type === 'link') {
      const challenge = await deps.identity.createAccountLinkChallenge(telegramUserId);
      return { messages: [{ kind: 'text', text: challenge.instructions }], intent: 'LINK_ACCOUNT', aiResolved: true };
    }
    if (parsed.type === 'support') {
      return buildSupportReply(telegramUserId, 'Support deep link');
    }
    if (parsed.type === 'category' && parsed.value) {
      return buildSearchReply(telegramUserId, parsed.value, 'text');
    }
    if (parsed.type === 'referral') {
      return {
        messages: [
          {
            kind: 'text',
            text: `Thanks for joining via referral${parsed.value ? ` (${parsed.value})` : ''}! ${formatWelcomeMessage()}`,
          },
        ],
        intent: 'HELLO',
        aiResolved: true,
      };
    }
    return {
      messages: [{ kind: 'text', text: formatWelcomeMessage() }, ...menuMessages()],
      intent: 'HELLO',
      aiResolved: true,
    };
  }

  /** Main entry: process one inbound Telegram event into a reply. */
  async function handleInbound(input: TelegramAssistantInput): Promise<TelegramReply> {
    const {
      telegramUserId,
      text = '',
      mediaType,
      mediaBuffer,
      audioBase64,
      language,
      callbackData,
      callbackQueryId,
      inlineQuery,
      inlineQueryId,
      startParam,
      preCheckoutQueryId,
    } = input;

    const identity = await deps.identity.resolveOrCreateIdentity(telegramUserId, {
      firstName: input.firstName,
      username: input.username,
      chatId: input.chatId,
    });
    await track(TELEGRAM_ANALYTICS.conversation, { mediaType, hasCallback: Boolean(callbackData) }, identity.userId);

    // Pre-checkout: never auto-approve without WMPC verification path.
    if (preCheckoutQueryId) {
      return {
        messages: [
          {
            kind: 'answer_pre_checkout',
            preCheckoutQueryId,
            // Telegram Payments for physical goods may be answered ok=true only after
            // WMPC validates the payload; default safe path uses secure WMPC link checkout.
            preCheckoutOk: false,
            preCheckoutError: 'Please complete payment via the secure WMPC checkout link.',
          },
        ],
        intent: 'PAY',
        aiResolved: true,
      };
    }

    // Inline query
    if (inlineQueryId != null) {
      const c = await cfg();
      if (c.features.inlineSearch === false) {
        return {
          messages: [{ kind: 'answer_inline', inlineQueryId, inlineResults: [] }],
          intent: 'SEARCH',
          aiResolved: true,
        };
      }
      const results = deps.inlineSearch
        ? await deps.inlineSearch(inlineQuery || '', { limit: 10 })
        : [];
      await track(TELEGRAM_ANALYTICS.inlineSearch, { query: inlineQuery, results: results.length }, identity.userId);
      return {
        messages: [{ kind: 'answer_inline', inlineQueryId, inlineResults: results }],
        intent: 'SEARCH',
        aiResolved: true,
      };
    }

    // Callback buttons
    if (callbackData) {
      return handleCallback(telegramUserId, callbackData, callbackQueryId);
    }

    // Deep link /start payload
    if (startParam) {
      return handleDeepLink(telegramUserId, startParam);
    }

    // Mini App web_app_data
    if (input.webAppData) {
      await track(TELEGRAM_ANALYTICS.miniAppOpen, { data: trimText(input.webAppData, 80) }, identity.userId);
      return {
        messages: [{ kind: 'text', text: 'Thanks — Mini App data received. Processing via WMPC…' }],
        intent: 'MENU',
        aiResolved: true,
      };
    }

    // Image inbound → lookalike search
    if (mediaType === 'photo' && mediaBuffer) {
      const c = await cfg();
      if (c.features.imageSearch === false) {
        return {
          messages: [{ kind: 'text', text: 'Image search is currently disabled by Super Admin.' }],
          intent: 'IMAGE_SEARCH',
          aiResolved: true,
        };
      }
      await track(TELEGRAM_ANALYTICS.imageSearch, {}, identity.userId);
      const candidates = await deps.imageSearch(mediaBuffer, { limit: 5 });
      const messages: TelegramReplyMessage[] = [
        {
          kind: 'text',
          text: 'Here are similar/matching products on WMPC (not an exact-match guarantee).',
        },
      ];
      for (const cnd of candidates) {
        const p = cnd.product ?? cnd;
        const img = resolveProductImage(p.images ?? p.image_url);
        const listing = formatProductListing(p);
        const kb = p.id ? productActionKeyboard(Number(p.id)) : undefined;
        if (img) messages.push({ kind: 'photo', photoUrl: img, caption: listing.slice(0, 1024), keyboard: kb });
        else messages.push({ kind: 'inline_keyboard', text: listing, keyboard: kb });
      }
      if (!candidates.length) messages.push({ kind: 'text', text: 'No similar products found. Try a different photo.' });
      return { messages, intent: 'IMAGE_SEARCH', aiResolved: true };
    }

    // Voice inbound → STT → search
    if ((mediaType === 'voice' || mediaType === 'audio') && audioBase64) {
      const c = await cfg();
      if (c.features.voiceShopping === false) {
        return {
          messages: [{ kind: 'text', text: 'Voice search is currently disabled by Super Admin.' }],
          intent: 'VOICE_SEARCH',
          aiResolved: true,
        };
      }
      const { transcript, query } = await deps.voiceSearch(audioBase64, language);
      const messages: TelegramReplyMessage[] = [{ kind: 'text', text: `Voice understood: "${transcript}"` }];
      const result = await deps.searchProducts(query || transcript, { limit: 5 });
      const items = result.items ?? [];
      await track(TELEGRAM_ANALYTICS.voiceSearch, { transcript, results: items.length }, identity.userId);
      if (!items.length) {
        messages.push({ kind: 'text', text: `No products found for "${transcript}".` });
        return { messages, intent: 'VOICE_SEARCH', aiResolved: true };
      }
      messages.push({ kind: 'text', text: `I found ${items.length} product(s) on WMPC.` });
      for (const p of items.slice(0, 5)) {
        const img = resolveProductImage(p.images);
        const listing = formatProductListing(p);
        const kb = p.id ? productActionKeyboard(Number(p.id)) : undefined;
        if (img) messages.push({ kind: 'photo', photoUrl: img, caption: listing.slice(0, 1024), keyboard: kb });
        else messages.push({ kind: 'inline_keyboard', text: listing, keyboard: kb });
      }
      return { messages, intent: 'VOICE_SEARCH', aiResolved: true };
    }

    // Text intent
    const intent = classifyIntent(text);

    // /start with optional payload already handled via startParam; bare hello:
    if (intent === 'HELLO') {
      const c = await cfg();
      return {
        messages: [
          { kind: 'text', text: formatWelcomeMessage(c.botDisplayName) },
          ...menuMessages(c.miniAppUrl),
        ],
        intent,
        aiResolved: true,
      };
    }

    switch (intent) {
      case 'MENU': {
        const c = await cfg();
        return { messages: menuMessages(c.miniAppUrl), intent, aiResolved: true };
      }
      case 'VIEW_CART':
        return buildCartReply(telegramUserId);
      case 'CHECKOUT':
        return buildCheckoutReply(telegramUserId);
      case 'PAY':
        return buildPayReply(telegramUserId);
      case 'TRACK_ORDER': {
        const orderMatch = text.match(/#?([A-Za-z]*[-]?\d{3,})/i);
        return buildTrackReply(telegramUserId, orderMatch ? orderMatch[1] : undefined);
      }
      case 'HUMAN':
        return buildHumanReply(telegramUserId);
      case 'CUSTOMER_SUPPORT':
        return buildSupportReply(telegramUserId, text);
      case 'ADD_TO_CART':
        return handleAddToCart(telegramUserId, text, input.lastProductId);
      case 'LINK_ACCOUNT': {
        const challenge = await deps.identity.createAccountLinkChallenge(telegramUserId);
        await track(TELEGRAM_ANALYTICS.accountLinked, { stage: 'challenge' }, identity.userId);
        return { messages: [{ kind: 'text', text: challenge.instructions }], intent, aiResolved: true };
      }
      case 'UNLINK_ACCOUNT': {
        if (deps.identity.unlinkIdentity && identity.verified) {
          await deps.identity.unlinkIdentity(telegramUserId, identity.userId);
          await track(TELEGRAM_ANALYTICS.accountUnlinked, {}, identity.userId);
          return {
            messages: [{ kind: 'text', text: 'Your Telegram account has been unlinked from WMPC.' }],
            intent,
            aiResolved: true,
          };
        }
        return {
          messages: [
            {
              kind: 'text',
              text: identity.provisional
                ? 'No fully linked WMPC account to unlink.'
                : 'Unlink is available from Account settings after verification.',
            },
          ],
          intent,
          aiResolved: true,
        };
      }
      case 'ACCOUNT': {
        const linked = await deps.identity.getLinkedAccount(telegramUserId);
        const textOut = linked.linked
          ? `👤 WMPC Account\nEmail: ${linked.emailMasked ?? '••••'}\nStatus: Verified ✅\n\nManage notifications with /notify`
          : '👤 Not fully linked. Use /link to connect your WMPC account securely.';
        return { messages: [{ kind: 'text', text: textOut }], intent, aiResolved: true };
      }
      case 'WALLET':
        return {
          messages: [
            {
              kind: 'text',
              text: '💰 Your WMPC wallet is available in the Mini App and web app after account linking. Telegram never holds a separate wallet.',
            },
          ],
          intent,
          aiResolved: true,
        };
      case 'WISHLIST':
        return {
          messages: [
            {
              kind: 'text',
              text: '❤️ Wishlist uses your WMPC account. Open the Mini App or web app after linking.',
            },
          ],
          intent,
          aiResolved: true,
        };
      case 'DEALS':
        return buildSearchReply(telegramUserId, 'deals sale discount', 'text');
      case 'NOTIFICATIONS':
        return {
          messages: [
            {
              kind: 'text',
              text:
                '🔔 Telegram notification preferences\n\n' +
                'You can receive: order updates, payment confirmations, shipping, support replies, and (if opted-in) promotions.\n\n' +
                'Manage full preferences in the WMPC web/app account settings. Marketing requires explicit opt-in.',
            },
          ],
          intent,
          aiResolved: true,
        };
      case 'PRODUCT_DETAILS': {
        const match = text.match(/\b(\d{2,})\b/);
        if (!match) {
          return {
            messages: [{ kind: 'text', text: 'Share a product number and I will pull up its details.' }],
            intent,
            aiResolved: true,
          };
        }
        const p = await deps.getProduct(Number(match[1]));
        if (!p) {
          return { messages: [{ kind: 'text', text: 'Product not found.' }], intent, aiResolved: true };
        }
        await track(TELEGRAM_ANALYTICS.productView, { productId: p.id }, identity.userId);
        const img = resolveProductImage(p.images);
        const listing = formatProductListing(p);
        const kb = productActionKeyboard(Number(p.id));
        const msgs: TelegramReplyMessage[] = img
          ? [{ kind: 'photo', photoUrl: img, caption: listing.slice(0, 1024), keyboard: kb }]
          : [{ kind: 'inline_keyboard', text: listing, keyboard: kb }];
        msgs.push({
          kind: 'text',
          text: trimText(`Details: ${p.description ?? ''} | Stock: ${p.stock ?? 0} | Type: ${p.product_type ?? 'GENERAL'}`, 600),
        });
        return { messages: msgs, intent, aiResolved: true };
      }
      case 'AI_ASSISTANT': {
        const query = text.replace(/^(recommend|suggest)\s*/i, '').trim();
        const result = await deps.assistantSearch(query, { limit: 5 });
        await track(TELEGRAM_ANALYTICS.assistantSearch, { query, mode: 'assistant', matches: result.total }, identity.userId);
        if (!result.matches.length) {
          return {
            messages: [{ kind: 'text', text: `I couldn't match "${query}" to any real product. Try rephrasing or ask for a category.` }],
            intent,
            aiResolved: true,
          };
        }
        const msgs: TelegramReplyMessage[] = [
          { kind: 'text', text: `✨ AI assistant — ${result.total} real product(s) matched "${query}"` },
        ];
        for (const m of result.matches) {
          const textLine = `🛍️ ${m.name}\n💰 ${m.currency ?? 'NGN'} ${Number(m.price).toLocaleString('en-NG')}\n🎯 ${m.reason}`;
          if (m.image) msgs.push({ kind: 'photo', photoUrl: m.image, caption: textLine.slice(0, 1024) });
          else msgs.push({ kind: 'inline_keyboard', text: textLine });
        }
        return { messages: msgs, intent, aiResolved: true };
      }
      case 'SEARCH':
      default:
        return buildSearchReply(telegramUserId, text, 'text');
    }
  }

  return { handleInbound };
}

/** Wire the real WMPC services into the assistant. */
export async function createRealAssistant(): Promise<ReturnType<typeof createAssistant>> {
  const shopping = await import('./telegram.shopping.service.js');
  const identity = await import('./telegram.identity.service.js');
  const analytics = await import('./telegram.analytics.service.js');
  const care = await import('./telegram.care.service.js');
  const config = await import('./telegram.config.service.js');

  return createAssistant({
    searchProducts: async (message, opts) => {
      const r = await shopping.searchWmpcProducts(message, opts);
      const items = (r as any)?.items ?? (r as any)?.products ?? (Array.isArray(r) ? r : []);
      return { items };
    },
    imageSearch: shopping.imageSearchWmpc,
    voiceSearch: shopping.voiceSearchWmpc,
    assistantSearch: shopping.assistantSearchWmpc,
    getProduct: shopping.getWmpcProduct,
    addToCart: shopping.addToWmpcCart,
    removeFromCart: shopping.removeFromWmpcCart,
    getCart: shopping.getWmpcCart,
    checkout: shopping.checkoutWmpc,
    initiatePayment: shopping.initiateTelegramPayment,
    trackOrder: shopping.trackWmpcOrder,
    inlineSearch: shopping.inlineSearchWmpc,
    identity: {
      resolveOrCreateIdentity: identity.resolveOrCreateIdentity,
      requireVerifiedIdentity: identity.requireVerifiedIdentity,
      createAccountLinkChallenge: identity.createAccountLinkChallenge,
      getLinkedAccount: identity.getLinkedAccount,
      unlinkIdentity: identity.unlinkIdentity,
    },
    care: {
      getOrCreateContext: care.getOrCreateContext,
      append: care.appendCareMessage,
      route: care.routeMessage,
      escalate: care.escalateConversation,
    },
    notifyVendor: care.notifyVendor,
    trackAnalytics: analytics.trackTelegramEvent,
    getConfig: async () => {
      const pub = await config.getTelegramPublicConfig();
      return {
        botDisplayName: pub.botDisplayName,
        miniAppUrl: pub.miniAppUrl,
        features: pub.features as unknown as Record<string, boolean>,
      };
    },
  });
}
