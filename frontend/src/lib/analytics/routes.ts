// ============================================================
// WMPC — Google Analytics: which pages may be measured, and what a page is
// called when it is.
//
// Google's tag reports the browser's address and title on its own. Left to
// itself it would send order ids, invoice tokens, search text, prescription
// pages and admin screens. So nothing here trusts the browser's address:
// every path is matched against the generated list of real pages
// (lib/pageRoutes.json) and placed in one of three areas.
//
//   excluded   Nothing at all is sent, and Google's tag is not loaded on a
//              direct visit. Staff and admin consoles and their sign-in
//              pages, the pharmacy and health sections, identity
//              verification, operator consoles, and every page whose address
//              is itself a credential (invoice links, shared wishlists, gift
//              card claims, password reset, sign-in callbacks, tracking and
//              referral links).
//
//   standard   THE DEFAULT. A page view under the page's pattern — the
//              address with every id replaced by its placeholder, e.g.
//              `/dashboard/invoices/[id]` — and only the shopping and
//              sign-in events: cart, checkout, payment, purchase, refund,
//              login, sign_up. A page added tomorrow lands here without
//              anyone deciding anything.
//
//   catalogue  An explicit list of shop and content pages. Product, list,
//              search and enquiry events may be reported from these, and the
//              ones marked `realPath` report their real address, because
//              that address names public content (a product, a store, a
//              blog article) and nothing about the visitor.
//
// The page title is never read from the browser. It comes from the site
// catalogue or from the tables below, so a title such as "Order 1234" or
// "Chat with Ada" cannot reach Google.
// ============================================================

import pageRoutes from '../pageRoutes.json';
import { SITE_PAGES } from '../siteCatalog';

export type AnalyticsArea = 'excluded' | 'standard' | 'catalogue';

/** Why a page is excluded. Shown in the admin's coverage table and in the docs. */
export type ExclusionReason = 'staff' | 'health' | 'identity' | 'credential' | 'console';

export interface AnalyticsItemList {
  id: string;
  name: string;
}

export interface AnalyticsRoute {
  /** The page pattern from lib/pageRoutes.json, or null when the address is not a page of this site. */
  pattern: string | null;
  area: AnalyticsArea;
  /** Set when `area` is `excluded`. */
  excludedBecause: ExclusionReason | null;
  /** The path reported to Google. Empty when the page is excluded. */
  path: string;
  /** The title reported to Google. Empty when the page is excluded. */
  title: string;
  /**
   * The product this page is about (`/products/123`). Such a page must be
   * screened first: if the product is a pharmacy product the page is treated
   * as excluded.
   */
  productId: number | null;
  /** Set on pages whose product lists may be reported. */
  list: AnalyticsItemList | null;
}

/** What a path that is not a page of this site (a 404) is reported as. */
export const UNMATCHED_PATH = '/(not-found)';
const MAX_REPORTED_PATH_LENGTH = 200;

/**
 * Sections where nothing is measured. A prefix covers the page itself and
 * everything beneath it, including pages that do not exist yet.
 */
const EXCLUDED_PREFIXES: ReadonlyArray<readonly [prefix: string, reason: ExclusionReason]> = [
  // Staff and admin consoles, and their sign-in pages.
  ['/admin', 'staff'],
  ['/dashboard/admin', 'staff'],
  ['/dashboard/super-admin', 'staff'],
  ['/dashboard/control-admin', 'staff'],
  ['/control-admin', 'staff'],
  ['/super-admin', 'staff'],
  ['/pos', 'staff'],
  // Pharmacy and health: what somebody looks at here is health information.
  ['/pharmacy', 'health'],
  ['/health', 'health'],
  ['/dashboard/vendor/pharmacy', 'health'],
  // Identity documents.
  ['/identity-verification', 'identity'],
  ['/digital-identity', 'identity'],
  // The address itself is a credential, or carries one.
  ['/invoice', 'credential'],
  ['/wishlist/shared', 'credential'],
  ['/gift-cards/claim', 'credential'],
  ['/gift-cards/card', 'credential'],
  ['/gift-cards/verify', 'credential'],
  ['/track', 'credential'],
  ['/r', 'credential'],
  ['/reset-password', 'credential'],
  ['/verify-email', 'credential'],
  ['/auth', 'credential'],
  ['/checkout/tg', 'credential'],
  ['/checkout/wa', 'credential'],
  ['/account/link-telegram', 'credential'],
  // Telegram opens this page with the visitor's Telegram identity in the address.
  ['/telegram-mini-app', 'credential'],
];

