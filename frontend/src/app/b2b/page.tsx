import type { Metadata } from 'next';
import Link from 'next/link';
import B2BAccountManager from '@/components/b2b/B2BAccountManager';
import CapabilityWorkspaceGate from '@/components/layout/CapabilityWorkspaceGate';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/b2b', pageMetadata('/b2b'));

const BENEFITS = [
  ['🏭', 'Verified suppliers', 'Source from manufacturers, wholesalers and distributors whose business and payout details have been verified.'],
  ['📄', 'Request for quote', 'Publish your requirement once and compare structured quotes on price, lead time, quality and terms.'],
  ['💳', 'Business terms', 'Apply for net payment terms, credit limits and consolidated invoicing for approved organisations.'],
  ['📦', 'Bulk & contract pricing', 'Tiered pricing, contract catalogues and volume discounts negotiated directly with suppliers.'],
  ['🌍', 'Global sourcing', 'Search across regions and currencies, with landed-cost estimates and cross-border delivery options.'],
  ['🛡️', 'Protected transactions', 'Escrow-backed payments, approval workflows and audit-ready purchase orders on eligible orders.'],
];

const STEPS = [
  ['1', 'Create your organisation', 'Add your business, team members and purchasing approvals.'],
  ['2', 'Browse or request a quote', 'Buy from the wholesale catalogue or publish an RFQ to matched suppliers.'],
  ['3', 'Approve and order', 'Route the quote through your internal approval chain and issue a purchase order.'],
  ['4', 'Track and reconcile', 'Follow fulfilment, delivery and invoices in one procurement workspace.'],
];

export default function B2BPage() {
  return (
    <PublicFeaturePage
      path="/b2b"
      actions={
        <>
          <Link href="/contact" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-[#E5E7EB]">Request a quote</Link>
          <Link href="/products?wholesale=1" className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A]">Browse wholesale</Link>
        </>
      }
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Wholesale sourcing, built for business</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          WMPC connects procurement teams, retailers and distributors with verified suppliers across Africa and global
          markets. Compare quotes, negotiate contract pricing and manage every purchase order with the same buyer
          protection as the rest of the marketplace.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map(([icon, title, copy]) => (
            <article key={title} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <span className="text-xl" aria-hidden="true">{icon}</span>
              <h3 className="mt-2 text-sm font-extrabold text-slate-900">{title}</h3>
              <p className="mt-1 text-xs leading-5 text-slate-600">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">How business buying works</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([number, title, copy]) => (
            <div key={title} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-700 text-[10px] font-black text-white">{number}</span>
              <h3 className="mt-2 text-xs font-extrabold text-slate-900">{title}</h3>
              <p className="mt-1 text-[11px] leading-5 text-slate-600">{copy}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">Popular sourcing categories</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {['Electronics', 'Industrial equipment', 'Building materials', 'Agriculture & food', 'Fashion & textiles', 'Packaging', 'Office supplies', 'Solar & energy'].map((category) => (
              <Link key={category} href={`/search?q=${encodeURIComponent(category)}`} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-primary-300 hover:text-primary-700">
                {category}
              </Link>
            ))}
          </div>
          <Link href="/categories" className="mt-4 inline-block text-[11px] font-bold text-primary-700 hover:underline">View all categories →</Link>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">Already buying on WMPC?</h2>
          <p className="mt-2 text-xs leading-5 text-slate-600">
            Sign in to manage your organisation, teams, quotes, purchase orders and invoices.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <Link href="/login?redirect=%2Fb2b" className="rounded-lg bg-primary-700 px-4 py-2 text-center text-xs font-bold text-white hover:bg-primary-700">Sign in to your organisation</Link>
            <Link href="/sell" className="rounded-lg border border-slate-300 px-4 py-2 text-center text-xs font-bold text-slate-800 hover:bg-slate-50">Become a supplier</Link>
          </div>
        </div>
      </section>

      <CapabilityWorkspaceGate workspace={<B2BAccountManager />} />
    </PublicFeaturePage>
  );
}
