'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import BuilderEditor, { type SavedComponentItem } from '@/components/builder/BuilderEditor';
import BuilderRenderer from '@/components/builder/BuilderRenderer';
import {
  emptyTree,
  type Breakpoint,
  type BuilderCatalog,
  type BuilderNode,
  type BuilderTheme,
  type BuilderTree,
  type RenderedDocument,
  type WidgetDefinition,
} from '@/lib/builder/types';
import { formatDate } from '@/lib/constants';

interface DocumentDetail {
  id: number;
  kind: string;
  status: string;
  slug: string;
  title: string;
  vendorId: number | null;
  draftRevision?: number;
  seo: Record<string, unknown>;
  settings?: Record<string, unknown>;
  draftTree: BuilderTree;
  publishedTree: BuilderTree | null;
  hasUnpublishedChanges: boolean;
  updatedAt: string;
}

interface Version {
  id: number;
  version: number;
  label: string | null;
  reason: string;
  created_at: string;
  restored_from?: number | null;
}

interface Issue {
  nodeId: string;
  code: string;
  message: string;
}

interface Experiment {
  id: number;
  name: string;
  goal: string;
  status: string;
  variants: Array<{
    id: number;
    key: string;
    documentId: number;
    weight: number;
    impressions: number;
    conversions: number;
    rate: number;
    confident: boolean;
  }>;
}

interface LocalDraftBackup {
  savedAt: string;
  baseRevision: number;
  title: string;
  seo: Record<string, unknown>;
  tree: BuilderTree;
}

const PREVIEW_VIEWPORT_WIDTH: Record<Breakpoint, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '390px',
};

function serializeSnapshot(title: string | undefined, seo: Record<string, unknown>, tree: BuilderTree): string {
  return JSON.stringify({ title: String(title ?? '').trim(), seo: seo ?? {}, tree });
}

function backupStorageKey(documentId: number): string {
  return `wmpc:builder:draft:${documentId}`;
}

