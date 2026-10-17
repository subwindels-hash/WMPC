/**
 * WMPC global navigation registry — the single source of truth for the
 * public menu, the "All Pages" mega-menu and every footer (all homepage
 * themes + the global site footer render from this file, so a page added
 * here appears in every menu and every footer automatically).
 *
 * Wallet rule (product requirement): wallet links are `authOnly`. They are
 * NEVER rendered for guests — see `visibleLinks()`. The wallet itself also
 * stays behind ProtectedRoute on /wallet and `authenticate` on the API.
 */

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
export const MAIN_MENU: NavLink[] = [
  { label: 'Home', href: '/' },
  { label: 'Shop', href: '/products' },
  { label: 'Categories', href: '/categories' },
  { label: 'Deals', href: '/deals', badge: 'HOT' },
  { label: 'Stores', href: '/store' },
  { label: 'Services', href: '/services' },
  { label: 'Gift Cards', href: '/gift-cards' },
  { label: 'Live Shopping', href: '/live' },
  { label: 'Events', href: '/events' },
  { label: 'Blog', href: '/blog' },
  { label: 'Sell on WMPC', href: '/sell' },
  { label: 'Track Order', href: '/track-order' },
];

/** Every public marketplace page, grouped for the mega-menu / sitemap UI. */
export const ALL_PAGES: NavSection[] = [
  {
    title: 'Shop',
    links: [
      { label: 'All Products', href: '/products' },
      { label: 'Categories', href: '/categories' },
      { label: 'Deals & Flash Sales', href: '/deals' },
      { label: 'Stores & Vendors', href: '/store' },
      { label: 'Gift Cards', href: '/gift-cards' },
      { label: 'Subscriptions', href: '/subscriptions' },
      { label: 'Live Shopping', href: '/live' },
      { label: 'Events & Tickets', href: '/events' },
      { label: 'Search', href: '/search' },
      { label: 'Recommendations', href: '/recommendations' },
    ],
  },
  {
    title: 'Services',
    links: [
      { label: 'All Services', href: '/services' },
      { label: 'Flights', href: '/services/flights' },
      { label: 'Bookings', href: '/bookings' },
      { label: 'Courses & Learning', href: '/learning' },
      { label: 'Digital Library', href: '/library' },
      { label: 'B2B Sourcing', href: '/b2b' },
      { label: 'Installments', href: '/installments' },
      { label: 'SMM Services', href: '/smm' },
    ],
  },
  {
    title: 'Sell & Earn',
    links: [
      { label: 'Sell on WMPC', href: '/sell' },
      { label: 'Vendor Hub', href: '/vendor' },
      { label: 'Creator Hub', href: '/creator' },
      { label: 'Affiliate Programme', href: '/affiliate' },
      { label: 'Partners', href: '/partners' },
      { label: 'App Store', href: '/app-store' },
      { label: 'Theme Studio', href: '/theme-studio' },
      { label: 'Developer Portal', href: '/developer' },
    ],
  },
  {
    title: 'My Account',
    links: [
      { label: 'Sign In', href: '/login' },
      { label: 'Create Account', href: '/register' },
      { label: 'Dashboard', href: '/dashboard', authOnly: true },
      { label: 'My Wallet', href: '/wallet', authOnly: true },
      { label: 'My Orders', href: '/orders', authOnly: true },
      { label: 'Cart', href: '/cart', authOnly: true },
      { label: 'Wishlist', href: '/wishlist', authOnly: true },
      { label: 'Messages', href: '/messages', authOnly: true },
      { label: 'Notifications', href: '/notification-center', authOnly: true },
      { label: 'Profile & Settings', href: '/profile', authOnly: true },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About WMPC', href: '/about' },
      { label: 'Blog & Stories', href: '/blog' },
      { label: 'Community Forum', href: '/forum' },
      { label: 'Trust & Safety', href: '/trust-reputation' },
      { label: 'Accessibility', href: '/accessibility' },
      { label: 'Contact Us', href: '/contact' },
    ],
  },
  {
    title: 'Support & Legal',
    links: [
      { label: 'Help Centre', href: '/help' },
      { label: 'FAQs', href: '/faq' },
      { label: 'Track Your Order', href: '/track-order' },
      { label: 'Shipping & Delivery', href: '/shipping' },
      { label: 'Returns & Refunds', href: '/returns' },
      { label: 'Customer Care', href: '/customer-care' },
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Marketplace Policies', href: '/policies' },
    ],
  },
];

/** Footer columns — identical on every theme and every page. */
export const FOOTER_COLUMNS: NavSection[] = ALL_PAGES;

/** Homepage themes: every theme exposes the same menu + footer links. */
export const HOMEPAGE_THEMES = [
  'MARKETPLACE', 'ENTERPRISE', 'COMMERCE', 'SOURCING', 'B2B', 'CHRISTMAS',
  'CLASSIC', 'MINIMAL', 'BOLD', 'EDITORIAL', 'DEALS',
] as const;

/** Filter a link list for the current visitor. Guests never see authOnly (wallet etc.). */
export function visibleLinks(links: NavLink[], isAuthenticated: boolean): NavLink[] {
  return links.filter((l) => isAuthenticated || !l.authOnly);
}

export function visibleSections(sections: NavSection[], isAuthenticated: boolean): NavSection[] {
  return sections
    .map((s) => ({ ...s, links: visibleLinks(s.links, isAuthenticated) }))
    .filter((s) => s.links.length > 0);
}

/** Routes where the public site chrome (menu/footer) must not render. */
const CHROME_FREE_PREFIXES = [
  '/dashboard', '/admin', '/super-admin', '/control-admin', '/vendor/',
  '/login', '/register', '/forgot-password', '/reset-password', '/portal', '/access-denied',
];

export function showSiteChrome(pathname: string | null): boolean {
  if (!pathname) return true;
  return !CHROME_FREE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}
