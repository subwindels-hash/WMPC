'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

interface Category {
  id: number;
  name: string;
  slug: string;
  description?: string;
  _count?: { topics: number };
}
interface Topic {
  id: number;
  title: string;
  slug: string;
  view_count: number;
  reply_count: number;
  is_pinned: boolean;
  updated_at: string;
  author?: { first_name: string; last_name: string };
  category?: { id: number; name: string };
}

function Forum() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [activeCategory, setActiveCategory] = useState<number | undefined>();
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState({ categoryId: 0, title: '', body: '' });
  const isAuthenticated = useIsAuthenticated();

  async function load() {
    setLoading(true);
    const [c, t] = await Promise.all([
      api.get('/forum/categories').catch(() => null),
      api.get('/forum/topics', { params: activeCategory ? { categoryId: activeCategory } : {} }).catch(() => null),
    ]);
    if (c?.data?.data) setCategories(c.data.data);
    if (t?.data?.data) setTopics(t.data.data);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory]);

  async function createTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.categoryId || !draft.title.trim() || !draft.body.trim()) {
      toast.error('Category, title and body are required');
      return;
    }
    try {
      const res = await api.post('/forum/topics', draft);
      toast.success('Topic posted');
      setShowForm(false);
      setDraft({ categoryId: 0, title: '', body: '' });
      router.push(`/forum/${res.data.data.id}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to post');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Community forum</h2>
          <p className="text-sm text-gray-500">Discuss products, vendors, and the marketplace.</p>
        </div>
        {isAuthenticated ? (
          <Button onClick={() => setShowForm(!showForm)}>{showForm ? 'Cancel' : '+ New topic'}</Button>
        ) : (
          <Link href="/login?redirect=/forum" className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-700">Sign in to post</Link>
        )}
      </div>

      {showForm && (
        <Card title="Start a topic">
          <form onSubmit={createTopic} className="space-y-3">
            <div>
              <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select id="category"
                value={draft.categoryId}
                onChange={(e) => setDraft({ ...draft, categoryId: Number(e.target.value) })}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value={0}>Select…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <Input label="Title" value={draft.title} onChange={(e: any) => setDraft({ ...draft, title: e.target.value })} />
            <div>
              <label htmlFor="body" className="block text-sm font-medium text-gray-700 mb-1">Body</label>
              <textarea id="body"
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                rows={5}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <Button type="submit">Post topic</Button>
          </form>
        </Card>
      )}

      {/* Category filter */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveCategory(undefined)}
          className={`px-3 py-1.5 rounded-full text-sm ${!activeCategory ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setActiveCategory(c.id)}
            className={`px-3 py-1.5 rounded-full text-sm ${activeCategory === c.id ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-600'}`}
          >
            {c.name} {c._count ? `(${c._count.topics})` : ''}
          </button>
        ))}
      </div>

      <Card title="Recent topics">
        {loading ? (
          <div className="h-24 rounded-lg bg-gray-100 animate-pulse" />
        ) : topics.length === 0 ? (
          <p className="text-sm text-gray-500">No topics yet. Be the first to start a conversation.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {topics.map((t) => (
              <li key={t.id} className="py-3">
                <Link href={`/forum/${t.id}`} className="flex items-center justify-between hover:bg-gray-50 -mx-2 px-2 rounded">
                  <div>
                    <p className="font-medium text-gray-900">
                      {t.is_pinned && <span className="mr-1 text-amber-500">📌</span>}
                      {t.title}
                    </p>
                    <p className="text-xs text-gray-500">
                      {t.category?.name} · {t.author ? `${t.author.first_name} ${t.author.last_name}` : 'Unknown'} · {formatDate(t.updated_at)}
                    </p>
                  </div>
                  <div className="text-right text-xs text-gray-500">
                    <p>💬 {t.reply_count}</p>
                    <p>👁 {t.view_count}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function ForumPage() {
  return (
    <PublicFeaturePage path="/forum">
      <Forum />
    </PublicFeaturePage>
  );
}
