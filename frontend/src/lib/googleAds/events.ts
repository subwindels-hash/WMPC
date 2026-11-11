export const GOOGLE_ADS_EVENTS = [
  'page_view', 'view_item', 'search', 'add_to_cart', 'begin_checkout', 'purchase',
  'sign_up', 'generate_lead', 'contact', 'add_payment_info', 'service_purchase',
  'gift_card_purchase', 'travel_booking',
] as const;
export type GoogleAdsEventKey = (typeof GOOGLE_ADS_EVENTS)[number];
export type GoogleAdsEventConfig = Record<GoogleAdsEventKey, { enabled: boolean; label: string }>;
export type GoogleAdsConfig = { enabled: false } | {
  enabled: true; conversionId: string; googleTagId: string; tagManagerId: string;
  remarketing: boolean; enhancedConversions: boolean; testMode: boolean;
  crossDomains: string[];
  consent: { adStorage: boolean; analyticsStorage: boolean; adUserData: boolean; adPersonalization: boolean };
  events: GoogleAdsEventConfig;
};
export const DISABLED_GOOGLE_ADS_CONFIG: GoogleAdsConfig = Object.freeze({ enabled: false });
const keys = new Set<string>(GOOGLE_ADS_EVENTS);
export const isGoogleAdsEventKey = (value: unknown): value is GoogleAdsEventKey => typeof value === 'string' && keys.has(value);
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
export function normalizeGoogleAdsConfig(raw: unknown): GoogleAdsConfig {
  if (!record(raw) || raw.enabled !== true || typeof raw.conversionId !== 'string' || !/^AW-\d{5,15}$/.test(raw.conversionId)) return DISABLED_GOOGLE_ADS_CONFIG;
  if (!record(raw.events) || !record(raw.consent)) return DISABLED_GOOGLE_ADS_CONFIG;
  const events = {} as GoogleAdsEventConfig;
  for (const key of GOOGLE_ADS_EVENTS) {
    const value = raw.events[key];
    events[key] = {
      enabled: record(value) && value.enabled === true,
      label: record(value) && typeof value.label === 'string' && /^[A-Za-z0-9_-]{0,100}$/.test(value.label) ? value.label : '',
    };
  }
  return {
    enabled: true, conversionId: raw.conversionId,
    googleTagId: typeof raw.googleTagId === 'string' ? raw.googleTagId : raw.conversionId,
    tagManagerId: typeof raw.tagManagerId === 'string' ? raw.tagManagerId : '',
    remarketing: raw.remarketing === true, enhancedConversions: raw.enhancedConversions === true,
    testMode: raw.testMode === true,
    crossDomains: Array.isArray(raw.crossDomains) ? raw.crossDomains.filter((v): v is string => typeof v === 'string').slice(0, 20) : [],
    consent: {
      adStorage: raw.consent.adStorage !== false, analyticsStorage: raw.consent.analyticsStorage !== false,
      adUserData: raw.consent.adUserData !== false, adPersonalization: raw.consent.adPersonalization !== false,
    }, events,
  };
}
export interface GoogleAdsItem {
  item_id: string; item_name: string; item_category?: string; price?: number;
  quantity: number; vendor_id?: string; purchase_type?: string;
}
export interface GoogleAdsEventParameters {
  transaction_id?: string; value?: number; currency?: string; items?: GoogleAdsItem[];
  search_term?: string; page_path?: string; payment_type?: string; method?: string;
  inquiry_type?: string; purchase_type?: string;
}
export interface ClaimedGoogleAdsConversion extends GoogleAdsEventParameters {
  event: GoogleAdsEventKey; eventId: string;
}
export function parseClaimedGoogleAdsConversion(raw: unknown): ClaimedGoogleAdsConversion | null {
  if (!record(raw) || !isGoogleAdsEventKey(raw.event) || typeof raw.eventId !== 'string' || raw.eventId.length > 64) return null;
  const output: ClaimedGoogleAdsConversion = { event: raw.event, eventId: raw.eventId };
  if (typeof raw.transaction_id === 'string' && raw.transaction_id.length <= 128) output.transaction_id = raw.transaction_id;
  if (typeof raw.value === 'number' && Number.isFinite(raw.value) && raw.value >= 0) output.value = raw.value;
  if (typeof raw.currency === 'string' && /^[A-Z]{3}$/.test(raw.currency)) output.currency = raw.currency;
  if (typeof raw.purchase_type === 'string') output.purchase_type = raw.purchase_type.slice(0, 40);
  if (Array.isArray(raw.items)) output.items = raw.items.slice(0, 100).flatMap((item) => {
    if (!record(item) || typeof item.item_id !== 'string' || typeof item.item_name !== 'string') return [];
    return [{
      item_id: item.item_id.slice(0, 100), item_name: item.item_name.slice(0, 200),
      item_category: typeof item.item_category === 'string' ? item.item_category.slice(0, 160) : undefined,
      price: typeof item.price === 'number' && Number.isFinite(item.price) && item.price >= 0 ? item.price : undefined,
      quantity: typeof item.quantity === 'number' ? Math.max(1, Math.trunc(item.quantity)) : 1,
      vendor_id: typeof item.vendor_id === 'string' ? item.vendor_id.slice(0, 100) : undefined,
      purchase_type: typeof item.purchase_type === 'string' ? item.purchase_type.slice(0, 40) : undefined,
    }];
  });
  return output;
}
