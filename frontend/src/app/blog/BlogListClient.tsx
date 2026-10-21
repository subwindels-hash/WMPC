'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { formatDate } from '@/lib/constants';

interface Post {
  slug: string;
  title: string;
  excerpt?: string;
  cover_image_url?: string | null;
  is_featured: boolean;
  created_at: string;
  author?: { first_name: string; last_name: string };
  category?: { name: string } | null;
}

export default function BlogListClient() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/blog/posts')
      .then((res) => setPosts(res.data?.data ?? []))
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-40 rounded-xl bg-gray-100 animate-pulse" />;
  if (posts.length === 0) return <p className="text-gray-500">No posts yet.</p>;

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <Link key={p.slug} href={`/blog/${p.slug}`} className="overflow-hidden rounded-xl border border-gray-200 bg-white transition-shadow hover:shadow-md">
          <div className="aspect-video bg-gray-100">
            {p.cover_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.cover_image_url} alt={p.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-4xl">📰</div>
            )}
          </div>
          <div className="p-4">
            {p.category && <span className="text-xs font-semibold text-primary-600">{p.category.name}</span>}
            <h2 className="mt-1 line-clamp-2 font-semibold text-gray-900">{p.title}</h2>
            <p className="mt-1 line-clamp-2 text-sm text-gray-500">{p.excerpt || ''}</p>
            <p className="mt-2 text-xs text-gray-400">{formatDate(p.created_at)}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
