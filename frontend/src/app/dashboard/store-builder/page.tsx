'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';
import { STARTER_PAGE_TEMPLATES } from '@/lib/builder/types';

interface DocumentRow {
  id: number;
  vendorId: number | null;
  kind: string;
  status: string;
  slug: string;
  title: string;
  isTemplate: boolean;
  isShared: boolean;
  publishedAt: string | null;
  updatedAt: string;
  hasUnpublishedChanges: boolean;
}

const KIND_LABELS: Record<string, string> = {
  HOME: 'Store homepage',
  PAGE: 'Custom page',
  LANDING: 'Promotional landing page',
  PRODUCT_TEMPLATE: 'Product template',
  CATEGORY_TEMPLATE: 'Category template',
  COLLECTION_TEMPLATE: 'Collection template',
  HEADER: 'Store header',
  FOOTER: 'Store footer',
  POPUP: 'Promotional popup',
  MENU: 'Navigation menu',
  SECTION: 'Saved section',
};

const STATUS_STYLE: Record<string, string> = {
  PUBLISHED: 'bg-green-100 text-green-800',
  DRAFT: 'bg-gray-100 text-gray-700',
  UNPUBLISHED: 'bg-amber-100 text-amber-800',
  ARCHIVED: 'bg-red-50 text-red-700',
};

function publicStorefrontPath(doc: DocumentRow): string {
  const storeSegment = doc.vendorId ?? 'marketplace';
  if (doc.kind === 'HOME' && doc.slug === 'home') return `/s/${storeSegment}`;
  return `/s/${storeSegment}/${doc.slug}`;
}

