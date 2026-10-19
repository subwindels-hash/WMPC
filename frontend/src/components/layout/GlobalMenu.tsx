'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { BrandLockup } from '@/components/brand/BrandLogo';
import { CURRENCIES, LANGUAGES, loadCurrency, loadLanguage, saveCurrency, saveLanguage } from '@/components/sourcing-home/preferences';
import { setDisplayCurrency, setDisplayLanguage } from '@/lib/i18n';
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
  '/products', '/categories', '/deals', '/store', '/food', '/services', '/gift-cards', '/live', '/events',
]);

/** Picks catalog products that fit a menu entry; falls back to the general catalog. */
export function pickPreviewProducts(href: string, products: Product[]): Product[] {
  switch (href) {
    case '/deals':
      return products.filter(p => p.flash_sale != null || (p.display_price != null && Number(p.display_price) < Number(p.price)));
    case '/food':
      return products.filter(p => p.food_attributes != null || /food/i.test(p.product_type ?? ''));
    case '/services':
      return products.filter(p => /service/i.test(p.product_type ?? ''));
    case '/gift-cards':
      return products.filter(p => /gift/i.test(p.name) || /gift/i.test(p.product_type ?? ''));
    default:
      return products;
  }
}

function ProductPreview({ href, products, onPick }: { href: string; products: Product[] | null; onPick: () => void }) {
  if (products === null) return <p className="ml-2 mt-1 text-[10px] text-slate-400">Loading products…</p>;
  const items = pickPreviewProducts(href, products).slice(0, 4);
  if (items.length === 0) return <p className="ml-2 mt-1 text-[10px] text-slate-400">No products here yet.</p>;
  return (
    <ul className="ml-2 mt-1 space-y-0.5 border-l border-white/10 pl-2" aria-label="Products">
      {items.map(product => (
        <li key={product.id}>
          <Link
            href={`/products/${product.id}`}
            onClick={onPick}
            className="block truncate rounded px-2 py-0.5 text-[10px] text-slate-300 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:outline-none"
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
 * The three-line menu button sits before the logo and opens the full mega
 * menu, so every marketplace page is reachable from every theme. Wallet and
 * account links are auth-only: signed-out visitors never see a wallet entry
 * point here or anywhere else.
 */
export default function GlobalMenu() {
  const isAuthenticated = useIsAuthenticated();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const sections = visibleSections(ALL_PAGES, isAuthenticated);
  const primaryLinks = visibleLinks(MAIN_MENU, isAuthenticated);
  const [catalog, setCatalog] = useState<Product[] | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [currency, setCurrency] = useState('NGN');
  const [language, setLanguage] = useState('en');

  useEffect(() => {
    setCurrency(loadCurrency());
    setLanguage(loadLanguage());
    syncPlatformDomPreferences();
    function onPrefs() {
      setCurrency(loadCurrency());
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

  useEffect(() => setOpen(false), [pathname]);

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
    // Giving this wrapper `z-40` created a stacking context that capped the
    // panel at 40, so the panel was painted *behind* those headers.
    <div className="relative bg-slate-950 text-white">
      {/* Utility strip */}
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-3 py-1.5 text-[10px] sm:px-5 lg:px-8">
          <p className="flex min-w-0 items-center gap-2 truncate font-semibold text-primary-200">
            <span aria-hidden="true">🌍</span>
            <span className="truncate">{translateText('Global marketplace · Verified vendors · Secure worldwide checkout', language)}</span>
          </p>
          <div className="flex shrink-0 items-center gap-3 text-slate-300">
            <select
              aria-label="Currency"
              value={currency}
              onChange={(event) => {
                const next = event.target.value;
                setCurrency(next);
                saveCurrency(next);
                setDisplayCurrency(next);
                syncPlatformDomPreferences();
              }}
              className="cursor-pointer rounded border border-white/20 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-100 outline-none hover:border-white/40 focus:border-primary-400"
            >
              {CURRENCIES.map((item) => (
                <option key={item.code} value={item.code} className="bg-slate-900 text-white">
                  {item.symbol} {item.code}
                </option>
              ))}
            </select>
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
              className="cursor-pointer rounded border border-white/20 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-100 outline-none hover:border-white/40 focus:border-primary-400"
            >
              {LANGUAGES.map((item) => (
                <option key={item.code} value={item.code} className="bg-slate-900 text-white">
                  {item.label} ({item.code.toUpperCase()})
                </option>
              ))}
            </select>
            <span aria-hidden="true" className="text-white/20">|</span>
            <Link href="/help" className="hover:text-white">{translateText('Help', language)}</Link>
            <span aria-hidden="true" className="text-white/20">|</span>
            <Link href="/track-order" className="hover:text-white">{translateText('Track order', language)}</Link>
            <span aria-hidden="true" className="hidden text-white/20 sm:inline">|</span>
            <Link href="/sell" className="hidden hover:text-white sm:inline">{translateText('Sell on WMPC', language)}</Link>
          </div>
        </div>
      </div>

      {/* Primary row */}
      <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-3 py-2 sm:px-5 lg:px-8">
        {/* Three-line menu button before the logo; opens the mega menu. */}
        <div
          className="relative shrink-0"
          ref={panelRef}
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
          }}
        >
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls={open ? panelId : undefined}
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="flex h-8 w-8 items-center justify-center rounded-md bg-white/10 ring-1 ring-white/15 hover:bg-white/20"
          >
            <span aria-hidden="true" className="flex h-3.5 w-4 flex-col justify-between">
              <span className="h-0.5 w-full rounded bg-white" />
              <span className="h-0.5 w-full rounded bg-white" />
              <span className="h-0.5 w-full rounded bg-white" />
            </span>
          </button>

          {/* The panel needs an opaque, Tailwind-generated dark background:
              `bg-slate-950/98` is not on the default opacity scale, so it
              emitted no CSS and the panel rendered transparent over the
              light page (light text on light background). `calc()` also
              needs whitespace around `+` — `_` lets Tailwind emit it. */}
          {open && (
            <nav
              id={panelId}
              className="fixed inset-x-2 top-[calc(var(--wmpc-announcement-height,2.25rem)_+_5.2rem)] z-[90] max-h-[78vh] overflow-y-auto rounded-2xl border border-white/15 bg-slate-950 p-5 text-slate-100 shadow-2xl shadow-black/50 sm:inset-x-4 lg:absolute lg:inset-x-auto lg:left-0 lg:top-full lg:mt-2 lg:w-[min(1180px,calc(100vw-3rem))]"
              aria-label="All marketplace pages"
            >
              <div className="mb-4 flex items-center justify-between">
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">Site menu</p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    buttonRef.current?.focus();
                  }}
                  aria-label="Close menu panel"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-sm text-slate-200 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:outline-none"
                >
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                {sections.map((section) => (
                  <div key={section.title}>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.18em] text-primary-300">{translateText(section.title, language)}</h3>
                    <ul className="mt-3 space-y-1.5">
                      {section.links.map((link) => (
                        <li key={link.href + link.label}>
                          <div className="-mx-2 flex items-center gap-1">
                            <Link
                              href={link.href}
                              onClick={() => setOpen(false)}
                              aria-current={pathname === link.href ? 'page' : undefined}
                              className="block min-w-0 flex-1 rounded-md px-2 py-1 text-[11px] leading-5 text-slate-200 transition hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white focus-visible:outline-none aria-[current=page]:bg-white/10 aria-[current=page]:text-white"
                            >
                              {translateText(link.label, language)}
                              {link.badge && (
                                <span className="ml-1 rounded-full bg-rose-600 px-1 text-[7px] font-black text-white">{link.badge}</span>
                              )}
                            </Link>
                            {PRODUCT_PREVIEW_HREFS.has(link.href) && (
                              <button
                                type="button"
                                aria-expanded={expanded === link.href}
                                aria-label={`Show products for ${link.label}`}
                                onClick={() => setExpanded(current => (current === link.href ? null : link.href))}
                                className="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white"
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
              <div className="mt-5 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center">
                <p className="text-[10px] text-slate-400">
                  Review order policies · 💳 Payment options at checkout{isAuthenticated ? ' and in your wallet' : ''} · 🚚 Delivery depends on supplier and destination
                </p>
                <Link
                  href={ALL_PAGES_ENTRY.href}
                  onClick={() => setOpen(false)}
                  className="rounded-lg bg-primary-600 px-4 py-2 text-[11px] font-bold text-white hover:bg-primary-700"
                >
                  Browse the full site directory →
                </Link>
              </div>
            </nav>
          )}
        </div>

        <Link href="/" className="flex shrink-0 items-center" aria-label="Windels Marketplace Community home">
          <BrandLockup className="h-7 sm:h-9" priority />
        </Link>

        <nav aria-label="Global menu" className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {primaryLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? 'page' : undefined}
              className={`relative shrink-0 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition hover:bg-white/10 hover:text-white ${
                pathname === link.href ? 'bg-white/10 text-white' : 'text-slate-200'
              }`}
            >
              {translateText(link.label, language)}
              {link.badge && (
                <span className="ml-1 rounded-full bg-rose-600 px-1.5 py-px text-[8px] font-black text-white">{link.badge}</span>
              )}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          {isAuthenticated ? (
            <>
              {/* Wallet is rendered only for signed-in users. */}
              <Link href="/wallet" className="hidden rounded-md bg-primary-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-primary-700 sm:block">
                💰 {translateText('Wallet', language)}
              </Link>
              <Link href="/dashboard" className="hidden rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10 lg:block">
                {translateText('Dashboard', language)}
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10">
                {translateText('Sign in', language)}
              </Link>
              <Link href="/register" className="hidden rounded-md bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-primary-100 sm:block">
                {translateText('Join free', language)}
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
