'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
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

function Blog() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/blog/posts').then((res) => setPosts(res.data?.data ?? [])).catch(() => setPosts([])).finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">WMPC Blog</h1>
        <p className="text-sm text-gray-500">Marketplace stories, vendor guides, and platform news.</p>
      </div>
      {loading ? (
        <div className="h-40 rounded-xl bg-gray-100 animate-pulse" />
      ) : posts.length === 0 ? (
        <p className="text-gray-500">No posts yet.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {posts.map((p) => (
            <Link key={p.slug} href={`/blog/${p.slug}`} className="bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-md transition-shadow">
              <div className="aspect-video bg-gray-100">
                {p.cover_image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.cover_image_url} alt={p.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-4xl">📰</div>
                )}
              </div>
              <div className="p-4">
                {p.category && <span className="text-xs font-semibold text-primary-600">{p.category.name}</span>}
                <h2 className="mt-1 font-semibold text-gray-900 line-clamp-2">{p.title}</h2>
                <p className="mt-1 text-sm text-gray-500 line-clamp-2">{p.excerpt || ''}</p>
                <p className="mt-2 text-xs text-gray-400">{formatDate(p.created_at)}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BlogPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Blog />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
