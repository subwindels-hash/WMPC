import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ArticleBody from '@/components/blog/ArticleBody';
import ArticleCard, { authorLabel, formatPublicationDate, initials } from '@/components/blog/ArticleCard';
import ArticleShare from '@/components/blog/ArticleShare';
import JsonLd from '@/components/seo/JsonLd';
import { articleSchema, breadcrumbSchema, buildMetadata, SITE_URL } from '@/lib/seo';
import { articleSummary, firstBodyImage, parseArticleBody } from '@/lib/blog/articleContent';
import { serverApiUrl } from '@/lib/serverApi';
import type { BlogPostFull } from '@/lib/blog/types';
import SmartImage from '@/components/ui/SmartImage';

/**
 * Public article page — one URL per published article (`/blog/<slug>`).
 *
 * Drafts, archived articles and scheduled articles whose publication time has
 * not arrived are answered by the API with 404, which becomes Next's
 * not-found page here. Their metadata is never emitted, so an unpublished
 * article cannot be discovered through this route.
 */

export const revalidate = 300;

async function fetchArticle(slug: string): Promise<BlogPostFull | null> {
  const res = await fetch(serverApiUrl(`/blog/posts/${encodeURIComponent(slug)}`), {
    next: { revalidate: 300, tags: [`blog:${slug}`] },
    signal: AbortSignal.timeout(8000),
  });
  // Only a genuine API 404 means the article is missing. An outage must not
  // turn every published article into a misleading, indexable not-found page.
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Blog article API failed with status ${res.status}`);
  const json = await res.json();
  const post = (json?.data ?? null) as BlogPostFull | null;
  if (!post) throw new Error('Blog article API returned an invalid response');
  if (post.status !== 'PUBLISHED' || post.is_scheduled) return null;
  return post;
}

function absoluteImage(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  if (/^https?:\/\//.test(value)) return value;
  return `${SITE_URL}${value.startsWith('/') ? '' : '/'}${value}`;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await fetchArticle(slug);
  const path = `/blog/${slug}`;
  if (!post) {
    return buildMetadata({
      title: 'Article not found — WMPC Journal',
      description: 'This article is not available. Browse the WMPC Journal for buying guides, vendor stories and marketplace news.',
      path,
      noIndex: true,
    });
  }
  const description = post.seo_description || articleSummary(post.body, post.excerpt);
  return buildMetadata({
    title: post.seo_title || `${post.title} — WMPC Journal`,
    description,
    path,
    image: absoluteImage(post.cover_image_url) || undefined,
    type: 'article',
    keywords: [...(post.tags ?? []).filter((tag) => tag !== 'sample-content'), post.category?.name].filter(Boolean) as string[],
    publishedTime: post.publication_date || post.created_at || undefined,
    modifiedTime: post.updated_at || post.publication_date || undefined,
    authors: [authorLabel(post)],
    section: post.category?.name || 'Journal',
  });
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await fetchArticle(slug);
  if (!post) notFound();

  const blocks = parseArticleBody(post.body);
  const heroImage = post.cover_image_url || firstBodyImage(post.body);
  const author = authorLabel(post);
  const published = formatPublicationDate(post.publication_date, true);
  const description = post.seo_description || articleSummary(post.body, post.excerpt);

  const schema = articleSchema({
    type: 'BlogPosting',
    headline: post.title,
    description,
    image: absoluteImage(heroImage) ?? null,
    datePublished: post.publication_date || post.created_at,
    dateModified: post.updated_at || post.publication_date || post.created_at,
    authorName: author,
    url: `/blog/${post.slug}`,
  });

  return (
    <>
      <JsonLd data={[
        {
          ...schema,
          articleSection: post.category?.name || 'Journal',
          wordCount: (post.body ?? '').split(/\s+/).filter(Boolean).length,
          keywords: (post.tags ?? []).filter((tag) => tag !== 'sample-content').join(', '),
        },
        breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Blog', url: '/blog' },
          ...(post.category ? [{ name: post.category.name, url: `/blog?category=${post.category.slug ?? post.category.id}` }] : []),
          { name: post.title },
        ]),
      ]} />

      <article className="bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl">
          <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
            <Link href="/" className="hover:underline">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href="/blog" className="hover:underline">Blog</Link>
            {post.category && (
              <>
                <span aria-hidden="true">/</span>
                <Link href={`/blog?category=${post.category.slug ?? post.category.id}`} className="text-primary-700 hover:underline">{post.category.name}</Link>
              </>
            )}
          </nav>

          <header>
            <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary-700">{post.category?.name || 'WMPC Journal'}</p>
            <h1 className="mt-2 text-3xl font-black leading-tight tracking-tight text-slate-900 sm:text-4xl">{post.title}</h1>
            {post.excerpt && <p className="mt-3 text-base leading-7 text-slate-600">{post.excerpt}</p>}

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-slate-200 py-3">
              <div className="flex items-center gap-2.5">
                {post.author?.avatar_url ? (
                  <SmartImage src={post.author.avatar_url} alt="" wrapperClassName="relative block h-9 w-9 overflow-hidden rounded-full" className="object-cover" />
                ) : (
                  <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-xs font-black text-primary-800">{initials(author)}</span>
                )}
                <div>
                  <p className="text-xs font-bold text-slate-900">{author}</p>
                  <p className="text-[11px] text-slate-500" data-testid="article-meta">
                    {published}
                    {post.reading_minutes ? <> · {post.reading_minutes} min read</> : null}
                    {typeof post.views === 'number' ? <> · {post.views} views</> : null}
                  </p>
                </div>
              </div>
              <div className="ml-auto">
                <ArticleShare title={post.title} path={`/blog/${post.slug}`} description={description} />
              </div>
            </div>

            {heroImage && (
              <figure className="mt-6">
                {/* Hero keeps its natural aspect ratio at full width. */}
                {/* eslint-disable-next-line @next/next/no-img-element -- intrinsic hero image */}
                <img src={heroImage} alt="" className="w-full rounded-2xl border border-slate-200 object-cover" />
              </figure>
            )}
          </header>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
            <ArticleBody blocks={blocks} />

            {(post.tags ?? []).filter((tag) => tag !== 'sample-content').length > 0 && (
              <div className="mt-8 flex flex-wrap gap-2 border-t border-slate-200 pt-5">
                {(post.tags ?? []).filter((tag) => tag !== 'sample-content').map((tag) => (
                  <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">#{tag}</span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <Link href="/blog" className="text-sm font-bold text-primary-700 hover:underline">← Back to the Blog</Link>
            <ArticleShare title={post.title} path={`/blog/${post.slug}`} description={description} />
          </div>

          {(post.related ?? []).length > 0 && (
            <section aria-labelledby="related-heading" className="mt-10">
              <h2 id="related-heading" className="text-xl font-black tracking-tight text-slate-900">Related articles</h2>
              <p className="mt-1 text-sm text-slate-600">More from the WMPC Journal.</p>
              <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {(post.related ?? []).map((related) => <ArticleCard key={related.id ?? related.slug} post={related} />)}
              </div>
            </section>
          )}
        </div>
      </article>
    </>
  );
}
