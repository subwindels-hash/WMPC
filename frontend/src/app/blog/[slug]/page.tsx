'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import { formatDate } from '@/lib/constants';
import JsonLd from '@/components/seo/JsonLd';

interface Post {
  title: string;
  body: string;
  excerpt?: string;
  cover_image_url?: string | null;
  tags: string[];
  created_at: string;
  author?: { first_name: string; last_name: string };
  category?: { name: string } | null;
}

function PostPage() {
  const params = useParams();
  const slug = String(params.slug);
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/blog/posts/${slug}`).then((res) => setPost(res.data?.data ?? null)).catch(() => setPost(null)).finally(() => setLoading(false));
  }, [slug]);

  if (loading) return <div className="h-64 rounded-xl bg-gray-100 animate-pulse" />;
  if (!post) return <p className="text-gray-500">Post not found. <Link href="/blog" className="text-primary-600 hover:underline">Back to blog</Link></p>;

  return (
    <article className="max-w-3xl mx-auto space-y-6">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: post.title,
          description: post.excerpt,
          datePublished: post.created_at,
          author: post.author ? { '@type': 'Person', name: `${post.author.first_name} ${post.author.last_name}` } : undefined,
        }}
      />
      <Link href="/blog" className="text-sm text-primary-600 hover:underline">← Blog</Link>
      {post.category && <span className="ml-2 text-xs font-semibold text-primary-600">{post.category.name}</span>}
      <h1 className="text-3xl font-bold text-gray-900">{post.title}</h1>
      <p className="text-sm text-gray-500">
        {post.author ? `${post.author.first_name} ${post.author.last_name} · ` : ''}{formatDate(post.created_at)}
      </p>
      {post.cover_image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={post.cover_image_url} alt={post.title} className="w-full rounded-xl object-cover max-h-96" />
      )}
      <div className="prose prose-sm max-w-none whitespace-pre-wrap text-gray-700">{post.body}</div>
      {post.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {post.tags.map((t) => (
            <span key={t} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs">#{t}</span>
          ))}
        </div>
      )}
    </article>
  );
}

export default function BlogPostPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <PostPage />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
