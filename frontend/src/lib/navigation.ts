/**
 * WMPC global navigation registry — the single source of truth for the
 * public menu, the "All pages" mega-menu, the /all-pages directory and every
 * footer. All homepage themes (MARKETPLACE, ENTERPRISE, COMMERCE, SOURCING,
 * B2B, CHRISTMAS and the CLASSIC family) render from this file, so a page
 * added to lib/siteCatalog.ts automatically appears in every theme.
 *
 * Wallet rule (product requirement): wallet links are `authOnly`. They are
 * NEVER rendered for guests — see `visibleLinks()` / `isAuthOnlyHref()`.
 * The wallet page itself is also behind ProtectedRoute and the API
 * `/wallet` endpoint requires `authenticate`.
 */

import {
  getPage,
  isAuthOnlyHref,
  menuGroups,
  type PageGroup,
} from './siteCatalog';

export interface NavLink {
  label: string;
  href: string;
  /** Only render when the visitor is signed in (e.g. Wallet, Orders). */
  authOnly?: boolean;
  badge?: string;
}

export interface NavSection {
  title: string;
  links: NavLink[];
}

/** Top menu shown on every public page / every homepage theme. */
const MAIN_HREFS = [
  '/',
  '/products',
  '/software',
  '/categories',
  '/deals',
  '/store',
  '/food-vendors',
  '/pharmacy',
  '/professional-services',
  '/services',
  '/gift-cards',
  '/live',
  '/events',
  '/blog',
  '/forum',
  '/sell',
  '/track-order',
  '/help',
] as const;

export const MAIN_MENU: NavLink[] = MAIN_HREFS.map((href) => {
  if (href === '/') return { label: 'Home', href };
  const page = getPage(href);
  return {
    label: page?.label ?? href,
    href,
    authOnly: page?.authOnly,
    badge: page?.badge,
  };
});

/**
 * Every page in the generated mega-menu / footer, grouped. Directory-only
 * platform capabilities live in lib/siteCatalog.ts and are surfaced on
 * /all-pages plus the XML sitemap without crowding the storefront menu.
 */
export const ALL_PAGES: NavSection[] = menuGroups().map((group) => ({
  title: group.title,
  links: group.pages.map((page) => ({
    label: page.label,
    href: page.href,
    authOnly: page.authOnly,
    badge: page.badge,
  })),
}));

/** Footer columns — identical on every theme and every page. */
export const FOOTER_COLUMNS: NavSection[] = ALL_PAGES;

/** The "All pages" directory that lists every public route. */
export const ALL_PAGES_ENTRY: NavLink = { label: 'All pages', href: '/all-pages' };

/** Homepage themes: every theme exposes the same menu + footer links. */
export const HOMEPAGE_THEMES = [
  'MARKETPLACE', 'ENTERPRISE', 'COMMERCE', 'SOURCING', 'B2B', 'CHRISTMAS',
  'CLASSIC', 'MINIMAL', 'BOLD', 'EDITORIAL', 'DEALS',
] as const;

/**
 * Primary links for a theme header. Theme-specific headers use the same
 * registry (rather than their own hardcoded subsets) so every theme shows the
 * complete marketplace menu. `All pages` is appended by the renderer.
 */
export function themePrimaryLinks(isAuthenticated: boolean): NavLink[] {
  return visibleLinks(MAIN_MENU, isAuthenticated);
}

/** Filter a link list for the current visitor. Guests never see authOnly (wallet etc.). */
export function visibleLinks(links: NavLink[], isAuthenticated: boolean): NavLink[] {
  return links.filter((link) => isAuthenticated || !link.authOnly);
}

export function visibleSections(sections: NavSection[], isAuthenticated: boolean): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      links: visibleLinks(section.links, isAuthenticated),
    }))
    .filter((section) => section.links.length > 0);
}

/** True when a route is account-only (wallet, orders, messages, profile…). */
export { isAuthOnlyHref };
export type { PageGroup };

/** Routes where the public site chrome (menu/footer) must not render. */
const CHROME_FREE_PREFIXES = [
  '/developer/licensing/',
  '/library/licenses', '/dashboard', '/admin', '/super-admin', '/control-admin', '/vendor/',
  '/login', '/register', '/forgot-password', '/reset-password', '/portal', '/access-denied',
];

export function showSiteChrome(pathname: string | null): boolean {
  if (!pathname) return true;
  return !CHROME_FREE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

/**
 * The mobile bottom bar is a universal utility on every application route.
 * This deliberately has a wider scope than the desktop site chrome: public,
 * authentication, role-workspace and embedded pages all keep the same global
 * navigation, including future routes that do not need to register here.
 */
export function showMobileBottomNavigation(_pathname: string | null): boolean {
  return true;
}

/**
 * Product detail surfaces hide the marketing announcement bar. Nothing may
 * sit above or overlap the product content, the image gallery or the
 * full-size viewer, and those pages' headers do not reserve the bar's height.
 * Listing pages (`/products`, `/services`, `/auctions`) and every other route
 * keep the bar exactly where it is today.
 */
const PRODUCT_DETAIL_PREFIXES = ['/products/', '/services/', '/auctions/', '/pharmacy/medicines/', '/cars/'];

export function showAnnouncementBar(pathname: string | null): boolean {
  if (!pathname) return true;
  return !PRODUCT_DETAIL_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}
