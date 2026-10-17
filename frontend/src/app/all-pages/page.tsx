import type { Metadata } from 'next';
import Link from 'next/link';
import { directoryGroups, pageMetadata, SITE_PAGES } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/all-pages', {
  title: 'All pages & services',
  description: 'The complete WMPC site directory: every marketplace, service, seller, company, platform and support page in one place.',
});

export default function AllPagesDirectory() {
  const groups = directoryGroups();
  const publicCount = SITE_PAGES.filter((page) => !page.authOnly).length;

  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-violet-950 to-indigo-950 text-white">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet-500/20 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-violet-300">
            <Link href="/" className="hover:text-white">Home</Link>
            <span aria-hidden="true" className="text-white/30">/</span>
            <span className="text-slate-300">Site directory</span>
          </nav>
          <p className="mt-5 text-[11px] font-black uppercase tracking-[0.22em] text-violet-300">WMPC · All pages</p>
          <h1 className="mt-3 max-w-3xl text-3xl font-black tracking-tight sm:text-4xl">Every WMPC page, in one place</h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-300">
            Explore the complete Windels Marketplace Community directory — {publicCount} public pages across shopping,
            services, seller tools, company information, platform capabilities and support.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/products" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-violet-100">Start shopping</Link>
            <Link href="/sell" className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500">Start selling</Link>
            <Link href="/help" className="rounded-lg bg-white/10 px-4 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20">Get help</Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <nav aria-label="Directory sections" className="mb-8 flex flex-wrap gap-2">
          {groups.map((group) => (
            <a
              key={group.title}
              href={`#${group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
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
              aria-labelledby={`${group.title}-heading`}
            >
              <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-violet-700">Directory</p>
                  <h2 id={`${group.title}-heading`} className="mt-1 text-xl font-extrabold">{group.title}</h2>
                </div>
                <span className="text-[11px] text-slate-500">{group.pages.length} pages</span>
              </div>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.pages.map((page) => (
                  <li key={page.href}>
                    <Link
                      href={page.href}
                      className="group flex h-full flex-col rounded-xl border border-slate-200 bg-slate-50/60 p-4 transition hover:border-violet-300 hover:bg-violet-50"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <strong className="text-xs font-extrabold text-slate-900 group-hover:text-violet-800">{page.label}</strong>
                        {page.authOnly && (
                          <span className="shrink-0 rounded-full bg-slate-900 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-white">
                            Sign in
                          </span>
                        )}
                      </span>
                      <span className="mt-1.5 text-[11px] leading-4 text-slate-500">{page.description}</span>
                      <span className="mt-2 text-[10px] font-bold text-violet-700 opacity-0 transition group-hover:opacity-100">Open page →</span>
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
            <Link href="/contact" className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white">Contact us</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
