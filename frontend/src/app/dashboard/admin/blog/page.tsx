'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';
import { authorLabel, formatPublicationDate } from '@/components/blog/ArticleCard';
import type { BlogCategory, BlogPostCard, BlogPostFull } from '@/lib/blog/types';
import SmartImage from '@/components/ui/SmartImage';

/**
 * Journal editor — the article management surface behind /blog.
 *
 * Everything here talks to the same admin endpoints the public blog reads
 * from, so a save in this page is what a reader sees (once published). Drafts,
 * previews and scheduled articles are private by default: only PUBLISHED
 * articles whose publication time has arrived are served by /blog/posts.
 */

interface EditorState {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  categoryId: string;
  authorId: string;
  tags: string;
  coverImageUrl: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  publishedAt: string; // datetime-local value
  isFeatured: boolean;
  seoTitle: string;
  seoDescription: string;
}

const EMPTY_EDITOR: EditorState = {
  title: '',
  slug: '',
  excerpt: '',
  body: '',
  categoryId: '',
  authorId: '',
  tags: '',
  coverImageUrl: '',
  status: 'DRAFT',
  publishedAt: '',
  isFeatured: false,
  seoTitle: '',
  seoDescription: '',
};

// `GET /users` returns the camelCase platform identity shape
// ({ firstName, lastName, roleName }) — not the snake_case Prisma row or a
// nested role object. Reading the wrong fields left the author picker empty
// on every load, so an admin could never attribute an article to a colleague.
interface StaffUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  roleName: string;
}

function statusVariant(status: string, scheduled?: boolean) {
  if (scheduled) return 'info' as const;
  if (status === 'PUBLISHED') return 'success' as const;
  if (status === 'ARCHIVED') return 'danger' as const;
  return 'warning' as const;
}

function statusLabel(status: string, scheduled?: boolean) {
  if (scheduled) return 'SCHEDULED';
  return status;
}

