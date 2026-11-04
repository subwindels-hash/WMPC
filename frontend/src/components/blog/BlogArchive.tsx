'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import ArticleCard from '@/components/blog/ArticleCard';
import type { BlogCategory, BlogPostCard } from '@/lib/blog/types';

/**
 * The public Articles section.
 *
 * Server-renders the newest page of articles, then owns search, category
 * filtering and pagination on the client. State lives in the URL query
 * (`?q=&category=&page=`) so a filtered view is linkable, shareable and
 * survives a refresh — the same contract the server component reads when
 * rendering the first page.
 */

const PAGE_SIZE = 9;

interface ApiMeta {
  pagination?: { page: number; limit: number; total: number; totalPages: number };
}

interface Props {
  initialPosts: BlogPostCard[];
  initialMeta?: ApiMeta | null;
  categories: BlogCategory[];
  initialQuery?: string;
  initialCategory?: string;
  initialPage?: number;
  /** Server-side API failures are different from an empty archive. */
  initialError?: boolean;
}

function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white" aria-hidden="true">
      <div className="aspect-[16/9] animate-pulse bg-slate-200" />
      <div className="space-y-2 p-5">
        <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-slate-200" />
        <div className="h-3 w-32 animate-pulse rounded bg-slate-100" />
      </div>
    </div>
  );
}

function EmptyState({ query, categoryName, page, total, onReset }: { query: string; categoryName?: string; page: number; total: number; onReset: () => void }) {
  const filtered = Boolean(query || categoryName);
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center" data-testid="articles-empty-state">
      <div aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-50 text-2xl">📰</div>
      {page > 1 && total > 0 ? (
        <>
          <h3 className="mt-4 text-base font-extrabold text-slate-900">No articles on this page</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">Use the previous page button to return to the available articles.</p>
        </>
      ) : filtered ? (
        <>
          <h3 className="mt-4 text-base font-extrabold text-slate-900">No articles match your search</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            {query && categoryName
              ? <>We could not find articles matching “{query}” in {categoryName}.</>
              : query
                ? <>We could not find articles matching “{query}”.</>
                : <>There are no articles in {categoryName} yet.</>}
            {' '}Try a different phrase or browse every category.
          </p>
          <button
            type="button"
            onClick={onReset}
            className="mt-5 inline-flex items-center rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
          >
            Clear filters
          </button>
        </>
      ) : (
        <>
          <h3 className="mt-4 text-base font-extrabold text-slate-900">No articles published yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            The Journal publishes buying guides, vendor stories, marketplace news and practical advice. New articles will appear here as soon as they are published.
          </p>
          <Link href="/help" className="mt-5 inline-flex items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50">
            Browse the Help Center
          </Link>
        </>
      )}
    </div>
  );
}