interface CataloguePage {
  /** Title to report; defaults to the site catalogue's label for the page. */
  title?: string;
  /** Report the real address rather than the pattern. Only for addresses that name public content. */
  realPath?: true;
  /** Product lists shown on this page may be reported, under this name. */
  list?: AnalyticsItemList;
}

/**
 * Pages from which product, list, search and enquiry events may be reported.
 * Everything not listed here (and not excluded) is `standard`.
 *
 * Deliberately NOT listed, so they stay templated: community and forum pages
 * (what somebody reads there can be personal), provider profiles (the address
 * holds a person's id) and every account, vendor and checkout page. Service
 * pages are listed so that a booking request can be counted, but keep their
 * pattern: a service can be legal, medical or security-related.
 */
const CATALOGUE_PAGES: Readonly<Record<string, CataloguePage>> = {
  '/': { title: 'Home' },
  '/products': { list: { id: 'catalogue', name: 'Catalogue' } },
  '/products/[id]': { title: 'Product', realPath: true },
  '/products/top-selling': {},
  '/search': { title: 'Search', list: { id: 'search_results', name: 'Search results' } },
  '/categories': {},
  '/deals': {},
  '/recommendations': {},
  '/marketplaces': {},
  '/store': {},
  '/stores/[vendorId]': { title: 'Store', realPath: true, list: { id: 'store', name: 'Store' } },
  '/s/[store]/[[...slug]]': { title: 'Storefront', realPath: true },
  '/auctions': {},
  '/auctions/[id]': { title: 'Auction', realPath: true },
  '/events': {},
  '/events/[id]': { title: 'Event', realPath: true },
  '/blog': {},
  '/blog/[slug]': { title: 'Blog article', realPath: true },
  '/help': {},
  '/help/[slug]': { title: 'Help article', realPath: true },
  '/pages/[slug]': { title: 'Page', realPath: true },
  '/courses/[id]': { title: 'Course', realPath: true },
  '/learning': {},
  '/live': {},
  '/stream/[id]': { title: 'Live stream', realPath: true },
  '/food': {},
  '/food-vendors': {},
  '/gift-cards': {},
  '/animal-livestock': {},
  '/b2b': {},
  '/services': {},
  '/professional-services': {},
  '/services/[id]': { title: 'Service' },
  '/services/listings/[id]': { title: 'Service listing' },
};

/** Kinds of path segment, in the order the router prefers them. */
const FIXED = 0;
const DYNAMIC = 1;
const CATCH_ALL = 2;
const OPTIONAL_CATCH_ALL = 3;

function segmentKind(segment: string): number {
  if (/^\[\[\.\.\..+\]\]$/.test(segment)) return OPTIONAL_CATCH_ALL;
  if (/^\[\.\.\..+\]$/.test(segment)) return CATCH_ALL;
  if (/^\[.+\]$/.test(segment)) return DYNAMIC;
  return FIXED;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The order in which the router tries two dynamic patterns: decided at the
 * first segment where they differ — a fixed segment before a dynamic one, a
 * dynamic one before a catch-all, an optional catch-all last; a pattern that
 * ends there comes before one that goes on.
 */
function comparePatterns(a: string, b: string): number {
  const left = a.split('/').filter(Boolean);
  const right = b.split('/').filter(Boolean);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    if (index >= left.length) return -1;
    if (index >= right.length) return 1;
    const kinds = segmentKind(left[index]) - segmentKind(right[index]);
    if (kinds !== 0) return kinds;
    if (left[index] !== right[index]) return left[index] < right[index] ? -1 : 1;
  }
  return 0;
}

/**
 * Build a matcher for a list of page patterns that resolves a path the way
 * Next.js does: a fixed page first, then the most specific dynamic one.
 * Exported so the rule can be tested on its own.
 */
