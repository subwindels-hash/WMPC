import type { Metadata } from 'next';
import Link from 'next/link';
import HelpCenter from '@/components/help/HelpCenter';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { HELP_CATEGORIES } from '@/lib/helpCenter';
import { withPageSeo } from '@/lib/pageSeo';

/**
 * Public Help Center.
 *
 * Replaces the old generated "Documentation" index, which published internal
 * engineering records (build reports, audits, specifications, runbooks, SBOM,
 * threat model) to ordinary shoppers and vendors. This page carries
 * hand-authored customer help content only, and every link points at a real
 * marketplace route.
 */

export const generateMetadata = withPageSeo('/help', buildMetadata({
  title: 'Help Center — WMPC',
  description:
    'WMPC Help Center: everything you need to shop, sell, pay, and manage your orders on WINDELS Marketplace Community.',
  path: '/help',
  type: 'website',
  keywords: [
    'WMPC help center',
    'WMPC support',
    'shopping guides',
    'payments help',
    'selling on WMPC',
    'track order',
    'returns and refunds',
  ],
}));

export default function Page() {
  const articleCount = HELP_CATEGORIES.reduce((total, c) => total + c.articles.length, 0);

  return (
    <main>
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Help Center', url: '/help' },
        ])}
      />

      <section className="relative overflow-hidden border-b border-[#9CA3AF] wmpc-metallic-silver text-[#1F2937]">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/60 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#232F3E]"
          >
            <Link href="/" className="hover:text-black hover:underline">
              Home
            </Link>
            <span aria-hidden="true" className="text-slate-600">
              /
            </span>
            <span className="text-[#374151]">Help Center</span>
          </nav>

          <p className="mt-5 text-[11px] font-black uppercase tracking-[0.22em] text-[#374151]">
            Help &amp; guides
          </p>
          <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
            WMPC Help Center
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-[#4B5563]">
            Everything you need to shop, sell, pay, and manage your orders on WINDELS Marketplace Community.
          </p>

          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#374151]">
            <div className="flex items-center gap-2">
              <dt>Categories</dt>
              <dd className="text-slate-950">{HELP_CATEGORIES.length}</dd>
            </div>
            <div className="flex items-center gap-2">
              <dt>Articles</dt>
              <dd className="text-slate-950">{articleCount}</dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap gap-2">
            <Link
              href="/support"
              className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white ring-1 ring-[#131A22]/20 hover:bg-[#37475A]"
            >
              Open a support request
            </Link>
            <Link
              href="/track-order"
              className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#E5E7EB]"
            >
              Track an order
            </Link>
            <Link
              href="/contact"
              className="rounded-lg border border-[#9CA3AF] bg-white/70 px-4 py-2 text-xs font-bold text-slate-900 hover:bg-white"
            >
              Contact us
            </Link>
          </div>
        </div>
      </section>

      <HelpCenter />
    </main>
  );
}
