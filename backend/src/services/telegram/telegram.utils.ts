/**
 * WMPC Telegram Commerce Channel — pure helpers.
 *
 * All functions here are synchronous and side-effect free so they can be unit
 * tested without a database. They only FORMAT and ROUTE; every commerce fact
 * they render (prices, availability, vendor, delivery) is supplied by the
 * caller from the authoritative WMPC services.
 */
import { createHmac, timingSafeEqual, createHash } from 'crypto';
import {
  TELEGRAM_IDEMPOTENCY_PREFIX,
  TELEGRAM_WEBHOOK_EVENT_TYPES,
  TELEGRAM_WEBHOOK_PROVIDER,
  type TelegramIntent,
  type TelegramWebhookEventType,
} from './telegram.constants.js';

/** Currency symbol map for WMPC-supported currencies. */
const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: '₦',
  USD: '$',
  EUR: '€',
  GBP: '£',
  GHS: 'GH₵',
  KES: 'KSh',
  ZAR: 'R',
  XOF: 'CFA',
  CAD: 'C$',
  AUD: 'A$',
};

/** Format a monetary amount with the WMPC currency symbol. */
export function formatMoney(amount: number | string, currency = 'NGN'): string {
  const n = Number(amount);
  const symbol = CURRENCY_SYMBOLS[currency.toUpperCase()] ?? '';
  const formatted = n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${symbol}${formatted}`;
}

/**
 * Normalize a Telegram user id (numeric string from Telegram API) used as the
 * Telegram identity key. Never use username alone — usernames are mutable.
 */
export function normalizeTelegramUserId(telegramUserId: string | number): string {
  return String(telegramUserId).replace(/[^\d]/g, '');
}

/** Build a stable idempotency key for a Telegram-driven WMPC pipeline stage. */
export function idempotencyKey(telegramUserId: string | number, stage: string, ref: string): string {
  return `${TELEGRAM_IDEMPOTENCY_PREFIX}:${normalizeTelegramUserId(telegramUserId)}:${stage}:${ref}`;
}

/** True if an event id was already processed (idempotency dedupe at webhook). */
export function isDuplicateEventKey(seenKeys: Set<string>, eventKey: string): boolean {
  return seenKeys.has(eventKey);
}

/**
 * Resolve the first product cover image from the WMPC Product.images JSON.
 * Images are never recreated — they are the authoritative WMPC product media.
 */
export function resolveProductImage(images: unknown): string | null {
  if (Array.isArray(images) && images.length > 0) {
    const first = images[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object' && 'url' in (first as Record<string, unknown>)) {
      return String((first as Record<string, unknown>).url);
    }
  }
  return null;
}

/** Stock availability label derived from the authoritative WMPC product stock. */
export function availabilityLabel(stock: number | null | undefined): string {
  const s = Number(stock ?? 0);
  if (s <= 0) return 'Out of stock';
  if (s <= 5) return `Low stock (${s} left)`;
  return 'Available';
}

/**
 * Classify a free-text customer message into a Telegram intent. Uses keyword
 * heuristics tuned for commerce requests (kept dependency-free and pure so it
 * is fully unit-testable). The AI customer-care engine supplies the deeper
 * intent + context; this is the routing primer.
 */
export function classifyIntent(text: string): TelegramIntent {
  const t = String(text ?? '').toLowerCase().trim();

  // Bot commands
  if (/^\/start\b/.test(t) || /^(hi|hello|hey|good\s*(morning|afternoon|evening))\b/.test(t)) return 'HELLO';
  if (/^\/menu\b/.test(t) || /\b(menu|options|what can you do|commands)\b/.test(t)) return 'MENU';
  if (/^\/help\b/.test(t) || /\b(agent|human|person|representative|talk to someone|real person|escalate)\b/.test(t)) return 'HUMAN';
  if (/^\/orders?\b/.test(t) || /\b(track|where is (my|the)? ?order|order status|delivery status|shipped|in transit)\b/.test(t)) return 'TRACK_ORDER';
  if (/\b(order\s+#?[a-z0-9-]+|order id|my order)\b/.test(t)) return 'TRACK_ORDER';
  if (/^\/pay\b/.test(t) || /\b(pay|payment|make payment|send payment)\b/.test(t)) return 'PAY';
  if (/^\/checkout\b/.test(t) || /\b(checkout|place order|buy now|proceed to pay|check out)\b/.test(t)) return 'CHECKOUT';
  if (/^\/cart\b/.test(t) || /^(show|view|what'?s? in|my)\s+(my\s+)?(cart|basket)\b/.test(t) || /^cart$/.test(t)) return 'VIEW_CART';
  if (/^\/wishlist\b/.test(t) || /\b(wishlist|my wishlist|saved items)\b/.test(t)) return 'WISHLIST';
  if (/^\/deals\b/.test(t) || /\b(deals|promotions|sale|discounts|offers)\b/.test(t)) return 'DEALS';
  if (/^\/account\b/.test(t) || /\b(my account|account info|profile)\b/.test(t)) return 'ACCOUNT';
  if (/^\/wallet\b/.test(t) || /\b(my wallet|wallet balance)\b/.test(t)) return 'WALLET';
  if (/^\/link\b/.test(t) || /\b(link account|connect account|connect wmpc)\b/.test(t)) return 'LINK_ACCOUNT';
  if (/^\/unlink\b/.test(t) || /\b(unlink account|disconnect account)\b/.test(t)) return 'UNLINK_ACCOUNT';
  if (/^\/notify\b/.test(t) || /\b(notification preferences|notifications settings)\b/.test(t)) return 'NOTIFICATIONS';
  if (/\b(refund|return|complaint|problem|issue|damaged|not received|support|help with)\b/.test(t)) return 'CUSTOMER_SUPPORT';

  // "Add this / that" refers to the last product in context (handled upstream).
  if (/^(add|buy)\s*(this|that|it)\b/.test(t)) return 'ADD_TO_CART';
  if (/\b(add to cart|my items)\b/.test(t)) return 'ADD_TO_CART';

  // Find/fetch a product by reference.
  if (/\b(show|open|view|details?|info about|about)\b.*\b(product|item)\b/.test(t)) return 'PRODUCT_DETAILS';

  // Session 36 Module 4 — explicit natural-language discovery routes to the
  // AI assistant (reuses the SAME §18 assistant engine — scored matches with
  // reasons over real products). Everything else still falls back to SEARCH.
  if (/^(recommend|suggest)\b/.test(t) || /\b(recommend|recommendations|suggest|similar to|help me find|looking for|what do you suggest)\b/.test(t)) return 'AI_ASSISTANT';

  // Everything else is a search request (also covers comparison / price inquiry).
  return 'SEARCH';
}

/** Build a search query from free text using the WMPC customer-care NLP filters. */
export function searchQueryFromMessage(message: string): { q: string; minPrice?: number; maxPrice?: number; color?: string } {
  const q = String(message ?? '').trim();
  // Strip leading bot commands like /search
  const stripped = q.replace(/^\/search\s*/i, '').trim();
  const match = stripped.match(/under\s+₦?\s*([\d,]+)/i) ?? stripped.match(/below\s+₦?\s*([\d,]+)/i);
  let maxPrice: number | undefined;
  let clean = stripped;
  if (match) {
    maxPrice = Number(match[1].replace(/,/g, ''));
    clean = clean.replace(/under\s+₦?\s*[\d,]+/i, ' ').replace(/below\s+₦?\s*[\d,]+/i, ' ');
  }
  // Parse "one million" style for voice transcripts
  const millionMatch = clean.match(/under\s+(?:one|1)\s+million/i);
  if (millionMatch && maxPrice === undefined) {
    maxPrice = 1_000_000;
    clean = clean.replace(/under\s+(?:one|1)\s+million/i, ' ');
  }
  return { q: clean.replace(/\s+/g, ' ').trim(), maxPrice };
}

/** Compose a search query string for WMPC from a message (used by the assistant). */
export function deriveSearchText(message: string): string {
  const { q } = searchQueryFromMessage(message);
  return q;
}

/**
 * Render a single WMPC product as a Telegram-friendly listing block.
 * `p` is the enriched product object returned by the authoritative WMPC search
 * / catalog services. Price comes from the server, never the client.
 */
export function formatProductListing(p: Record<string, any>, currency = 'NGN'): string {
  const price = p.price ?? p.sale_price ?? p.unit_price ?? 0;
  const vendorName =
    p.vendor?.vendor_profile?.business_name ??
    p.vendor?.vendor_profile?.name ??
    p.vendorName ??
    'WMPC Store';
  const stock = p.stock ?? p.available_stock ?? 0;
  const rating = p.rating ?? p.average_rating;
  const location = p.location ?? p.vendor?.vendor_profile?.city ?? p.city;
  const lines = [
    `🛍 ${p.name ?? 'Product'}`,
    `💰 ${formatMoney(price, p.currency ?? currency)}${p.discount ? `  (-${p.discount}% off)` : ''}`,
    rating != null ? `⭐ ${rating}` : null,
    `✅ ${availabilityLabel(stock)}`,
    `🏪 ${vendorName}`,
    location ? `📍 ${location}` : null,
    p.description ? `📝 ${trimText(p.description, 120)}` : null,
  ].filter(Boolean);
  return lines.join('\n');
}

/**
 * Render the authoritative WMPC cart as a Telegram summary. Prices/totals are
 * the server-side cart values (from CartSession), never client-quoted.
 */
export function formatCartSummary(cart: { items: any[]; total: number | string; currency?: string }): string {
  const currency = cart.currency ?? 'NGN';
  const items = cart.items ?? [];
  if (!items.length) return 'Your cart is empty. 🛒\n\nSearch for products or open the Mini App to shop.';
  const lines = items.map((it: any) => {
    const unit = it.unitPrice ?? it.unit_price ?? 0;
    const qty = it.quantity ?? 1;
    return `• ${it.name ?? it.productName ?? 'Item'} x${qty} — ${formatMoney(unit * qty, currency)}`;
  });
  lines.push('');
  lines.push(`**Total: ${formatMoney(cart.total ?? 0, currency)}**`);
  return lines.join('\n');
}

/** Render an order status reply from the authoritative WMPC order. */
export function formatOrderStatus(order: any): string {
  const number = order.order_number ?? `WMPC-${order.id ?? ''}`;
  const status = order.status ?? 'UNKNOWN';
  const vendor = order.vendor?.vendor_profile?.business_name ?? order.vendorName ?? 'WMPC';
  const total = formatMoney(order.total_amount ?? 0, order.currency ?? 'NGN');
  const tracking = order.shipment?.tracking_number ?? order.tracking_number ?? null;
  const lines = [
    `📦 Order #${number}`,
    `Status: ${status}`,
    `Vendor: ${vendor}`,
    `Total: ${total}`,
    tracking ? `Tracking: ${tracking}` : 'Tracking: Pending',
  ];
  if (order.estimated_delivery) lines.push(`Estimated Delivery: ${order.estimated_delivery}`);
  return lines.join('\n');
}