/** datetime-local needs a local ISO string without the timezone suffix. */
function toLocalInput(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function BlogAdmin() {
  const [posts, setPosts] = useState<BlogPostCard[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED'>('ALL');
  const [search, setSearch] = useState('');

  const [editor, setEditor] = useState<EditorState>(EMPTY_EDITOR);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<BlogPostFull | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setListError('');
    try {
      const res = await api.get('/blog/admin/posts', { params: { limit: 100, status: statusFilter, q: search || undefined } });
      setPosts(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err: any) {
      setListError(err?.response?.data?.error?.message || 'Articles could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => { void loadPosts(); }, [loadPosts]);

  useEffect(() => {
    api.get('/blog/categories').then((res) => setCategories(Array.isArray(res.data?.data) ? res.data.data : [])).catch(() => setCategories([]));
    api.get('/users', { params: { limit: 100 } })
      .then((res) => {
        const users = Array.isArray(res.data?.data) ? (res.data.data as StaffUser[]) : [];
        setStaff(users.filter((user) => ['ADMIN', 'SUPER_ADMIN'].includes(user.roleName)));
      })
      .catch(() => setStaff([]));
  }, []);

  const editing = editingSlug !== null;

  function resetEditor() {
    setEditor(EMPTY_EDITOR);
    setEditingSlug(null);
    setPreview(null);
    if (fileInput.current) fileInput.current.value = '';
  }

  function startEdit(post: BlogPostFull | BlogPostCard) {
    setEditingSlug(post.slug);
    setPreview(null);
    setEditor({
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt ?? '',
      body: ('body' in post ? post.body : '') || '',
      categoryId: post.category?.id ? String(post.category.id) : '',
      authorId: post.author?.id ? String(post.author.id) : '',
      tags: (post.tags ?? []).filter((tag) => tag !== 'sample-content').join(', '),
      coverImageUrl: post.cover_image_url ?? '',
      status: (post.status as EditorState['status']) ?? 'DRAFT',
      publishedAt: toLocalInput(post.publication_date),
      isFeatured: Boolean(post.is_featured),
      seoTitle: post.seo_title ?? '',
      seoDescription: post.seo_description ?? '',
    });
  }

  async function openEditor(slug: string) {
    try {
      const res = await api.get(`/blog/admin/posts/${slug}`);
      startEdit(res.data?.data as BlogPostFull);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not open the article');
    }
  }

  function payload() {
    const tags = editor.tags.split(',').map((tag) => tag.trim()).filter(Boolean);
    return {
      title: editor.title.trim(),
      body: editor.body,
      excerpt: editor.excerpt.trim() || undefined,
      slug: editor.slug.trim() || undefined,
      categoryId: editor.categoryId ? Number(editor.categoryId) : undefined,
      authorId: editor.authorId ? Number(editor.authorId) : undefined,
      tags,
      coverImageUrl: editor.coverImageUrl.trim() || undefined,
      status: editor.status,
      publishedAt: editor.publishedAt ? new Date(editor.publishedAt).toISOString() : null,
      isFeatured: editor.isFeatured,
      seoTitle: editor.seoTitle.trim() || undefined,
      seoDescription: editor.seoDescription.trim() || undefined,
    };
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!editor.title.trim() || !editor.body.trim()) {
      toast.error('A title and body are required');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const res = await api.put(`/blog/posts/${editingSlug}`, payload());
        toast.success('Article saved');
        const saved = res.data?.data as BlogPostFull | undefined;
        if (saved?.slug) setEditingSlug(saved.slug);
        if (saved) startEdit(saved);
      } else {
        const res = await api.post('/blog/posts', payload());
        const created = res.data?.data as BlogPostFull | undefined;
        toast.success(editor.status === 'PUBLISHED' ? 'Article published' : 'Draft created');
        if (created) startEdit(created);
      }
      void loadPosts();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(post: { slug: string; title: string }, status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') {
    setBusySlug(post.slug);
    try {
      await api.put(`/blog/posts/${post.slug}`, { status });
      toast.success(`“${post.title}” → ${status === 'PUBLISHED' ? 'published' : status.toLowerCase()}`);
      if (editingSlug === post.slug) {
        setEditor((current) => ({ ...current, status }));
      }
      void loadPosts();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Status change failed');
    } finally {
      setBusySlug(null);
    }
  }

  async function loadPreview() {
    if (!editingSlug) return;
    setPreviewLoading(true);
    try {
      const res = await api.get(`/blog/admin/posts/${editingSlug}`);
      setPreview(res.data?.data as BlogPostFull);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Preview failed');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function uploadCover(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post('/blog/admin/media', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const url = res.data?.data?.url;
      if (url) {
        setEditor((current) => ({ ...current, coverImageUrl: url }));
        toast.success('Cover image uploaded');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function addCategory() {
    const name = window.prompt('New category name');
    if (!name?.trim()) return;
    try {
      const res = await api.post('/blog/categories', { name: name.trim() });
      const created = res.data?.data as BlogCategory | undefined;
      toast.success('Category created');
      if (created) {
        setCategories((current) => [...current, created].sort((a, b) => a.name.localeCompare(b.name)));
        setEditor((current) => ({ ...current, categoryId: String(created.id) }));
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Category could not be created');
    }
  }

  const counts = useMemo(() => ({
    drafts: posts.filter((post) => post.status === 'DRAFT').length,
    scheduled: posts.filter((post) => post.is_scheduled).length,
    published: posts.filter((post) => post.status === 'PUBLISHED' && !post.is_scheduled).length,
  }), [posts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Journal editor</h1>
          <p className="text-sm text-gray-500">Write, preview, schedule and publish articles for the public Blog.</p>
          <p className="mt-1 text-xs text-gray-500">
            {counts.published} published · {counts.drafts} draft{counts.drafts === 1 ? '' : 's'} · {counts.scheduled} scheduled
            <span className="mx-1.5 text-gray-300">|</span>
            <Link href="/blog" className="font-semibold text-primary-700 hover:underline" target="_blank">View public Blog ↗</Link>
          </p>
        </div>
        {editing && <Button size="sm" variant="secondary" onClick={resetEditor}>New article</Button>}
      </div>

      <Card title={editing ? `Editing: ${editor.title || editingSlug}` : 'New article'} subtitle={editing ? 'Changes are saved to the live article. Use Preview to check it before publishing.' : 'Save as a draft first — nothing is public until you publish.'}>
        <form onSubmit={save} className="space-y-4">
          <div>
            <label htmlFor="article-title" className="mb-1 block text-sm font-medium text-gray-700">Title</label>
            <input
              id="article-title"
              value={editor.title}
              onChange={(event) => setEditor({ ...editor, title: event.target.value })}
              maxLength={200}
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="How to shop safely on WMPC"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="article-slug" className="mb-1 block text-sm font-medium text-gray-700">Slug (URL)</label>
              <input
                id="article-slug"
                value={editor.slug}
                onChange={(event) => setEditor({ ...editor, slug: event.target.value })}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-mono"
                placeholder="auto-generated from the title"
              />
              <p className="mt-1 text-[11px] text-gray-500">/blog/{editor.slug || '…'}</p>
            </div>
            <div>
              <label htmlFor="article-excerpt" className="mb-1 block text-sm font-medium text-gray-700">Excerpt</label>
              <textarea
                id="article-excerpt"
                value={editor.excerpt}
                onChange={(event) => setEditor({ ...editor, excerpt: event.target.value })}
                maxLength={500}
                rows={2}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                placeholder="One or two sentences shown on the article card."
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="article-body" className="block text-sm font-medium text-gray-700">Body (Markdown: # heading, **bold**, - list, &gt; quote, ![alt](url))</label>
              <span className="text-[11px] text-gray-500">{editor.body.trim().split(/\s+/).filter(Boolean).length} words</span>
            </div>
            <textarea
              id="article-body"
              value={editor.body}
              onChange={(event) => setEditor({ ...editor, body: event.target.value })}
              rows={16}
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm"
              placeholder={'# Introduction\n\nWrite the article here.'}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="article-category" className="mb-1 block text-sm font-medium text-gray-700">Category</label>
              <select
                id="article-category"
                value={editor.categoryId}
                onChange={(event) => setEditor({ ...editor, categoryId: event.target.value })}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">Uncategorised</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
              <button type="button" onClick={() => void addCategory()} className="mt-1 text-[11px] font-semibold text-primary-700 hover:underline">+ New category</button>
            </div>
            <div>
              <label htmlFor="article-author" className="mb-1 block text-sm font-medium text-gray-700">Author</label>
              <select
                id="article-author"
                value={editor.authorId}
                onChange={(event) => setEditor({ ...editor, authorId: event.target.value })}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">Me</option>
                {staff.map((user) => <option key={user.id} value={user.id}>{`${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email} ({user.roleName})</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="article-status" className="mb-1 block text-sm font-medium text-gray-700">Status</label>
              <select
                id="article-status"
                value={editor.status}
                onChange={(event) => setEditor({ ...editor, status: event.target.value as EditorState['status'] })}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="DRAFT">Draft (private)</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
            <div>
              <label htmlFor="article-date" className="mb-1 block text-sm font-medium text-gray-700">Publication date</label>
              <input
                id="article-date"
                type="datetime-local"
                value={editor.publishedAt}
                onChange={(event) => setEditor({ ...editor, publishedAt: event.target.value })}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-gray-500">A future date while Published schedules the article.</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="article-tags" className="mb-1 block text-sm font-medium text-gray-700">Tags (comma-separated)</label>
              <input
                id="article-tags"
                value={editor.tags}
                onChange={(event) => setEditor({ ...editor, tags: event.target.value })}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                placeholder="selling, guide"
              />
            </div>
            <div>
              <span className="mb-1 block text-sm font-medium text-gray-700">Featured image</span>
              <div className="flex items-center gap-2">
                <input
                  value={editor.coverImageUrl}
                  onChange={(event) => setEditor({ ...editor, coverImageUrl: event.target.value })}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  placeholder="/uploads/… or https://…"
                  aria-label="Cover image URL"
                />
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadCover(file);
                  }}
                />
                <Button type="button" size="sm" variant="secondary" isLoading={uploading} onClick={() => fileInput.current?.click()}>Upload</Button>
              </div>
              {editor.coverImageUrl && (
                <SmartImage src={editor.coverImageUrl} alt="Cover preview" wrapperClassName="relative mt-2 block h-20 w-36 overflow-hidden rounded-lg border border-gray-200" className="object-cover" />
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="article-seo-title" className="mb-1 block text-sm font-medium text-gray-700">SEO title (optional)</label>
              <input
                id="article-seo-title"
                value={editor.seoTitle}
                onChange={(event) => setEditor({ ...editor, seoTitle: event.target.value })}
                maxLength={200}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="article-seo-description" className="mb-1 block text-sm font-medium text-gray-700">SEO description (optional)</label>
              <input
                id="article-seo-description"
                value={editor.seoDescription}
                onChange={(event) => setEditor({ ...editor, seoDescription: event.target.value })}
                maxLength={300}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={editor.isFeatured}
              onChange={(event) => setEditor({ ...editor, isFeatured: event.target.checked })}
              className="h-4 w-4 rounded border-gray-300"
            />
            Feature this article at the top of the Blog
          </label>

          <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
            <Button type="submit" isLoading={saving}>{editing ? 'Save changes' : 'Create article'}</Button>
            {editing && (
              <>
                <Button type="button" variant="secondary" isLoading={previewLoading} onClick={() => void loadPreview()}>Preview</Button>
                {editor.status === 'PUBLISHED' ? (
                  <Button type="button" variant="secondary" disabled={busySlug === editingSlug} onClick={() => void setStatus({ slug: editingSlug!, title: editor.title }, 'DRAFT')}>Unpublish</Button>
                ) : (
                  <Button type="button" variant="secondary" disabled={busySlug === editingSlug} onClick={() => void setStatus({ slug: editingSlug!, title: editor.title }, 'PUBLISHED')}>Publish</Button>
                )}
                <Link href={`/blog/${editingSlug}`} target="_blank" className="text-xs font-semibold text-primary-700 hover:underline">Open public page ↗</Link>
              </>
            )}
            {editing && <Button type="button" variant="ghost" onClick={resetEditor}>Discard</Button>}
          </div>
        </form>

        {preview && (
          <div className="mt-5 rounded-xl border border-slate-300 bg-slate-50 p-4" data-testid="article-preview">
            <div className="flex items-center justify-between">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                Preview · {statusLabel(preview.status ?? 'DRAFT', preview.is_scheduled)}
              </p>
              <button type="button" onClick={() => setPreview(null)} className="text-xs font-semibold text-slate-600 hover:underline">Close</button>
            </div>
            {preview.status !== 'PUBLISHED' && (
              <p className="mt-1 rounded bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900">
                This article is not publicly visible. Readers will see a “not found” page until it is published{preview.is_scheduled ? ' and its scheduled date arrives' : ''}.
              </p>
            )}
            {preview.cover_image_url && (
              // Admin-only preview with intrinsic width: raw img.
              // eslint-disable-next-line @next/next/no-img-element -- intrinsic admin preview
              <img src={preview.cover_image_url} alt="" className="mt-3 w-full rounded-lg border border-gray-200 object-cover" />
            )}
            <h2 className="mt-3 text-xl font-black text-slate-900">{preview.title}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {authorLabel(preview)} · {formatPublicationDate(preview.publication_date, true) || 'unpublished'}
              {preview.reading_minutes ? ` · ${preview.reading_minutes} min read` : ''}
            </p>
            {preview.excerpt && <p className="mt-2 text-sm italic text-slate-600">{preview.excerpt}</p>}
            <div className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">
              {preview.body}
            </div>
          </div>
        )}
      </Card>

      <Card title="Articles" subtitle="Newest edits first — every status, including drafts and scheduled articles">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label htmlFor="admin-article-search" className="sr-only">Search articles</label>
          <input
            id="admin-article-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title or content…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm sm:w-64"
          />
          <label htmlFor="admin-article-status" className="sr-only">Filter by status</label>
          <select
            id="admin-article-status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="ALL">All statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="DRAFT">Drafts</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <Button size="sm" variant="secondary" onClick={() => void loadPosts()}>Refresh</Button>
        </div>

        {listError && (
          <p role="alert" className="text-sm text-red-700">
            {listError}{' '}
            <button type="button" onClick={() => void loadPosts()} className="font-semibold underline">Retry</button>
          </p>
        )}

        {loading ? (
          <div className="h-24 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
        ) : !listError && posts.length === 0 ? (
          <p className="text-sm text-gray-500">No articles match this view. Create the first one above.</p>
        ) : (
          <div className="space-y-2">
            {posts.map((post) => (
              <div key={post.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-100 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  {post.cover_image_url ? (
                    <SmartImage src={post.cover_image_url} alt="" wrapperClassName="relative block h-12 w-20 shrink-0 overflow-hidden rounded" className="object-cover" />
                  ) : (
                    <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded bg-gray-100 text-[10px] font-semibold text-gray-400">No image</div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">
                      {post.title}{' '}
                      <Badge variant={statusVariant(post.status ?? 'DRAFT', post.is_scheduled)}>{statusLabel(post.status ?? 'DRAFT', post.is_scheduled)}</Badge>
                    </p>
                    <p className="text-xs text-gray-500">
                      /blog/{post.slug}
                      {post.category ? ` · ${post.category.name}` : ''}
                      {post.is_scheduled ? ` · publishes ${formatPublicationDate(post.publication_date, true)}` : post.publication_date ? ` · ${formatPublicationDate(post.publication_date)}` : ''}
                      {` · updated ${formatDate(post.updated_at ?? post.created_at ?? new Date().toISOString())}`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => void openEditor(post.slug)}>Edit</Button>
                  {post.status === 'PUBLISHED' && !post.is_scheduled && (
                    <Link href={`/blog/${post.slug}`} target="_blank" className="text-xs font-medium text-primary-700 hover:underline">View ↗</Link>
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
