'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface PageRow {
  id: number;
  slug: string;
  title: string;
  status: string;
  updated_at?: string;
}

interface PostRow {
  id: number;
  slug: string;
  title: string;
  status: string;
  updated_at?: string;
}

type Tab = 'pages' | 'posts';

function statusVariant(status: string): 'success' | 'warning' | 'default' {
  if (status === 'PUBLISHED') return 'success';
  if (status === 'DRAFT') return 'warning';
  return 'default';
}

/**
 * Super Admin dashboard — Content (Pages & Posts).
 *
 * The super admin can create, save and publish landing pages and blog posts
 * without leaving the dashboard: quick-create inline, publish/archive with one
 * click, and deep links into the full editors (/dashboard/admin/page-builder
 * and /dashboard/admin/blog — both already allow SUPER_ADMIN, as do all the
 * backing endpoints: POST/PUT /pages… and POST /blog/posts, PUT
 * /blog/posts/:slug are gated requireRoles('ADMIN', 'SUPER_ADMIN')).
 */
export default function ContentManager() {
  const [tab, setTab] = useState<Tab>('pages');
  const [pages, setPages] = useState<PageRow[]>([]);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [failedFeeds, setFailedFeeds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostBody, setNewPostBody] = useState('');

  const markFeed = useCallback((label: string, failed: boolean) => {
    setFailedFeeds((current) => failed
      ? (current.includes(label) ? current : [...current, label])
      : current.filter((entry) => entry !== label));
  }, []);

  const load = useCallback(async () => {
    const [pagesRes, postsRes] = await Promise.all([
      api.get('/pages').catch(() => null),
      api.get('/blog/admin/posts', { params: { limit: 20 } }).catch(() => null),
    ]);
    if (Array.isArray(pagesRes?.data?.data)) {
      setPages(pagesRes.data.data);
      markFeed('pages', false);
    } else {
      markFeed('pages', true);
    }
    // Live shape: GET /blog/admin/posts returns data as a plain array of
    // posts; tolerate {items: [...]} as well.
    const payload = postsRes?.data?.data;
    const items = Array.isArray(payload) ? payload : payload?.items;
    if (Array.isArray(items)) {
      setPosts(items);
      markFeed('posts', false);
    } else {
      markFeed('posts', true);
    }
  }, [markFeed]);

  useEffect(() => { load(); }, [load]);

  async function createPage() {
    const title = newPageTitle.trim();
    if (!title) { toast.error('Page title is required'); return; }
    setBusy(true);
    try {
      await api.post('/pages', { title });
      toast.success('Page created — open the Page Builder to add blocks');
      setNewPageTitle('');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not create the page');
    } finally {
      setBusy(false);
    }
  }

  async function publishPage(id: number) {
    setBusy(true);
    try {
      await api.put(`/pages/${id}/publish`);
      toast.success('Page published');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not publish the page');
    } finally {
      setBusy(false);
    }
  }

  async function createPost() {
    const title = newPostTitle.trim();
    const body = newPostBody.trim();
    if (!title || !body) { toast.error('Post title and body are required'); return; }
    setBusy(true);
    try {
      await api.post('/blog/posts', { title, body, status: 'DRAFT' });
      toast.success('Draft post saved — publish it below or finish it in the Blog editor');
      setNewPostTitle('');
      setNewPostBody('');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not save the post');
    } finally {
      setBusy(false);
    }
  }

  async function setPostStatus(slug: string, status: 'PUBLISHED' | 'ARCHIVED' | 'DRAFT') {
    setBusy(true);
    try {
      await api.put(`/blog/posts/${encodeURIComponent(slug)}`, { status });
      toast.success(status === 'PUBLISHED' ? 'Post published' : status === 'ARCHIVED' ? 'Post archived' : 'Post moved back to draft');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not update the post');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Content — Pages & Posts"
      subtitle="Create, edit, save and publish landing pages and blog posts as Super Admin"
    >
      {failedFeeds.length > 0 && (
        <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Content data could not be loaded ({failedFeeds.join(', ')}).{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="Content type">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pages'}
          onClick={() => setTab('pages')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === 'pages' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
        >
          🧱 Pages ({pages.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'posts'}
          onClick={() => setTab('posts')}
          className={`rounded-full px-4 py-1.5 text-sm font-medium ${tab === 'posts' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
        >
          📝 Posts ({posts.length})
        </button>
      </div>

      {tab === 'pages' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                id="content-new-page-title"
                label="New page title"
                placeholder="e.g. December promo landing"
                value={newPageTitle}
                onChange={(e) => setNewPageTitle(e.target.value)}
              />
            </div>
            <Button onClick={() => void createPage()} disabled={busy} className="sm:mb-0.5">Create page</Button>
            <Link href="/dashboard/admin/page-builder" className="text-sm font-medium text-primary-600 underline sm:mb-2">Open Page Builder</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="py-2 px-2 text-left font-medium text-gray-500">Title</th>
                  <th className="py-2 px-2 text-left font-medium text-gray-500">Slug</th>
                  <th className="py-2 px-2 text-left font-medium text-gray-500">Status</th>
                  <th className="py-2 px-2 text-right font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pages.map((page) => (
                  <tr key={page.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-2 px-2 font-medium">{page.title}</td>
                    <td className="py-2 px-2 text-gray-500">/{page.slug}</td>
                    <td className="py-2 px-2"><Badge variant={statusVariant(page.status)}>{page.status}</Badge></td>
                    <td className="py-2 px-2 text-right">
                      {page.status !== 'PUBLISHED' && (
                        <Button variant="secondary" disabled={busy} onClick={() => void publishPage(page.id)}>Publish</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pages.length === 0 && !failedFeeds.includes('pages') && (
              <p className="py-4 text-center text-sm text-gray-500">No pages yet — create the first landing page above.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-2">
            <Input
              id="content-new-post-title"
              label="New post title"
              placeholder="e.g. How WMPC protects buyers"
              value={newPostTitle}
              onChange={(e) => setNewPostTitle(e.target.value)}
            />
            <div>
              <label htmlFor="content-new-post-body" className="mb-1 block text-sm font-medium text-gray-700">Body</label>
              <textarea
                id="content-new-post-body"
                rows={3}
                placeholder="Write the post body (HTML or plain text)…"
                value={newPostBody}
                onChange={(e) => setNewPostBody(e.target.value)}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void createPost()} disabled={busy}>Save draft post</Button>
              <Link href="/dashboard/admin/blog" className="text-sm font-medium text-primary-600 underline">Open Blog editor</Link>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="py-2 px-2 text-left font-medium text-gray-500">Title</th>
                  <th className="py-2 px-2 text-left font-medium text-gray-500">Slug</th>
                  <th className="py-2 px-2 text-left font-medium text-gray-500">Status</th>
                  <th className="py-2 px-2 text-right font-medium text-gray-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {posts.map((post) => (
                  <tr key={post.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-2 px-2 font-medium">{post.title}</td>
                    <td className="py-2 px-2 text-gray-500">/{post.slug}</td>
                    <td className="py-2 px-2"><Badge variant={statusVariant(post.status)}>{post.status}</Badge></td>
                    <td className="py-2 px-2">
                      <div className="flex flex-wrap justify-end gap-2">
                        {post.status !== 'PUBLISHED' && (
                          <Button variant="secondary" disabled={busy} onClick={() => void setPostStatus(post.slug, 'PUBLISHED')}>Publish</Button>
                        )}
                        {post.status === 'PUBLISHED' && (
                          <Button variant="secondary" disabled={busy} onClick={() => void setPostStatus(post.slug, 'ARCHIVED')}>Archive</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {posts.length === 0 && !failedFeeds.includes('posts') && (
              <p className="py-4 text-center text-sm text-gray-500">No posts yet — save the first draft above.</p>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
