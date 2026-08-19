'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import BuilderEditor from '@/components/builder/BuilderEditor';
import { emptyTree, type BuilderTree, type WidgetDefinition } from '@/lib/builder/types';
import { formatDate } from '@/lib/constants';

// The editor screen: canvas + save/preview/validate/publish/version controls.
// Saving writes ONLY the draft; publishing is a separate, validated step.

interface DocumentDetail {
  id: number; kind: string; status: string; slug: string; title: string; vendorId: number | null;
  seo: Record<string, unknown>; draftTree: BuilderTree; publishedTree: BuilderTree | null;
  hasUnpublishedChanges: boolean; updatedAt: string;
}
interface Version { id: number; version: number; label: string | null; reason: string; created_at: string }
interface Issue { nodeId: string; code: string; message: string }

function EditorScreen() {
  const params = useParams();
  const documentId = Number(params.id);
  const { user } = useAuth();
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [widgets, setWidgets] = useState<WidgetDefinition[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [tree, setTree] = useState<BuilderTree>(emptyTree());
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [warnings, setWarnings] = useState<Issue[]>([]);
  const [showSeo, setShowSeo] = useState(false);
  const [seo, setSeo] = useState<{ seoTitle?: string; metaDescription?: string; canonicalUrl?: string; ogImage?: string }>({});
  const loaded = useRef(false);

  const canWriteCode = ['DEVELOPER', 'SUPER_ADMIN'].includes(String((user as { role?: string } | null)?.role ?? '').toUpperCase());

  const load = useCallback(async () => {
    const [d, w, v] = await Promise.all([
      api.get(`/builder/documents/${documentId}`).catch(() => null),
      api.get('/builder/widgets').catch(() => null),
      api.get(`/builder/documents/${documentId}/versions`).catch(() => null),
    ]);
    if (d?.data?.data) {
      const detail = d.data.data as DocumentDetail;
      setDocument(detail);
      setSeo((detail.seo ?? {}) as typeof seo);
      if (!loaded.current) {
        setTree(detail.draftTree?.root ? detail.draftTree : emptyTree());
        loaded.current = true;
      }
    }
    if (w?.data?.data?.widgets) setWidgets(w.data.data.widgets);
    if (v?.data?.data) setVersions(v.data.data);
  }, [documentId]);

  useEffect(() => { load(); }, [load]);

  function failure(err: unknown, fallback: string) {
    const response = (err as { response?: { data?: { error?: { message?: string; details?: Issue[] } } } })?.response?.data?.error;
    if (response?.details) setIssues(response.details);
    toast.error(response?.message || fallback);
  }

  const onChange = useCallback((next: BuilderTree) => {
    setTree(next);
    setDirty(true);
  }, []);

  async function saveDraft(silent = false) {
    setBusy('save');
    try {
      await api.put(`/builder/documents/${documentId}`, { tree, seo });
      setDirty(false);
      if (!silent) toast.success('Draft saved');
      load();
    } catch (err) { failure(err, 'Could not save the draft'); } finally { setBusy(null); }
  }

  async function validate() {
    setBusy('validate');
    try {
      await saveDraft(true);
      const res = await api.post(`/builder/documents/${documentId}/validate`);
      setIssues(res.data?.data?.issues ?? []);
      setWarnings(res.data?.data?.warnings ?? []);
      toast[res.data?.data?.ok ? 'success' : 'error'](res.data?.data?.ok ? 'No blocking problems' : 'Fix the listed problems before publishing');
    } catch (err) { failure(err, 'Validation failed'); } finally { setBusy(null); }
  }

  async function publish() {
    setBusy('publish');
    try {
      await saveDraft(true);
      const res = await api.post(`/builder/documents/${documentId}/publish`, {});
      setIssues([]);
      setWarnings(res.data?.data?.warnings ?? []);
      toast.success(`Published (v${res.data?.data?.version})`);
      load();
    } catch (err) { failure(err, 'Publishing failed'); } finally { setBusy(null); }
  }

  async function unpublish() {
    try {
      await api.post(`/builder/documents/${documentId}/unpublish`);
      toast.success('Taken offline');
      load();
    } catch (err) { failure(err, 'Could not unpublish'); }
  }

  async function restore(versionId: number) {
    try {
      await api.post(`/builder/documents/${documentId}/versions/${versionId}/restore`);
      toast.success('Restored into the draft — review it, then publish');
      loaded.current = false;
      load();
    } catch (err) { failure(err, 'Restore failed'); }
  }

  if (!document) {
    return <DashboardLayout><p className="p-8 text-gray-500">Loading the builder…</p></DashboardLayout>;
  }

  const storefrontPath = `/s/${document.vendorId ?? 'marketplace'}/${document.slug}`;

  return (
    <DashboardLayout>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Link href="/dashboard/store-builder" className="text-sm text-gray-500 hover:text-gray-800">← Store Builder</Link>
              <h1 className="text-xl font-bold text-gray-900">{document.title}</h1>
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">{document.kind}</span>
              {dirty && <span className="text-xs text-amber-700">unsaved changes</span>}
            </div>
            <p className="text-xs text-gray-500">
              {document.status === 'PUBLISHED'
                ? <>Live at <Link className="text-primary-600 underline" href={storefrontPath}>{storefrontPath}</Link></>
                : 'Not published yet'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setShowSeo(!showSeo)}>SEO</Button>
            <Link href={`${storefrontPath}?preview=1`} target="_blank" className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50">Preview</Link>
            <Button size="sm" variant="secondary" onClick={validate} disabled={busy === 'validate'}>Validate</Button>
            <Button size="sm" variant="secondary" onClick={() => saveDraft()} disabled={busy === 'save'}>{busy === 'save' ? 'Saving…' : 'Save draft'}</Button>
            <Button size="sm" onClick={publish} disabled={busy === 'publish'}>{busy === 'publish' ? 'Publishing…' : 'Publish'}</Button>
            {document.status === 'PUBLISHED' && <Button size="sm" variant="secondary" onClick={unpublish}>Unpublish</Button>}
          </div>
        </div>

        {showSeo && (
          <div className="grid gap-3 rounded-xl border border-gray-200 bg-white p-3 md:grid-cols-4">
            <Input label="SEO title" value={seo.seoTitle ?? ''} onChange={(e) => setSeo({ ...seo, seoTitle: e.target.value })} />
            <Input label="Meta description" value={seo.metaDescription ?? ''} onChange={(e) => setSeo({ ...seo, metaDescription: e.target.value })} />
            <Input label="Canonical URL" value={seo.canonicalUrl ?? ''} onChange={(e) => setSeo({ ...seo, canonicalUrl: e.target.value })} />
            <Input label="Social image" value={seo.ogImage ?? ''} onChange={(e) => setSeo({ ...seo, ogImage: e.target.value })} />
          </div>
        )}

        {issues.length > 0 && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm">
            <p className="font-semibold text-red-800">Publishing is blocked:</p>
            <ul className="mt-1 space-y-0.5 text-red-700">
              {issues.map((issue, index) => <li key={index}>• {issue.message} <span className="text-xs opacity-70">({issue.nodeId})</span></li>)}
            </ul>
          </div>
        )}
        {warnings.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            {warnings.map((warning, index) => <p key={index}>⚠ {warning.message}</p>)}
          </div>
        )}

        <BuilderEditor initialTree={tree} widgets={widgets} dirty={dirty} onChange={onChange} canWriteCode={canWriteCode} />

        {versions.length > 0 && (
          <div className="rounded-xl border border-gray-200 bg-white p-3">
            <p className="mb-2 text-sm font-semibold text-gray-900">Version history</p>
            <div className="flex flex-wrap gap-2">
              {versions.map((version) => (
                <button
                  key={version.id}
                  type="button"
                  onClick={() => restore(version.id)}
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-left text-xs hover:border-primary-400"
                  title="Restore into the draft"
                >
                  <span className="font-medium">v{version.version}</span> · {version.reason.toLowerCase()} · {formatDate(version.created_at)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-gray-500">Restoring loads that version into your draft — the live page only changes when you publish.</p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default function StoreBuilderEditorPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'ADMIN', 'SUPER_ADMIN']}>
      <EditorScreen />
    </ProtectedRoute>
  );
}
