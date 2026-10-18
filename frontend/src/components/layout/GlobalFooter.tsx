'use client';

import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { ALL_PAGES_ENTRY, FOOTER_COLUMNS, visibleSections } from '@/lib/navigation';
import { BrandLockup } from '@/components/brand/BrandLogo';

/**
 * The one professional WMPC footer — generated from the navigation registry
 * and rendered on every public page and every homepage theme.
 *
 * Every menu page is represented in the footer. Wallet/account links only
 * appear for signed-in users; guests never see a wallet entry.
 */
export default function GlobalFooter() {
  const isAuthenticated = useIsAuthenticated();
  const columns = visibleSections(FOOTER_COLUMNS, isAuthenticated);

  const renderFooterColumn = (column: (typeof columns)[number]) => (
    <div key={column.title}>
      <h3 className="text-[10px] font-black uppercase tracking-widest text-white">{column.title}</h3>
      <ul className="mt-3 space-y-2">
        {column.links.map((link) => (
          <li key={link.href + link.label}>
            <Link href={link.href} className="text-[11px] leading-4 text-slate-400 transition hover:text-primary-300">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
  const year = new Date().getFullYear();

  return (
    <footer className="bg-slate-950 text-slate-300" aria-label="WMPC footer">
      {/* Trust strip */}
      <div className="border-b border-white/10 bg-white/[0.03]">
        <div className="mx-auto grid max-w-[1600px] gap-4 px-4 py-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {[
            ['🛡️', 'Order support', 'Review return and dispute policies'],
            ['🚚', 'Delivery options', 'Availability depends on supplier and destination'],
            ['⭐', 'Supplier information', 'Check published verification and reviews'],
            ['🔒', 'Checkout', 'Review supported payment options at checkout'],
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
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-4 px-4 py-8 sm:gap-6 sm:px-6 lg:px-8">
          <div>
            <h2 className="text-lg font-extrabold text-white">Get deals, drops &amp; vendor offers first</h2>
            <p className="mt-1 text-xs text-slate-400">Choose marketplace news and offers in your account. You can unsubscribe at any time.</p>
          </div>
          <Link
            href={isAuthenticated ? '/profile#newsletter' : '/login?redirect=%2Fprofile%23newsletter'}
            className="shrink-0 rounded-lg bg-primary-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-primary-700"
          >
            {isAuthenticated ? 'Manage email preferences' : 'Sign in to choose email updates'}
          </Link>
        </div>
      </div>

      {/* Brand row + link columns (the columns are generated from the same
          registry as the menu). The extra bottom padding keeps the closing
          credits clear of the floating controls at the bottom of every page:
          the "Ask WMPC AI" launcher and, below xl, the mobile bottom nav.
          Without it they covered the credit and legal links. */}
      <div className="mx-auto max-w-[1600px] px-4 pb-28 pt-10 sm:px-6 sm:pb-24 lg:px-8 xl:pb-24">
        {/* Brand row: the lockup with the one-line marketplace description
            reading straight beside it, so the sentence sits on the logo's
            baseline across the full footer width instead of wrapping inside
            the narrow link column. Phones stack it. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Windels Marketplace Community home">
            <BrandLockup className="h-10 sm:h-11" />
            <span className="sr-only">Shop. Sell. Succeed — worldwide.</span>
          </Link>
          <p className="min-w-0 max-w-3xl text-xs leading-5 text-slate-400">
            WMPC is a global professional e-commerce marketplace connecting vendors, creators and service providers
            with buyers. Compare published products, review supplier information and discuss your sourcing needs.
          </p>
        </div>

        {/* White hairline dividing the logo row from the trust points. */}
        <div data-testid="footer-brand-divider" aria-hidden="true" className="mt-5 h-px w-full bg-white/25" />

        {/* Trust points stack in a column below the divider. A full-width white
            line closes the list, under all three points. */}
        <ul className="mt-4 flex flex-nowrap items-center gap-x-8 overflow-x-auto border-b border-white/25 pb-2 text-xs text-slate-400" aria-label="Marketplace guidance" data-testid="footer-guidance-line">
          <li>🛡️ Review return and dispute policies</li>
          <li>🚚 Check delivery availability at checkout</li>
          <li>⭐ Check supplier verification and published reviews</li>
          {isAuthenticated && <li>💰 Wallet, orders &amp; refunds in your dashboard</li>}
        </ul>


        <div className="mt-7 grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,3.5fr)]">
          <div>
            <div className="flex flex-wrap gap-2 text-[10px] font-bold text-slate-300">
              {['🌍 Global marketplace', '🗣️ Language preferences', '♿ Accessibility support', '🔐 Account protection'].map((item) => (
                <span key={item} className="rounded bg-white/5 px-2 py-1 ring-1 ring-white/10">{item}</span>
              ))}
            </div>
            {/* White line directly below the 🌍 / 🗣️ / ♿ / 🔐 chip row. */}
            <div data-testid="footer-second-line" aria-hidden="true" className="mt-3 h-px w-full bg-white/25" />
          </div>

          <nav className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-7 lg:gap-4" aria-label="Footer">
            {columns.slice(0, 3).map(renderFooterColumn)}
            {/* Full-width white line between the first row (Shop, Services, Sell & Grow)
                and the row below it, directly on top of Company. Shown only where the
                grid has three columns; the desktop row is left unchanged. */}
            <div data-testid="footer-grid-line" aria-hidden="true" className="col-span-full hidden h-px w-full bg-white/25 sm:block lg:hidden" />
            {columns.slice(3).map(renderFooterColumn)}
          </nav>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row">
          <div className="text-center text-[10px] text-slate-500 sm:text-left">
            <p>© {year} Windels Marketplace Community (WMPC)</p>
            <p className="mt-0.5">Proudly powered by <span className="font-bold text-slate-400">WINDELS GROUP &amp; COMPANY</span></p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2" aria-label="Accepted payments">
            {['💳 Cards', '🏦 Bank transfer', '🎁 Gift cards', ...(isAuthenticated ? ['💰 Wallet'] : [])].map((payment) => (
              <span key={payment} className="rounded bg-white/5 px-2 py-1 text-[9px] font-bold text-slate-300 ring-1 ring-white/10">{payment}</span>
            ))}
          </div>
          <nav className="flex flex-wrap justify-center gap-4 text-[10px] text-slate-500" aria-label="Legal">
            <Link href="/privacy" className="hover:text-primary-300">Privacy</Link>
            <Link href="/terms" className="hover:text-primary-300">Terms</Link>
            <Link href="/policies" className="hover:text-primary-300">Policies</Link>
            <Link href="/accessibility" className="hover:text-primary-300">Accessibility</Link>
            <Link href={ALL_PAGES_ENTRY.href} className="font-bold text-primary-300 hover:text-primary-200">All pages</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
