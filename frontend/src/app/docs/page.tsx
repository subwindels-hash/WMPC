import type { Metadata } from 'next';
import Link from 'next/link';
import catalogJson from '../../lib/docs-catalog.json';
import type { DocsCatalog } from '../../lib/docsTypes';
import { pageMetadata } from '@/lib/siteCatalog';

const catalog = catalogJson as DocsCatalog;

export const metadata: Metadata = pageMetadata('/docs', {
  title: 'Documentation',
  description: 'Platform, commerce, API, SDK, operations and security documentation for Windels Marketplace Community.',
});

export default function DocsPage() {
  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="relative overflow-hidden border-b border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_52%,#A8B0BA_100%)] text-[#1F2937]">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/60 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#232F3E]">
            <Link href="/" className="hover:text-black hover:underline">Home</Link>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span className="text-[#374151]">Documentation</span>
          </nav>
          <p className="mt-5 text-[11px] font-black uppercase tracking-[0.22em] text-[#374151]">Developer resources</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight sm:text-4xl">WMPC documentation</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-[#4B5563]">
            Everything you need to build, integrate and operate on Windels Marketplace Community — from storefront and
            checkout flows to APIs, SDKs, security and platform operations.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/developer" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#E5E7EB]">Developer platform</Link>
            <Link href="/documentation" className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white ring-1 ring-[#131A22]/20 hover:bg-[#37475A]">Documentation library</Link>
            <Link href="/contact" className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Talk to our team</Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        {catalog.sections.map((section) => (
          <section key={section.id} aria-labelledby={`docs-${section.id}`}>
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Documentation</p>
                <h2 id={`docs-${section.id}`} className="mt-1 text-xl font-extrabold">{section.title}</h2>
              </div>
              <span className="text-[11px] text-slate-500">{section.entries.length} guides</span>
            </div>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {section.entries.map((entry) => (
                <li key={entry.slug}>
                  <Link
                    href={`/docs/${entry.slug}`}
                    className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-400 hover:bg-[#E5E7EB]"
                  >
                    <span className="text-sm font-bold text-slate-900 group-hover:text-primary-800">{entry.title}</span>
                    <span className="mt-1.5 line-clamp-2 text-[11px] leading-5 text-slate-500">{entry.excerpt}</span>
                    <span className="mt-2 text-[10px] font-bold text-primary-700 opacity-0 transition group-hover:opacity-100">Read guide →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {catalog.artifacts.length > 0 && (
          <section aria-labelledby="docs-artifacts">
            <div className="border-b border-slate-200 pb-3">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Reference</p>
              <h2 id="docs-artifacts" className="mt-1 text-xl font-extrabold">Generated reference artifacts</h2>
            </div>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {catalog.artifacts.map((artifact) => (
                <li key={artifact.path} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <span className="text-sm font-bold text-slate-900">{artifact.name}</span>
                  <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">{artifact.description}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold">Need an integration walkthrough?</h2>
            <p className="mt-1 text-xs text-slate-300">Our platform team can review your architecture and recommend the right APIs.</p>
          </div>
          <Link href="/contact" className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 sm:mt-0">Contact us</Link>
        </section>
      </div>
    </main>
  );
}
