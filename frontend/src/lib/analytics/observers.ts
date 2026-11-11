'use client';

// ============================================================
// WMPC — Google Analytics: noticing what happens, without touching the code
// that makes it happen.
//
// No product page, cart button, checkout form or sign-in form calls into
// analytics. Three passive observers notice things instead:
//
//   • the shared API client's responses (a product loaded, a list loaded, a
//     sign-in succeeded, an order was placed) — matched against a short,
//     exact list of endpoints, and never altered;
//   • the cart's own actions (something added, something removed) — see
//     lib/analytics/cartObserver.ts, which reports them to `observeCartChange`;
//   • clicks on links to products.
//
// An observer decides nothing about what may be sent: it calls
// lib/analytics/tracker.ts, which does. Nothing here can throw, and nothing
// here reads a name, an email address, a password or a token — only whether a
// token is present, which is how a completed sign-in is recognised.
// ============================================================

import type { CartLineChange } from './cartObserver';
import { readProduct, rememberProduct, type AnalyticsProduct } from './events';
import { requestGoogleAnalyticsSync } from './sync';
import {
  notifyCartRestored,
  trackAction,
  trackCartChange,
  trackLogin,
  trackPaymentInfo,
  trackProductList,
  trackProductView,
  trackSelectItem,
  trackSignUp,
  trackWishlistAdd,
} from './tracker';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The API path of a request: no origin, no `/api/v1` prefix, no query, no trailing slash. */
export function apiPathOf(url: unknown): string | null {
  if (typeof url !== 'string' || url === '') return null;
  let path = url.split(/[?#]/)[0];
  if (/^https?:\/\//i.test(path)) {
    try { path = new URL(path).pathname; } catch { return null; }
  }
  path = `/${path}`.replace(/\/{2,}/g, '/').replace(/^\/api\/v\d+(?=\/|$)/, '');
  path = path.replace(/\/+$/, '');
  return path === '' ? '/' : path;
}

function requestBody(data: unknown): Record<string, unknown> | null {
  if (isRecord(data)) return data;
  if (typeof data !== 'string' || data.length > 100_000) return null;
  try {
    const parsed: unknown = JSON.parse(data);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function productsFrom(rows: unknown): AnalyticsProduct[] {
  if (!Array.isArray(rows)) return [];
  const products: AnalyticsProduct[] = [];
  for (const row of rows.slice(0, 100)) {
    const product = readProduct(row);
    if (!product) continue;
    rememberProduct(product);
    products.push(product);
  }
  return products;
}

/**
 * A request for fewer products than this is a preview (the three products
 * shown when a category is hovered in the navigation), not a list a visitor
 * was shown as a page.
 */
export const MIN_LIST_REQUEST_SIZE = 12;

/**
 * True when a list response is the first page of a page's own list. Later
 * pages ("load more") are not reported again, and previews are not lists.
 */
function reportableList(params: unknown): boolean {
  if (!isRecord(params)) return true;
  const page = params.page;
  if (!(page === undefined || page === null || page === '' || Number(page) === 1)) return false;
  const limit = params.limit;
  if (limit === undefined || limit === null || limit === '') return true;
  return Number(limit) >= MIN_LIST_REQUEST_SIZE;
}

function hasAccessToken(payload: unknown): boolean {
  return isRecord(payload) && isRecord(payload.data) && typeof payload.data.accessToken === 'string' && payload.data.accessToken !== '';
}

function observeRead(path: string, params: unknown, payload: unknown): void {
  const data = isRecord(payload) ? payload.data : null;
  if (/^\/products\/[1-9]\d{0,11}$/.test(path)) {
    const product = readProduct(data);
    if (!product) return;
    rememberProduct(product);
    void trackProductView(product);
    return;
  }
  if (path === '/search' || path === '/products') {
    const products = productsFrom(data);
    if (!reportableList(params)) return;
    void trackProductList(products, isRecord(params) && params.q !== undefined ? { term: params.q } : null);
    return;
  }
  if (path === '/search/unified') {
    const products = productsFrom(isRecord(data) ? data.products : null);
    if (!reportableList(params)) return;
    void trackProductList(products, isRecord(params) && params.q !== undefined ? { term: params.q } : null);
  }
}

function observeWrite(path: string, body: Record<string, unknown> | null, payload: unknown): void {
  switch (path) {
    case '/auth/login':
    case '/auth/2fa/verify':
      // Recognised by the session it returns; a "second step needed" answer has none.
      if (hasAccessToken(payload)) trackLogin('password');
      return;
    case '/auth/oauth/exchange':
      if (hasAccessToken(payload)) trackLogin('oauth');
      return;
    case '/auth/register':
      trackSignUp('password');
      return;
    case '/wishlist':
      if (typeof body?.productId === 'number') void trackWishlistAdd(body.productId);
      return;
    case '/marketplace/rfq':
      trackAction('generate_lead');
      return;
    case '/reviews':
      trackAction('review_submitted');
      return;
    case '/orders':
      void trackPaymentInfo(body?.paymentMethod);
      return;
    default:
      // Professional services only. A pharmacy or health booking has a
      // different address and is never reported.
      if (/^\/professional-services\/listings\/[1-9]\d{0,11}\/book$/.test(path)) trackAction('service_booking_requested');
  }
}

/**
 * Passive observer for the shared API client. It only observes — the response
 * is returned untouched and nothing here can throw, so it cannot affect the
 * request it watches. It is registered only while Google Analytics is
 * switched on.
 */
export function observeAnalyticsApiResponse<T>(response: T): T {
  try {
    const config = (response as { config?: { method?: unknown; url?: unknown; params?: unknown; data?: unknown } } | null | undefined)?.config;
    const method = typeof config?.method === 'string' ? config.method.toLowerCase() : '';
    const path = apiPathOf(config?.url);
    if (path === null) return response;
    const payload = (response as { data?: unknown }).data;
    if (method === 'get') {
      observeRead(path, config?.params, payload);
    } else if (method === 'post' || method === 'put' || method === 'patch') {
      if (method === 'post') observeWrite(path, requestBody(config?.data), payload);
      // Any successful write may just have stored a payment or a refund.
      if (!path.startsWith('/analytics/google-analytics')) requestGoogleAnalyticsSync();
    }
  } catch { /* observation only */ }
  return response;
}

/** A cart line gained or lost units (lib/analytics/cartObserver.ts). */
export function observeCartChange(change: CartLineChange): void {
  try {
    if (!Number.isFinite(change.units) || change.units === 0) return;
    void trackCartChange(change.units > 0 ? 'add_to_cart' : 'remove_from_cart', change.line, Math.abs(change.units));
  } catch { /* observation only */ }
}

/** The cart was restored from storage. */
export function observeCartRestored(): void {
  notifyCartRestored();
}

/** A click on a link to a product, anywhere in the document. Never prevents or delays the click. */
export function observeAnalyticsClick(event: Event): void {
  try {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest('a[href]');
    if (!link) return;
    const url = new URL(link.getAttribute('href') ?? '', window.location.origin);
    if (url.origin !== window.location.origin) return;
    const match = /^\/products\/([1-9]\d{0,11})\/?$/.exec(url.pathname);
    if (match) void trackSelectItem(Number(match[1]));
  } catch { /* observation only */ }
}
