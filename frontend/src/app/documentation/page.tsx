import type { Metadata } from 'next';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/documentation');

/**
 * Public documents page.
 *
 * This page talks about the documents everyday WMPC users actually read —
 * buying and selling guides, returns and refund documents, account and
 * payment help, and the policies that govern the marketplace. Internal
 * build documentation (volumes, specifications, audits and session
 * records) is not published here; it does not belong in front of users.
 */

const DOCUMENT_GROUPS: Array<{ title: string; description: string; documents: Array<[string, string]> }> = [
  {
    title: 'Buying guides',
    description: 'Plain-language guides that walk you through shopping on WMPC, step by step.',
    documents: [
      ['Help centre & buying guides', '/help'],
      ['Returns & refunds', '/returns'],
      ['Sell on WMPC — how selling works', '/sell'],
    ],
  },
  {
    title: 'Selling guides',
    description: 'Handbooks for opening a store, listing products and getting paid as a vendor.',
    documents: [
      ['Start selling on WMPC', '/sell'],
      ['Help centre & selling guides', '/help'],
      ['Developer platform for integrations', '/developer'],
    ],
  },
  {
    title: 'Orders, payments & your account',
    description: 'Documents covering orders, delivery, payments, refunds and managing your account.',
    documents: [
      ['Help centre & account guides', '/help'],
      ['Returns & refunds', '/returns'],
      ['Security — keeping your account safe', '/security'],
    ],
  },
  {
    title: 'Policies & legal documents',
    description: 'The official documents that govern buying, selling and using WMPC.',
    documents: [
      ['Terms of service', '/terms'],
      ['Privacy policy', '/privacy'],
      ['Marketplace policies', '/policies'],
    ],
  },
  {
    title: 'Developer guides',
    description: 'Guides for building on WMPC with APIs, SDKs, webhooks and integrations.',
    documents: [
      ['Developer platform', '/developer'],
      ['Security overview', '/security'],
      ['Help centre & developer guides', '/help'],
    ],
  },
  {
    title: 'Safety & security documents',
    description: 'How WMPC protects buyers, sellers, accounts and payments — and how you can stay safe.',
    documents: [
      ['Security overview', '/security'],
      ['Privacy policy', '/privacy'],
      ['Terms of service', '/terms'],
    ],
  },
];

const POPULAR_DOCUMENTS: Array<[string, string, string]> = [
  ['Returns & refunds', 'Return windows, refund timelines and the buyer-protection process.', '/returns'],
  ['Terms of service', 'The terms that govern buying, selling and using WMPC.', '/terms'],
  ['Privacy policy', 'How WMPC collects, uses and protects your personal information.', '/privacy'],
  ['Start selling on WMPC', 'Open your storefront, list products and reach buyers.', '/sell'],
  ['Developer platform', 'APIs, SDKs, webhooks and tools for building on WMPC.', '/developer'],
  ['Help centre', 'Answers and guides for shopping, selling and account questions.', '/help'],
];

export default function Page() {
  return (
    <PublicFeaturePage
      path="/documentation"
      eyebrow="Guides & documents"
      title="WMPC documents"
      description="The guides, handbooks and policy documents that help you buy, sell and build on Windels Marketplace Community — written for everyday users, in plain language."
      actions={
        <>
          <Link href="/help" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-slate-100">
            Browse the help centre
          </Link>
          <Link href="/contact" className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A]">
            Ask for a document
          </Link>
        </>
      }
    >
      <section aria-labelledby="document-groups-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="document-groups-heading" className="text-base font-extrabold text-slate-900">Documents by topic</h2>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600">
          Every document below is written for buyers, sellers and partners using the marketplace — no technical
          background needed for the buying, selling and policy documents.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DOCUMENT_GROUPS.map((group) => (
            <article key={group.title} className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <h3 className="text-sm font-extrabold text-slate-900">{group.title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-slate-600">{group.description}</p>
              <ul className="mt-3 space-y-1.5">
                {group.documents.map(([label, href]) => (
                  <li key={`${group.title}-${href}-${label}`}>
                    <Link href={href} className="text-[11px] font-bold text-primary-700 hover:underline">
                      {label} →
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="popular-documents-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="popular-documents-heading" className="text-base font-extrabold text-slate-900">Most-read documents</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {POPULAR_DOCUMENTS.map(([title, description, href]) => (
            <li key={title}>
              <Link href={href} className="group flex h-full flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-slate-400 hover:bg-[#E5E7EB]">
                <span className="text-sm font-extrabold text-slate-900 group-hover:text-primary-800">{title}</span>
                <span className="mt-1.5 text-[11px] leading-5 text-slate-500">{description}</span>
                <span className="mt-2 text-[10px] font-bold text-primary-700">Read document →</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Can’t find the document you need?</h2>
        <p className="mt-2 max-w-2xl text-xs leading-5 text-slate-600">
          Tell us what you are trying to do — placing an order, returning an item, setting up a store, connecting an
          integration — and our team will point you to the right guide or policy document.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/contact" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-800">Contact support</Link>
          <Link href="/support" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50">Visit support</Link>
        </div>
      </section>
    </PublicFeaturePage>
  );
}