/** Build a payment-request message. The total comes from WMPC checkout. */
export function formatPaymentRequest(input: {
  currency?: string;
  subtotal: number;
  delivery?: number;
  feesTaxes?: number;
  total: number;
  link?: string;
}): string {
  const currency = input.currency ?? 'NGN';
  const lines = [
    '💳 Payment Request',
    `Subtotal: ${formatMoney(input.subtotal, currency)}`,
    `Delivery: ${formatMoney(input.delivery ?? 0, currency)}`,
    `Fees/Taxes: ${formatMoney(input.feesTaxes ?? 0, currency)}`,
    `**Total: ${formatMoney(input.total, currency)}**`,
    '',
    '⚠️ Never share card numbers, CVV, PIN, or OTP in this chat.',
    'Pay only through the secure WMPC checkout link.',
  ];
  if (input.link) lines.push(`\n🔗 Pay securely: ${input.link}`);
  return lines.join('\n');
}

/** Welcome / main menu text for the WMPC Telegram bot. */
export function formatWelcomeMessage(botName = 'WINDELS Marketplace Community'): string {
  return (
    `🛍 Welcome to ${botName}\n\n` +
    `Shop products from trusted vendors directly through Telegram.\n\n` +
    `What would you like to do?\n\n` +
    `🛒 Shop — describe a product\n` +
    `🔎 Search Products — type what you need\n` +
    `📸 Search by Image — send a photo\n` +
    `🎤 Voice Search — send a voice note\n` +
    `🔥 Deals — /deals\n` +
    `📦 My Orders — /orders\n` +
    `❤️ Wishlist — /wishlist\n` +
    `💰 My Wallet — /wallet\n` +
    `👤 My Account — /account\n` +
    `🔗 Link Account — /link\n` +
    `💬 Customer Support — type "support" or "agent"\n\n` +
    `Type /menu anytime for options.`
  );
}

