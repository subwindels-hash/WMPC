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
interface Experiment {
  id: number; name: string; goal: string; status: string;
  variants: Array<{ id: number; key: string; documentId: number; weight: number; impressions: number; conversions: number; rate: number; confident: boolean }>;
}

function EditorScreen() {
  const params = useParams();
  // A dynamic route can be opened without a usable id (the dashboard links here
  // from a builder list that may still be loading). `Number(params.id)` is NaN
  // in that case, which used to fire `/builder/documents/NaN` and surface the
  // API's "Invalid request data" alert. Treat it as a missing document instead.
  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const documentId = rawId !== undefined && /^\d+$/.test(String(rawId)) ? Number(rawId) : Number.NaN;
  const hasValidId = Number.isFinite(documentId) && documentId > 0;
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
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [showExperiments, setShowExperiments] = useState(false);
  const [seo, setSeo] = useState<{ seoTitle?: string; metaDescription?: string; canonicalUrl?: string; ogImage?: string }>({});
  const loaded = useRef(false);
  const [loadError, setLoadError] = useState('');

  const canWriteCode = ['DEVELOPER', 'SUPER_ADMIN'].includes(String((user as { role?: string } | null)?.role ?? '').toUpperCase());

  const load = useCallback(async () => {
    const [dResult, w, v, e] = await Promise.all([
      api.get(`/builder/documents/${documentId}`).then(
        (res) => ({ ok: true as const, res }),
        (err) => ({ ok: false as const, err }),
      ),
      api.get('/builder/widgets').catch(() => null),
      api.get(`/builder/documents/${documentId}/versions`).catch(() => null),
      api.get(`/builder/experiments?documentId=${documentId}`).catch(() => null),
    ]);
    const d = dResult.ok ? dResult.res : null;
    if (!dResult.ok) {
      // Without this the page sat on "Loading the builder…" forever when the
      // document was missing, forbidden, or the API was unreachable.
      const message = (dResult.err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setLoadError(message || 'This document could not be loaded. It may have been deleted or belong to another store.');
    } else {
      setLoadError('');
    }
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
    if (e?.data?.data) setExperiments(e.data.data);
  }, [documentId]);

  useEffect(() => {
    if (!hasValidId) {
      setLoadError('This builder link is missing a page id. Open the page from the Store Builder list.');
      return;
    }
    load();
  }, [hasValidId, load]);

  function failure(err: unknown, fallback: string) {
    const response = (err as { response?: { data?: { error?: { message?: string; details?: Issue[] } } } })?.response?.data?.error;
    if (response?.details) setIssues(response.details);
    toast.error(response?.message || fallback);
  }

  const onChange = useCallback((next: BuilderTree) => {
    setTree(next);
    setDirty(true);
  }, []);

  async function saveDraft(silent = false): Promise<boolean> {
    setBusy('save');
    try {
      await api.put(`/builder/documents/${documentId}`, { tree, seo });
      setDirty(false);
      if (!silent) toast.success('Draft saved');
      await load();
      return true;
    } catch (err) {
      failure(err, 'Could not save the draft');
      return false;
    } finally { setBusy(null); }
  }

  async function validate() {
    setBusy('validate');
    try {
      if (!await saveDraft(true)) return;
      const res = await api.post(`/builder/documents/${documentId}/validate`);
      setIssues(res.data?.data?.issues ?? []);
      setWarnings(res.data?.data?.warnings ?? []);
      toast[res.data?.data?.ok ? 'success' : 'error'](res.data?.data?.ok ? 'No blocking problems' : 'Fix the listed problems before publishing');
    } catch (err) { failure(err, 'Validation failed'); } finally { setBusy(null); }
  }

  async function publish() {
    setBusy('publish');
    try {
      if (!await saveDraft(true)) return;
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

  async function startExperiment(variantDocumentId: number) {
    try {
      await api.post('/builder/experiments', {
        documentId,
        name: `${document?.title ?? 'Page'} A/B`,
        variants: [
          { key: 'A', documentId, weight: 50 },
          { key: 'B', documentId: variantDocumentId, weight: 50 },
        ],
      });
      toast.success('Experiment created as a draft — start it when you are ready');
      load();
    } catch (err) { failure(err, 'Could not create the experiment'); }
  }

  async function setExperimentStatus(id: number, status: 'RUNNING' | 'PAUSED' | 'COMPLETED') {
    try {
      await api.patch(`/builder/experiments/${id}`, { status });
      toast.success(`Experiment ${status.toLowerCase()}`);
      load();
    } catch (err) { failure(err, 'Could not update the experiment'); }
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
    return (
      <DashboardLayout>
        {loadError ? (
          <div className="mx-auto max-w-lg p-8 text-center">
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {hasValidId && <Button size="sm" variant="secondary" onClick={() => void load()}>Retry</Button>}
              <Link href="/dashboard/store-builder" className="text-sm font-medium text-primary-700 hover:underline">← Back to Store Builder</Link>
            </div>
          </div>
        ) : (
          <p className="p-8 text-gray-500">Loading the builder…</p>
        )}
      </DashboardLayout>
    );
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
            <Button size="sm" variant="secondary" onClick={() => setShowExperiments(!showExperiments)}>A/B test</Button>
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

        {showExperiments && (
          <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
            <p className="mb-2 font-semibold text-gray-900">A/B testing</p>
            {experiments.length === 0 ? (
              <div className="space-y-2">
                <p className="text-xs text-gray-600">
                  Duplicate this page, change the copy or layout, then test the two against each other.
                  Visitors are assigned deterministically, so the same person always sees the same version.
                </p>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs">
                    <span className="mb-1 block text-gray-600">Variant B document id</span>
                    <input id="variant-b" className="w-40 rounded border border-gray-300 px-2 py-1 text-xs" placeholder="e.g. 42" />
                  </label>
                  <Button
                    size="sm"
                    onClick={() => {
                      const input = window.document.getElementById('variant-b') as HTMLInputElement | null;
                      const id = Number(input?.value);
                      if (!Number.isInteger(id) || id <= 0) { toast.error('Enter the id of the variant document'); return; }
                      startExperiment(id);
                    }}
                  >
                    Create test
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {experiments.map((experiment) => (
                  <div key={experiment.id} className="rounded-lg border border-gray-200 p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-gray-900">{experiment.name}</span>
                      <span className="flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs ${experiment.status === 'RUNNING' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`}>
                          {experiment.status}
                        </span>
                        {experiment.status !== 'RUNNING' && experiment.status !== 'COMPLETED' && (
                          <Button size="sm" variant="secondary" onClick={() => setExperimentStatus(experiment.id, 'RUNNING')}>Start</Button>
                        )}
                        {experiment.status === 'RUNNING' && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => setExperimentStatus(experiment.id, 'PAUSED')}>Pause</Button>
                            <Button size="sm" variant="secondary" onClick={() => setExperimentStatus(experiment.id, 'COMPLETED')}>Finish</Button>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="text-left text-gray-500">
                          <tr><th>Variant</th><th>Document</th><th>Split</th><th>Impressions</th><th>Conversions</th><th>Rate</th></tr>
                        </thead>
                        <tbody>
                          {experiment.variants.map((variant) => (
                            <tr key={variant.id}>
                              <td className="font-medium">{variant.key}</td>
                              <td>#{variant.documentId}</td>
                              <td>{variant.weight}%</td>
                              <td>{variant.impressions}</td>
                              <td>{variant.conversions}</td>
                              <td>
                                {variant.rate}%
                                {!variant.confident && <span className="ml-1 text-amber-700" title="Fewer than 100 impressions — treat as noise">•</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-1 text-[11px] text-gray-500">A dot marks a rate with fewer than 100 impressions — not yet a signal.</p>
                  </div>
                ))}
              </div>
            )}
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