export function createPageMatcher(patterns: readonly string[]): (pathname: string) => string | null {
  const fixed = new Set<string>();
  const dynamic: Array<{ pattern: string; test: RegExp }> = [];
  for (const pattern of patterns) {
    if (!pattern.includes('[')) {
      fixed.add(pattern);
      continue;
    }
    let source = '';
    for (const segment of pattern.split('/').filter(Boolean)) {
      const kind = segmentKind(segment);
      if (kind === OPTIONAL_CATCH_ALL) source += '(?:/.*)?';
      else if (kind === CATCH_ALL) source += '/.+';
      else if (kind === DYNAMIC) source += '/[^/]+';
      else source += `/${escapeRegExp(segment)}`;
    }
    dynamic.push({ pattern, test: new RegExp(`^${source || '/'}$`) });
  }
  dynamic.sort((a, b) => comparePatterns(a.pattern, b.pattern));
  return (pathname: string): string | null => {
    const path = normalizePathname(pathname);
    if (fixed.has(path)) return path;
    for (const candidate of dynamic) {
      if (candidate.test.test(path)) return candidate.pattern;
    }
    return null;
  };
}

const CATALOGUE_LABELS = new Map<string, string>();
const CONSOLE_PAGES = new Set<string>();
for (const page of SITE_PAGES) {
  CATALOGUE_LABELS.set(page.href, page.label);
  // The "Platform" group is the operator workspaces (secrets, CRM, tenants,
  // financial crime, …): staff tools that happen to have a public address.
  if (page.group === 'Platform') CONSOLE_PAGES.add(page.href);
}

