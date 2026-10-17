import Link from 'next/link';
import { notFound } from 'next/navigation';
import catalogJson from '../../../lib/docs-catalog.json';
import { allEntries, type DocsCatalog } from '../../../lib/docsTypes';

const catalog = catalogJson as DocsCatalog;

export const metadata = {
  title: 'Documentation — WMPC',
};

export function generateStaticParams() {
  return allEntries(catalog).map((entry) => ({ slug: entry.slug }));
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = allEntries(catalog).find((item) => item.slug === slug);
  if (!entry) notFound();

  const section = catalog.sections.find((item) => item.entries.some((candidate) => candidate.slug === slug));

  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
            <Link href="/" className="hover:text-primary-700">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href="/docs" className="hover:text-primary-700">Documentation</Link>
            {section && (
              <>
                <span aria-hidden="true">/</span>
                <span>{section.title}</span>
              </>
            )}
          </nav>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900">{entry.title}</h1>
          {entry.excerpt && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{entry.excerpt}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/docs" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">← All guides</Link>
            <Link href="/developer" className="rounded-lg bg-primary-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-primary-700">Developer platform</Link>
            <Link href="/contact" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">Ask a question</Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {/* First-party HTML generated at build time from the repository's own documentation. */}
          <div className="prose prose-sm max-w-none prose-headings:font-extrabold prose-headings:text-slate-900 prose-p:text-slate-600 prose-a:text-primary-700" dangerouslySetInnerHTML={{ __html: entry.html }} />
        </article>

        <section className="mt-6 rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold">Was this guide helpful?</h2>
            <p className="mt-1 text-xs text-slate-300">Tell us what to improve or ask our platform team directly.</p>
          </div>
          <Link href="/contact" className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 sm:mt-0">Contact support</Link>
        </section>
      </div>
    </main>
  );
}
