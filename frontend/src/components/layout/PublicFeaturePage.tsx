'use client';

import { useMarketplace } from '@/components/marketplace/MarketplaceContext';
import styles from '@/components/marketplace/marketplace.module.css';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getPage, pageDescription, pageTitle, SITE_PAGES } from '@/lib/siteCatalog';

/**
 * Shared professional shell for every customer-facing WMPC page.
 *
 * Renders a consistent enterprise hero (breadcrumbs, eyebrow, title,
 * description, trust cues), the page content and a generated related-links
 * rail. Page titles and descriptions come from lib/siteCatalog.ts, so no
 * internal delivery language ("Step 123", "Batch 2", "v4.8") ever reaches a
 * customer.
 */
export default function PublicFeaturePage({
  path,
  eyebrow,
  title,
  description,
  actions,
  heroSurface = 'default',
  children,
}: {
  path: string;
  eyebrow?: string;
  title?: string;
  description?: string;
  actions?: ReactNode;
  heroSurface?: 'default' | 'silver';
  children?: ReactNode;
}) {
  const { active } = useMarketplace();
  const page = getPage(path);
  const resolvedTitle = title ?? page?.label ?? pageTitle(path);
  const resolvedDescription = description ?? page?.description ?? pageDescription(path);
  const group = page?.group;
  const isSilver = heroSurface === 'silver';
  const related = page
    ? SITE_PAGES.filter((item) => item.group === page.group && item.href !== page.href && item.menu !== false && !item.authOnly).slice(0, 8)
    : [];

  if (active) return <main className={styles.container}>
    <nav aria-label="Breadcrumb" className="mb-3 flex gap-2 text-xs text-neutral-600"><Link href="/">Marketplace</Link><span aria-hidden="true">/</span><span>{resolvedTitle}</span></nav>
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-orange-800">{eyebrow ?? 'WMPC · Business marketplace'}</p><h1 className={styles.title}>{resolvedTitle}</h1><p className="mt-2 max-w-3xl text-xs leading-5 text-neutral-600">{resolvedDescription}</p></div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</header>
    <div className="space-y-5">{children}</div>
    {related.length > 0 && <nav aria-label="Related marketplace services" className="mt-8 flex flex-wrap gap-x-5 gap-y-2 border-t border-neutral-200 pt-5">{related.map(item => <Link key={item.href} href={item.href} className="text-xs text-neutral-600 hover:text-orange-800">{item.label}</Link>)}<Link href="/all-pages" className="text-xs font-semibold text-orange-800">All channels →</Link></nav>}
  </main>;

  return (
    <main className="bg-slate-50 text-slate-900">
      <section
        className={
          isSilver
            ? 'relative overflow-hidden border-b border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#ECEFF3_0%,#C0C0C0_52%,#A8B0BA_100%)] text-[#131A22]'
            : 'relative overflow-hidden border-b border-primary-950/20 bg-gradient-to-br from-slate-950 via-primary-950 to-primary-950 text-white'
        }
      >
        <div
          className={`pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full blur-3xl ${isSilver ? 'bg-white/60' : 'bg-primary-500/20'}`}
          aria-hidden="true"
        />
        <div
          className={`pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full blur-3xl ${isSilver ? 'bg-slate-400/30' : 'bg-primary-500/10'}`}
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-14 lg:px-8">
          <nav
            aria-label="Breadcrumb"
            className={`flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${isSilver ? 'text-[#232F3E]' : 'text-primary-300'}`}
          >
            <Link href="/" className={`transition ${isSilver ? 'hover:text-black hover:underline' : 'hover:text-white'}`}>Home</Link>
            <span aria-hidden="true" className={isSilver ? 'text-slate-600' : 'text-white/30'}>/</span>
            {group && <span>{group}</span>}
            <span aria-hidden="true" className={isSilver ? 'text-slate-600' : 'text-white/30'}>/</span>
            <span className={isSilver ? 'text-[#131A22]' : 'text-slate-300'}>{resolvedTitle}</span>
          </nav>
          <p className={`mt-5 text-[11px] font-black uppercase tracking-[0.22em] ${isSilver ? 'text-[#232F3E]' : 'text-primary-300'}`}>
            {eyebrow ?? `${group ?? 'WMPC'} · Global marketplace`}
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight sm:text-4xl lg:text-[2.65rem] lg:leading-[1.1]">
            {resolvedTitle}
          </h1>
          <p className={`mt-4 max-w-2xl text-sm leading-6 ${isSilver ? 'text-[#232F3E]' : 'text-slate-300'}`}>{resolvedDescription}</p>
          <div className={`mt-6 flex flex-wrap gap-2 text-[10px] font-bold ${isSilver ? 'text-[#131A22]' : 'text-slate-200'}`}>
            <span className={`rounded-full px-3 py-1.5 ring-1 ${isSilver ? 'bg-white/75 ring-slate-400/60' : 'bg-white/10 ring-white/15'}`}>🛡️ Order support</span>
            <span className={`rounded-full px-3 py-1.5 ring-1 ${isSilver ? 'bg-white/75 ring-slate-400/60' : 'bg-white/10 ring-white/15'}`}>🚚 Delivery options</span>
            <span className={`rounded-full px-3 py-1.5 ring-1 ${isSilver ? 'bg-white/75 ring-slate-400/60' : 'bg-white/10 ring-white/15'}`}>⭐ Supplier information</span>
            <span className={`rounded-full px-3 py-1.5 ring-1 ${isSilver ? 'bg-white/75 ring-slate-400/60' : 'bg-white/10 ring-white/15'}`}>🔒 Secure checkout</span>
          </div>
          {actions && <div className="mt-6 flex flex-wrap gap-3">{actions}</div>}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="space-y-6">{children}</div>

        {related.length > 0 && (
          <section aria-labelledby="related-pages-heading" className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Keep exploring</p>
                <h2 id="related-pages-heading" className="mt-1 text-base font-extrabold text-slate-900">
                  More in {group}
                </h2>
              </div>
              <Link href="/all-pages" className="text-[11px] font-bold text-primary-700 hover:underline">View all pages →</Link>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs font-semibold text-slate-700 transition hover:border-primary-300 hover:bg-primary-50 hover:text-primary-800"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="mt-6 rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold">Need help or ready to sell?</h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-slate-300">
              Explore support for your region, or review the requirements to open your WMPC store.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 sm:mt-0">
            <Link href="/help" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-primary-100">Help centre</Link>
            <Link href="/sell" className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Start selling</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
