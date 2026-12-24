import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_PAGES,
  ALL_PAGES_ENTRY,
  FOOTER_COLUMNS,
  MAIN_MENU,
  showAnnouncementBar,
  showMobileBottomNavigation,
  themePrimaryLinks,
  visibleLinks,
  visibleSections,
} from '@/lib/navigation';
import { directoryGroups, SITE_PAGES } from '@/lib/siteCatalog';

const SYSTEM_ROUTES = new Set([
  // Signed-in vehicle buyer and seller workspaces.
  '/cars/my',
  '/cars/sell',
  '/cars/sell/parts',
  // Signed-in vendors only.
  '/supplier',
  '/', '/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/portal', '/access-denied',
  '/checkout', '/checkout/blockonomics', '/checkout/tg', '/checkout/wa', '/offline',
  // Return leg of the social sign-in redirect. It is never linked from the
  // menu: the backend sends the browser here with a one-time code.
  '/auth/oauth/callback',
  // Email-verification interstitial (2026-12-14). The only way in is the
  // link in a verification email (or the unverified-session redirect): it is
  // a system step, never a directory page or a menu/footer link.
  '/email-verification-required',
  // Public license-key verification form. Visitors enter from the
  // "Verify a license" CTA on /software-licensing and store content — a
  // utility step, not a directory page or a menu/footer link.
  '/license/verify',
  // Gift card claim landing (`/gift-cards/claim?token=…`). The ONLY way in is
  // the recipient's emailed link (or the `login?next=` return to it); the page
  // is `robots: noindex` and must never appear in the menu, footer or public
  // directory, so it belongs here rather than in the site catalog.
  '/gift-cards/claim',
  // POS workstation surfaces (`/pos` + hardware check). Till software an
  // authenticated cashier opens on the shop-floor device — never a public
  // directory page or a menu/footer link.
  '/pos', '/pos/hardware',
]);

const hrefs = (guest: boolean) =>
  visibleSections(ALL_PAGES, !guest).flatMap((s) => s.links.map((l) => l.href));

