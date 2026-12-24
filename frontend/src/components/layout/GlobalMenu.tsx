'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import { BrandLockup } from '@/components/brand/BrandLogo';
import { useChrome } from '@/components/homepage-builder/chromeStore';
import MenuHeader from '@/components/layout/MenuHeader';
import MegaMenuCategories from '@/components/layout/MegaMenuCategories';
import CountryCurrencySelector from '@/components/localization/CountryCurrencySelector';
import { LANGUAGES, loadLanguage, saveLanguage } from '@/components/sourcing-home/preferences';
import { setDisplayLanguage } from '@/lib/i18n';
import { syncPlatformDomPreferences, translateText } from '@/lib/platformTranslations';
import api from '@/lib/api';
import type { Product } from '@/types/product.types';
import {
  ALL_PAGES,
  ALL_PAGES_ENTRY,
  MAIN_MENU,
  visibleLinks,
  visibleSections,
} from '@/lib/navigation';

/** Menu entries that get a ▾ dropdown of real catalog products. */
const PRODUCT_PREVIEW_HREFS = new Set([
  '/products', '/categories', '/deals', '/store', '/food-vendors', '/services', '/gift-cards', '/live', '/events',
]);

/** Picks catalog products that fit a menu entry; falls back to the general catalog. */
export function pickPreviewProducts(href: string, products: Product[]): Product[] {
  switch (href) {
    case '/deals':
      return products.filter(p => p.flash_sale != null || (p.display_price != null && Number(p.display_price) < Number(p.price)));
    case '/food-vendors':
      return products.filter(p => p.food_attributes != null || /food/i.test(p.product_type ?? ''));
    case '/services':
      return products.filter(p => /service/i.test(p.product_type ?? ''));
    case '/gift-cards':
      return products.filter(p => /gift/i.test(p.name) || /gift/i.test(p.product_type ?? ''));
    default:
      return products;
  }
}

function WireframeGlobeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      className="h-3.5 w-3.5 shrink-0 text-[#CCCCCC]"
    >
      <circle cx="8" cy="8" r="6.25" />
      <ellipse cx="8" cy="8" rx="3" ry="6.25" />
      <path d="M2 6h12M2 10h12" />
    </svg>
  );
}

