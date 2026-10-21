import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BlogPostPageClient from '@/components/blog/BlogPostPage.client';
import JsonLd from '@/components/seo/JsonLd';
import { articleSchema, breadcrumbSchema, buildMetadata } from '@/lib/seo';

const apiBase = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

async function fetchPost(slug: string) {
  try {
    const res = await fetch(`${apiBase}/blog/posts/${encodeURIComponent(slug)}`, {
      next: { revalidate: 600, tags: [`blog:${slug}`] },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data ?? null) as null | {
      slug: string;
      title: string;
      body: string;
      excerpt?: string | null;
      cover_image_url?: string | null;
      tags?: string[];
      created_at?: string | null;
      updated_at?: string | null;
      status?: string | null;
      author?: { first_name?: string; last_name?: string } | null;
      category?: { name?: string | null } | null;
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const path = `/blog/${slug}`;
  const post = await fetchPost(slug);
  if (!post || post.status === 'DRAFT') {
    return buildMetadata({
      title: 'Blog post',
      description: 'Stories, guides and news from the WINDELS Marketplace Community.',
      path,
      noIndex: !post,
    });
  }
  const authorName = post.author ? `${post.author.first_name || ''} ${post.author.last_name || ''}`.trim() : undefined;
  return buildMetadata({
    title: post.title,
    description: (post.excerpt || post.body || '').slice(0, 155),
    path,
    image: post.cover_image_url || undefined,
    type: 'article',
    keywords: [...(post.tags || []), post.category?.name].filter(Boolean) as string[],
    publishedTime: post.created_at || undefined,
    modifiedTime: post.updated_at || undefined,
    authors: authorName ? [authorName] : undefined,
    section: post.category?.name || 'Blog',
  });
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await fetchPost(slug);

  const blocks: Record<string, unknown>[] = [];
  if (post && post.status !== 'DRAFT') {
    const authorName = post.author ? `${post.author.first_name || ''} ${post.author.last_name || ''}`.trim() : undefined;
    blocks.push(
      articleSchema({
        type: 'BlogPosting',
        headline: post.title,
        description: post.excerpt,
        image: post.cover_image_url,
        datePublished: post.created_at,
        dateModified: post.updated_at || post.created_at,
        authorName,
        url: `/blog/${slug}`,
      }),
    );
    blocks.push(
      breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'Blog', url: '/blog' },
        { name: post.category?.name || 'Post', url: '/blog' },
        { name: post.title },
      ]),
    );
  }

  return (
    <>
      {blocks.length > 0 && <JsonLd data={blocks} />}
      <BlogPostPageClient />
    </>
  );
}

export const revalidate = 600;
