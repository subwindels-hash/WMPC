'use client';

// ============================================================
// WMPC — Google Analytics: the gate every event passes through.
//
// The observers in lib/analytics/observers.ts notice things (a page change, a
// product loaded, something added to the cart). They decide nothing: they
// call the functions here, and these decide whether anything may be sent.
// An event is handed to Google's tag only when ALL of this holds, checked at
// the moment of sending:
//
//   1. an admin has Google Analytics switched on;
//   2. the person using this browser has said yes — and, for a signed-in
//      account, the account-wide choice still stands (`permitted`);
//   3. the page the visitor is on is not in an excluded area, and is not the
//      page of a pharmacy product;
//   4. the event is one that may be reported from the kind of page it
//      happened on;
//   5. every product it names has been checked against the pharmacy records
//      and is not one of them.
//
// Measurement starts with the page that is open when somebody allows it.
// Nothing from before that moment is reported.
//
// Every exported function is safe to call at any time, any number of times,
// and never throws: measurement must not be able to affect the page.
// ============================================================

import { getAnalyticsConsent, getAnalyticsConsentRecord } from './consent';
import { DISABLED_GOOGLE_ANALYTICS_CONFIG, type GoogleAnalyticsConfig } from './config';
import {
  MAX_LIST_ITEMS,
  eventAllowedIn,
  itemParameters,
  readCartLine,
  rememberedProduct,
  type AnalyticsEventName,
  type AnalyticsProduct,
  type ReleasedEvent,
} from './events';
import {
  applyGoogleTagConsent,
  ensureGoogleTagLoaded,
  holdGoogleTag,
  isGoogleTagSending,
  sendGoogleTagEvent,
  setGoogleTagPage,
  stopGoogleTag,
  type GoogleTagPage,
} from './gtag';
import {
  classifyPath,
  normalizePathname,
  pageLocation,
  reportableSearchTerm,
  sanitizeReferrer,
  type AnalyticsRoute,
} from './routes';
import { restrictedProducts, restrictedProductsIfKnown } from './screen';

/**
 *  - waiting — nothing has been decided: measurement is not permitted (yet);
 *  - pending — a product page whose product is being checked;
 *  - open    — the page view was reported; events may follow;
 *  - blocked — excluded area, or the page of a pharmacy product.
 */
type PageStatus = 'waiting' | 'pending' | 'open' | 'blocked';

interface PageState {
  pathname: string;
  search: string;
  route: AnalyticsRoute;
  status: PageStatus;
  /** How this page is described to Google. Set when it opens. */
  page: GoogleTagPage | null;
  /** Resolves once a pending page has opened or been blocked. */
  settled: Promise<void>;
  /** The cart or checkout entry event has been reported for this visit to the page. */
  entryEventSent: boolean;
  paymentInfoSent: boolean;
  /** The product this (product) page loaded, once it is known. */
  product: AnalyticsProduct | null;
  productViewSent: boolean;
  productViewInFlight: boolean;
  searchesSent: Set<string>;
  listsSent: Set<string>;
}

/** A page reports at most this many product lists (a list can be re-fetched many times). */
const MAX_LISTS_PER_PAGE = 10;
/** A sign-in that could not be reported at once is reported from the next page, if that comes within this time. */
const HELD_LOGIN_MAX_AGE_MS = 2 * 60_000;
/** The sign-in that the registration form performs by itself is not a second event. */
const LOGIN_AFTER_SIGN_UP_WINDOW_MS = 60_000;
const MAX_RELEASED_WAITING = 40;

let config: GoogleAnalyticsConfig = DISABLED_GOOGLE_ANALYTICS_CONFIG;
let permitted = false;
let current: PageState | null = null;
/** A page view has been reported since this page was loaded. */
let reportedBefore = false;
/** The reported address of the page before the current one; null when that page was not reported. */
let previousLocation: string | null = null;
let cartReader: (() => unknown) | null = null;
let heldLogin: { method: string; at: number } | null = null;
let suppressLoginUntil = 0;
const releasedSent = new Set<string>();
/**
 * Purchases and refunds the server has released that could not be handed over
 * at that moment (the visitor had just moved into an excluded area). The
 * server will not release them again, so they wait here for the next page
 * that may report them.
 */
let releasedWaiting: ReleasedEvent[] = [];

function active(): boolean {
  return config.enabled && permitted && getAnalyticsConsent() === 'granted';
}

function origin(): string {
  return window.location.origin;
}