describe('global navigation registry', () => {
  it('exposes every marketplace page in the menu', () => {
    const all = hrefs(true);
    for (const p of ['/products', '/categories', '/deals', '/store', '/services', '/gift-cards',
      '/sell', '/about', '/contact', '/faq', '/help', '/track-order', '/shipping', '/returns',
      '/terms', '/privacy', '/blog', '/forum', '/live', '/events']) {
      expect(all, p).toContain(p);
    }
    expect(MAIN_MENU.length).toBeGreaterThan(8);
  });

  it('footer is generated from the same registry as the menu', () => {
    expect(FOOTER_COLUMNS).toBe(ALL_PAGES);
  });

  it('guests NEVER see a wallet anywhere (menu or footer)', () => {
    expect(hrefs(true)).not.toContain('/wallet');
    for (const col of visibleSections(FOOTER_COLUMNS, false)) {
      expect(col.links.map((l) => l.href)).not.toContain('/wallet');
    }
    expect(visibleLinks([{ label: 'Wallet', href: '/wallet', authOnly: true }], false)).toEqual([]);
  });

  it('the full directory defaults to public-only routes, not just the shared menus', () => {
    const guest = directoryGroups().flatMap(group => group.pages);
    expect(guest.some(page => page.href === '/wallet')).toBe(false);
    expect(guest.every(page => !page.authOnly)).toBe(true);
    expect(guest.map(page => page.href)).toContain('/cart');
    expect(directoryGroups(true).flatMap(group => group.pages).map(page => page.href)).toContain('/wallet');
  });

  it('signed-in users DO see their wallet', () => {
    expect(hrefs(false)).toContain('/wallet');
    expect(visibleLinks([{ label: 'Wallet', href: '/wallet', authOnly: true }], true)).toHaveLength(1);
  });

  it('includes every menu page from the site catalog in the generated menu', () => {
    const all = hrefs(false);
    for (const page of SITE_PAGES.filter((item) => item.menu !== false)) {
      expect(all, `${page.href} missing from menu/footer`).toContain(page.href);
    }
  });

  it('never exposes an auth-only catalog page to a guest', () => {
    const guest = hrefs(true);
    for (const page of SITE_PAGES.filter((item) => item.authOnly)) {
      expect(guest, `${page.href} leaked to guests`).not.toContain(page.href);
    }
  });

  it('every homepage theme receives the same registry-derived primary menu', () => {
    const guestMenu = themePrimaryLinks(false).map((link) => link.href);
    expect(guestMenu).toContain('/products');
    expect(guestMenu).toContain('/services');
    expect(guestMenu).not.toContain('/wallet');
    const signedInMenu = themePrimaryLinks(true).map((link) => link.href);
    expect(signedInMenu).toContain('/products');
  });

  it('every public route is listed in the site catalog (no orphan pages)', () => {
    const appDir = path.join(process.cwd(), 'src/app');
    const routes = fs.readdirSync(appDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name === 'page.tsx')
      .map((entry) => '/' + path.relative(appDir, path.join(entry.parentPath ?? entry.path, entry.name)).replace(/\\/g, '/').replace(/\/page\.tsx$/, ''))
      .map((route) => (route === '/page.tsx' ? '/' : route))
      .filter((route) => !route.includes('[') && !route.startsWith('/api'))
      .filter((route) => !/^\/(dashboard|admin|super-admin|control-admin|vendor|customer|delivery)(\/|$)/.test(route));
    const accounted = new Set([...SITE_PAGES.map((page) => page.href), ...SYSTEM_ROUTES]);
    for (const route of routes) {
      expect(accounted, `${route} is not in the site catalog or the system-route allowlist`).toContain(route);
    }
  });

  it('links the full site directory from the shared menu', () => {
    expect(ALL_PAGES.length).toBeGreaterThan(3);
    expect(ALL_PAGES_ENTRY.href).toBe('/all-pages');
    expect(FOOTER_COLUMNS).toBe(ALL_PAGES);
  });
});

describe('global mobile navigation route policy', () => {
  it.each([
    '/', '/products', '/products/101', '/search', '/categories', '/stores/7', '/s/abuja-market',
    '/cart', '/checkout', '/orders', '/wallet', '/notification-center', '/profile', '/account/link-telegram',
    '/learning', '/courses/12', '/events/8', '/subscriptions', '/bookings', '/services/4', '/login', '/register',
  ])('includes the customer route %s', (pathname) => {
    expect(showMobileBottomNavigation(pathname)).toBe(true);
  });

  it.each([
    '/dashboard', '/dashboard/admin/operations', '/admin', '/admin/login', '/super-admin/login',
    '/control-admin/login', '/vendor', '/vendor/products', '/delivery', '/delivery/login',
    '/portal', '/access-denied', '/telegram-mini-app', '/auth/oauth/callback',
  ])('also includes the application route %s', (pathname) => {
    expect(showMobileBottomNavigation(pathname)).toBe(true);
  });

  it('includes future routes and remains available before the pathname resolves', () => {
    expect(showMobileBottomNavigation('/future-unregistered-page')).toBe(true);
    expect(showMobileBottomNavigation('/vendor-settlements')).toBe(true);
    expect(showMobileBottomNavigation(null)).toBe(true);
  });
});

describe('showAnnouncementBar', () => {
  it.each([
    ['/products/13', false],
    ['/services/7', false],
    ['/auctions/1', false],
    ['/pharmacy/medicines/5', false],
    ['/', true],
    ['/products', true],
    ['/services', true],
    ['/auctions', true],
    ['/gift-cards', true],
    ['/help', true],
    [null, true],
  ] as Array<[string | null, boolean]>)('hides the bar only on product detail routes (%s -> %s)', (pathname, expected) => {
    expect(showAnnouncementBar(pathname)).toBe(expected);
  });
});