/** Main menu keyboard rows (inline). */
export function mainMenuKeyboard(): Array<Array<{ text: string; callback_data: string }>> {
  return [
    [
      { text: '🛒 Shop', callback_data: 'menu:shop' },
      { text: '🔎 Search', callback_data: 'menu:search' },
    ],
    [
      { text: '🔥 Deals', callback_data: 'menu:deals' },
      { text: '📦 Orders', callback_data: 'menu:orders' },
    ],
    [
      { text: '🛒 Cart', callback_data: 'menu:cart' },
      { text: '❤️ Wishlist', callback_data: 'menu:wishlist' },
    ],
    [
      { text: '💰 Wallet', callback_data: 'menu:wallet' },
      { text: '👤 Account', callback_data: 'menu:account' },
    ],
    [
      { text: '💬 Support', callback_data: 'menu:support' },
      { text: '🔗 Link Account', callback_data: 'menu:link' },
    ],
  ];
}

/** Product action keyboard for a WMPC product id. */
export function productActionKeyboard(productId: number): Array<Array<{ text: string; callback_data: string }>> {
  return [
    [
      { text: '🛒 Add to Cart', callback_data: `cart:add:${productId}` },
      { text: '⚡ Buy Now', callback_data: `cart:buy:${productId}` },
    ],
    [
      { text: '❤️ Wishlist', callback_data: `wish:add:${productId}` },
      { text: '🏪 Vendor', callback_data: `vendor:view:${productId}` },
    ],
    [
      { text: '🔗 Share', callback_data: `share:product:${productId}` },
      { text: '💬 Ask', callback_data: `ask:product:${productId}` },
    ],
  ];
}