function EditorScreen() {
  const params = useParams();
  const searchParams = useSearchParams();
  const isStandalonePreview = searchParams?.get('preview') === '1';

  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const documentId = rawId !== undefined && /^\d+$/.test(String(rawId)) ? Number(rawId) : Number.NaN;
  const hasValidId = Number.isFinite(documentId) && documentId > 0;

  const { user } = useAuth();
  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [titleInput, setTitleInput] = useState('');
  const [widgets, setWidgets] = useState<WidgetDefinition[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [allDocuments, setAllDocuments] = useState<Array<{ id: number; title: string; status: string }>>([]);
  const [catalog, setCatalog] = useState<BuilderCatalog | null>(null);
  const [savedComponents, setSavedComponents] = useState<SavedComponentItem[]>([]);
  const [renderedPreview, setRenderedPreview] = useState<RenderedDocument | null>(null);
  const [themeColors, setThemeColors] = useState<Record<string, string>>({});

  const [tree, setTree] = useState<BuilderTree>(emptyTree());
  const [seo, setSeo] = useState<{ seoTitle?: string; metaDescription?: string; canonicalUrl?: string; ogImage?: string; noindex?: boolean }>({});
  const [externalSyncKey, setExternalSyncKey] = useState(0);
  const [baselineSnapshot, setBaselineSnapshot] = useState('');
  const [currentRevision, setCurrentRevision] = useState<number>(1);
  const [conflictRevision, setConflictRevision] = useState<number | null>(null);
  const [localRecovery, setLocalRecovery] = useState<LocalDraftBackup | null>(null);
  const [lastSaveError, setLastSaveError] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [warnings, setWarnings] = useState<Issue[]>([]);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'seo' | 'theme' | 'history' | 'experiments'>('none');
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [variantTargetId, setVariantTargetId] = useState<string>('');
  const [device, setDevice] = useState<Breakpoint>('desktop');
  const [loadError, setLoadError] = useState('');

  const initialHydratedRef = useRef(false);
  const savingMutexRef = useRef(false);

  const canWriteCode = ['DEVELOPER', 'SUPER_ADMIN'].includes(
    String((user as { role?: string } | null)?.role ?? '').toUpperCase()
  );

  const dirty = useMemo(() => {
    if (!baselineSnapshot) return false;
    return serializeSnapshot(titleInput, seo, tree) !== baselineSnapshot;
  }, [titleInput, seo, tree, baselineSnapshot]);

  // Warn before accidental browser tab close when unsaved changes exist
  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Persist local draft backup whenever unsaved changes exist so network failures never lose work
  useEffect(() => {
    if (!hasValidId || !initialHydratedRef.current) return;
    try {
      if (dirty) {
        const backup: LocalDraftBackup = {
          savedAt: new Date().toISOString(),
          baseRevision: currentRevision,
          title: titleInput,
          seo,
          tree,
        };
        window.localStorage.setItem(backupStorageKey(documentId), JSON.stringify(backup));
      } else {
        window.localStorage.removeItem(backupStorageKey(documentId));
      }
    } catch {
      // Ignore storage quota / private mode restrictions
    }
  }, [dirty, hasValidId, documentId, currentRevision, titleInput, seo, tree]);

  const refreshLivePreviewData = useCallback(async (id: number) => {
    const res = await api.get(`/builder/documents/${id}/preview`).catch(() => null);
    if (res?.data?.data) {
      setRenderedPreview(res.data.data as RenderedDocument);
    }
  }, []);

  const load = useCallback(async (forceReplaceTree = false) => {
    if (!hasValidId) return;
    const [dResult, w, v, e, p, cat, comps, docs] = await Promise.all([
      api.get(`/builder/documents/${documentId}`).then(
        (res) => ({ ok: true as const, res }),
        (err) => ({ ok: false as const, err }),
      ),
      api.get('/builder/widgets').catch(() => null),
      api.get(`/builder/documents/${documentId}/versions`).catch(() => null),
      api.get(`/builder/experiments?documentId=${documentId}`).catch(() => null),
      api.get(`/builder/documents/${documentId}/preview`).catch(() => null),
      api.get('/builder/catalog').catch(() => null),
      api.get('/builder/components').catch(() => null),
      api.get('/builder/documents').catch(() => null),
    ]);

    if (!dResult.ok) {
      const message = (dResult.err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setLoadError(message || 'This storefront page could not be loaded. It may have been archived or belong to another store.');
      return;
    }

    setLoadError('');
    const detail = dResult.res.data?.data as DocumentDetail | undefined;
    if (detail) {
      const nextTree = detail.draftTree?.root ? detail.draftTree : emptyTree();
      const nextSeo = (detail.seo ?? {}) as typeof seo;
      const nextRev = detail.draftRevision ?? 1;
      setDocument(detail);
      setCurrentRevision(nextRev);

      if (!initialHydratedRef.current || forceReplaceTree) {
        const safeTitle = String(detail.title ?? '');
        setTitleInput(safeTitle);
        setSeo(nextSeo);
        setTree(nextTree);
        const snap = serializeSnapshot(safeTitle, nextSeo, nextTree);
        setBaselineSnapshot(snap);
        if (forceReplaceTree) {
          setExternalSyncKey((k) => k + 1);
        } else {
          // Check if localStorage has an unsaved crash/failed-save backup
          try {
            const rawBackup = window.localStorage.getItem(backupStorageKey(documentId));
            if (rawBackup) {
              const parsed = JSON.parse(rawBackup) as LocalDraftBackup;
              if (parsed?.tree?.root && serializeSnapshot(parsed.title, parsed.seo, parsed.tree) !== snap) {
                setLocalRecovery(parsed);
              }
            }
          } catch { /* noop */ }
        }
        initialHydratedRef.current = true;
      }

      if (detail.vendorId) {
        const themeRes = await api.get(`/builder/theme?vendorId=${detail.vendorId}`).catch(() => null);
        if (themeRes?.data?.data?.colors) {
          setThemeColors(themeRes.data.data.colors as Record<string, string>);
        }
      }
    }

    if (w?.data?.data?.widgets) setWidgets(w.data.data.widgets);
    if (v?.data?.data) setVersions(v.data.data);
    if (e?.data?.data) setExperiments(e.data.data);
    if (p?.data?.data) setRenderedPreview(p.data.data as RenderedDocument);
    if (cat?.data?.data) setCatalog(cat.data.data as BuilderCatalog);
    if (comps?.data?.data) setSavedComponents(comps.data.data as SavedComponentItem[]);
    if (Array.isArray(docs?.data?.data)) setAllDocuments(docs.data.data);
  }, [documentId, hasValidId]);

  useEffect(() => {
    if (!hasValidId) {
      setLoadError('This builder link is missing a valid page id. Open the page from Store Builder.');
      return;
    }
    void load();
  }, [hasValidId, load]);

  function failure(err: unknown, fallback: string) {
    const errPayload = (err as { response?: { status?: number; data?: { error?: { code?: string; message?: string; details?: Issue[]; currentRevision?: number } } } })?.response;
    const apiErr = errPayload?.data?.error;
    if (apiErr?.details) setIssues(apiErr.details);
    const message = apiErr?.message || fallback;
    toast.error(message);
    return { status: errPayload?.status, code: apiErr?.code, message };
  }

  const handleEditorChange = useCallback((next: BuilderTree) => {
    setTree(next);
  }, []);

  const saveDraft = useCallback(async (opts: { silent?: boolean; forceOverwrite?: boolean } = {}): Promise<boolean> => {
    if (savingMutexRef.current) return false;
    savingMutexRef.current = true;
    setBusy('save');
    setLastSaveError('');
    try {
      const res = await api.put(`/builder/documents/${documentId}`, {
        title: titleInput.trim() || document?.title || 'Untitled Page',
        tree,
        seo,
        ...(opts.forceOverwrite ? {} : { expectedRevision: currentRevision }),
      });
      const updated = res.data?.data as DocumentDetail | undefined;
      if (!updated) {
        setLastSaveError('The server returned an empty save response. Your edits remain preserved locally.');
        toast.error('Save could not be confirmed by server');
        return false;
      }
      const nextRev = updated.draftRevision ?? currentRevision + 1;
      setCurrentRevision(nextRev);
      setConflictRevision(null);
      setDocument((prev) => (prev ? { ...prev, ...updated } : prev));
      setBaselineSnapshot(serializeSnapshot(titleInput, seo, tree));
      try { window.localStorage.removeItem(backupStorageKey(documentId)); } catch { /* noop */ }
      if (!opts.silent) toast.success('Draft saved');
      void refreshLivePreviewData(documentId);
      return true;
    } catch (err) {
      const info = failure(err, 'Could not save the draft — your edits are preserved locally');
      if (info.status === 409 || info.code === 'REVISION_CONFLICT') {
        setConflictRevision(currentRevision + 1);
      } else {
        setLastSaveError(info.message);
      }
      return false;
    } finally {
      savingMutexRef.current = false;
      setBusy(null);
    }
  }, [documentId, titleInput, document?.title, tree, seo, currentRevision, refreshLivePreviewData]);

  async function validateDraftNow() {
    setBusy('validate');
    try {
      if (dirty && !(await saveDraft({ silent: true }))) return;
      const res = await api.post(`/builder/documents/${documentId}/validate`);
      setIssues(res.data?.data?.issues ?? []);
      setWarnings(res.data?.data?.warnings ?? []);
      if (res.data?.data?.ok) {
        toast.success('Validation passed — ready to publish');
      } else {
        toast.error('Please resolve the listed validation issues before publishing');
      }
    } catch (err) {
      failure(err, 'Validation check failed');
    } finally {
      setBusy(null);
    }
  }

  async function publishNow() {
    if (savingMutexRef.current) return;
    setBusy('publish');
    try {
      // Always save unsaved edits first; never publish stale data if save fails
      if (dirty) {
        const savedOk = await saveDraft({ silent: true });
        if (!savedOk) return;
      }
      const res = await api.post(`/builder/documents/${documentId}/publish`, {});
      const publishedData = res.data?.data;
      if (!publishedData || publishedData.status !== 'PUBLISHED') {
        toast.error('Publish was not confirmed by the backend');
        return;
      }
      setIssues([]);
      setWarnings(publishedData.warnings ?? []);
      toast.success(`Published live (version ${publishedData.version})`);
      await load();
    } catch (err) {
      failure(err, 'Publishing failed — live storefront was not changed');
    } finally {
      setBusy(null);
    }
  }

  async function unpublishNow() {
    setBusy('unpublish');
    try {
      const res = await api.post(`/builder/documents/${documentId}/unpublish`);
      if (res.data?.data) {
        toast.success('Taken offline — draft preserved');
        await load();
      }
    } catch (err) {
      failure(err, 'Could not unpublish page');
    } finally {
      setBusy(null);
    }
  }

  async function restoreVersionNow(versionId: number) {
    setBusy('restore');
    try {
      const res = await api.post(`/builder/documents/${documentId}/versions/${versionId}/restore`);
      const restored = res.data?.data as DocumentDetail | undefined;
      toast.success('Version restored into draft — review and click Publish to push live');
      if (restored?.draftTree?.root) {
        setTree(restored.draftTree);
        setCurrentRevision(restored.draftRevision ?? currentRevision + 1);
        setBaselineSnapshot(serializeSnapshot(restored.title ?? titleInput, (restored.seo ?? seo) as Record<string, unknown>, restored.draftTree));
        setExternalSyncKey((k) => k + 1);
      }
      await load(true);
    } catch (err) {
      failure(err, 'Could not restore version');
    } finally {
      setBusy(null);
    }
  }

  async function saveStoreTheme() {
    try {
      await api.put('/builder/theme', {
        vendorId: document?.vendorId ?? undefined,
        colors: themeColors,
      });
      toast.success('Store theme colours saved');
      void refreshLivePreviewData(documentId);
    } catch (err) {
      failure(err, 'Could not save store theme');
    }
  }

  async function exportDocumentJson() {
    try {
      const res = await api.get(`/builder/documents/${documentId}/export`);
      const payload = res.data?.data;
      if (!payload) return;
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = url;
      a.download = `${document?.slug || 'storefront-page'}.wmpc.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      failure(err, 'Could not export document');
    }
  }

  const handleSaveReusableBlock = useCallback(async (name: string, subtree: BuilderNode) => {
    try {
      const wrapped: BuilderTree = {
        version: 1,
        root: subtree.type === 'container' ? { ...subtree, id: 'root' } : { id: 'root', type: 'container', children: [subtree] },
      };
      await api.put('/builder/components', {
        name,
        tree: wrapped,
        vendorId: document?.vendorId ?? undefined,
      });
      toast.success(`Saved "${name}" to Reusable Blocks`);
      const comps = await api.get('/builder/components').catch(() => null);
      if (comps?.data?.data) setSavedComponents(comps.data.data as SavedComponentItem[]);
    } catch (err) {
      failure(err, 'Could not save reusable block');
    }
  }, [document?.vendorId]);

  const handleDeleteReusableBlock = useCallback(async (componentId: number) => {
    try {
      await api.delete(`/builder/components/${componentId}`);
      toast.success('Removed saved block');
      setSavedComponents((prev) => prev.filter((item) => item.id !== componentId));
    } catch (err) {
      failure(err, 'Could not delete saved block');
    }
  }, []);

  async function startExperiment(variantDocId: number) {
    try {
      await api.post('/builder/experiments', {
        documentId,
        name: `${document?.title ?? 'Page'} A/B`,
        variants: [
          { key: 'A', documentId, weight: 50 },
          { key: 'B', documentId: variantDocId, weight: 50 },
        ],
      });
      toast.success('A/B experiment created');
      void load();
    } catch (err) {
      failure(err, 'Could not create experiment');
    }
  }

  async function updateExperimentStatus(id: number, status: 'RUNNING' | 'PAUSED' | 'COMPLETED') {
    try {
      await api.patch(`/builder/experiments/${id}`, { status });
      toast.success(`Experiment ${status.toLowerCase()}`);
      void load();
    } catch (err) {
      failure(err, 'Could not update experiment');
    }
  }

  if (!document) {
    return (
      <DashboardLayout>
        {loadError ? (
          <div className="mx-auto max-w-lg p-8 text-center">
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {hasValidId && <Button size="sm" variant="secondary" onClick={() => void load()}>Retry</Button>}
              <Link href="/dashboard/store-builder" className="text-sm font-medium text-primary-700 hover:underline">
                ← Back to Store Builder
              </Link>
            </div>
          </div>
        ) : (
          <p className="p-8 text-gray-500">Loading the visual store builder…</p>
        )}
      </DashboardLayout>
    );
  }

  const storefrontPath = document.kind === 'HOME' && document.slug === 'home'
    ? `/s/${document.vendorId ?? 'marketplace'}`
    : `/s/${document.vendorId ?? 'marketplace'}/${document.slug}`;

  // Standalone Draft Preview Mode (`?preview=1`)
  if (isStandalonePreview) {
    const previewDoc: RenderedDocument = renderedPreview ?? {
      id: document.id,
      kind: document.kind,
      slug: document.slug,
      title: document.title,
      seo: document.seo as RenderedDocument['seo'],
      settings: (document.settings ?? {}) as Record<string, unknown>,
      tree,
      data: {},
      theme: null,
    };

    return (
      <DashboardLayout>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-xs font-semibold text-white">Draft Preview</span>
              <h1 className="text-base font-bold text-gray-900">{document.title}</h1>
              <span className="text-xs text-gray-600">({document.status})</span>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-gray-200 bg-white p-0.5 text-xs">
              {(['desktop', 'tablet', 'mobile'] as const).map((bp) => (
                <button
                  key={bp}
                  type="button"
                  onClick={() => setDevice(bp)}
                  className={`rounded-md px-3 py-1 font-medium capitalize ${
                    device === bp ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {bp}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Link
                href={`/dashboard/store-builder/${document.id}`}
                className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                ← Back to Editor
              </Link>
              {document.status === 'PUBLISHED' && (
                <Link
                  href={storefrontPath}
                  target="_blank"
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Open Live Storefront ↗
                </Link>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-100 p-4 sm:p-6">
            <div
              style={{ width: PREVIEW_VIEWPORT_WIDTH[device], maxWidth: '100%' }}
              className="mx-auto overflow-x-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-[width] duration-200"
            >
              <BuilderRenderer document={previewDoc} scopeId="wb-standalone-preview" viewport={device} />
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const toggleDrawer = (target: typeof activeDrawer) => {
    setActiveDrawer((curr) => (curr === target ? 'none' : target));
  };

  return (
    <DashboardLayout>
      <div className="space-y-3">
        {/* Top Editor Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Link href="/dashboard/store-builder" className="text-xs font-medium text-gray-500 hover:text-gray-900">
              ← Store Builder
            </Link>
            <span className="text-gray-300">/</span>
            <input
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              aria-label="Page title"
              className="rounded-md border border-transparent px-2 py-0.5 text-base font-bold text-gray-900 hover:border-gray-200 focus:border-indigo-400 focus:outline-none"
            />
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">{document.kind}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              document.status === 'PUBLISHED' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-700'
            }`}>
              {document.status}
            </span>
            {document.status === 'PUBLISHED' && (
              <Link href={storefrontPath} target="_blank" className="text-xs font-medium text-primary-600 hover:underline">
                {storefrontPath} ↗
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => toggleDrawer('seo')}>SEO</Button>
            <Button size="sm" variant="secondary" onClick={() => toggleDrawer('theme')}>Theme</Button>
            <Button size="sm" variant="secondary" onClick={() => toggleDrawer('history')}>
              History ({versions.length})
            </Button>
            <Button size="sm" variant="secondary" onClick={() => toggleDrawer('experiments')}>A/B</Button>
            <Button size="sm" variant="secondary" onClick={() => void exportDocumentJson()}>Export</Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                if (dirty) {
                  const ok = await saveDraft({ silent: true });
                  if (!ok) return;
                }
                window.open(`/dashboard/store-builder/${document.id}?preview=1`, '_blank', 'noopener');
              }}
            >
              Preview Storefront
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void validateDraftNow()} disabled={busy !== null}>
              Validate
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void saveDraft()} disabled={busy !== null}>
              {busy === 'save' ? 'Saving…' : 'Save Draft'}
            </Button>
            <Button size="sm" onClick={() => void publishNow()} disabled={busy !== null}>
              {busy === 'publish' ? 'Publishing…' : 'Publish'}
            </Button>
            {document.status === 'PUBLISHED' && (
              <Button size="sm" variant="secondary" onClick={() => void unpublishNow()} disabled={busy !== null}>
                Unpublish
              </Button>
            )}
          </div>
        </div>

        {/* Local crash / failed-save recovery prompt */}
        {localRecovery && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-950">
            <span>
              Unsaved local edits from <strong>{formatDate(localRecovery.savedAt)}</strong> were found on this browser.
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setTitleInput(localRecovery.title);
                  setSeo(localRecovery.seo);
                  setTree(localRecovery.tree);
                  setExternalSyncKey((k) => k + 1);
                  setLocalRecovery(null);
                  toast.success('Recovered unsaved local edits');
                }}
              >
                Recover Unsaved Edits
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  try { window.localStorage.removeItem(backupStorageKey(documentId)); } catch { /* noop */ }
                  setLocalRecovery(null);
                }}
              >
                Discard Backup
              </Button>
            </div>
          </div>
        )}

        {/* Concurrent revision conflict resolution banner */}
        {conflictRevision !== null && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <span>
              <strong>Version conflict detected:</strong> Newer edits were saved in another tab or session. Choose whether to reload the latest server draft or overwrite with your current canvas.
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => { setConflictRevision(null); void load(true); }}>
                Reload Server Version
              </Button>
              <Button size="sm" onClick={() => void saveDraft({ forceOverwrite: true })}>
                Overwrite With My Changes
              </Button>
            </div>
          </div>
        )}

        {/* Save failure retention notice */}
        {lastSaveError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
            <span><strong>Save failed:</strong> {lastSaveError} — your edits are still safe on screen and backed up locally.</span>
            <Button size="sm" variant="secondary" onClick={() => void saveDraft()}>Retry Save</Button>
          </div>
        )}

        {/* Validation blockers & warnings */}
        {issues.length > 0 && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs">
            <p className="font-semibold text-red-800">Fix these issues before publishing:</p>
            <ul className="mt-1 space-y-0.5 text-red-700">
              {issues.map((issue, idx) => (
                <li key={idx}>• {issue.message} <span className="opacity-70">({issue.nodeId})</span></li>
              ))}
            </ul>
          </div>
        )}
        {warnings.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            {warnings.map((warning, idx) => <p key={idx}>⚠ {warning.message}</p>)}
          </div>
        )}

        {/* Collapsible drawers: SEO / Theme / Version History / A/B Experiments */}
        {activeDrawer === 'seo' && (
          <div className="grid gap-3 rounded-xl border border-gray-200 bg-white p-4 md:grid-cols-4">
            <Input label="SEO Title" value={seo.seoTitle ?? ''} onChange={(e) => setSeo({ ...seo, seoTitle: e.target.value })} />
            <Input label="Meta Description" value={seo.metaDescription ?? ''} onChange={(e) => setSeo({ ...seo, metaDescription: e.target.value })} />
            <Input label="Canonical URL" value={seo.canonicalUrl ?? ''} onChange={(e) => setSeo({ ...seo, canonicalUrl: e.target.value })} />
            <Input label="Social Image URL" value={seo.ogImage ?? ''} onChange={(e) => setSeo({ ...seo, ogImage: e.target.value })} />
          </div>
        )}

        {activeDrawer === 'theme' && (
          <div className="flex flex-wrap items-end gap-4 rounded-xl border border-gray-200 bg-white p-4 text-xs">
            {(['primary', 'secondary', 'accent', 'background', 'text'] as const).map((token) => (
              <label key={token} className="space-y-1">
                <span className="block font-medium capitalize text-gray-700">{token}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(themeColors[token] ?? '') ? themeColors[token] : '#4f46e5'}
                    onChange={(e) => setThemeColors({ ...themeColors, [token]: e.target.value })}
                    className="h-8 w-10 cursor-pointer rounded border border-gray-300 p-0.5"
                  />
                  <input
                    value={themeColors[token] ?? ''}
                    placeholder="#4f46e5"
                    onChange={(e) => setThemeColors({ ...themeColors, [token]: e.target.value })}
                    className="w-24 rounded border border-gray-300 px-2 py-1 text-xs"
                  />
                </div>
              </label>
            ))}
            <Button size="sm" onClick={() => void saveStoreTheme()}>Save Store Theme</Button>
          </div>
        )}

        {activeDrawer === 'history' && (
          <div className="rounded-xl border border-gray-200 bg-white p-4 text-xs">
            <p className="mb-2 font-semibold text-gray-900">Published &amp; Restored Version Snapshots</p>
            {versions.length === 0 ? (
              <p className="text-gray-500">Publish this page to create its first version snapshot.</p>
            ) : (
              <div className="max-h-48 divide-y divide-gray-100 overflow-y-auto">
                {versions.map((ver) => (
                  <div key={ver.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-semibold text-gray-900">v{ver.version}</span>
                      <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-600">{ver.reason}</span>
                      {ver.label && <span className="ml-2 text-gray-700">{ver.label}</span>}
                      <span className="ml-2 text-gray-400">{formatDate(ver.created_at)}</span>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => void restoreVersionNow(ver.id)} disabled={busy === 'restore'}>
                      Restore to Draft
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeDrawer === 'experiments' && (
          <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-gray-900">Storefront A/B Experiments</p>
              <div className="flex items-center gap-2">
                <select
                  value={variantTargetId}
                  onChange={(e) => setVariantTargetId(e.target.value)}
                  className="rounded border border-gray-300 px-2 py-1 text-xs"
                >
                  <option value="">Choose variant B page…</option>
                  {allDocuments.filter((d) => d.id !== documentId).map((d) => (
                    <option key={d.id} value={d.id}>{d.title} ({d.status})</option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!variantTargetId}
                  onClick={() => void startExperiment(Number(variantTargetId))}
                >
                  Create 50/50 Test
                </Button>
              </div>
            </div>
            {experiments.length === 0 ? (
              <p className="text-gray-500">No A/B experiments configured for this page yet.</p>
            ) : (
              experiments.map((exp) => (
                <div key={exp.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 p-2.5">
                  <div>
                    <span className="font-medium text-gray-900">{exp.name}</span>
                    <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-[10px]">{exp.status}</span>
                  </div>
                  <div className="flex gap-1.5">
                    {exp.status !== 'RUNNING' && exp.status !== 'COMPLETED' && (
                      <Button size="sm" variant="secondary" onClick={() => void updateExperimentStatus(exp.id, 'RUNNING')}>Start</Button>
                    )}
                    {exp.status === 'RUNNING' && (
                      <Button size="sm" variant="secondary" onClick={() => void updateExperimentStatus(exp.id, 'PAUSED')}>Pause</Button>
                    )}
                    {exp.status !== 'COMPLETED' && (
                      <Button size="sm" variant="secondary" onClick={() => void updateExperimentStatus(exp.id, 'COMPLETED')}>Complete</Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Main 3-Panel Visual Builder */}
        <BuilderEditor
          initialTree={tree}
          externalSyncKey={externalSyncKey}
          widgets={widgets}
          dirty={dirty}
          onChange={handleEditorChange}
          canWriteCode={canWriteCode}
          liveData={renderedPreview?.data ?? {}}
          theme={renderedPreview?.theme ?? null}
          catalog={catalog}
          savedComponents={savedComponents}
          onSaveComponent={handleSaveReusableBlock}
          onDeleteComponent={handleDeleteReusableBlock}
          onRequestSave={() => { void saveDraft(); }}
          device={device}
          onDeviceChange={setDevice}
        />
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
