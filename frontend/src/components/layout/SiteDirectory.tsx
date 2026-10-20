'use client';

import Link from 'next/link';
import { directoryGroups, SITE_PAGES } from '@/lib/siteCatalog';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

export default function SiteDirectory() {
  const authenticated = useIsAuthenticated();
  const groups = directoryGroups(authenticated);
  const publicCount = SITE_PAGES.filter((page) => !page.authOnly).length;

  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="relative overflow-hidden border-b border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_52%,#A8B0BA_100%)] text-[#1F2937]">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/60 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#232F3E]">
            <Link href="/" className="hover:text-black hover:underline">Home</Link>
            <span aria-hidden="true" className="text-slate-600">/</span>
            <span className="text-[#374151]">Site directory</span>
          </nav>
          <p className="mt-5 text-[11px] font-black uppercase tracking-[0.22em] text-[#374151]">WMPC · All pages</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight sm:text-4xl">Every WMPC page, in one place</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-[#4B5563]">
            Explore the complete Windels Marketplace Community directory — {publicCount} public pages across shopping,
            services, seller tools, company information, platform capabilities and support.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/products" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#E5E7EB]">Start shopping</Link>
            <Link href="/sell" className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white hover:bg-[#37475A]">Start selling</Link>
            <Link href="/help" className="rounded-lg border border-[#232F3E]/40 bg-white/75 px-4 py-2 text-xs font-bold text-[#232F3E] hover:bg-white">Get help</Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <nav aria-label="Directory sections" className="mb-8 flex flex-wrap gap-2">
          {groups.map((group) => (
            <a
              key={group.title}
              href={`#${group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-primary-300 hover:text-primary-700"
            >
              {group.title} <span className="text-slate-400">({group.pages.length})</span>
            </a>
          ))}
        </nav>

        <div className="space-y-10">
          {groups.map((group) => (
            <section
              key={group.title}
              id={group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}
              className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              aria-labelledby={`${group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-heading`}
            >
              <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Directory</p>
                  <h2 id={`${group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-heading`} className="mt-1 text-xl font-extrabold">{group.title}</h2>
                </div>
                <span className="text-[11px] text-slate-500">{group.pages.length} pages</span>
              </div>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.pages.map((page) => (
                  <li key={page.href}>
                    <Link
                      href={page.href}
                      className="group flex h-full flex-col rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-slate-400 hover:bg-[#E5E7EB]"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <strong className="text-xs font-extrabold text-slate-900 group-hover:text-primary-800">{page.label}</strong>
                        {page.authOnly && (
                          <span className="shrink-0 rounded-full bg-slate-900 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-white">
                            Sign in
                          </span>
                        )}
                      </span>
                      <span className="mt-1.5 text-[11px] leading-4 text-slate-500">{page.description}</span>
                      <span className="mt-2 text-[10px] font-bold text-primary-700 opacity-0 transition group-hover:opacity-100">Open page →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <section className="mt-10 rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold">Can&apos;t find what you need?</h2>
            <p className="mt-1 text-xs text-slate-300">Our support team will point you in the right direction.</p>
          </div>
          <div className="mt-4 flex gap-2 sm:mt-0">
            <Link href="/help" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950">Help centre</Link>
            <Link href="/contact" className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white">Contact us</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
