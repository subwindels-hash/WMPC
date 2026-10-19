'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Badge from '@/components/ui/Badge';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

interface BlogPost {
  id: number;
  title: string;
  slug: string;
  status: string;
  excerpt?: string | null;
  created_at: string;
  updated_at: string;
  author?: { first_name: string; last_name: string } | null;
}

function BlogAdmin() {
  const [draft, setDraft] = useState({ title: '', excerpt: '', body: '', tags: '', status: 'DRAFT' as 'DRAFT' | 'PUBLISHED' });
  const [saving, setSaving] = useState(false);
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [postsError, setPostsError] = useState('');
  const [busySlug, setBusySlug] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoadingPosts(true);
    setPostsError('');
    try {
      const res = await api.get('/blog/admin/posts', { params: { limit: 50 } });
      setPosts(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err: any) {
      setPostsError(err?.response?.data?.error?.message || 'Blog posts could not be loaded.');
    } finally {
      setLoadingPosts(false);
    }
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.title.trim() || !draft.body.trim()) {
      toast.error('Title and body required');
      return;
    }
    setSaving(true);
    try {
      await api.post('/blog/posts', {
        title: draft.title,
        body: draft.body,
        excerpt: draft.excerpt || undefined,
        tags: draft.tags ? draft.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        status: draft.status,
      });
      toast.success('Post created');
      setDraft({ title: '', excerpt: '', body: '', tags: '', status: 'DRAFT' });
      void loadPosts();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(post: BlogPost, status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') {
    setBusySlug(post.slug);
    try {
      await api.put(`/blog/posts/${post.slug}`, { status });
      toast.success(`"${post.title}" → ${status.toLowerCase()}`);
      void loadPosts();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Status change failed');
    } finally {
      setBusySlug(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Blog management</h1>
        <p className="text-sm text-gray-500">Author, publish and archive marketplace content.</p>
      </div>
      <Card title="New post">
        <form onSubmit={save} className="space-y-3">
          <Input label="Title" value={draft.title} onChange={(e: any) => setDraft({ ...draft, title: e.target.value })} />
          <Input label="Excerpt" value={draft.excerpt} onChange={(e: any) => setDraft({ ...draft, excerpt: e.target.value })} />
          <div>
            <label htmlFor="body" className="block text-sm font-medium text-gray-700 mb-1">Body</label>
            <textarea id="body" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={10} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Tags (comma-separated)" value={draft.tags} onChange={(e: any) => setDraft({ ...draft, tags: e.target.value })} />
            <div>
              <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select id="status" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as 'DRAFT' | 'PUBLISHED' })} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Publish</option>
              </select>
            </div>
          </div>
          <Button type="submit" isLoading={saving}>Create post</Button>
        </form>
      </Card>

      <Card title="Posts" subtitle="Drafts, published and archived — newest first">
        {postsError && (
          <p role="alert" className="text-sm text-red-700">
            {postsError}{' '}
            <button type="button" onClick={() => void loadPosts()} className="font-semibold underline">Retry</button>
          </p>
        )}
        {loadingPosts ? (
          <div className="h-24 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
        ) : !postsError && posts.length === 0 ? (
          <p className="text-sm text-gray-500">No blog posts yet. Create the first one above.</p>
        ) : (
          <div className="space-y-2">
            {posts.map((post) => (
              <div key={post.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">
                    {post.title}{' '}
                    <Badge variant={post.status === 'PUBLISHED' ? 'success' : post.status === 'ARCHIVED' ? 'danger' : 'warning'}>{post.status}</Badge>
                  </p>
                  <p className="text-xs text-gray-500">
                    /blog/{post.slug}
                    {post.author ? ` · ${post.author.first_name} ${post.author.last_name}` : ''}
                    {` · updated ${formatDate(post.updated_at)}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {post.status === 'PUBLISHED' && (
                    <Link href={`/blog/${post.slug}`} className="text-xs font-medium text-primary-700 hover:underline">View →</Link>
                  )}
                  {post.status !== 'PUBLISHED' && (
                    <Button size="sm" disabled={busySlug === post.slug} onClick={() => void setStatus(post, 'PUBLISHED')}>Publish</Button>
                  )}
                  {post.status === 'PUBLISHED' && (
                    <Button size="sm" variant="secondary" disabled={busySlug === post.slug} onClick={() => void setStatus(post, 'DRAFT')}>Unpublish</Button>
                  )}
                  {post.status !== 'ARCHIVED' && (
                    <Button size="sm" variant="danger" disabled={busySlug === post.slug} onClick={() => void setStatus(post, 'ARCHIVED')}>Archive</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function BlogAdminPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <BlogAdmin />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
