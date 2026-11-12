// ============================================================
// WMPC — Google Analytics: the events, and what goes into them.
//
// Every event that can reach Google Analytics is named here, with the area
// it may be reported from. Nothing else is sent.
//
// What an event carries is public catalogue data only: product id, product
// name, the vendor's store name, the category, a price and a quantity. Never
// a name, an email address, a phone number, an address, an order number or a
// payment reference.
//
// Money: a value is reported only together with its currency, and only when
// the currency of every item in the event is known and the same. Otherwise
// the event is sent without value, currency or prices. Nothing is converted
// and nothing is assumed (a cart line does not record its currency).
// ============================================================

import type { AnalyticsArea } from './routes';

/** Recommended Google Analytics 4 event names, plus two of our own (last two). */
export const ANALYTICS_EVENTS = [
  'page_view',
  'search',
  'view_item_list',
  'select_item',
  'view_item',
  'add_to_wishlist',
  'add_to_cart',
  'remove_from_cart',
  'view_cart',
  'begin_checkout',
  'add_payment_info',
  'purchase',
  'refund',
  'login',
  'sign_up',
  'generate_lead',
  'review_submitted',
  'service_booking_requested',
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

/** The events a `standard` page may report: shopping and sign-in only. */
export const STANDARD_AREA_EVENTS: ReadonlySet<AnalyticsEventName> = new Set<AnalyticsEventName>([
  'page_view',
  'add_to_cart',
  'remove_from_cart',
  'view_cart',
  'begin_checkout',
  'add_payment_info',
  'purchase',
  'refund',
  'login',
  'sign_up',
]);

export function isAnalyticsEventName(value: unknown): value is AnalyticsEventName {
  return typeof value === 'string' && (ANALYTICS_EVENTS as readonly string[]).includes(value);
}

/** May this event be reported from a page in this area? Never from an excluded one. */
export function eventAllowedIn(area: AnalyticsArea, event: AnalyticsEventName): boolean {
  if (area === 'excluded') return false;
  if (area === 'catalogue') return true;
  return STANDARD_AREA_EVENTS.has(event);
}

/** One line of an event, in Google Analytics' own field names. */
export interface AnalyticsItem {
  item_id: string;
  item_name?: string;
  price?: number;
  quantity?: number;
  item_brand?: string;
  item_category?: string;
}

/** A product as far as analytics is concerned, before it is turned into an item. */
export interface AnalyticsProduct {
  id: number;
  /** Public listing name; empty when only the id is known. */
  name: string;
  /** Unit price in `currency`; null when it is not known. */
  price: number | null;
  /** ISO 4217 code; null when it is not known. */
  currency: string | null;
  brand: string | null;
  category: string | null;
  quantity: number | null;
}

const CURRENCY_PATTERN = /^[A-Z]{3}$/;
const MAX_TEXT_LENGTH = 150;
/** The name the cart uses when a product has no vendor name. Not a brand. */
const PLACEHOLDER_VENDOR_NAME = 'WMPC Vendor';
export const MAX_ITEMS_PER_EVENT = 200;
/** How many products of a list are reported: one page of the catalogue. */
export const MAX_LIST_ITEMS = 24;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean ? clean.slice(0, MAX_TEXT_LENGTH) : null;
}

function amount(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : null;
}

function currencyCode(value: unknown): string | null {
  return typeof value === 'string' && CURRENCY_PATTERN.test(value) ? value : null;
}

function productId(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value < 1e12 ? value : null;
}

function wholeQuantity(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 1_000_000 ? value : null;
}

// ---------------------------------------------------------------------------
// What is known about products seen on this page — in particular, their
// currency, which a cart line does not carry.
// ---------------------------------------------------------------------------

const CURRENCY_STORAGE_KEY = 'wmpc:google-analytics:product-currency:v1';
const MAX_REMEMBERED_PRODUCTS = 500;
const seenProducts = new Map<number, AnalyticsProduct>();
let currencies: Map<number, string> | null = null;

function loadCurrencies(): Map<number, string> {
  if (currencies) return currencies;
  currencies = new Map();
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(CURRENCY_STORAGE_KEY) ?? '[]');
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        if (!Array.isArray(entry)) continue;
        const id = productId(entry[0]);
        const currency = currencyCode(entry[1]);
        if (id !== null && currency !== null) currencies.set(id, currency);
      }
    }
  } catch { /* unavailable or malformed: start empty */ }
  return currencies;
}

function rememberCurrency(id: number, currency: string): void {
  const map = loadCurrencies();
  if (map.get(id) === currency) return;
  map.delete(id);
  map.set(id, currency);
  while (map.size > MAX_REMEMBERED_PRODUCTS) map.delete(map.keys().next().value as number);
  try { window.sessionStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify([...map])); } catch { /* kept in memory */ }
}

/**
 * Read a product out of an API payload. Null for anything that is not a
 * product, and for demo products, which are never reported.
 */
export function readProduct(raw: unknown): AnalyticsProduct | null {
  if (!isRecord(raw) || raw.is_demo === true || raw.isDemo === true) return null;
  const id = productId(raw.id);
  const name = text(raw.name);
  if (id === null || name === null) return null;
  const vendor = isRecord(raw.vendor) ? raw.vendor : null;
  const profile = vendor && isRecord(vendor.vendor_profile) ? vendor.vendor_profile : null;
  const category = isRecord(raw.category) ? raw.category : null;
  return {
    id,
    name,
    price: amount(raw.price),
    currency: currencyCode(raw.currency),
    brand: text(profile?.business_name),
    category: text(category?.name),
    quantity: null,
  };
}