function StoreBuilderHome() {
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState('HOME');
  const [creating, setCreating] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/builder/documents');
      setDocuments(Array.isArray(res?.data?.data) ? res.data.data : []);
      setLoadError('');
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setLoadError(message || 'Unable to load storefront pages right now. Please check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function failure(err: unknown, fallback: string) {
    const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
    toast.error(message || fallback);
  }

  async function create(opts?: { customTitle?: string; customKind?: string; initialTree?: unknown }) {
    const pageTitle = (opts?.customTitle ?? title).trim();
    const pageKind = opts?.customKind ?? kind;
    if (!pageTitle) {
      toast.error('Give the page a name');
      return;
    }
    setCreating(true);
    try {
      const res = await api.post('/builder/documents', {
        title: pageTitle,
        kind: pageKind,
        ...(opts?.initialTree ? { initialTree: opts.initialTree } : {}),
      });
      const createdId = res.data?.data?.id;
      if (!createdId) {
        toast.error('The server did not return a created page id');
        return;
      }
      toast.success('Created — opening the visual editor');
      window.location.href = `/dashboard/store-builder/${createdId}`;
    } catch (err) {
      failure(err, 'Could not create the page');
    } finally {
      setCreating(false);
    }
  }

  async function archiveDocument(doc: DocumentRow) {
    if (!window.confirm(`Archive "${doc.title}"? Customers will no longer see it on your storefront.`)) return;
    try {
      await api.delete(`/builder/documents/${doc.id}`);
      toast.success(`Archived "${doc.title}"`);
      void load();
    } catch (err) {
      failure(err, 'Could not archive that page');
    }
  }

  async function handleImportJson(file: File) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.post('/builder/documents/import', { document: parsed });
      const createdId = res.data?.data?.id;
      toast.success('Imported storefront page');
      if (createdId) {
        window.location.href = `/dashboard/store-builder/${createdId}`;
      } else {
        void load();
      }
    } catch (err) {
      failure(err, 'Could not import JSON file');
    }
  }

  const templates = documents.filter((document) => document.isTemplate || document.isShared);
  const pages = documents.filter((document) => !document.isTemplate && !document.isShared);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Store Builder</h1>
            <p className="text-sm text-gray-600">
              Design responsive storefront pages with live WMPC catalogue components. Drafts stay private until you publish.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportJson(f);
                e.currentTarget.value = '';
              }}
            />
            <Button size="sm" variant="secondary" onClick={() => importInputRef.current?.click()}>
              Import JSON
            </Button>
            <Link
              href="/vendor"
              className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Store Settings
            </Link>
          </div>
        </div>

        {loadError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <span>{loadError}</span>
            <Button size="sm" variant="secondary" onClick={() => void load()}>Retry</Button>
          </div>
        )}

        <Card>
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Create a New Storefront Page</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1">
              <Input
                label="Page Name"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Store Homepage, About Us, Holiday Sale"
              />
            </div>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Page Type</span>
              <select
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                {Object.entries(KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <Button onClick={() => void create()} disabled={creating}>
              {creating ? 'Creating…' : 'Create & Open Editor'}
            </Button>
          </div>

          <div className="mt-5 border-t border-gray-100 pt-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Or Launch From a Ready-Made WMPC Storefront Layout
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              {STARTER_PAGE_TEMPLATES.map((starter) => (
                <div key={starter.id} className="flex flex-col justify-between rounded-xl border border-gray-200 bg-gray-50/60 p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-gray-900">{starter.label}</p>
                      <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">{starter.kind}</span>
                    </div>
                    <p className="mt-1 text-xs text-gray-600">{starter.description}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-3 self-start"
                    disabled={creating}
                    onClick={() => void create({
                      customTitle: title.trim() || starter.label,
                      customKind: starter.kind,
                      initialTree: starter.buildTree(),
                    })}
                  >
                    Use Starter Layout
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Your Storefront Pages</h2>
            <span className="text-xs text-gray-500">{pages.length} {pages.length === 1 ? 'document' : 'documents'}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2">Title</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Storefront Address</th>
                  <th>Updated</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pages.map((document) => {
                  const liveHref = publicStorefrontPath(document);
                  return (
                    <tr key={document.id}>
                      <td className="py-2.5 font-medium text-gray-900">{document.title}</td>
                      <td>{KIND_LABELS[document.kind] ?? document.kind}</td>
                      <td>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[document.status] ?? 'bg-gray-100'}`}>
                          {document.status}
                        </span>
                        {document.hasUnpublishedChanges && (
                          <span className="ml-1.5 text-xs text-amber-700">• draft ahead of live</span>
                        )}
                      </td>
                      <td className="text-xs text-gray-500">
                        {document.status === 'PUBLISHED' ? (
                          <Link href={liveHref} target="_blank" className="text-primary-700 hover:underline">
                            {liveHref} ↗
                          </Link>
                        ) : (
                          <span>{liveHref}</span>
                        )}
                      </td>
                      <td className="text-xs text-gray-500">{formatDate(document.updatedAt)}</td>
                      <td className="whitespace-nowrap py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/dashboard/store-builder/${document.id}`}
                            className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                          >
                            Edit
                          </Link>
                          <Link
                            href={`/dashboard/store-builder/${document.id}?preview=1`}
                            className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50"
                          >
                            Preview
                          </Link>
                          <button
                            type="button"
                            onClick={() => void archiveDocument(document)}
                            className="rounded-lg border border-red-200 px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            Archive
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loading && !loadError && pages.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-500">
                      Nothing built yet — create a page above or click one of the ready-made WMPC layouts to start.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {templates.length > 0 && (
          <Card>
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Shared Marketplace Templates</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {templates.map((template) => (
                <div key={template.id} className="rounded-xl border border-gray-200 p-3.5">
                  <p className="font-medium text-gray-900">{template.title}</p>
                  <p className="text-xs text-gray-500">{KIND_LABELS[template.kind] ?? template.kind}</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="mt-2.5"
                    onClick={async () => {
                      try {
                        const res = await api.post('/builder/documents', {
                          title: `${template.title} copy`,
                          kind: template.kind,
                          templateId: template.id,
                        });
                        window.location.href = `/dashboard/store-builder/${res.data?.data?.id}`;
                      } catch (err) {
                        failure(err, 'Could not clone that template');
                      }
                    }}
                  >
                    Clone Template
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
