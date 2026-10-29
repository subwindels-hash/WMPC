import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import {
  ALL_HELP_ARTICLES,
  categoryForArticle,
  findHelpArticle,
  type HelpBlock,
} from '@/lib/helpCenter';

/**
 * Public help article pages — statically generated from `src/lib/helpCenter.ts`.
 *
 * Only slugs defined in the help catalog are generated and only those are
 * reachable; anything else 404s. Internal engineering documents are not part
 * of this catalog, so they cannot be reached by guessing a URL.
 */

type Params = { slug: string };

export function generateStaticParams(): Params[] {
  return ALL_HELP_ARTICLES.map((article) => ({ slug: article.slug }));
}

/**
 * Unknown slugs must not be rendered on demand.
 *
 * The catalog is a fixed in-repo list, so anything outside it is genuinely not
 * found. Rendering it on demand produced the right 404 *page* with an HTTP 200:
 * the root `loading.tsx` Suspense boundary flushes a 200 shell before
 * `notFound()` throws, and a streamed response can no longer change its status.
 * Refusing unknown params up front fixes the status without touching the
 * boundary or hardcoding a status somewhere.
 */
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const article = findHelpArticle(slug);
  if (!article) return { title: 'Help article not found — WMPC' };
  return buildMetadata({
    title: `${article.title} — WMPC Help Center`,
    description: article.excerpt,
    path: `/help/${article.slug}`,
    type: 'article',
    keywords: article.keywords,
  });
}

function Block({ block }: { block: HelpBlock }) {
  if (block.kind === 'ul') {
    return (
      <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-7 text-slate-700">
        {block.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    );
  }
  if (block.kind === 'ol') {
    return (
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-7 text-slate-700">
        {block.items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ol>
    );
  }
  if (block.kind === 'note') {
    return (
      <p className="mt-5 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm leading-7 text-primary-900">
        {block.text}
      </p>
    );
  }
  return <p className="mt-4 text-sm leading-7 text-slate-700">{block.text}</p>;
}

export default async function HelpArticlePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const article = findHelpArticle(slug);
  if (!article) notFound();

  const category = categoryForArticle(slug);
  const related = (category?.articles ?? [])
    .filter((a) => a.slug !== article.slug)
    .slice(0, 4);

  return (
    <main>
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Help Center', url: '/help' },
          { name: article.title, url: `/help/${article.slug}` },
        ])}
      />

      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500"
          >
            <Link href="/" className="hover:text-primary-700">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/help" className="hover:text-primary-700">
              Help Center
            </Link>
            {category && (
              <>
                <span aria-hidden="true">/</span>
                <Link href={`/help#${category.id}`} className="hover:text-primary-700">{category.title}</Link>
              </>
            )}
          </nav>

          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            {article.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{article.excerpt}</p>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/help"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
            >
              ← All help topics
            </Link>
            <Link
              href="/support"
              className="rounded-lg bg-primary-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-primary-800"
            >
              Contact support
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {article.blocks.map((block, i) => (
            <Block key={i} block={block} />
          ))}

          {article.links.length > 0 && (
            <div className="mt-8 border-t border-slate-200 pt-6">
              <h2 className="text-[11px] font-black uppercase tracking-[0.18em] text-primary-700">
                Go there now
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {article.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-block rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 transition hover:border-primary-300 hover:bg-primary-50 hover:text-primary-800"
                    >
                      {link.label} →
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>

        {related.length > 0 && (
          <section className="mt-6" aria-labelledby="related-help">
            <h2 id="related-help" className="text-base font-extrabold text-slate-900">
              More in {category?.title}
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {related.map((a) => (
                <li key={a.slug}>
                  <Link
                    href={`/help/${a.slug}`}
                    className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-primary-300 hover:bg-primary-50/40"
                  >
                    <span className="text-sm font-bold text-slate-900 group-hover:text-primary-800">
                      {a.title}
                    </span>
                    <span className="mt-1 line-clamp-2 text-[12px] leading-5 text-slate-600">
                      {a.excerpt}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-6 rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-extrabold">Did this not fix it?</h2>
            <p className="mt-1 text-xs text-slate-300">
              Open a support request and include your order reference — a real person will pick it up.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 sm:mt-0">
            <Link href="/support" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100">
              Open a support request
            </Link>
            <Link
              href="/customer-care"
              className="rounded-lg border border-white/30 px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
            >
              Customer care
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
