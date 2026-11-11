// ============================================================
// WMPC — TikTok Pixel: the event allowlist (Phase 1)
//
// Exactly eleven events are supported. This list is the single source of
// truth on the web: the admin form renders it, the dispatcher refuses
// anything outside it, and the server keeps the same list
// (backend/src/services/tiktokPixel.service.ts).
//
// Which event leaves from where is fixed by design, not by configuration:
//   • The browser may dispatch NINE intent events, only after explicit
//     consent, only for routes not on the exclusion list:
//       page_view, view_content, search, add_to_cart, remove_from_cart,
//       initiate_checkout, add_payment_info, contact, submit_form
//   • TWO conversions are server-released only and are never dispatched by
//     the browser: place_order (PlaceAnOrder) and complete_payment
//     (CompletePayment). The server releases them after the data in this
//     browser cannot be trusted — an order exists, or a payment is verified.
//
// CompleteRegistration / Subscribe (sign-up conversions) are deliberately
// absent: an account exists before it can consent, so sign-up conversion
// tracking is excluded unless the owner separately approves it.
// ============================================================

import { TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION } from './noticeVersion';

export const TIKTOK_PIXEL_EVENTS = [
  'page_view',
  'view_content',
  'search',
  'add_to_cart',
  'remove_from_cart',
  'initiate_checkout',
  'add_payment_info',
  'place_order',
  'complete_payment',
  'contact',
  'submit_form',
] as const;
export type TikTokPixelEventKey = (typeof TIKTOK_PIXEL_EVENTS)[number];

export const TIKTOK_PIXEL_BROWSER_EVENTS: readonly TikTokPixelEventKey[] = Object.freeze([
  'page_view',
  'view_content',
  'search',
  'add_to_cart',
  'remove_from_cart',
  'initiate_checkout',
  'add_payment_info',
  'contact',
  'submit_form',
]);
export const TIKTOK_PIXEL_SERVER_EVENTS: readonly TikTokPixelEventKey[] = Object.freeze(['place_order', 'complete_payment']);

/** TikTok standard web event reported for each WMPC event. */
export const TIKTOK_PIXEL_STANDARD_EVENTS: Readonly<Record<TikTokPixelEventKey, string>> = Object.freeze({
  page_view: 'PageView',
  view_content: 'ViewContent',
  search: 'Search',
  add_to_cart: 'AddToCart',
  remove_from_cart: 'RemoveFromCart',
  initiate_checkout: 'InitiateCheckout',
  add_payment_info: 'AddPaymentInfo',
  place_order: 'PlaceAnOrder',
  complete_payment: 'CompletePayment',
  contact: 'Contact',
  submit_form: 'SubmitForm',
});

export const TIKTOK_PIXEL_EVENT_SOURCE: Readonly<Record<TikTokPixelEventKey, 'browser' | 'server'>> = Object.freeze(
  Object.fromEntries(TIKTOK_PIXEL_EVENTS.map((key) => [key, TIKTOK_PIXEL_SERVER_EVENTS.includes(key) ? 'server' : 'browser'])) as Record<TikTokPixelEventKey, 'browser' | 'server'>,
);

export const TIKTOK_PIXEL_EVENT_COPY: Readonly<Record<TikTokPixelEventKey, { label: string; description: string; limitation?: string }>> = Object.freeze({
  page_view: { label: 'PageView', description: 'A consenting visitor views a page (fires once per navigation, never on admin, auth or dashboard routes).' },
  view_content: { label: 'ViewContent', description: 'A consenting visitor opens a product or service detail page.' },
  search: { label: 'Search', description: 'A consenting visitor performs a marketplace search. The search term itself is never sent.' },
  add_to_cart: { label: 'AddToCart', description: 'A consenting visitor adds a line to the cart.' },
  remove_from_cart: { label: 'RemoveFromCart', description: 'A consenting visitor removes a line from the cart.' },
  initiate_checkout: { label: 'InitiateCheckout', description: 'A consenting visitor opens the checkout page with items in the cart.' },
  add_payment_info: { label: 'AddPaymentInfo', description: 'A consenting visitor submits the checkout form (payment method chosen). It is an attempt, never proof of payment.' },
  place_order: {
    label: 'PlaceAnOrder',
    description: 'An order row exists and is stored server-side. Released by the server only; the browser never reports it.',
  },
  complete_payment: {
    label: 'CompletePayment',
    description: 'The payment layer reports the order paid after gateway verification. Released by the server only; the browser never reports it.',
  },
  contact: { label: 'Contact', description: 'A consenting signed-in customer starts a direct conversation with a vendor or service provider.' },
  submit_form: { label: 'SubmitForm', description: 'A consenting visitor submits a marketplace form (currently the sourcing request / RFQ form).' },
});

export type TikTokPixelEventFlags = Record<TikTokPixelEventKey, boolean>;

/** What the public configuration endpoint returns. Disabled reveals nothing else. */
export type TikTokPixelConfig =
  | { enabled: false }
  | { enabled: true; pixelId: string; events: TikTokPixelEventFlags; testMode?: boolean };

/** A server-verified conversion released to this signed-in user. */
export interface TikTokPixelConversion {
  event: TikTokPixelEventKey;
  /** Opaque id from the server, sent to TikTok as `event_id` for deduplication. */
  eventId: string;
  /** place_order and complete_payment only. */
  value?: number;
  /** place_order and complete_payment only, ISO 4217. */
  currency?: string;
}