export default function BlogArchive({
  initialPosts,
  initialMeta = null,
  categories,
  initialQuery = '',
  initialCategory = '',
  initialPage = 1,
  initialError = false,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [posts, setPosts] = useState<BlogPostCard[]>(initialPosts);
  const [meta, setMeta] = useState<ApiMeta | null>(initialMeta);
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [page, setPage] = useState(initialPage);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError ? 'Articles could not be loaded. Check your connection and try again.' : '');
  const firstRender = useRef(true);
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => () => requestRef.current?.abort(), []);

  // Debounce typing so each keystroke does not hit the API.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async (next: { q: string; category: string; page: number }) => {
    // Cancel the previous request so a slower, older filter response cannot
    // replace the results of the user's latest search or category selection.
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/blog/posts', {
        params: {
          limit: PAGE_SIZE,
          page: next.page,
          q: next.q || undefined,
          category: next.category || undefined,
        },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setPosts(Array.isArray(res.data?.data) ? res.data.data : []);
      setMeta(res.data?.meta ?? null);
    } catch (err) {
      const aborted = controller.signal.aborted || (err as { code?: string; name?: string })?.code === 'ERR_CANCELED' || (err as { name?: string })?.name === 'CanceledError';
      if (!aborted) {
        setPosts([]);
        setMeta(null);
        setError('Articles could not be loaded. Check your connection and try again.');
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
  }, []);

  // Fetch whenever the active filters change (skipping the SSR'd first view).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      const unchanged = debouncedQuery === initialQuery && category === initialCategory && page === initialPage;
      if (unchanged) return;
    }
    void load({ q: debouncedQuery, category, page });
  }, [debouncedQuery, category, page, initialQuery, initialCategory, initialPage, load]);

  // Keep the URL in sync so the view is shareable.
  useEffect(() => {
    const params = new URLSearchParams(searchParams?.toString() ?? '');
    if (debouncedQuery) params.set('q', debouncedQuery); else params.delete('q');
    if (category) params.set('category', category); else params.delete('category');
    if (page > 1) params.set('page', String(page)); else params.delete('page');
    const next = params.toString();
    const current = searchParams?.toString() ?? '';
    if (next !== current) router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false });
  }, [debouncedQuery, category, page, pathname, router, searchParams]);

  // Reset to the first page whenever the filter changes.
  const selectCategory = (slug: string) => {
    setCategory(slug);
    setPage(1);
  };
  const onQueryChange = (value: string) => {
    setQuery(value);
    setPage(1);
  };
  const reset = () => {
    setQuery('');
    setDebouncedQuery('');
    setCategory('');
    setPage(1);
  };

  const totalPages = meta?.pagination?.totalPages ?? 0;
  const total = meta?.pagination?.total ?? posts.length;
  const activeCategory = useMemo(() => categories.find((item) => item.slug === category || item.name === category), [categories, category]);
  const showFeatured = !debouncedQuery && !category && page === 1 && posts.length >= 4;
  const featured = showFeatured ? posts.find((post) => post.is_featured) ?? posts[0] : null;
  const gridPosts = featured ? posts.filter((post) => post.id !== featured.id) : posts;

  return (
    <section id="articles" aria-labelledby="articles-heading" className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary-700">The Journal archive</p>
          <h2 id="articles-heading" className="mt-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Latest Articles</h2>
          <p className="mt-1 text-sm text-slate-600">
            {total > 0 ? `${total} published article${total === 1 ? '' : 's'}` : 'Buying guides, vendor stories, news and advice'}
            {activeCategory ? <> · <span className="font-semibold text-slate-800">{activeCategory.name}</span></> : null}
          </p>
        </div>

        <form
          role="search"
          className="w-full sm:w-72"
          onSubmit={(event) => {
            event.preventDefault();
            setDebouncedQuery(query.trim());
            setPage(1);
          }}
        >
          <label htmlFor="article-search" className="sr-only">Search articles</label>
          <div className="relative">
            <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">⌕</span>
            <input
              id="article-search"
              type="search"
              maxLength={120}
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search articles…"
              autoComplete="off"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-200"
            />
            {query && (
              <button
                type="button"
                onClick={() => onQueryChange('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                ✕
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Category filters */}
      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter articles by category">
        <button
          type="button"
          onClick={() => selectCategory('')}
          aria-pressed={!category}
          className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${
            !category ? 'bg-primary-800 text-white' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50'
          }`}
        >
          All articles
        </button>
        {categories.map((item) => {
          const slug = item.slug || item.name;
          const pressed = category === slug;
          return (
            <button
              key={item.id ?? item.name}
              type="button"
              onClick={() => selectCategory(slug)}
              aria-pressed={pressed}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${
                pressed ? 'bg-primary-800 text-white' : 'bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50'
              }`}
            >
              {item.name}
              {typeof item.published_count === 'number' && (
                <span className={`ml-1.5 ${pressed ? 'text-primary-200' : 'text-slate-400'}`}>{item.published_count}</span>
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error} <button type="button" onClick={() => void load({ q: debouncedQuery, category, page })} className="font-bold underline">Retry</button>
        </div>
      )}

      <div className="mt-6" aria-busy={loading}>
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => <SkeletonCard key={index} />)}
          </div>
        ) : posts.length === 0 && !error ? (
          <EmptyState query={debouncedQuery} categoryName={activeCategory?.name ?? (category || undefined)} page={page} total={total} onReset={reset} />
        ) : (
          <>
            {featured && (
              <div className="mb-5">
                <ArticleCard post={featured} featured />
              </div>
            )}
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="article-grid">
              {gridPosts.map((post) => <ArticleCard key={post.id ?? post.slug} post={post} />)}
            </div>
          </>
        )}
      </div>

      {/* Pagination */}
      {!loading && !error && (totalPages > 1 || page > 1) && (
        <nav aria-label="Article pages" className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page <= 1}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-50"
          >
            ← Previous
          </button>
          {Array.from({ length: totalPages }).map((_, index) => {
            const pageNumber = index + 1;
            return (
              <button
                key={pageNumber}
                type="button"
                onClick={() => setPage(pageNumber)}
                aria-current={pageNumber === page ? 'page' : undefined}
                aria-label={`Page ${pageNumber}`}
                className={`min-w-[2rem] rounded-lg px-2.5 py-1.5 text-xs font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 ${
                  pageNumber === page ? 'bg-primary-800 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {pageNumber}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            disabled={page >= totalPages}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-50"
          >
            Next →
          </button>
        </nav>
      )}

      <p className="mt-6 text-center text-xs text-slate-500">
        Looking for help with an order instead? The <Link href="/help" className="font-semibold text-primary-700 hover:underline">Help Center</Link> answers account, payment and delivery questions.
      </p>
    </section>
  );
}