/** May anything be handed to Google's tag right now? */
function sendable(): boolean {
  return active() && current !== null && current.status === 'open' && isGoogleTagSending(config);
}

/**
 * Hand over an event that happened on `state`'s page, described as that page.
 * Refused unless that page was reported, the event is allowed for its area,
 * and the page the visitor is on now may be measured as well.
 */
function sendFrom(state: PageState, event: AnalyticsEventName, parameters: Record<string, unknown>): boolean {
  if (state.status !== 'open' || !state.page || !sendable()) return false;
  if (!eventAllowedIn(state.route.area, event)) return false;
  return sendGoogleTagEvent(event, parameters, state.page);
}

/**
 * This page is not measured: Google's tag is switched off for as long as the
 * visitor is on it. `null` when there is no page at all (its address could
 * not be classified).
 */
function block(state: PageState | null): void {
  if (state) {
    state.status = 'blocked';
    state.page = null;
  }
  // Off first, so that nothing below is handed to a tag that may still send.
  stopGoogleTag(config);
  // Should anything get past the off switch, it carries no address of this page.
  setGoogleTagPage({ location: `${origin()}/`, referrer: '', title: '' });
}

function open(state: PageState): void {
  const location = pageLocation(state.route, origin(), state.search);
  if (location === null) { block(state); return; }
  const referrer = reportedBefore ? previousLocation ?? `${origin()}/` : sanitizeReferrer(document.referrer, origin());
  state.page = { location, referrer, title: state.route.title };
  state.status = 'open';
  void ensureGoogleTagLoaded(config, state.page);
  setGoogleTagPage(state.page);
  if (sendFrom(state, 'page_view', {})) reportedBefore = true;
  flushHeldLogin(state);
  flushReleasedWaiting();
  // What the open page is: the cart, the checkout, or a product.
  reportPageEntry();
  void reportProductView(state);
}

/** Decide what the current page may do. Idempotent. */
function evaluate(): void {
  const state = current;
  if (!state) return;
  if (!active()) {
    // Not permitted (any more): a tag already on the page is told to stop,
    // and its cookies go if the person has said no. Google's off switch is
    // set for the configured property even if its tag was never started here
    // — Google's tag may be on the page for Google Ads. Purchases released to
    // the account that was permitted are not kept for whoever comes next.
    applyGoogleTagConsent();
    stopGoogleTag(config);
    releasedWaiting = [];
    if (state.status === 'pending') state.status = 'waiting';
    return;
  }
  if (state.route.area === 'excluded') { block(state); return; }
  if (state.status === 'open') {
    // Permitted again on a page already reported: resume, no second page view.
    if (state.page) void ensureGoogleTagLoaded(config, state.page);
    return;
  }
  if (state.status !== 'waiting') return;

  const productId = state.route.productId;
  if (productId === null) { open(state); return; }
  // A product page: if the product is a pharmacy product, this page is
  // treated exactly like the pharmacy section.
  const known = restrictedProductsIfKnown([productId]);
  if (known) {
    if (known.has(productId)) block(state); else open(state);
    return;
  }
  state.status = 'pending';
  holdGoogleTag(config);
  state.settled = restrictedProducts([productId]).then((restricted) => {
    if (current !== state || state.status !== 'pending') return;
    if (!active()) { state.status = 'waiting'; return; }
    if (restricted.has(productId)) block(state); else open(state);
  }).catch(() => { if (current === state && state.status === 'pending') block(state); });
}

/**
 * `evaluate`, failing closed: if deciding what the page may do breaks, the
 * page is treated as excluded and Google's tag is switched off — it is never
 * left running on a page nobody could vouch for.
 */
function evaluateSafely(): void {
  try {
    evaluate();
  } catch {
    try { block(current); } catch { /* nothing more can be done here; the gate refuses to send from a blocked page */ }
  }
}

// ---------------------------------------------------------------------------
// Set-up
// ---------------------------------------------------------------------------

/**
 * Tell the tracker what the admin configured and whether the person using
 * this browser may be measured. `permitted` is decided outside (device choice,
 * and for an account the account-wide choice — lib/analytics/sync.ts); the
 * device choice is checked again here on every send.
 */
export function setAnalyticsState(next: { config: GoogleAnalyticsConfig; permitted: boolean }): void {
  try {
    config = next.config;
    permitted = next.permitted === true;
    evaluateSafely();
  } catch { /* never affect the page */ }
}

