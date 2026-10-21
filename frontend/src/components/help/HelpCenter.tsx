'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  HELP_CATEGORIES,
  popularHelpArticles,
  searchHelpArticles,
  type HelpArticle,
  type HelpCategory,
} from '@/lib/helpCenter';

/**
 * Public Help Center — the customer-facing replacement for the old
 * generated documentation index.
 *
 * Everything here is hand-authored help content from `src/lib/helpCenter.ts`.
 * No internal engineering document is imported, bundled or linked, so no
 * build record can be reached from the public site.
 */

const CATEGORY_ICONS: Record<string, JSX.Element> = {
  'getting-started': (
    <path d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6l-8-4Z" />
  ),
  shopping: (
    <>
      <path d="M6 7h12l-1 12H7L6 7Z" />
      <path d="M9 7a3 3 0 0 1 6 0" />
    </>
  ),
  payments: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18" />
    </>
  ),
  shipping: (
    <>
      <path d="M3 7h11v9H3z" />
      <path d="M14 10h4l3 3v3h-7z" />
      <circle cx="7" cy="18" r="1.6" />
      <circle cx="18" cy="18" r="1.6" />
    </>
  ),
  selling: (
    <>
      <path d="M4 9h16l-1 11H5L4 9Z" />
      <path d="M4 9 6 4h12l2 5" />
    </>
  ),
  digital: (
    <>
      <path d="M12 4v11" />
      <path d="M8 11l4 4 4-4" />
      <path d="M5 19h14" />
    </>
  ),
  'account-safety': (
    <>
      <path d="M12 3l7 3v6c0 4.4-3 8.2-7 9-4-.8-7-4.6-7-9V6l7-3Z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
};

function CategoryIcon({ id }: { id: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      {CATEGORY_ICONS[id] ?? CATEGORY_ICONS['getting-started']}
    </svg>
  );
}

function ArticleCard({ article, categoryTitle }: { article: HelpArticle; categoryTitle?: string }) {
  return (
    <Link
      href={`/help/${article.slug}`}
      className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-primary-300 hover:bg-primary-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
    >
      {categoryTitle && (
        <span className="mb-1 text-[10px] font-black uppercase tracking-[0.18em] text-primary-700">
          {categoryTitle}
        </span>
      )}
      <span className="text-sm font-bold text-slate-900 group-hover:text-primary-800">{article.title}</span>
      <span className="mt-1.5 line-clamp-3 text-[12px] leading-5 text-slate-600">{article.excerpt}</span>
      <span className="mt-2 text-[11px] font-bold text-primary-700 opacity-0 transition group-hover:opacity-100">
        Read article →
      </span>
    </Link>
  );
}

export default function HelpCenter() {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const results = useMemo(() => {
    const matches = searchHelpArticles(query.trim());
    if (!activeCategory) return matches;
    const slugs = new Set(HELP_CATEGORIES.find((c) => c.id === activeCategory)?.articles.map((a) => a.slug));
    return matches.filter((article) => slugs.has(article.slug));
  }, [query, activeCategory]);
  const searching = query.trim().length > 0;
  const popular = useMemo(() => popularHelpArticles(), []);

  const visibleCategories: HelpCategory[] = activeCategory
    ? HELP_CATEGORIES.filter((c) => c.id === activeCategory)
    : HELP_CATEGORIES;

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 lg:px-8">
      {/* Search */}
      <section aria-labelledby="help-search-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 id="help-search-heading" className="text-base font-extrabold text-slate-900">
          Search the Help Center
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Search across {HELP_CATEGORIES.length} categories of guides for shopping, selling, payments and delivery.
        </p>
        <div className="relative mt-4">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help articles, shopping guides, payments, and more..."
            aria-label="Search help articles"
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-200"
          />
        </div>

        {/* Category filter chips */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveCategory(null)}
            aria-pressed={activeCategory === null}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
              activeCategory === null
                ? 'bg-[#232F3E] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All topics
          </button>
          {HELP_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCategory(activeCategory === c.id ? null : c.id)}
              aria-pressed={activeCategory === c.id}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                activeCategory === c.id
                  ? 'bg-[#232F3E] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {c.title}
            </button>
          ))}
        </div>
      </section>

      {/* Search results */}
      {searching && (
        <section aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
            <h2 className="text-lg font-extrabold text-slate-900">Results</h2>
            <span className="min-w-0 break-words text-[11px] text-slate-500 [overflow-wrap:anywhere]">
              {results.length} {results.length === 1 ? 'article' : 'articles'} for “{query.trim()}”
            </span>
          </div>

          {results.length > 0 ? (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {results.map((article) => {
                const cat = HELP_CATEGORIES.find((c) => c.articles.some((a) => a.slug === article.slug));
                return (
                  <li key={article.slug}>
                    <ArticleCard article={article} categoryTitle={cat?.title} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <h3 className="break-words text-base font-extrabold text-slate-900 [overflow-wrap:anywhere]">No articles matched “{query.trim()}”</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
                Try a shorter phrase or a more general word such as “refund”, “delivery” or “wallet”. Clear the search to browse all topics, or ask our support team directly.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveCategory(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Clear search
                </button>
                <Link
                  href="/support"
                  className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-800"
                >
                  Contact support
                </Link>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Categories + articles (browsing) */}
      {!searching && (
        <>
          <section aria-labelledby="help-popular-heading">
            <h2 id="help-popular-heading" className="text-lg font-extrabold text-slate-900">
              Popular starting points
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {popular.map((article) => {
                const cat = HELP_CATEGORIES.find((c) => c.articles.some((a) => a.slug === article.slug));
                return (
                  <li key={article.slug}>
                    <ArticleCard article={article} categoryTitle={cat?.title} />
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="space-y-8">
            {visibleCategories.map((category) => (
              <section key={category.id} id={category.id} className="scroll-mt-6" aria-labelledby={`help-${category.id}`}>
                <div className="flex flex-wrap items-end justify-between gap-2 border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                      <CategoryIcon id={category.id} />
                    </span>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">
                        Help topic
                      </p>
                      <h2 id={`help-${category.id}`} className="mt-0.5 text-xl font-extrabold text-slate-900">
                        {category.title}
                      </h2>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {category.articles.length} {category.articles.length === 1 ? 'article' : 'articles'}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-slate-600">{category.blurb}</p>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {category.articles.map((article) => (
                    <li key={article.slug}>
                      <ArticleCard article={article} />
                    </li>
                  ))}
                </ul>
                {activeCategory && (
                  <button
                    type="button"
                    onClick={() => setActiveCategory(null)}
                    className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    ← Show all topics
                  </button>
                )}
              </section>
            ))}
          </div>
        </>
      )}

      {/* Support fallback */}
      <section className="rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold">Still need a hand?</h2>
          <p className="mt-1 text-xs text-slate-300">
            If these guides did not solve it, open a support request and a real person will pick it up.
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-0">
          <Link href="/support" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100">
            Open a support request
          </Link>
          <Link
            href="/contact"
            className="rounded-lg border border-white/30 px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
          >
            Contact us
          </Link>
        </div>
      </section>
    </div>
  );
}