/** Remember a product seen in an API response, so that a later cart or click event can describe it. */
export function rememberProduct(product: AnalyticsProduct): void {
  try {
    seenProducts.delete(product.id);
    seenProducts.set(product.id, product);
    while (seenProducts.size > MAX_REMEMBERED_PRODUCTS) seenProducts.delete(seenProducts.keys().next().value as number);
    if (product.currency) rememberCurrency(product.id, product.currency);
  } catch { /* remembering is optional */ }
}

export function rememberedProduct(id: number): AnalyticsProduct | null {
  return seenProducts.get(id) ?? null;
}

/** The currency a product was last seen listed in, or null. */
export function rememberedCurrency(id: number): string | null {
  try { return loadCurrencies().get(id) ?? null; } catch { return null; }
}

/**
 * Read a cart line. Its price is the listing price, but the cart does not
 * record the currency: that comes from where the product was last seen, and
 * stays unknown otherwise. Demo lines are never reported.
 */
export function readCartLine(raw: unknown): AnalyticsProduct | null {
  if (!isRecord(raw) || raw.isDemo === true) return null;
  const id = productId(raw.productId);
  const name = text(raw.name);
  if (id === null || name === null) return null;
  const seen = rememberedProduct(id);
  const vendorName = text(raw.vendorName);
  return {
    id,
    name,
    price: amount(raw.price),
    currency: rememberedCurrency(id),
    brand: vendorName && vendorName !== PLACEHOLDER_VENDOR_NAME ? vendorName : seen?.brand ?? null,
    category: seen?.category ?? null,
    quantity: wholeQuantity(raw.quantity),
  };
}

export interface ItemParameters {
  items: AnalyticsItem[];
  value?: number;
  currency?: string;
}

/**
 * Turn products into the `items`, `value` and `currency` of an event.
 *
 * Value, currency and prices are included only when every product has a known
 * price and a known currency and the currencies are all the same. Otherwise
 * none of the three is included: a total across currencies, or a price in a
 * guessed currency, would be a wrong number.
 *
 * No position in the list is reported: the catalogue shuffles the order of a
 * "relevance" list on screen, so the position in the response is not the
 * position the visitor saw.
 */
export function itemParameters(products: readonly AnalyticsProduct[], options: { withQuantity?: boolean } = {}): ItemParameters {
  const list = products.slice(0, MAX_ITEMS_PER_EVENT);
  const currency = list.length > 0 && list.every((product) => product.price !== null && product.currency !== null && product.currency === list[0].currency)
    ? list[0].currency
    : null;
  let total = 0;
  const items = list.map((product) => {
    const quantity = options.withQuantity ? product.quantity ?? 1 : null;
    const item: AnalyticsItem = { item_id: String(product.id) };
    if (product.name) item.item_name = product.name;
    if (currency !== null && product.price !== null) {
      item.price = product.price;
      total += product.price * (quantity ?? 1);
    }
    if (quantity !== null) item.quantity = quantity;
    if (product.brand) item.item_brand = product.brand;
    if (product.category) item.item_category = product.category;
    return item;
  });
  if (currency === null) return { items };
  return { items, value: Math.round(total * 100) / 100, currency };
}

// ---------------------------------------------------------------------------
// Purchases and refunds — released by the server, never decided here
// ---------------------------------------------------------------------------

export interface ReleasedEvent {
  event: 'purchase' | 'refund';
  /** The server's id for this release; a repeat within one page is dropped. */
  eventId: string;
  /** Google Analytics parameters, ready to send. */
  parameters: Record<string, unknown>;
}

function releasedItem(raw: unknown): AnalyticsItem | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.itemId === 'string' && /^[1-9]\d{0,11}$/.test(raw.itemId) ? raw.itemId : null;
  const name = text(raw.itemName);
  const quantity = wholeQuantity(raw.quantity);
  const price = typeof raw.price === 'number' ? amount(raw.price) : null;
  if (id === null || name === null || quantity === null || price === null) return null;
  const item: AnalyticsItem = { item_id: id, item_name: name, price, quantity };
  const brand = text(raw.itemBrand);
  const category = text(raw.itemCategory);
  if (brand) item.item_brand = brand;
  if (category) item.item_category = category;
  return item;
}

/**
 * Accept only a well-formed purchase or refund from the server's answer.
 * Anything else is dropped. A purchase keeps its stored total even if a line
 * is malformed; the malformed line is left out.
 */
export function parseReleasedEvent(raw: unknown): ReleasedEvent | null {
  if (!isRecord(raw) || (raw.event !== 'purchase' && raw.event !== 'refund')) return null;
  if (typeof raw.eventId !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(raw.eventId)) return null;
  if (typeof raw.transactionId !== 'string' || !/^[A-Za-z0-9._-]{1,64}$/.test(raw.transactionId)) return null;
  const value = typeof raw.value === 'number' ? amount(raw.value) : null;
  const currency = currencyCode(raw.currency);
  if (value === null || currency === null) return null;
  const parameters: Record<string, unknown> = { transaction_id: raw.transactionId, value, currency };
  if (raw.event === 'purchase') {
    const tax = typeof raw.tax === 'number' ? amount(raw.tax) : null;
    const shipping = typeof raw.shipping === 'number' ? amount(raw.shipping) : null;
    if (tax !== null) parameters.tax = tax;
    if (shipping !== null) parameters.shipping = shipping;
    const items = Array.isArray(raw.items) ? raw.items.slice(0, MAX_ITEMS_PER_EVENT).map(releasedItem).filter((item): item is AnalyticsItem => item !== null) : [];
    parameters.items = items;
  }
  return { event: raw.event, eventId: raw.eventId, parameters };
}

/** Test hook: forget every product seen. */
export function resetAnalyticsEventsForTests(): void {
  seenProducts.clear();
  currencies = null;
}
