'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { ALL_PAGES_ENTRY, FOOTER_COLUMNS, visibleSections } from '@/lib/navigation';

/**
 * The one professional WMPC footer — generated from the navigation registry
 * and rendered on every public page and every homepage theme.
 *
 * Every menu page is represented in the footer. Wallet/account links only
 * appear for signed-in users; guests never see a wallet entry.
 */
export default function GlobalFooter() {
  const isAuthenticated = useIsAuthenticated();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const columns = visibleSections(FOOTER_COLUMNS, isAuthenticated);
  const year = new Date().getFullYear();

  return (
    <footer className="bg-slate-950 text-slate-300" aria-label="WMPC footer">
      {/* Trust strip */}
      <div className="border-b border-white/10 bg-white/[0.03]">
        <div className="mx-auto grid max-w-[1600px] gap-4 px-4 py-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {[
            ['🛡️', 'Buyer protection', 'Escrow-backed payments on eligible orders'],
            ['🚚', 'Tracked delivery', 'Local and international shipping partners'],
            ['⭐', 'Verified vendors', 'Identity and quality checks before listing'],
            ['🔒', 'Secure checkout', 'Licensed gateways and encrypted payments'],
          ].map(([icon, title, copy]) => (
            <div key={title} className="flex items-start gap-2.5">
              <span className="text-lg" aria-hidden="true">{icon}</span>
              <div>
                <p className="text-[11px] font-extrabold text-white">{title}</p>
                <p className="text-[10px] leading-4 text-slate-400">{copy}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Newsletter */}
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-[1600px] flex-col items-start justify-between gap-4 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <h2 className="text-lg font-extrabold text-white">Get deals, drops &amp; vendor offers first</h2>
            <p className="mt-1 text-xs text-slate-400">One thoughtful email a week. No spam — unsubscribe anytime.</p>
          </div>
          {subscribed ? (
            <p className="rounded-lg bg-emerald-500/15 px-4 py-3 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
              ✅ You&apos;re on the list — welcome to WMPC!
            </p>
          ) : (
            <form
              className="flex w-full max-w-md gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (email.includes('@')) setSubscribed(true);
              }}
            >
              <label className="sr-only" htmlFor="wmpc-newsletter-email">Email address</label>
              <input
                id="wmpc-newsletter-email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="min-w-0 flex-1 rounded-lg bg-white/5 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 ring-1 ring-white/15 focus:outline-none focus:ring-violet-400"
              />
              <button type="submit" className="shrink-0 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-500">
                Subscribe
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Link columns (generated from the same registry as the menu) */}
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,3.5fr)]">
          <div>
            <Link href="/" className="flex items-center gap-2.5" aria-label="Windels Marketplace Community home">
              <span className="flex h-11 items-center justify-center rounded-xl bg-gradient-to-br from-violet-700 via-indigo-600 to-fuchsia-500 px-3 text-xl font-black text-white">
                <span className="-mr-1 -rotate-12">W</span>
                <span className="rotate-12">W</span>
              </span>
              <span>
                <strong className="block text-lg font-extrabold tracking-tight text-white">
                  WINDELS <span className="text-violet-400">MARKETPLACE</span>
                </strong>
                <span className="block text-[9px] font-medium uppercase tracking-[0.18em] text-slate-400">Shop. Sell. Succeed — worldwide.</span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-5 text-slate-400">
              WMPC is a global professional e-commerce marketplace connecting verified vendors, creators and service
              providers with buyers everywhere — with buyer protection, escrow-backed payments and tracked delivery.
            </p>
            <ul className="mt-5 space-y-1.5 text-xs text-slate-400">
              <li>🛡️ Buyer protection &amp; escrow on eligible orders</li>
              <li>🚚 Tracked local &amp; international delivery</li>
              <li>⭐ Verified vendors &amp; transparent ratings</li>
              {isAuthenticated && <li>💰 Wallet, orders &amp; refunds in your dashboard</li>}
            </ul>
            <div className="mt-5 flex flex-wrap gap-2 text-[10px] font-bold text-slate-300">
              {['🌍 Multi-currency', '🗣️ Multi-language', '♿ Accessible', '🔐 PCI-aligned'].map((item) => (
                <span key={item} className="rounded bg-white/5 px-2 py-1 ring-1 ring-white/10">{item}</span>
              ))}
            </div>
          </div>

          <nav className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-7 lg:gap-4" aria-label="Footer">
            {columns.map((column) => (
              <div key={column.title}>
                <h3 className="text-[10px] font-black uppercase tracking-widest text-white">{column.title}</h3>
                <ul className="mt-3 space-y-2">
                  {column.links.map((link) => (
                    <li key={link.href + link.label}>
                      <Link href={link.href} className="text-[11px] leading-4 text-slate-400 transition hover:text-violet-300">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row">
          <p className="text-[10px] text-slate-500">
            © {year} Windels Marketplace Community (WMPC). Proudly powered by <span className="font-bold text-slate-400">WIL.®</span> · A WINDELS GROUP company.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2" aria-label="Accepted payments">
            {['💳 Cards', '🏦 Bank transfer', '🎁 Gift cards', ...(isAuthenticated ? ['💰 Wallet'] : [])].map((payment) => (
              <span key={payment} className="rounded bg-white/5 px-2 py-1 text-[9px] font-bold text-slate-300 ring-1 ring-white/10">{payment}</span>
            ))}
          </div>
          <nav className="flex flex-wrap justify-center gap-4 text-[10px] text-slate-500" aria-label="Legal">
            <Link href="/privacy" className="hover:text-violet-300">Privacy</Link>
            <Link href="/terms" className="hover:text-violet-300">Terms</Link>
            <Link href="/policies" className="hover:text-violet-300">Policies</Link>
            <Link href="/accessibility" className="hover:text-violet-300">Accessibility</Link>
            <Link href={ALL_PAGES_ENTRY.href} className="font-bold text-violet-300 hover:text-violet-200">All pages</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
