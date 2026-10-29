/**
 * WMPC WhatsApp Commerce Channel — pure helpers.
 *
 * All functions here are synchronous and side-effect free so they can be unit
 * tested without a database. They only FORMAT and ROUTE; every commerce fact
 * they render (prices, availability, vendor, delivery) is supplied by the
 * caller from the authoritative WMPC services.
 */
import { createHmac, timingSafeEqual } from 'crypto';
import {
  WHATSAPP_IDEMPOTENCY_PREFIX,
  WHATSAPP_WEBHOOK_EVENT_TYPES,
  WHATSAPP_WEBHOOK_PROVIDER,
  type WhatsAppIntent,
  type WhatsAppWebhookEventType,
} from './whatsApp.constants.js';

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
 * Normalize a WhatsApp phone number (from wa_id or the from/to fields) to a
 * canonical E.164-ish string used as the WhatsApp identity key.
 */
export function normalizeWaId(waId: string): string {
  return String(waId).replace(/[^\d+]/g, '');
}

/** Build a stable idempotency key for a WhatsApp-driven WMPC pipeline stage. */
export function idempotencyKey(waId: string, stage: string, ref: string): string {
  return `${WHATSAPP_IDEMPOTENCY_PREFIX}:${normalizeWaId(waId)}:${stage}:${ref}`;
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
 * Classify a free-text customer message into a WhatsApp intent. Uses keyword
 * heuristics tuned for commerce requests (kept dependency-free and pure so it
 * is fully unit-testable). The AI customer-care engine supplies the deeper
 * intent + context; this is the routing primer.
 */
export function classifyIntent(text: string): WhatsAppIntent {
  const t = String(text ?? '').toLowerCase().trim();

  // Explicit navigation first.
  if (/^(hi|hello|hey|good\s*(morning|afternoon|evening)|help)\b/.test(t)) return 'HELLO';
  if (/\b(menu|options|what can you do|commands|start)\b/.test(t)) return 'MENU';
  if (/\b(agent|human|person|representative|talk to someone|real person|escalate)\b/.test(t)) return 'HUMAN';
  if (/\b(track|where is (my|the)? ?order|order status|delivery status|shipped|in transit)\b/.test(t)) return 'TRACK_ORDER';
  if (/\b(order\s+#?[a-z0-9-]+|order id|my order)\b/.test(t)) return 'TRACK_ORDER';
  if (/\b(pay|payment|make payment|send payment)\b/.test(t)) return 'PAY';
  if (/\b(checkout|place order|buy now|proceed to pay|check out)\b/.test(t)) return 'CHECKOUT';
  if (/\b(refund|return|complaint|problem|issue|damaged|not received|support|help with)\b/.test(t)) return 'CUSTOMER_SUPPORT';

  // Show cart contents before the generic cart keyword (which implies ADD).
  if (/^(show|view|what'?s? in|my)\s+(my\s+)?(cart|basket)\b/.test(t) || /^cart$/.test(t)) return 'VIEW_CART';

  // "Add this / that" refers to the last product in context (handled upstream).
  if (/^(add|buy)\s*(this|that|it)\b/.test(t)) return 'ADD_TO_CART';
  if (/\b(cart|basket|add to cart|my items)\b/.test(t)) return 'ADD_TO_CART';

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
  const match = q.match(/under\s+₦?\s*([\d,]+)/i) ?? q.match(/below\s+₦?\s*([\d,]+)/i);
  let maxPrice: number | undefined;
  let clean = q;
  if (match) {
    maxPrice = Number(match[1].replace(/,/g, ''));
    clean = clean.replace(/under\s+₦?\s*[\d,]+/i, ' ').replace(/below\s+₦?\s*[\d,]+/i, ' ');
  }
  return { q: clean.replace(/\s+/g, ' ').trim(), maxPrice };
}

/** Compose a search query string for WMPC from a message (used by the assistant). */
export function deriveSearchText(message: string): string {
  const { q } = searchQueryFromMessage(message);
  return q;
}

/**
 * Render a single WMPC product as a WhatsApp-friendly listing block.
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
  const lines = [
    `🛍️ ${p.name ?? 'Product'}`,
    `💰 ${formatMoney(price, p.currency ?? currency)}${p.discount ? `  (-${p.discount}% off)` : ''}`,
    `✅ ${availabilityLabel(stock)}`,
    `🏪 Vendor: ${vendorName}`,
    p.description ? `📝 ${trimText(p.description, 120)}` : null,
  ].filter(Boolean);
  return lines.join('\n');
}

/**
 * Render the authoritative WMPC cart as a WhatsApp summary. Prices/totals are
 * the server-side cart values (from CartSession), never client-quoted.
 */
export function formatCartSummary(cart: { items: any[]; total: number | string; currency?: string }): string {
  const currency = cart.currency ?? 'NGN';
  const items = cart.items ?? [];
  if (!items.length) return 'Your cart is empty. 🛒';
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
  // Delivery Service (2026-10-29): orders carry one shipment per fulfilment
  // group; show the first shipment's tracking number when the legacy single
  // relation is absent.
  const tracking = order.shipment?.tracking_number ?? order.shipments?.[0]?.tracking_number ?? order.tracking_number ?? null;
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
  ];
  if (input.link) lines.push(`\n🔗 Pay here (secure, short-lived): ${input.link}`);
  return lines.join('\n');
}

/**
 * Verify the Meta webhook signature: `X-Hub-Signature-256: sha256=<HMAC(appSecret, rawBody)>`.
 * Pure and constant-time safe.
 */
export function verifyWebhookSignature(rawBody: Buffer | string, signatureHeader: string | undefined, appSecret: string): boolean {
  if (!signatureHeader || !appSecret) return false;
  const expected = signatureHeader.startsWith('sha256=') ? signatureHeader.slice('sha256='.length) : signatureHeader;
  const body = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
  const digest = createHmac('sha256', appSecret).update(body).digest('hex');
  const a = Buffer.from(digest, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Classify an inbound Meta message object into a WMPC webhook event type. */
export function classifyWebhookMessage(message: Record<string, any>): WhatsAppWebhookEventType | null {
  const type = message?.type;
  switch (type) {
    case 'text':
      return 'MESSAGE_TEXT';
    case 'image':
      return 'MESSAGE_IMAGE';
    case 'audio':
      return 'MESSAGE_AUDIO';
    case 'video':
      return 'MESSAGE_VIDEO';
    case 'document':
      return 'MESSAGE_DOCUMENT';
    case 'sticker':
      return 'MESSAGE_STICKER';
    case 'interactive':
      return 'MESSAGE_INTERACTIVE';
    case 'button':
      return 'MESSAGE_INTERACTIVE';
    case 'template':
      return 'MESSAGE_TEMPLATE';
    default:
      return type ? ('MESSAGE_TEXT' as WhatsAppWebhookEventType) : null;
  }
}

/** Build the dedupe key for an inbound webhook event (message id, if present). */
export function webhookEventKey(message: Record<string, any>): string {
  return String(message?.id ?? message?.message_id ?? 'unknown');
}

/** Coerce an inbound event type string into the known set (defensive). */
export function isKnownWebhookEventType(type: string | null | undefined): type is WhatsAppWebhookEventType {
  return type != null && (WHATSAPP_WEBHOOK_EVENT_TYPES as readonly string[]).includes(type);
}

/** Provider label used for WebhookInboundEvent. */
export function webhookProvider(): string {
  return WHATSAPP_WEBHOOK_PROVIDER;
}

/** Truncate long text for WhatsApp message limits. */
export function trimText(text: string | null | undefined, max = 300): string {
  const s = String(text ?? '');
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}