/**
 * Verify Telegram webhook secret_token header:
 * `X-Telegram-Bot-Api-Secret-Token` must match the configured secret.
 * Constant-time compare.
 */
/**
 * Verify Telegram's X-Telegram-Bot-Api-Secret-Token, constant-time.
 *
 * Fails CLOSED when no secret is configured. This previously returned true
 * in that case ("allow in sandbox"), but nothing distinguished sandbox from
 * production: a deployment that had simply not set the secret accepted any
 * unauthenticated POST as a genuine Telegram update. Because the payload
 * carries the sender's identity, a forger could impersonate any Telegram
 * user and drive the shopping assistant on their behalf.
 */
export function verifyWebhookSecret(headerValue: string | undefined, expectedSecret: string | undefined): boolean {
  if (!expectedSecret) return false;
  if (!headerValue) return false;
  const a = Buffer.from(String(headerValue), 'utf8');
  const b = Buffer.from(String(expectedSecret), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Validate Telegram Mini App initData HMAC (per Telegram WebApp docs).
 * data_check_string = sorted key=value pairs (excluding hash), joined by \n.
 * secret_key = HMAC_SHA256(bot_token, "WebAppData")
 * hash = hex HMAC_SHA256(data_check_string, secret_key)
 */
export function verifyMiniAppInitData(initData: string, botToken: string): boolean {
  if (!initData || !botToken) return false;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return false;
    params.delete('hash');
    const pairs: string[] = [];
    const keys = Array.from(params.keys()).sort();
    for (const k of keys) {
      pairs.push(`${k}=${params.get(k)}`);
    }
    const dataCheckString = pairs.join('\n');
    const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
    const calculated = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
    const a = Buffer.from(calculated, 'utf8');
    const b = Buffer.from(hash, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Parse Telegram Mini App initData into a typed object (after verification). */
export function parseMiniAppInitData(initData: string): {
  user?: { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string };
  auth_date?: number;
  query_id?: string;
  start_param?: string;
} {
  const params = new URLSearchParams(initData);
  const userRaw = params.get('user');
  let user: any;
  if (userRaw) {
    try {
      user = JSON.parse(userRaw);
    } catch {
      user = undefined;
    }
  }
  return {
    user,
    auth_date: params.get('auth_date') ? Number(params.get('auth_date')) : undefined,
    query_id: params.get('query_id') ?? undefined,
    start_param: params.get('start_param') ?? undefined,
  };
}

/** Classify an inbound Telegram Update into a WMPC webhook event type. */
export function classifyTelegramUpdate(update: Record<string, any>): TelegramWebhookEventType | null {
  if (update?.callback_query) return 'CALLBACK_QUERY';
  if (update?.inline_query) return 'INLINE_QUERY';
  if (update?.chosen_inline_result) return 'CHOSEN_INLINE_RESULT';
  if (update?.pre_checkout_query) return 'PRE_CHECKOUT_QUERY';
  if (update?.message?.successful_payment) return 'SUCCESSFUL_PAYMENT';
  if (update?.message?.web_app_data) return 'WEB_APP_DATA';
  if (update?.my_chat_member) return 'MY_CHAT_MEMBER';
  const msg = update?.message ?? update?.edited_message;
  if (!msg) return null;
  if (msg.photo) return 'MESSAGE_PHOTO';
  if (msg.voice) return 'MESSAGE_VOICE';
  if (msg.audio) return 'MESSAGE_AUDIO';
  if (msg.video) return 'MESSAGE_VIDEO';
  if (msg.document) return 'MESSAGE_DOCUMENT';
  if (msg.sticker) return 'MESSAGE_STICKER';
  if (msg.text) return 'MESSAGE_TEXT';
  return 'MESSAGE_TEXT';
}

/** Build the dedupe key for an inbound Telegram update. */
export function webhookEventKey(update: Record<string, any>): string {
  if (update?.update_id != null) return `tg:${update.update_id}`;
  if (update?.callback_query?.id) return `tg:cb:${update.callback_query.id}`;
  if (update?.inline_query?.id) return `tg:iq:${update.inline_query.id}`;
  if (update?.message?.message_id != null) return `tg:msg:${update.message.message_id}`;
  return `tg:unknown:${createHash('sha256').update(JSON.stringify(update ?? {})).digest('hex').slice(0, 16)}`;
}

/** Coerce an inbound event type string into the known set (defensive). */
export function isKnownWebhookEventType(type: string | null | undefined): type is TelegramWebhookEventType {
  return type != null && (TELEGRAM_WEBHOOK_EVENT_TYPES as readonly string[]).includes(type);
}

/** Provider label used for WebhookInboundEvent. */
export function webhookProvider(): string {
  return TELEGRAM_WEBHOOK_PROVIDER;
}

/** Truncate long text for Telegram message limits (4096 chars hard limit). */
export function trimText(text: string | null | undefined, max = 300): string {
  const s = String(text ?? '');
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

/** Parse deep-link start payload: product_123, vendor_45, order_WMPC-1, ref_ABC, cat_phones, campaign_x, support. */
export function parseDeepLinkPayload(startParam: string | undefined | null): {
  type: 'product' | 'vendor' | 'order' | 'category' | 'campaign' | 'support' | 'referral' | 'link' | 'unknown';
  value?: string;
} {
  const p = String(startParam ?? '').trim();
  if (!p) return { type: 'unknown' };
  if (p.startsWith('product_') || p.startsWith('p_')) return { type: 'product', value: p.replace(/^(product_|p_)/, '') };
  if (p.startsWith('vendor_') || p.startsWith('v_')) return { type: 'vendor', value: p.replace(/^(vendor_|v_)/, '') };
  if (p.startsWith('order_') || p.startsWith('o_')) return { type: 'order', value: p.replace(/^(order_|o_)/, '') };
  if (p.startsWith('cat_') || p.startsWith('category_')) return { type: 'category', value: p.replace(/^(cat_|category_)/, '') };
  if (p.startsWith('campaign_') || p.startsWith('c_')) return { type: 'campaign', value: p.replace(/^(campaign_|c_)/, '') };
  if (p.startsWith('ref_') || p.startsWith('r_')) return { type: 'referral', value: p.replace(/^(ref_|r_)/, '') };
  if (p === 'support' || p.startsWith('support_')) return { type: 'support', value: p.replace(/^support_?/, '') || undefined };
  if (p.startsWith('link_') || p === 'link') return { type: 'link', value: p.replace(/^link_?/, '') || undefined };
  return { type: 'unknown', value: p };
}

/** Build a t.me deep link for a resource (public-safe ids only). */
export function buildDeepLink(botUsername: string, payload: string): string {
  const bot = botUsername.replace(/^@/, '');
  return `https://t.me/${bot}?start=${encodeURIComponent(payload)}`;
}

/** Extract Telegram user id + chat id from an Update. */
export function extractTelegramIdentity(update: Record<string, any>): {
  telegramUserId: string | null;
  chatId: string | null;
  username?: string;
  languageCode?: string;
  firstName?: string;
} {
  const from =
    update?.message?.from ??
    update?.edited_message?.from ??
    update?.callback_query?.from ??
    update?.inline_query?.from ??
    update?.pre_checkout_query?.from ??
    update?.chosen_inline_result?.from ??
    update?.my_chat_member?.from;
  const chat =
    update?.message?.chat ??
    update?.edited_message?.chat ??
    update?.callback_query?.message?.chat ??
    update?.my_chat_member?.chat;
  if (!from?.id) return { telegramUserId: null, chatId: null };
  return {
    telegramUserId: normalizeTelegramUserId(from.id),
    chatId: chat?.id != null ? String(chat.id) : String(from.id),
    username: from.username,
    languageCode: from.language_code,
    firstName: from.first_name,
  };
}