/** Where cart and checkout events read the cart from. */
export function setAnalyticsCartReader(reader: (() => unknown) | null): void {
  cartReader = reader;
}

/**
 * The visitor is now on this page. A change of query string alone is not a
 * new page: the reported address does not contain it.
 */
export function enterPage(pathname: string, search: string): void {
  try {
    if (typeof window === 'undefined') return;
    if (typeof pathname !== 'string') throw new TypeError('not a page address');
    const path = normalizePathname(pathname);
    if (current && current.pathname === path) {
      current.search = search;
      return;
    }
    const route = classifyPath(path);
    previousLocation = current && current.status === 'open' && current.page ? current.page.location : null;
    current = {
      pathname: path,
      search,
      route,
      status: 'waiting',
      page: null,
      settled: Promise.resolve(),
      entryEventSent: false,
      paymentInfoSent: false,
      product: null,
      productViewSent: false,
      productViewInFlight: false,
      searchesSent: new Set(),
      listsSent: new Set(),
    };
    evaluateSafely();
  } catch {
    // The address could not be classified. The visitor is on a page nobody
    // can vouch for: there is no page to measure, and the tag is switched off.
    current = null;
    try { block(null); } catch { /* the gate refuses to send without a page */ }
  }
}

/** How the current page is classified, for callers that want to skip work early. */
export function currentAnalyticsRoute(): AnalyticsRoute | null {
  return current?.route ?? null;
}

/**
 * True when a purchase or refund could be handed to Google right now. The
 * server releases each one exactly once, so they are asked for only when this
 * is true.
 */
export function canReportPurchases(): boolean {
  try { return sendable() && current !== null && eventAllowedIn(current.route.area, 'purchase'); } catch { return false; }
}

// ---------------------------------------------------------------------------
// Events that name products — always screened first
// ---------------------------------------------------------------------------

interface ItemEventOptions {
  withQuantity?: boolean;
  extra?: Record<string, unknown>;
}

/**
 * Report an event naming these products — after the server has confirmed
 * which of them are not pharmacy products. Products that are, are left out;
 * an event with nothing left is not sent. Resolves true if it was sent.
 *
 * The event is described as the page it happened on, also when the visitor
 * has moved to another page by the time the server has answered — and it is
 * sent only if that later page may be measured too.
 */
function sendItems(event: AnalyticsEventName, products: readonly AnalyticsProduct[], options: ItemEventOptions = {}): Promise<boolean> {
  try {
    const started = current;
    // Nothing is asked of the server unless the event could be sent at all.
    if (!active() || !started || (started.status !== 'open' && started.status !== 'pending')) return Promise.resolve(false);
    if (!eventAllowedIn(started.route.area, event) || products.length === 0) return Promise.resolve(false);
    const ids = products.map((product) => product.id);

    const finish = (restricted: Set<number>): boolean => {
      const allowed = products.filter((product) => !restricted.has(product.id));
      if (allowed.length === 0) return false;
      return sendFrom(started, event, { ...(options.extra ?? {}), ...itemParameters(allowed, options) });
    };

    // Already checked: handed over at once. (A click on a product link is
    // followed by a page change straight away.)
    if (started.status === 'open') {
      const known = restrictedProductsIfKnown(ids);
      if (known) return Promise.resolve(finish(known));
    }
    return restrictedProducts(ids)
      .then(async (restricted) => {
        // The page it happened on, and the page the visitor is on by now, may
        // themselves still be waiting for their own check.
        await started.settled;
        const now = current;
        if (now && now !== started) await now.settled;
        return finish(restricted);
      })
      .catch(() => false);
  } catch {
    // The check could not even be started: no product is named.
    return Promise.resolve(false);
  }
}

function reportProductView(state: PageState): Promise<boolean> {
  const product = state.product;
  if (!product || state.productViewSent || state.productViewInFlight) return Promise.resolve(false);
  if (state !== current || (state.status !== 'open' && state.status !== 'pending')) return Promise.resolve(false);
  state.productViewInFlight = true;
  return sendItems('view_item', [product]).then((sent) => {
    state.productViewInFlight = false;
    if (sent) state.productViewSent = true;
    return sent;
  });
}

/** A product page finished loading its product. Reported once per visit to the page. */
export function trackProductView(product: AnalyticsProduct): Promise<boolean> {
  try {
    const state = current;
    if (!state || state.route.productId !== product.id) return Promise.resolve(false);
    // Remembered for this visit to the page: if analytics is allowed while
    // the page is still open, the page is reported as what it is.
    state.product = product;
    return reportProductView(state);
  } catch {
    return Promise.resolve(false);
  }
}

