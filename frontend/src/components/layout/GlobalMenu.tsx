'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { BrandLockup } from '@/components/brand/BrandLogo';
import {
  ALL_PAGES,
  ALL_PAGES_ENTRY,
  MAIN_MENU,
  visibleLinks,
  visibleSections,
} from '@/lib/navigation';

/**
 * Global professional menu — rendered above every public page and every
 * homepage theme (MARKETPLACE / ENTERPRISE / COMMERCE / SOURCING / B2B /
 * CHRISTMAS / CLASSIC …) via SiteChrome.
 *
 * "All pages" opens the generated mega-menu, so every marketplace page is
 * reachable from every theme. Wallet and account links are auth-only:
 * signed-out visitors never see a wallet entry point here or anywhere else.
 */
export default function GlobalMenu() {
  const isAuthenticated = useIsAuthenticated();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const sections = visibleSections(ALL_PAGES, isAuthenticated);
  const primaryLinks = visibleLinks(MAIN_MENU, isAuthenticated);

  useEffect(() => {
    setOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    function onOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [menuOpen]);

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
            <span className="truncate">Global marketplace · Verified vendors · Secure worldwide checkout</span>
          </p>
          <div className="flex shrink-0 items-center gap-3 text-slate-300">
            <Link href="/help" className="hover:text-white">Help</Link>
            <span aria-hidden="true" className="text-white/20">|</span>
            <Link href="/track-order" className="hover:text-white">Track order</Link>
            <span aria-hidden="true" className="hidden text-white/20 sm:inline">|</span>
            <Link href="/sell" className="hidden hover:text-white sm:inline">Sell on WMPC</Link>
          </div>
        </div>
      </div>

      {/* Primary row */}
      <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-3 py-2 sm:px-5 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center" aria-label="Windels Marketplace Community home">
          <BrandLockup className="h-7 sm:h-9" priority />
        </Link>

        {/* Menu dropdown beside the logo: the main-menu links, one tap away. */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-controls={menuOpen ? menuId : undefined}
            className="flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/15 hover:bg-white/20"
          >
            Menu <span aria-hidden="true">{menuOpen ? '▴' : '▾'}</span>
          </button>
          {menuOpen && (
            <ul
              id={menuId}
              role="menu"
              aria-label="Menu"
              className="absolute left-0 top-full z-[90] mt-2 min-w-[200px] overflow-hidden rounded-xl border border-white/15 bg-slate-950 py-1.5 text-slate-100 shadow-2xl shadow-black/50"
            >
              {primaryLinks.map((link) => (
                <li key={link.href} role="none">
                  <Link
                    role="menuitem"
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    aria-current={pathname === link.href ? 'page' : undefined}
                    className="flex items-center justify-between gap-3 px-4 py-2 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:outline-none aria-[current=page]:bg-white/10 aria-[current=page]:text-white"
                  >
                    {link.label}
                    {link.badge && (
                      <span className="rounded-full bg-rose-600 px-1.5 py-px text-[8px] font-black text-white">{link.badge}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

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
              {link.label}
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
                💰 My wallet
              </Link>
              <Link href="/dashboard" className="hidden rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10 lg:block">
                Dashboard
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10">
                Sign in
              </Link>
              <Link href="/register" className="hidden rounded-md bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-primary-100 sm:block">
                Join free
              </Link>
            </>
          )}
          <div
            className="relative"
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
              className="rounded-md bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/15 hover:bg-white/20"
            >
              All pages {open ? '▴' : '▾'}
            </button>

            {/* The panel needs an opaque, Tailwind-generated dark background:
                `bg-slate-950/98` is not on the default opacity scale, so it
                emitted no CSS and the panel rendered transparent over the
                light page (light text on light background). `calc()` also
                needs whitespace around `+` — `_` lets Tailwind emit it. */}
            {open && (
              <nav
                id={panelId}
                className="fixed inset-x-2 top-[calc(var(--wmpc-announcement-height,2.25rem)_+_5.2rem)] z-[90] max-h-[78vh] overflow-y-auto rounded-2xl border border-white/15 bg-slate-950 p-5 text-slate-100 shadow-2xl shadow-black/50 sm:inset-x-4 lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2 lg:w-[min(1180px,calc(100vw-3rem))]"
                aria-label="All marketplace pages"
              >
                <div className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                  {sections.map((section) => (
                    <div key={section.title}>
                      <h3 className="text-[10px] font-black uppercase tracking-[0.18em] text-primary-300">{section.title}</h3>
                      <ul className="mt-3 space-y-1.5">
                        {section.links.map((link) => (
                          <li key={link.href + link.label}>
                            <Link
                              href={link.href}
                              onClick={() => setOpen(false)}
                              aria-current={pathname === link.href ? 'page' : undefined}
                              className="-mx-2 block rounded-md px-2 py-1 text-[11px] leading-5 text-slate-200 transition hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white focus-visible:outline-none aria-[current=page]:bg-white/10 aria-[current=page]:text-white"
                            >
                              {link.label}
                              {link.badge && (
                                <span className="ml-1 rounded-full bg-rose-600 px-1 text-[7px] font-black text-white">{link.badge}</span>
                              )}
                            </Link>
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
        </div>
      </div>
    </div>
  );
}