/** Parameters the dispatcher will attach. Anything else is dropped. */
export interface TikTokPixelEventParameters {
  content_id?: string;
  content_type?: string;
  value?: number;
  currency?: string;
  quantity?: number;
}

export const DISABLED_TIKTOK_PIXEL_CONFIG: TikTokPixelConfig = Object.freeze({ enabled: false });

const PIXEL_ID_PATTERN = /^[A-Za-z0-9]{8,32}$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;
const MAX_CONTENT_ID_LENGTH = 100;
const MAX_CONTENT_TYPE_LENGTH = 32;

export function isValidTikTokPixelId(value: unknown): value is string {
  return typeof value === 'string' && PIXEL_ID_PATTERN.test(value);
}

export function isTikTokPixelEventKey(value: unknown): value is TikTokPixelEventKey {
  return typeof value === 'string' && (TIKTOK_PIXEL_EVENTS as readonly string[]).includes(value);
}

export function isBrowserDispatchableEvent(value: unknown): value is TikTokPixelEventKey {
  return typeof value === 'string' && (TIKTOK_PIXEL_BROWSER_EVENTS as readonly string[]).includes(value as string);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Anything that is not an explicit, well-formed "enabled" answer is treated as
 * disabled — a failed request, a malformed body, an invalid Pixel ID or a
 * consent notice this build does not carry never loads a third-party script.
 */
export function normalizeTikTokPixelConfig(raw: unknown): TikTokPixelConfig {
  if (!isRecord(raw) || raw.enabled !== true || !isValidTikTokPixelId(raw.pixelId)) return DISABLED_TIKTOK_PIXEL_CONFIG;
  const events = isRecord(raw.events) ? raw.events : {};
  const flags = Object.fromEntries(TIKTOK_PIXEL_EVENTS.map((key) => [key, events[key] === true])) as TikTokPixelEventFlags;
  if (!TIKTOK_PIXEL_EVENTS.some((key) => flags[key])) return DISABLED_TIKTOK_PIXEL_CONFIG;
  // The server states which notice version a consent must have been given
  // under. If it asks for a newer notice than this build can show, this build
  // cannot collect a valid consent, so it stays off rather than ask under
  // outdated wording.
  const required = raw.consentVersion;
  if (typeof required !== 'number' || !Number.isInteger(required) || required < 1) return DISABLED_TIKTOK_PIXEL_CONFIG;
  if (required > TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION) return DISABLED_TIKTOK_PIXEL_CONFIG;
  return { enabled: true, pixelId: raw.pixelId, events: flags, ...(raw.testMode === true ? { testMode: true } : {}) };
}

/**
 * Accept only a well-formed conversion for a server-released event. The browser
 * never originates place_order / complete_payment; they arrive from the claim
 * endpoint and always carry value, currency and the server's event id.
 */
export function parseTikTokPixelConversion(raw: unknown): TikTokPixelConversion | null {
  if (!isRecord(raw) || !isTikTokPixelEventKey(raw.event)) return null;
  if (!(TIKTOK_PIXEL_SERVER_EVENTS as readonly string[]).includes(raw.event)) return null;
  if (typeof raw.eventId !== 'string' || raw.eventId.length === 0 || raw.eventId.length > 128) return null;
  const value = raw.value;
  const currency = raw.currency;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  if (typeof currency !== 'string' || !CURRENCY_PATTERN.test(currency)) return null;
  return { event: raw.event, eventId: raw.eventId, value, currency };
}

/**
 * Reduce a claimed parameter object to the whitelisted, well-formed subset.
 * Unknown keys are dropped; every value is clamped into shape. Returns null
 * only for the monetary values that must be present for a purchase event.
 */
export function sanitizeTikTokPixelParameters(event: TikTokPixelEventKey, params?: TikTokPixelEventParameters | Record<string, unknown>): TikTokPixelEventParameters | null {
  const source = isRecord(params) ? params : {};
  const out: TikTokPixelEventParameters = {};

  if (source.content_id !== undefined) {
    if (typeof source.content_id !== 'string') return null;
    const trimmed = source.content_id.trim();
    if (trimmed === '' || trimmed.length > MAX_CONTENT_ID_LENGTH) return null;
    out.content_id = trimmed;
  }
  if (source.content_type !== undefined) {
    if (typeof source.content_type !== 'string') return null;
    const trimmed = source.content_type.trim();
    if (trimmed === '' || trimmed.length > MAX_CONTENT_TYPE_LENGTH) return null;
    out.content_type = trimmed;
  }
  if (source.value !== undefined) {
    const value = source.value;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
    out.value = value;
  }
  if (source.currency !== undefined) {
    if (typeof source.currency !== 'string' || !CURRENCY_PATTERN.test(source.currency)) return null;
    out.currency = source.currency;
  }
  if (source.quantity !== undefined) {
    const quantity = source.quantity;
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 10_000) return null;
    out.quantity = quantity;
  }

  const purchase = (TIKTOK_PIXEL_SERVER_EVENTS as readonly string[]).includes(event);
  if (purchase) {
    // Purchase conversions must carry value and currency — they describe a
    // verified sale, never an intent.
    if (out.value === undefined || out.currency === undefined) return null;
  }
  if (out.value !== undefined && out.currency === undefined) return null; // a bare value is ambiguous
  return out;
}