function ProductPreview({ href, products, onPick }: { href: string; products: Product[] | null; onPick: () => void }) {
  if (products === null) return <p className="ml-2 mt-1 text-[10px] text-[#CCCCCC]">Loading products…</p>;
  const items = pickPreviewProducts(href, products).slice(0, 4);
  if (items.length === 0) return <p className="ml-2 mt-1 text-[10px] text-[#CCCCCC]">No products here yet.</p>;
  return (
    <ul className="ml-2 mt-1 space-y-0.5 rounded-r-md border-l-2 border-[#485769] bg-[#131A22] py-1 pl-2 pr-1" aria-label="Products">
      {items.map(product => (
        <li key={product.id}>
          <Link
            href={`/products/${product.id}`}
            onClick={onPick}
            className="block truncate rounded px-2 py-0.5 text-[10px] text-[#DDDDDD] hover:bg-[#37475A] hover:text-white focus-visible:bg-[#37475A] focus-visible:text-white focus-visible:outline-none"
          >
            {product.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Global professional menu — rendered above every public page and every
 * homepage theme (MARKETPLACE / ENTERPRISE / COMMERCE / SOURCING / B2B /
 * CHRISTMAS / CLASSIC …) via SiteChrome.
 *
 * Uses the shared Amazon slate-navy palette (`#131A22` top utility strip,
 * `#232F3E` menu bar & mega-menu surface, `#37475A` / `#485769` interactive
 * bands & controls, `#3a4553` dividers) matching GlobalFooter & MarketplaceFooter.
 */
export default function GlobalMenu() {
  const isAuthenticated = useIsAuthenticated();
  const pathname = usePathname();
  const previousPathname = useRef(pathname);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const sections = visibleSections(ALL_PAGES, isAuthenticated);
  // Published Homepage Builder header settings apply to every public page.
  const header = useChrome()?.header;
  const primaryLinks: Array<{ label: string; href: string; badge?: string }> = header?.navLinks.length
    ? header.navLinks.map((link) => ({ label: link.label, href: link.url }))
    : visibleLinks(MAIN_MENU, isAuthenticated);
  // An icon hidden from a header stays reachable from this menu.
  const restored = [
    header?.showCart === false && { label: 'Shopping cart', href: '/cart' },
    header?.showAccount === false && { label: 'My account', href: isAuthenticated ? '/profile' : '/login' },
    header?.showWishlist === false && { label: 'Wishlist', href: '/wishlist' },
    header?.showNotifications === false && { label: 'Notifications', href: '/notification-center' },
  ].filter((link): link is { label: string; href: string } => Boolean(link));
  useExclusiveMenu('site-menu', open, () => setOpen(false));
  const [catalog, setCatalog] = useState<Product[] | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [language, setLanguage] = useState('en');

  useEffect(() => {
    setLanguage(loadLanguage());
    syncPlatformDomPreferences();
    function onPrefs() {
      setLanguage(loadLanguage());
      syncPlatformDomPreferences();
    }
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    return () => window.removeEventListener('wmpc:prefs-changed', onPrefs);
  }, []);

  useEffect(() => {
    if (!open) setExpanded(null);
  }, [open]);

  // Load catalog products once, the first time the mega menu opens.
  useEffect(() => {
    if (!open || catalog !== null) return;
    let active = true;
    api
      .get('/products', { params: { limit: 24 } })
      .then(res => { if (active) setCatalog(Array.isArray(res.data?.data) ? res.data.data : []); })
      .catch(() => { if (active) setCatalog([]); });
    return () => { active = false; };
  }, [open, catalog]);

  useEffect(() => {
    // Do not close on mount: React can replay an early click while hydration
    // finishes, before this effect runs. Only a real route change dismisses it.
    if (previousPathname.current !== pathname) {
      previousPathname.current = pathname;
      setOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onOutside(event: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      const restoreFocus = panelRef.current?.contains(document.activeElement);
      setOpen(false);
      if (restoreFocus) buttonRef.current?.focus();
    }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  return (
    // No z-index on the bar itself: the mega-menu panel must be able to rise
    // above sticky theme headers (Christmas is z-[60]) and light page sections.
    <div className="relative bg-[#232F3E] text-white">
      {/* Utility strip — matches lower footer band (#131A22) */}
      <div className="border-b border-[#3a4553] bg-[#131A22]">
        <div className="mx-auto flex h-8 max-w-[1600px] items-center justify-between gap-3 px-3 py-1 text-[10px] sm:px-5 lg:px-8">
          <p className="hidden min-w-0 items-center gap-2 truncate font-semibold text-[#DDDDDD] sm:flex">
            <WireframeGlobeIcon />
            <span className="truncate">{translateText('Global marketplace · Verified vendors · Secure worldwide checkout', language)}</span>
          </p>
          <div className="ml-auto flex min-w-0 flex-nowrap items-center justify-end gap-x-2 text-[#DDDDDD] sm:gap-x-3">
            <select
              aria-label="Language"
              value={language}
              onChange={(event) => {
                const next = event.target.value;
                setLanguage(next);
                saveLanguage(next);
                setDisplayLanguage(next);
                syncPlatformDomPreferences();
              }}
              className="cursor-pointer rounded border border-[#848688] bg-[#232F3E] px-1.5 py-0.5 text-[10px] font-semibold text-white outline-none hover:border-white focus:border-white"
            >
              {LANGUAGES.map((item) => (
                <option key={item.code} value={item.code} className="bg-[#232F3E] text-white">
                  {item.label} ({item.code.toUpperCase()})
                </option>
              ))}
            </select>
            {/* Country + display currency. The detected country is shown by
                default; a manual pick wins until the visitor resets it. */}
            <CountryCurrencySelector tone="dark" />
            <span aria-hidden="true" className="hidden text-[#848688] sm:inline">|</span>
            <Link href="/help" className="hidden whitespace-nowrap px-1 py-0.5 text-[#DDDDDD] hover:text-white hover:underline sm:inline">{translateText('Help', language)}</Link>
            <span aria-hidden="true" className="hidden text-[#848688] md:inline">|</span>
            <Link href="/track-order" className="hidden whitespace-nowrap px-1 py-0.5 text-[#DDDDDD] hover:text-white hover:underline md:inline">{translateText('Track order', language)}</Link>
            <span aria-hidden="true" className="hidden text-[#848688] lg:inline">|</span>
            <Link href="/sell" className="hidden whitespace-nowrap px-1 py-0.5 text-[#DDDDDD] hover:text-white hover:underline lg:inline">{translateText('Sell on WMPC', language)}</Link>
          </div>
        </div>
      </div>

      {/* Primary menu bar — matches primary footer band (#232F3E) */}
      <div className="border-b border-[#3a4553] bg-[#232F3E]" style={header?.navBackground ? { backgroundColor: header.navBackground } : undefined}>
        <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-3 py-2 sm:px-5 lg:px-8">
          {/* Three-line menu button before the logo; opens the mega menu. */}
          <div
            className="relative shrink-0"
            ref={panelRef}
            onBlur={event => {
              // A pointer press on non-focusable panel content moves focus to
              // the document (relatedTarget is null). Closing here removes the
              // panel between mousedown and mouseup, making the menu feel
              // broken and risking a click on whatever lies underneath it.
              // Outside pointer presses are handled separately; only a real
              // focus transfer to another control should close this disclosure.
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}
          >
            <button
              ref={buttonRef}
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls={open ? panelId : undefined}
              aria-label={open ? 'Close menu' : 'Open menu'}
              className="flex h-8 w-8 items-center justify-center rounded-md bg-[#37475A] ring-1 ring-[#848688]/70 transition-colors hover:bg-[#485769]"
            >
              <span aria-hidden="true" className="flex h-3.5 w-4 flex-col justify-between">
                <span className="h-0.5 w-full rounded bg-white" />
                <span className="h-0.5 w-full rounded bg-white" />
                <span className="h-0.5 w-full rounded bg-white" />
              </span>
            </button>

            {/* Keep the opaque mega-menu panel anchored to the trigger at every breakpoint
                using the same #37475A -> #232F3E -> #131A22 multi-band palette as the footer. */}
            {open && (
              <nav
                id={panelId}
                className="absolute left-0 top-full z-[90] mt-2 max-h-[78vh] w-[calc(100vw_-_1.5rem)] max-w-[1180px] overflow-y-auto rounded-2xl border border-[#3a4553] bg-[#232F3E] p-5 text-[#DDDDDD] shadow-2xl shadow-black/50 sm:w-[calc(100vw_-_2.5rem)] lg:w-[min(1180px,calc(100vw_-_4rem))]"
                aria-label="All marketplace pages"
              >
                <div className="-mx-5 -mt-5 mb-4">
                  <MenuHeader
                    title="Site menu"
                    onClose={() => {
                      setOpen(false);
                      buttonRef.current?.focus();
                    }}
                    closeLabel="Close menu panel"
                    tone="panel"
                  />
                </div>

                {restored.length > 0 && (
                  <ul className="mb-4 flex flex-wrap gap-2">
                    {restored.map((link) => (
                      <li key={link.href}><Link href={link.href} onClick={() => setOpen(false)} className="block rounded-md border border-[#848688] px-3 py-1.5 text-[11.5px] font-semibold text-white hover:bg-[#37475A]">{translateText(link.label, language)}</Link></li>
                    ))}
                  </ul>
                )}

                <MegaMenuCategories onNavigate={() => setOpen(false)} />

                <div className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                  {sections.map((section) => (
                    <div key={section.title}>
                      <h3 className="text-[12px] font-bold tracking-tight text-white">{translateText(section.title, language)}</h3>
                      <ul className="mt-2.5 space-y-1">
                        {section.links.map((link) => (
                          <li key={link.href + link.label}>
                            <div className="-mx-2 flex items-center gap-1">
                              <Link
                                href={link.href}
                                onClick={() => setOpen(false)}
                                aria-current={pathname === link.href ? 'page' : undefined}
                                className="block min-w-0 flex-1 rounded-md px-2 py-1 text-[11.5px] leading-5 text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white focus-visible:bg-[#37475A] focus-visible:text-white focus-visible:outline-none aria-[current=page]:bg-[#37475A] aria-[current=page]:text-white"
                              >
                                {translateText(link.label, language)}
                                {link.badge && (
                                  <span className="ml-1 rounded-full bg-rose-700 px-1.5 py-px text-[7px] font-black text-white">{link.badge}</span>
                                )}
                              </Link>
                              {PRODUCT_PREVIEW_HREFS.has(link.href) && (
                                <button
                                  type="button"
                                  aria-expanded={expanded === link.href}
                                  aria-label={`Show products for ${link.label}`}
                                  onClick={() => setExpanded(current => (current === link.href ? null : link.href))}
                                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-[#CCCCCC] hover:bg-[#37475A] hover:text-white"
                                >
                                  {expanded === link.href ? '▴' : '▾'}
                                </button>
                              )}
                            </div>
                            {PRODUCT_PREVIEW_HREFS.has(link.href) && expanded === link.href && (
                              <ProductPreview href={link.href} products={catalog} onPick={() => setOpen(false)} />
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <div className="-mx-5 -mb-5 mt-5 flex flex-col items-start justify-between gap-3 border-t border-[#3a4553] bg-[#131A22] px-5 py-3.5 sm:flex-row sm:items-center">
                  <p className="text-[11px] text-[#CCCCCC]">
                    Review order policies · Payment options at checkout{isAuthenticated ? ' and in your wallet' : ''} · Delivery depends on supplier and destination
                  </p>
                  <Link
                    href={ALL_PAGES_ENTRY.href}
                    onClick={() => setOpen(false)}
                    className="rounded-md border border-[#848688] bg-[#37475A] px-4 py-2 text-[11px] font-bold text-white transition-colors hover:border-white hover:bg-[#485769]"
                  >
                    Browse the full site directory →
                  </Link>
                </div>
              </nav>
            )}
          </div>

          <Link href="/" className="flex shrink-0 items-center" aria-label="Windels Marketplace Community home">
            {header?.logoUrl
              ? <img src={header.logoUrl} alt="" className="h-7 max-w-[160px] object-contain sm:h-8" />
              : <BrandLockup className="h-7 sm:h-8" priority />}
          </Link>

          <nav
            aria-label="Global menu"
            className="ml-1 hidden min-w-0 flex-1 items-center gap-0.5 overflow-x-auto py-1 pr-12 [scrollbar-width:none] [-webkit-mask-image:linear-gradient(to_right,#000_calc(100%_-_3rem),transparent)] [mask-image:linear-gradient(to_right,#000_calc(100%_-_3rem),transparent)] [&::-webkit-scrollbar]:hidden md:flex"
          >
            {primaryLinks.map((link) => (
              <Link
                key={link.href + link.label}
                href={link.href}
                aria-current={pathname === link.href ? 'page' : undefined}
                className={`relative shrink-0 rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition hover:bg-[#37475A] hover:text-white ${
                  pathname === link.href ? 'bg-[#37475A] text-white' : 'text-[#DDDDDD]'
                }`}
              >
                {translateText(link.label, language)}
                {link.badge && (
                  <span className="ml-1 rounded-full bg-rose-700 px-1.5 py-px text-[8px] font-black text-white">{link.badge}</span>
                )}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5 lg:ml-0">
            {isAuthenticated ? (
              <>
                {/* Wallet is rendered only for signed-in users. */}
                <Link href="/wallet" className="hidden rounded-md border border-[#848688] bg-[#37475A] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:border-white hover:bg-[#485769] sm:block">
                  {translateText('Wallet', language)}
                </Link>
                <Link href="/dashboard" className="hidden rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#DDDDDD] transition-colors hover:bg-[#37475A] hover:text-white lg:block">
                  {translateText('Dashboard', language)}
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#DDDDDD] transition-colors hover:bg-[#37475A] hover:text-white">
                  {translateText('Sign in', language)}
                </Link>
                <Link href="/register" className="hidden rounded-md border border-[#848688] bg-[#37475A] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:border-white hover:bg-[#485769] sm:block">
                  {translateText('Join free', language)}
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
