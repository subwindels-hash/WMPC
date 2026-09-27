'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

function BlogAdmin() {
  const [draft, setDraft] = useState({ title: '', excerpt: '', body: '', tags: '', status: 'DRAFT' as 'DRAFT' | 'PUBLISHED' });
  const [saving, setSaving] = useState(false);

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
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Blog management</h1>
        <p className="text-sm text-gray-500">Author and publish marketplace content.</p>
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
