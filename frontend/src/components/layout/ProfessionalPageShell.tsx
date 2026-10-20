import Link from 'next/link';
import type { ReactNode } from 'react';
import { getPage, SITE_PAGES } from '@/lib/siteCatalog';

export interface ShellSection { heading: string; body: ReactNode }

/**
 * Shared professional layout for WMPC's public information pages
 * (About, Help, FAQ, Shipping, Terms, Privacy, Contact, Sell, …):
 * breadcrumb + hero band, structured content sections, a generated
 * related-pages rail and a help/sell CTA — consistent on every theme.
 */
export default function ProfessionalPageShell({
  eyebrow,
  title,
  intro,
  sections,
  path,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  sections?: ShellSection[];
  path?: string;
  children?: ReactNode;
}) {
  const page = path ? getPage(path) : undefined;
  const related = page
    ? SITE_PAGES.filter((item) => item.group === page.group && item.href !== page.href && item.menu !== false && !item.authOnly).slice(0, 8)
    : [];

  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="relative overflow-hidden border-b border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_52%,#A8B0BA_100%)] text-[#1F2937]">
        <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-white/60 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#232F3E]">
            <Link href="/" className="transition hover:text-black hover:underline">Home</Link>
            <span aria-hidden="true" className="text-slate-600">/</span>
            {page?.group && (<><span>{page.group}</span><span aria-hidden="true" className="text-slate-600">/</span></>)}
            <span className="text-[#131A22]">{title}</span>
          </nav>
          <p className="mt-5 text-[11px] font-black uppercase tracking-[0.22em] text-[#232F3E]">{eyebrow}</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-[#374151]">{intro}</p>
          <div className="mt-6 flex flex-wrap gap-2 text-[10px] font-bold text-[#1F2937]">
            <span className="rounded-full bg-white/75 px-3 py-1.5 ring-1 ring-slate-400/60">🌍 Global marketplace</span>
            <span className="rounded-full bg-white/75 px-3 py-1.5 ring-1 ring-slate-400/60">🛡️ Order support</span>
            <span className="rounded-full bg-white/75 px-3 py-1.5 ring-1 ring-slate-400/60">🔒 Secure payments</span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        {sections?.map((section) => (
          <section key={section.heading} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">{section.heading}</h2>
            <div className="mt-3 space-y-3 text-sm leading-6 text-slate-600">{section.body}</div>
          </section>
        ))}
        {children}

        {related.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="more-pages-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="more-pages-heading" className="text-base font-extrabold text-slate-900">More in {page?.group}</h2>
              <Link href="/all-pages" className="text-[11px] font-bold text-primary-700 hover:underline">View all pages →</Link>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((item) => (
                <Link key={item.href} href={item.href} className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-[#E5E7EB] hover:text-slate-800">
                  {item.label}
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl bg-primary-700 p-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="font-extrabold">Still need help?</h2>
            <p className="mt-1 text-sm text-primary-100">Find guidance for your region or contact our support team.</p>
          </div>
          <div className="mt-4 flex gap-2 sm:mt-0">
            <Link href="/help" className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-primary-800">Help centre</Link>
            <Link href="/contact" className="rounded-lg bg-[#232F3E] px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#37475A]">Contact us</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