/** The path without query, fragment, repeated or trailing slashes. Always starts with `/`. */
export function normalizePathname(pathname: string): string {
  const withoutQuery = String(pathname ?? '').split(/[?#]/)[0];
  const collapsed = `/${withoutQuery}`.replace(/\/{2,}/g, '/');
  return collapsed.length > 1 ? collapsed.replace(/\/+$/, '') || '/' : '/';
}

/** The page of this site that a path belongs to, or null. */
export const matchPagePattern = createPageMatcher(pageRoutes as string[]);

function under(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Vendor back-office pages are listed in the site catalogue's "Platform"
 * group as well. A vendor works on their own shop there, not on other
 * people's records, so they are measured as `standard` pages.
 */
const STANDARD_CONSOLE_EXCEPTIONS = ['/vendor'] as const;

function exclusionFor(path: string, pattern: string | null): ExclusionReason | null {
  // Compared without regard to case, so that a mistyped address beneath an
  // excluded section is excluded too.
  const lower = path.toLowerCase();
  for (const [prefix, reason] of EXCLUDED_PREFIXES) {
    if (under(lower, prefix)) return reason;
  }
  if (pattern !== null && CONSOLE_PAGES.has(pattern) && !Object.prototype.hasOwnProperty.call(CATALOGUE_PAGES, pattern)) {
    // An operator workspace — unless it is also one of the account or vendor
    // sections handled as `standard` below.
    return STANDARD_CONSOLE_EXCEPTIONS.some((prefix) => under(lower, prefix)) ? null : 'console';
  }
  return null;
}

/** A real address is reported only if nothing in it looks like personal data. */
function safeRealPath(path: string): boolean {
  if (path.length > MAX_REPORTED_PATH_LENGTH) return false;
  let decoded = path;
  try { decoded = decodeURIComponent(path); } catch { return false; }
  return !/[@\s]/.test(decoded);
}

/** Classify a path. Pure: the same path always gives the same answer. */
export function classifyPath(pathname: string): AnalyticsRoute {
  const path = normalizePathname(pathname);
  const pattern = matchPagePattern(path);
  const excludedBecause = exclusionFor(path, pattern);
  if (excludedBecause) {
    return { pattern, area: 'excluded', excludedBecause, path: '', title: '', productId: null, list: null };
  }
  if (pattern === null) {
    return { pattern: null, area: 'standard', excludedBecause: null, path: UNMATCHED_PATH, title: 'Page not found', productId: null, list: null };
  }
  const catalogue = Object.prototype.hasOwnProperty.call(CATALOGUE_PAGES, pattern) ? CATALOGUE_PAGES[pattern] : null;
  const title = catalogue?.title ?? CATALOGUE_LABELS.get(pattern) ?? pattern;
  if (!catalogue) {
    return { pattern, area: 'standard', excludedBecause: null, path: pattern, title, productId: null, list: null };
  }
  let productId: number | null = null;
  let reportedPath = pattern;
  if (pattern === '/products/[id]') {
    // Only a well-formed product id is reported as an address.
    const match = /^\/products\/([1-9]\d{0,11})$/.exec(path);
    if (match) {
      productId = Number(match[1]);
      reportedPath = path;
    }
  } else if (catalogue.realPath && safeRealPath(path)) {
    reportedPath = path;
  }
  return { pattern, area: 'catalogue', excludedBecause: null, path: reportedPath, title, productId, list: catalogue.list ?? null };
}

/** The patterns named in the catalogue table above. Every one must be a page of the site (tests/lib/googleAnalyticsRoutes.test.ts). */
export const CATALOGUE_PATTERNS: readonly string[] = Object.keys(CATALOGUE_PAGES);

/** Every page of the site with its classification — for the admin's coverage table, the docs and the tests. */
export function describeAllPages(): Array<{ pattern: string; area: AnalyticsArea; excludedBecause: ExclusionReason | null; realPath: boolean }> {
  return (pageRoutes as string[]).map((pattern) => {
    // A pattern classifies as itself: `[id]` is an ordinary path segment.
    const route = classifyPath(pattern);
    const catalogue = Object.prototype.hasOwnProperty.call(CATALOGUE_PAGES, pattern) ? CATALOGUE_PAGES[pattern] : null;
    return { pattern, area: route.area, excludedBecause: route.excludedBecause, realPath: route.area === 'catalogue' && catalogue?.realPath === true };
  });
}

// ---------------------------------------------------------------------------
// Addresses
// ---------------------------------------------------------------------------

/** Campaign and ad-click parameters. Everything else in a query string is dropped. */
export const KEPT_QUERY_PARAMETERS: readonly string[] = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'utm_source_platform', 'utm_creative_format', 'utm_marketing_tactic',
  'gclid', 'dclid', 'gbraid', 'wbraid', 'gad_source', 'srsltid',
];
const MAX_QUERY_VALUE_LENGTH = 200;

/** True when text looks like an email address or a phone / account number. */
export function looksLikePersonalData(value: string): boolean {
  if (/@|%40/i.test(value)) return true;
  // Seven or more digits in a row, allowing the separators people type in phone numbers.
  return /(?:\d[\s().+-]{0,2}){7,}/.test(value);
}

/** The campaign parameters of a query string, in a fixed order, with anything personal-looking dropped. */
export function keptQuery(search: string): string {
  let params: URLSearchParams;
  try { params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search); } catch { return ''; }
  const kept = new URLSearchParams();
  for (const name of KEPT_QUERY_PARAMETERS) {
    const value = params.get(name);
    if (value === null || value === '' || value.length > MAX_QUERY_VALUE_LENGTH || looksLikePersonalData(value)) continue;
    kept.set(name, value);
  }
  const text = kept.toString();
  return text ? `?${text}` : '';
}

/**
 * The address reported for a page: this site's origin, the reported path and
 * the campaign parameters. Null for an excluded page.
 */
export function pageLocation(route: AnalyticsRoute, origin: string, search: string): string | null {
  if (route.area === 'excluded') return null;
  return `${origin}${route.path}${keptQuery(search)}`;
}

/**
 * The referrer reported for the first page of a visit.
 *  - Another site: its origin only. Not the path: the page a visitor comes
 *    back from can be a payment page or a sign-in page whose address holds a
 *    one-time reference.
 *  - This site: the reported address of that page, or just the origin when it
 *    was an excluded page. A product page is given as its pattern, never its
 *    real address: whether that product is a pharmacy product cannot be known
 *    at this point, and a pharmacy product must not be named.
 *  - Unreadable or empty: none.
 */
export function sanitizeReferrer(referrer: string, origin: string): string {
  if (!referrer) return '';
  let url: URL;
  try { url = new URL(referrer); } catch { return ''; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
  if (url.origin !== origin) return `${url.origin}/`;
  const route = classifyPath(url.pathname);
  if (route.area === 'excluded') return `${origin}/`;
  return `${origin}${route.productId !== null && route.pattern !== null ? route.pattern : route.path}`;
}

// ---------------------------------------------------------------------------
// Search terms
// ---------------------------------------------------------------------------

const MAX_SEARCH_TERM_LENGTH = 100;

/**
 * A search term fit to report, or null. Lower-cased and trimmed so that the
 * same search counts once. Dropped when it is empty, very long, or looks like
 * an email address or a phone / order / account number: people paste those
 * into search boxes.
 */
export function reportableSearchTerm(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const term = raw.replace(/\s+/g, ' ').trim().toLowerCase();
  if (term.length < 2 || term.length > MAX_SEARCH_TERM_LENGTH) return null;
  if (looksLikePersonalData(term)) return null;
  return term;
}
