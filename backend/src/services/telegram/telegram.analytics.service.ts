/**
 * WMPC Telegram Commerce Channel — analytics.
 *
 * Records Telegram commerce events into the EXISTING WMPC AnalyticsEvent table
 * (no second analytics platform). Each event carries channel="telegram" so
 * Telegram commerce can be segmented independently from web/mobile/WhatsApp
 * within the same analytics system.
 */
import { trackEvent } from '../analytics.service.js';

/** Track a Telegram commerce event via the authoritative analytics service. */
export async function trackTelegramEvent(
  eventType: string,
  metadata: Record<string, unknown> = {},
  userId?: number | null,
  sessionId?: string
): Promise<void> {
  const mapped = mapEventType(eventType);
  await trackEvent({
    userId: userId ?? null,
    eventType: mapped.type,
    entityType: 'telegram_channel',
    sessionId: sessionId,
    metadata: { ...metadata, channel: 'telegram', tg_event: eventType },
  });
}

/** Map Telegram tags to the existing AnalyticsEventType enum (valid values only). */
function mapEventType(
  eventType: string
): { type: 'SEARCH' | 'VIEW' | 'ADD_TO_CART' | 'PURCHASE' | 'CLICK' } {
  const t = eventType;
  if (t === 'tg_product_search' || t === 'tg_image_search' || t === 'tg_voice_search' || t === 'tg_inline_search') {
    return { type: 'SEARCH' };
  }
  if (t === 'tg_order_created' || t === 'tg_payment_success') return { type: 'PURCHASE' };
  if (t === 'tg_product_view' || t === 'tg_mini_app_open' || t === 'tg_deep_link') return { type: 'VIEW' };
  if (t === 'tg_add_to_cart' || t === 'tg_view_cart' || t === 'tg_cart_abandoned') return { type: 'ADD_TO_CART' };
  if (t === 'tg_payment_attempt' || t === 'tg_payment_failed') return { type: 'CLICK' };
  if (t === 'tg_conversation' || t === 'tg_customer_support') return { type: 'VIEW' };
  return { type: 'VIEW' };
}

/** Aggregate Telegram commerce metrics (reads from the existing analytics). */
export async function telegramCommerceMetrics(opts: { days?: number } = {}) {
  const { listAnalyticsEvents } = await import('../analytics.service.js');
  const days = opts.days ?? 7;
  const events = await listAnalyticsEvents({ page: 1, limit: 1000 }).catch(() => ({ items: [] as any[] }));
  const tgEvents = ((events as any)?.items ?? []).filter((e: any) => e.metadata?.channel === 'telegram');
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const recent = tgEvents.filter((e: any) => new Date(e.created_at).toISOString() >= since);
  const count = (tag: string) => recent.filter((e: any) => e.metadata?.tg_event === tag).length;
  const successfulPayments = count('tg_payment_success');
  const orders = count('tg_order_created');
  const checkoutStarts = count('tg_checkout_start');
  return {
    periodDays: days,
    channel: 'telegram',
    conversations: count('tg_conversation'),
    productSearches: count('tg_product_search'),
    imageSearches: count('tg_image_search'),
    voiceSearches: count('tg_voice_search'),
    inlineSearches: count('tg_inline_search'),
    productViews: count('tg_product_view'),
    addToCart: count('tg_add_to_cart'),
    checkoutStarts,
    paymentAttempts: count('tg_payment_attempt'),
    successfulPayments,
    orders,
    conversionRate: successfulPayments && checkoutStarts ? Math.round((successfulPayments / checkoutStarts) * 100) : 0,
    humanEscalations: count('tg_human_escalation'),
    support: count('tg_customer_support'),
    accountLinked: count('tg_account_linked'),
    miniAppOpens: count('tg_mini_app_open'),
    notificationsSent: count('tg_notification_sent'),
    promotionsSent: count('tg_promotion_sent'),
    revenue: recent
      .filter((e: any) => e.metadata?.tg_event === 'tg_order_created' && e.metadata?.total != null)
      .reduce((s: number, e: any) => s + Number(e.metadata.total ?? 0), 0),
  };
}