/**
 * A list page received products, possibly for a search.
 *
 *  - The products of the list are reported as `view_item_list`.
 *  - The search term is reported as `search` — unless the results include a
 *    pharmacy product. Such a search is very likely about health, so its text
 *    is not reported at all.
 */
export function trackProductList(products: readonly AnalyticsProduct[], search: { term: unknown } | null = null): Promise<boolean> {
  try {
    const state = current;
    const list = state?.route.list ?? null;
    if (!state || !list || !active() || state.status !== 'open') return Promise.resolve(false);
    const term = search ? reportableSearchTerm(search.term) : null;
    const shown = products.slice(0, MAX_LIST_ITEMS);
    const signature = shown.map((product) => product.id).join(',');
    const reportList = shown.length > 0 && !state.listsSent.has(signature) && state.listsSent.size < MAX_LISTS_PER_PAGE;
    const reportSearch = term !== null && !state.searchesSent.has(term);
    if (!reportList && !reportSearch) return Promise.resolve(false);
    if (reportList) state.listsSent.add(signature);
    if (reportSearch && term !== null) state.searchesSent.add(term);

    // Every product of the response counts for the search rule, not only the ones reported.
    return restrictedProducts(products.map((product) => product.id)).then((restricted) => {
      if (current !== state) return false;
      let sent = false;
      if (reportSearch && term !== null && restricted.size === 0) sent = sendFrom(state, 'search', { search_term: term }) || sent;
      if (reportList) {
        const allowed = shown.filter((product) => !restricted.has(product.id));
        if (allowed.length > 0) {
          sent = sendFrom(state, 'view_item_list', { item_list_id: list.id, item_list_name: list.name, ...itemParameters(allowed) }) || sent;
        }
      }
      return sent;
    }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

/** A link to a product was followed from a catalogue page. */
export function trackSelectItem(productId: number): Promise<boolean> {
  try {
    const state = current;
    if (!state || state.route.productId === productId) return Promise.resolve(false);
    const product: AnalyticsProduct = rememberedProduct(productId)
      ?? { id: productId, name: '', price: null, currency: null, brand: null, category: null, quantity: null };
    const listName = state.route.list?.name ?? state.route.title;
    return sendItems('select_item', [product], { extra: { item_list_name: listName } });
  } catch {
    return Promise.resolve(false);
  }
}

/** A product was added to a wishlist. */
export function trackWishlistAdd(productId: number): Promise<boolean> {
  try {
    const product = rememberedProduct(productId);
    if (!product) return Promise.resolve(false);
    return sendItems('add_to_wishlist', [product]);
  } catch {
    return Promise.resolve(false);
  }
}

/** A cart line gained or lost `units`. */
export function trackCartChange(event: 'add_to_cart' | 'remove_from_cart', line: unknown, units: number): Promise<boolean> {
  try {
    const product = readCartLine(line);
    if (!product || !Number.isInteger(units) || units <= 0) return Promise.resolve(false);
    return sendItems(event, [{ ...product, quantity: units }], { withQuantity: true });
  } catch {
    return Promise.resolve(false);
  }
}

function cartProducts(): AnalyticsProduct[] {
  let lines: unknown = null;
  try { lines = cartReader ? cartReader() : null; } catch { lines = null; }
  if (!Array.isArray(lines)) return [];
  return lines.map(readCartLine).filter((product): product is AnalyticsProduct => product !== null);
}

/** `view_cart` on the cart page and `begin_checkout` on the checkout page, once per visit to the page. */
function reportPageEntry(): void {
  const state = current;
  if (!state || state.entryEventSent || state.status !== 'open') return;
  const event = state.route.pattern === '/cart' ? 'view_cart' : state.route.pattern === '/checkout' ? 'begin_checkout' : null;
  if (!event) return;
  const products = cartProducts();
  // An empty cart is not reported; the cart may simply not have been restored yet.
  if (products.length === 0) return;
  state.entryEventSent = true;
  void sendItems(event, products, { withQuantity: true });
}

/** The cart was restored from storage: a cart or checkout page that opened before that can now report itself. */
export function notifyCartRestored(): void {
  try { reportPageEntry(); } catch { /* never affect the page */ }
}

/** An order was placed from the checkout page. Reported once per visit to the page. */
export function trackPaymentInfo(paymentType: unknown): Promise<boolean> {
  try {
    const state = current;
    if (!state || state.route.pattern !== '/checkout' || state.paymentInfoSent) return Promise.resolve(false);
    const products = cartProducts();
    if (products.length === 0) return Promise.resolve(false);
    state.paymentInfoSent = true;
    const type = typeof paymentType === 'string' && /^[A-Za-z_]{2,32}$/.test(paymentType) ? paymentType.toLowerCase() : null;
    return sendItems('add_payment_info', products, { withQuantity: true, extra: type ? { payment_type: type } : {} });
  } catch {
    return Promise.resolve(false);
  }
}

// ---------------------------------------------------------------------------
// Events that name nothing
// ---------------------------------------------------------------------------

function flushHeldLogin(state: PageState): void {
  const held = heldLogin;
  if (!held) return;
  heldLogin = null;
  if (Date.now() - held.at > HELD_LOGIN_MAX_AGE_MS) return;
  // Only under a choice made before the sign-in happened: nothing from before
  // somebody allowed analytics is reported. (That the choice is a "yes" is
  // checked, as for every event, when it is handed over.)
  const record = getAnalyticsConsentRecord();
  if (!record || Date.parse(record.at) > held.at) return;
  sendFrom(state, 'login', { method: held.method });
}

/**
 * Somebody signed in. `method` is how — `password` or `oauth` — never who.
 *
 * A sign-in often cannot be reported at the moment it happens: signing in
 * with Google, Facebook or Apple completes on a return page whose address
 * carries a one-time code, so that page is excluded; and that somebody
 * allowed analytics for their account is only known once they are signed in.
 * Such a sign-in is kept for two minutes and reported from the next page that
 * may be measured — if the "yes" it is reported under was given before it.
 *
 * A sign-in on a staff, health, identity or operator page is never kept and
 * never reported.
 */
export function trackLogin(method: 'password' | 'oauth'): boolean {
  try {
    if (Date.now() < suppressLoginUntil) {
      suppressLoginUntil = 0;
      return false;
    }
    const state = current;
    if (!state) return false;
    if (sendFrom(state, 'login', { method })) return true;
    if (state.route.area !== 'excluded' || state.route.excludedBecause === 'credential') {
      // Only the method and the time are kept.
      heldLogin = { method, at: Date.now() };
    }
    return false;
  } catch {
    return false;
  }
}

/** An account was created. The automatic sign-in that follows is not reported as a `login`. */
export function trackSignUp(method: 'password'): boolean {
  try {
    suppressLoginUntil = Date.now() + LOGIN_AFTER_SIGN_UP_WINDOW_MS;
    return current ? sendFrom(current, 'sign_up', { method }) : false;
  } catch {
    return false;
  }
}

/** An enquiry, a review or a booking request was submitted. The event says that it happened and nothing else. */
export function trackAction(event: 'generate_lead' | 'review_submitted' | 'service_booking_requested'): boolean {
  try { return current ? sendFrom(current, event, {}) : false; } catch { return false; }
}

/**
 * Hand a purchase or refund that the server released to Google's tag. Returns
 * true if it was handed over. The same release is never sent twice from one
 * page.
 */
export function dispatchReleasedEvent(released: ReleasedEvent): boolean {
  try {
    if (releasedSent.has(released.eventId)) return false;
    if (!canReportPurchases() || !current) {
      // Not now — but only if it could be later: never keep anything for a
      // browser that is no longer permitted.
      if (active() && releasedWaiting.length < MAX_RELEASED_WAITING) releasedWaiting.push(released);
      return false;
    }
    // Recorded first, so that a failure inside Google's tag cannot lead to a repeat.
    releasedSent.add(released.eventId);
    return sendFrom(current, released.event, released.parameters);
  } catch {
    return false;
  }
}

function flushReleasedWaiting(): void {
  if (releasedWaiting.length === 0) return;
  const waiting = releasedWaiting;
  releasedWaiting = [];
  for (const released of waiting) dispatchReleasedEvent(released);
}

/** Test hook: forget the page, the configuration and everything remembered. */
export function resetAnalyticsTrackerForTests(): void {
  config = DISABLED_GOOGLE_ANALYTICS_CONFIG;
  permitted = false;
  current = null;
  reportedBefore = false;
  previousLocation = null;
  cartReader = null;
  heldLogin = null;
  suppressLoginUntil = 0;
  releasedSent.clear();
  releasedWaiting = [];
}
