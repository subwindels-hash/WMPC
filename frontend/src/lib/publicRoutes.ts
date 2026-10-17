import { PUBLIC_SITE_ROUTES } from './siteCatalog';

/**
 * Public, indexable WMPC routes.
 *
 * Generated from lib/siteCatalog.ts (the same registry that powers the menu,
 * footer and /all-pages directory), so a page can never be added to the menu
 * without also appearing in the XML sitemap. Private/auth/admin routes are
 * intentionally excluded — wallet, orders, account and admin surfaces are
 * never indexable.
 */
export const PUBLIC_ROUTES: readonly string[] = Array.from(
  new Set<string>([...PUBLIC_SITE_ROUTES, '/all-pages']),
);
