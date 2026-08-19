'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

// Store Builder home: every storefront document a merchant/admin owns, plus
// creation from scratch or from a marketplace template.

interface DocumentRow {
  id: number; vendorId: number | null; kind: string; status: string; slug: string; title: string;
  isTemplate: boolean; isShared: boolean; publishedAt: string | null; updatedAt: string;
  hasUnpublishedChanges: boolean;
}

const KIND_LABELS: Record<string, string> = {
  PAGE: 'Page', HOME: 'Store homepage', PRODUCT_TEMPLATE: 'Product template',
  CATEGORY_TEMPLATE: 'Category template', COLLECTION_TEMPLATE: 'Collection template',
  LANDING: 'Landing page', HEADER: 'Header', FOOTER: 'Footer', POPUP: 'Popup',
  MENU: 'Navigation', SECTION: 'Saved section',
};

const STATUS_STYLE: Record<string, string> = {
  PUBLISHED: 'bg-green-100 text-green-800',
  DRAFT: 'bg-gray-100 text-gray-700',
  UNPUBLISHED: 'bg-amber-100 text-amber-800',
  ARCHIVED: 'bg-red-50 text-red-700',
};

function StoreBuilderHome() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('PAGE');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    const res = await api.get('/builder/documents').catch(() => null);
    if (res?.data?.data) setDocuments(res.data.data);
  }, []);
  useEffect(() => { load(); }, [load]);

  function failure(err: unknown, fallback: string) {
    const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
    toast.error(message || fallback);
  }

  async function create() {
    if (!title.trim()) { toast.error('Give the page a name'); return; }
    setCreating(true);
    try {
      const res = await api.post('/builder/documents', { title: title.trim(), kind });
      toast.success('Created — opening the editor');
      window.location.href = `/dashboard/store-builder/${res.data?.data?.id}`;
    } catch (err) { failure(err, 'Could not create the page'); } finally { setCreating(false); }
  }

  const templates = documents.filter((document) => document.isTemplate || document.isShared);
  const pages = documents.filter((document) => !document.isTemplate && !document.isShared);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Store Builder</h1>
          <p className="text-sm text-gray-600">
            Design your storefront visually — pages, product templates, headers, footers, popups and navigation.
            Drafts stay private until you publish.
          </p>
        </div>

        <Card>
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Create</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1"><Input label="Name" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Summer campaign" /></div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Type</span>
              <select className="rounded-lg border border-gray-300 px-3 py-2 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
                {Object.entries(KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <Button onClick={create} disabled={creating}>{creating ? 'Creating…' : 'Create & edit'}</Button>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Your storefront documents</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr><th className="py-2">Title</th><th>Type</th><th>Status</th><th>Address</th><th>Updated</th><th></th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pages.map((document) => (
                  <tr key={document.id}>
                    <td className="py-2 font-medium text-gray-900">{document.title}</td>
                    <td>{KIND_LABELS[document.kind] ?? document.kind}</td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[document.status] ?? 'bg-gray-100'}`}>{document.status}</span>
                      {document.hasUnpublishedChanges && <span className="ml-1 text-xs text-amber-700">• unpublished changes</span>}
                    </td>
                    <td className="text-xs text-gray-500">/s/{document.vendorId ?? 'marketplace'}/{document.slug}</td>
                    <td className="text-xs text-gray-500">{formatDate(document.updatedAt)}</td>
                    <td className="whitespace-nowrap py-2 text-right">
                      <Link href={`/dashboard/store-builder/${document.id}`} className="rounded border border-gray-300 px-3 py-1 text-xs hover:bg-gray-50">Edit</Link>
                    </td>
                  </tr>
                ))}
                {pages.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-gray-500">Nothing built yet — create your store homepage above.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        {templates.length > 0 && (
          <Card>
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Templates you can start from</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {templates.map((template) => (
                <div key={template.id} className="rounded-lg border border-gray-200 p-3">
                  <p className="font-medium text-gray-900">{template.title}</p>
                  <p className="text-xs text-gray-500">{KIND_LABELS[template.kind] ?? template.kind}</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-2"
                    onClick={async () => {
                      try {
                        const res = await api.post('/builder/documents', { title: `${template.title} copy`, kind: template.kind, templateId: template.id });
                        window.location.href = `/dashboard/store-builder/${res.data?.data?.id}`;
                      } catch (err) { failure(err, 'Could not clone that template'); }
                    }}
                  >
                    Use template
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}

export default function StoreBuilderPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'ADMIN', 'SUPER_ADMIN']}>
      <StoreBuilderHome />
    </ProtectedRoute>
  );
}
