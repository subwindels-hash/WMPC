import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import BlogArchive from '@/components/blog/BlogArchive';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata, SITE_URL } from '@/lib/seo';
import type { BlogCategory, BlogPostCard } from '@/lib/blog/types';
import { serverApiUrl } from '@/lib/serverApi';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/blog', buildMetadata({
  title: 'WMPC Blog — Buying guides, vendor stories and marketplace news',
  description:
    'Buying guides, vendor stories, product explainers and platform news from the WINDELS Marketplace Community team.',
  path: '/blog',
  type: 'website',
  keywords: ['WMPC blog', 'marketplace news', 'global buying guides', 'vendor stories', 'e-commerce tips'],
}));

export const revalidate = 300;

// Server-side reads need an absolute origin: Node's fetch cannot resolve the
// browser's relative /api/v1 proxy path, and a caught failure here would render
// "no articles" for a perfectly healthy API. Only published articles are
// returned by /blog/posts; drafts and scheduled posts never reach this page.
async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(serverApiUrl(path), {
      next: { revalidate: 300, tags: ['blog'] },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type BlogSearchParams = { q?: string | string[]; category?: string | string[]; page?: string | string[] };

export default async function BlogPage({ searchParams }: { searchParams: Promise<BlogSearchParams> }) {
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] ?? '' : value ?? '';
  const initialQuery = first(params.q).trim().slice(0, 120);
  const initialCategory = first(params.category).trim().slice(0, 120);
  const pageParam = first(params.page);
  const parsedPage = /^\d+$/.test(pageParam) ? Number(pageParam) : 1;
  const initialPage = Number.isSafeInteger(parsedPage) && parsedPage >= 1 && parsedPage <= 100000 ? parsedPage : 1;
  const apiParams = new URLSearchParams({ limit: '9', page: String(initialPage) });
  if (initialQuery) apiParams.set('q', initialQuery);
  if (initialCategory) apiParams.set('category', initialCategory);

  const [postsRes, categoriesRes] = await Promise.all([
    fetchJson<{ data: BlogPostCard[]; meta?: { pagination?: { page: number; limit: number; total: number; totalPages: number } } }>(
      `/blog/posts?${apiParams}`,
    ),
    fetchJson<{ data: BlogCategory[] }>('/blog/categories'),
  ]);

  const posts = Array.isArray(postsRes?.data) ? postsRes.data : [];
  const categories = Array.isArray(categoriesRes?.data) ? categoriesRes.data : [];

  // Blog schema lists only the articles actually published on this page.
  const blogSchema = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'WMPC Journal',
    url: `${SITE_URL}/blog`,
    description: 'Buying guides, vendor stories and platform news from WINDELS Marketplace Community.',
    blogPost: posts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      url: `${SITE_URL}/blog/${post.slug}`,
      datePublished: post.publication_date || post.created_at,
      image: post.cover_image_url ? (/^https?:\/\//i.test(post.cover_image_url) ? post.cover_image_url : `${SITE_URL}${post.cover_image_url.startsWith('/') ? '' : '/'}${post.cover_image_url}`) : undefined,
      author: { '@type': 'Person', name: post.author?.name || `${post.author?.first_name ?? ''} ${post.author?.last_name ?? ''}`.trim() || 'WMPC editorial' },
    })),
  };

  return (
    <>
      <JsonLd data={[
        blogSchema,
        breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Blog', url: '/blog' }]),
      ]} />
      <div className="bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <nav aria-label="Breadcrumb" className="mb-4 flex gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
            <Link href="/" className="hover:underline">Home</Link>
            <span aria-hidden="true">/</span>
            <span>Blog</span>
          </nav>
          <header className="mb-6">
            <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary-700">Journal</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">Latest from the marketplace</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Buying guides, vendor stories and platform news — published for the WMPC community.</p>
          </header>
          {/*
            BlogArchive reads the current query string to hydrate the filters.
            Next requires that client-side read to sit behind a Suspense
            boundary, otherwise the statically prerendered page cannot be
            generated at build time.
          */}
          <Suspense
            fallback={
              <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading articles">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    <div className="aspect-[16/9] animate-pulse bg-slate-200" />
                    <div className="space-y-2 p-5">
                      <div className="h-4 w-4/5 animate-pulse rounded bg-slate-200" />
                      <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            }
          >
            <BlogArchive
              initialPosts={posts}
              initialMeta={postsRes?.meta ?? null}
              categories={categories}
              initialQuery={initialQuery}
              initialCategory={initialCategory}
              initialPage={initialPage}
              initialError={!postsRes}
            />
          </Suspense>
        </div>
      </div>
    </>
  );
}
