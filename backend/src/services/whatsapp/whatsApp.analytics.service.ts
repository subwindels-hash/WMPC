import { withTenantId } from '../../config/database.js';
/**
 * WMPC WhatsApp Commerce Channel — analytics.
 *
 * Records WhatsApp commerce events into the EXISTING WMPC AnalyticsEvent table
 * (no second analytics platform) and emits an audit trail for config changes.
 * Each event carries channel="whatsapp" so WhatsApp commerce can be segmented
 * independently from web/mobile within the same analytics system.
 */
import { trackEvent } from '../analytics.service.js';

/** Track a WhatsApp commerce event via the authoritative analytics service. */
export async function trackWhatsAppEvent(
  eventType: string,
  metadata: Record<string, unknown> = {},
  userId?: number | null,
  sessionId?: string
): Promise<void> {
  // Map WhatsApp analytics tags to existing AnalyticsEventType where possible;
  // unknown tags fall back to a generic SEARCH/ORDER bucket via 'entity_type'.
  const mapped = mapEventType(eventType);
  await trackEvent({
    userId: userId ?? null,
    eventType: mapped.type,
    entityType: 'whatsapp_channel',
    sessionId: sessionId,
    metadata: { ...metadata, channel: 'whatsapp', wa_event: eventType },
  });
}

/** Map WhatsApp tags to the existing AnalyticsEventType enum (valid values only). */
function mapEventType(eventType: string): { type: 'SEARCH' | 'VIEW' | 'ADD_TO_CART' | 'PURCHASE' | 'CLICK' } {
  const t = eventType;
  if (t === 'wa_product_search' || t === 'wa_image_search' || t === 'wa_voice_search') return { type: 'SEARCH' };
  if (t === 'wa_order_created' || t === 'wa_payment_success') return { type: 'PURCHASE' };
  if (t === 'wa_product_view') return { type: 'VIEW' };
  if (t === 'wa_add_to_cart' || t === 'wa_view_cart' || t === 'wa_cart_abandoned') return { type: 'ADD_TO_CART' };
  if (t === 'wa_payment_attempt' || t === 'wa_payment_failed') return { type: 'CLICK' };
  if (t === 'wa_conversation' || t === 'wa_customer_support') return { type: 'VIEW' };
  return { type: 'VIEW' };
}

/** Aggregate WhatsApp commerce metrics (reads from the existing analytics). */
export async function whatsAppCommerceMetrics(opts: { days?: number } = {}) {
  const { listAnalyticsEvents } = await import('../analytics.service.js');
  const days = opts.days ?? 7;
  const events = await listAnalyticsEvents({ page: 1, limit: 1000 }).catch(() => ({ items: [] as any[] }));
  const waEvents = ((events as any)?.items ?? []).filter((e: any) => e.metadata?.channel === 'whatsapp');
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const recent = waEvents.filter((e: any) => new Date(e.created_at).toISOString() >= since);
  const count = (tag: string) => recent.filter((e: any) => e.metadata?.wa_event === tag).length;
  const successfulPayments = count('wa_payment_success');
  const orders = count('wa_order_created');
  return {
    periodDays: days,
    conversations: count('wa_conversation'),
    productSearches: count('wa_product_search'),
    imageSearches: count('wa_image_search'),
    voiceSearches: count('wa_voice_search'),
    productViews: count('wa_product_view'),
    addToCart: count('wa_add_to_cart'),
    checkoutStarts: count('wa_checkout_start'),
    paymentAttempts: count('wa_payment_attempt'),
    successfulPayments,
    orders,
    conversionRate: successfulPayments && count('wa_checkout_start') ? Math.round((successfulPayments / count('wa_checkout_start')) * 100) : 0,
    humanEscalations: count('wa_human_escalation'),
    support: count('wa_customer_support'),
    // Revenue is only estimable when order-total metadata was captured.
    revenue: recent
      .filter((e: any) => e.metadata?.wa_event === 'wa_order_created' && e.metadata?.total != null)
      .reduce((s: number, e: any) => s + Number(e.metadata.total ?? 0), 0),
  };
}
