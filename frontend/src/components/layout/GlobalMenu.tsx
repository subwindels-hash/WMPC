'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { ALL_PAGES, MAIN_MENU, visibleLinks, visibleSections } from '@/lib/navigation';

/**
 * Global professional menu — rendered above every public page and every
 * homepage theme (MARKETPLACE / ENTERPRISE / COMMERCE / SOURCING / B2B /
 * CHRISTMAS / CLASSIC …) via SiteChrome. "All Pages" opens a mega-menu
 * generated from the navigation registry, so every marketplace page is
 * reachable from every theme. Wallet/account links are auth-only.
 */
export default function GlobalMenu() {
  const isAuthenticated = useIsAuthenticated();
  const [open, setOpen] = useState(false);
  const sections = visibleSections(ALL_PAGES, isAuthenticated);

  return (
    <div className="relative z-40 bg-slate-950 text-white">
      <div className="mx-auto flex max-w-[1600px] items-center gap-1 px-3 sm:px-5 lg:px-8">
        <span className="hidden shrink-0 items-center gap-1.5 py-2 text-[11px] font-semibold text-violet-300 md:flex">
          🌍 Global Marketplace <span className="font-normal text-slate-400">· Secure worldwide shopping</span>
        </span>
        <nav aria-label="Global menu" className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visibleLinks(MAIN_MENU, isAuthenticated).map((l) => (
            <Link key={l.href} href={l.href} className="relative shrink-0 rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white">
              {l.label}
              {l.badge && <span className="ml-1 rounded-full bg-rose-600 px-1.5 py-px text-[8px] font-black text-white">{l.badge}</span>}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1 py-1">
          {isAuthenticated ? (
            <>
              <Link href="/wallet" className="rounded-md bg-violet-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-violet-600">💰 My Wallet</Link>
              <Link href="/dashboard" className="hidden rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10 sm:block">Dashboard</Link>
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10">Sign in</Link>
              <Link href="/register" className="hidden rounded-md bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-violet-100 sm:block">Join free</Link>
            </>
          )}
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="true"
            className="rounded-md bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/15 hover:bg-white/20">
            All Pages {open ? '▴' : '▾'}
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute inset-x-0 top-full border-t border-white/10 bg-slate-950/98 shadow-2xl backdrop-blur" role="menu">
          <div className="mx-auto grid max-w-[1600px] grid-cols-2 gap-6 px-4 py-6 sm:grid-cols-3 sm:px-6 lg:grid-cols-6 lg:px-8">
            {sections.map((s) => (
              <div key={s.title}>
                <h3 className="text-[10px] font-black uppercase tracking-widest text-violet-300">{s.title}</h3>
                <ul className="mt-3 space-y-1.5">
                  {s.links.map((l) => (
                    <li key={l.href + l.label}>
                      <Link href={l.href} onClick={() => setOpen(false)} className="text-xs text-slate-300 transition hover:text-white">{l.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="border-t border-white/10 px-4 py-3 text-center text-[11px] text-slate-400">
            🔒 Buyer protection on every order · 💳 Cards, bank transfer &amp; {isAuthenticated ? 'wallet' : 'secure checkout'} · 🚚 Tracked delivery across Nigeria &amp; beyond
          </div>
        </div>
      )}
    </div>
  );
}
