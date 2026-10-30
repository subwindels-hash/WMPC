'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '@/lib/api';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Loading from '@/components/ui/Loading';
import CategoryImage from '@/components/marketplace/CategoryImage';
import CategoryPicker from '@/components/products/CategoryPicker';

/**
 * Super Admin → Categories.
 *
 * Full management of the marketplace catalogue against
 * `/api/v1/admin/categories`: search across all three tiers, create unlimited
 * child categories, rename, re-parent, re-order, activate/retire, replace the
 * card artwork and landing banner, edit descriptions and SEO copy, and
 * re-apply the canonical 31-department catalogue (`fill` never destroys
 * operator edits; `force` rewrites catalogue-owned columns).
 *
 * Destructive actions are soft: retiring a category re-parents its children
 * and leaves every product's category_id untouched, so vendor listings survive.
 */

interface AdminCategory {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  level: number;
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
  description: string | null;
  icon: string | null;
  image_url: string | null;
  image_alt: string | null;
  banner_url: string | null;
  banner_alt: string | null;
  seo_title: string | null;
  seo_description: string | null;
  _count?: { products: number; children: number };
}

const LEVEL_LABEL: Record<number, string> = { 1: 'Department', 2: 'Subcategory', 3: 'Child' };

interface EditorState {
  id?: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  parentId: number | null;
  sortOrder: number;
  isFeatured: boolean;
  isActive: boolean;
  seoTitle: string;
  seoDescription: string;
  imageAlt: string;
  bannerAlt: string;
}

const EMPTY_EDITOR: EditorState = {
  name: '', slug: '', description: '', icon: '', parentId: null, sortOrder: 0,
  isFeatured: false, isActive: true, seoTitle: '', seoDescription: '', imageAlt: '', bannerAlt: '',
};

function editorFrom(row: AdminCategory): EditorState {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? '',
    icon: row.icon ?? '',
    parentId: row.parent_id,
    sortOrder: row.sort_order,
    isFeatured: row.is_featured,
    isActive: row.is_active,
    seoTitle: row.seo_title ?? '',
    seoDescription: row.seo_description ?? '',
    imageAlt: row.image_alt ?? '',
    bannerAlt: row.banner_alt ?? '',
  };
}

export default function CategoryManager() {
  const [rows, setRows] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState('');
  const [includeInactive, setIncludeInactive] = useState(true);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<{ id: number; kind: 'card' | 'banner' } | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const { data } = await api.get('/admin/categories', {
        params: {
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(level ? { level } : {}),
          includeInactive: includeInactive ? 'true' : 'false',
        },
      });
      setRows(Array.isArray(data?.data) ? data.data : []);
    } catch {
      setError('The category catalogue could not be loaded. Check your permission and retry.');
    } finally {
      setLoading(false);
    }
  }, [search, level, includeInactive]);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => ({
    departments: rows.filter(row => row.level === 1).length,
    subcategories: rows.filter(row => row.level === 2).length,
    children: rows.filter(row => row.level === 3).length,
    products: rows.reduce((sum, row) => sum + (row._count?.products ?? 0), 0),
  }), [rows]);

  async function save() {
    if (!editor) return;
    if (editor.name.trim().length < 2) { setNotice('A category name needs at least two characters.'); return; }
    setSaving(true); setNotice('');
    const payload = {
      name: editor.name.trim(),
      ...(editor.slug.trim() ? { slug: editor.slug.trim().toLowerCase() } : {}),
      description: editor.description.trim() || null,
      icon: editor.icon.trim() || null,
      parentId: editor.parentId,
      sortOrder: editor.sortOrder,
      isFeatured: editor.isFeatured,
      isActive: editor.isActive,
      seoTitle: editor.seoTitle.trim() || null,
      seoDescription: editor.seoDescription.trim() || null,
      imageAlt: editor.imageAlt.trim() || null,
      bannerAlt: editor.bannerAlt.trim() || null,
    };
    try {
      if (editor.id) await api.put(`/admin/categories/${editor.id}`, payload);
      else await api.post('/admin/categories', payload);
      setEditor(null);
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setNotice(message || 'The category could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function retire(row: AdminCategory) {
    if (!window.confirm(`Retire “${row.name}”? Its ${row._count?.children ?? 0} child categories move to its parent and its ${(row._count?.products ?? 0).toLocaleString()} products keep their filing. Nothing is deleted.`)) return;
    setBusyId(row.id); setNotice('');
    try {
      await api.delete(`/admin/categories/${row.id}`);
      await load();
    } catch {
      setNotice(`“${row.name}” could not be retired.`);
    } finally {
      setBusyId(null);
    }
  }

  async function activate(row: AdminCategory) {
    setBusyId(row.id); setNotice('');
    try {
      await api.put(`/admin/categories/${row.id}`, { isActive: true });
      await load();
    } catch {
      setNotice(`“${row.name}” could not be re-activated.`);
    } finally {
      setBusyId(null);
    }
  }

  async function move(row: AdminCategory, direction: -1 | 1) {
    const siblings = rows
      .filter(item => item.level === row.level && (item.parent_id ?? null) === (row.parent_id ?? null))
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    const index = siblings.findIndex(item => item.id === row.id);
    const swap = siblings[index + direction];
    if (!swap) return;
    const ordered = siblings.map(item => item.id);
    const from = ordered.indexOf(row.id);
    const to = ordered.indexOf(swap.id);
    ordered.splice(from, 1);
    ordered.splice(to, 0, row.id);
    setBusyId(row.id); setNotice('');
    try {
      await api.post('/admin/categories/reorder', { orderedIds: ordered });
      await load();
    } catch {
      setNotice('The new order could not be saved.');
    } finally {
      setBusyId(null);
    }
  }

  function pickArtwork(row: AdminCategory, kind: 'card' | 'banner') {
    uploadTarget.current = { id: row.id, kind };
    fileInputRef.current?.click();
  }

  async function uploadArtwork(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    const target = uploadTarget.current;
    event.target.value = '';
    if (!file || !target) return;
    setUploadingId(target.id); setNotice('');
    try {
      const form = new FormData();
      form.append('file', file);
      await api.post(`/admin/categories/${target.id}/image?kind=${target.kind}`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setNotice(message || 'The artwork could not be uploaded. Use a JPEG, PNG, WebP or AVIF under 5 MB.');
    } finally {
      setUploadingId(null);
      uploadTarget.current = null;
    }
  }

  async function syncCatalogue(mode: 'fill' | 'force') {
    if (mode === 'force' && !window.confirm('Force mode rewrites catalogue-owned columns (name, artwork, order, SEO) on every catalogue row. Operator edits to those columns will be replaced. Continue?')) return;
    setSyncing(true); setNotice('');
    try {
      const { data } = await api.post('/admin/categories/sync', { mode });
      const report = data?.data;
      setNotice(`Catalogue applied: ${report?.created ?? 0} created, ${report?.updated ?? 0} updated, ${report?.unchanged ?? 0} unchanged${report?.adopted?.length ? `, ${report.adopted.length} legacy row(s) adopted` : ''}.`);
      await load();
    } catch {
      setNotice('The catalogue could not be applied.');
    } finally {
      setSyncing(false);
    }
  }

  const inputClass = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-900';

  return (
    <div className="space-y-4">
      <Card title="Category catalogue" subtitle={`${counts.departments} departments · ${counts.subcategories} subcategories · ${counts.children} child categories · ${counts.products.toLocaleString()} filed products`}>
        <div className="flex flex-wrap items-center gap-2">
          <input className={inputClass} placeholder="Search name or slug…" value={search} onChange={event => setSearch(event.target.value)} style={{ maxWidth: '16rem' }} />
          <select className={inputClass} style={{ maxWidth: '10rem' }} value={level} onChange={event => setLevel(event.target.value)} aria-label="Filter by tier">
            <option value="">All tiers</option>
            <option value="1">Departments</option>
            <option value="2">Subcategories</option>
            <option value="3">Child categories</option>
          </select>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={includeInactive} onChange={event => setIncludeInactive(event.target.checked)} />
            Include retired
          </label>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => syncCatalogue('fill')} disabled={syncing}>Apply catalogue (safe)</Button>
            <Button variant="secondary" onClick={() => syncCatalogue('force')} disabled={syncing}>Apply catalogue (force)</Button>
            <Button onClick={() => setEditor({ ...EMPTY_EDITOR })}>New category</Button>
          </div>
        </div>

        {notice && <Alert variant="warning">{notice}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}

        <div className="mt-4 overflow-x-auto">
          {loading ? <Loading text="Loading catalogue…" /> : (
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="border-b border-gray-200 text-[11px] uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Tier</th>
                  <th className="py-2 pr-3">Slug</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Products</th>
                  <th className="py-2 pr-3">State</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.id} className="border-b border-gray-100 align-middle">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2" style={{ paddingLeft: `${(row.level - 1) * 14}px` }}>
                        <CategoryImage src={row.image_url} alt="" className="h-8 w-11 shrink-0" sizes="44px" eager />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-gray-800 dark:text-gray-200">{row.icon ? `${row.icon} ` : ''}{row.name}</span>
                          {row.is_featured && <Badge variant="info">featured</Badge>}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-gray-600">{LEVEL_LABEL[row.level] ?? row.level}</td>
                    <td className="py-2 pr-3 font-mono text-[10px] text-gray-500">{row.slug}</td>
                    <td className="py-2 pr-3 text-gray-600">{row.sort_order}</td>
                    <td className="py-2 pr-3 text-gray-600">{(row._count?.products ?? 0).toLocaleString()}</td>
                    <td className="py-2 pr-3">{row.is_active ? <Badge variant="success">active</Badge> : <Badge variant="default">retired</Badge>}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1">
                        <button className="rounded border border-gray-200 px-2 py-1 hover:bg-gray-50 dark:border-gray-700" onClick={() => setEditor(editorFrom(row))} disabled={busyId === row.id}>Edit</button>
                        <button className="rounded border border-gray-200 px-2 py-1 hover:bg-gray-50 dark:border-gray-700" onClick={() => pickArtwork(row, 'card')} disabled={uploadingId === row.id}>Card art</button>
                        <button className="rounded border border-gray-200 px-2 py-1 hover:bg-gray-50 dark:border-gray-700" onClick={() => pickArtwork(row, 'banner')} disabled={uploadingId === row.id}>Banner</button>
                        <button className="rounded border border-gray-200 px-2 py-1 hover:bg-gray-50 dark:border-gray-700" onClick={() => move(row, -1)} disabled={busyId === row.id} aria-label={`Move ${row.name} up`}>↑</button>
                        <button className="rounded border border-gray-200 px-2 py-1 hover:bg-gray-50 dark:border-gray-700" onClick={() => move(row, 1)} disabled={busyId === row.id} aria-label={`Move ${row.name} down`}>↓</button>
                        {row.is_active
                          ? <button className="rounded border border-red-200 px-2 py-1 text-red-700 hover:bg-red-50" onClick={() => retire(row)} disabled={busyId === row.id}>Retire</button>
                          : <button className="rounded border border-green-200 px-2 py-1 text-green-700 hover:bg-green-50" onClick={() => activate(row)} disabled={busyId === row.id}>Activate</button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} className="py-6 text-center text-gray-500">No categories match this filter.</td></tr>}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={uploadArtwork} />

      {editor && (
        <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={editor.id ? 'Edit category' : 'New category'}>
          <div className="mt-8 w-full max-w-2xl rounded-xl bg-white p-5 shadow-xl dark:bg-gray-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">{editor.id ? `Edit “${editor.name}”` : 'New category'}</h2>
              <button className="text-sm text-gray-500 hover:text-gray-800" onClick={() => setEditor(null)}>Close</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold">Name<input className={inputClass} value={editor.name} onChange={event => setEditor({ ...editor, name: event.target.value })} /></label>
              <label className="text-xs font-semibold">Slug (optional)<input className={inputClass} value={editor.slug} onChange={event => setEditor({ ...editor, slug: event.target.value })} placeholder="auto-generated when blank" /></label>
              <label className="sm:col-span-2 text-xs font-semibold">Description<textarea className={inputClass} rows={2} value={editor.description} onChange={event => setEditor({ ...editor, description: event.target.value })} /></label>
              <label className="text-xs font-semibold">Icon (emoji)<input className={inputClass} value={editor.icon} maxLength={8} onChange={event => setEditor({ ...editor, icon: event.target.value })} /></label>
              <label className="text-xs font-semibold">Display order<input className={inputClass} type="number" min={0} value={editor.sortOrder} onChange={event => setEditor({ ...editor, sortOrder: Number(event.target.value) || 0 })} /></label>
              <div className="sm:col-span-2">
                <CategoryPicker
                  label="Parent category (leave empty for a department)"
                  value={editor.parentId}
                  onChange={parentId => setEditor({ ...editor, parentId })}
                  id="category-parent-picker"
                />
              </div>
              <label className="text-xs font-semibold">SEO title<input className={inputClass} maxLength={120} value={editor.seoTitle} onChange={event => setEditor({ ...editor, seoTitle: event.target.value })} /></label>
              <label className="text-xs font-semibold">SEO description<textarea className={inputClass} rows={2} maxLength={320} value={editor.seoDescription} onChange={event => setEditor({ ...editor, seoDescription: event.target.value })} /></label>
              <label className="text-xs font-semibold">Card image alt text<input className={inputClass} value={editor.imageAlt} onChange={event => setEditor({ ...editor, imageAlt: event.target.value })} /></label>
              <label className="text-xs font-semibold">Banner alt text<input className={inputClass} value={editor.bannerAlt} onChange={event => setEditor({ ...editor, bannerAlt: event.target.value })} /></label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={editor.isFeatured} onChange={event => setEditor({ ...editor, isFeatured: event.target.checked })} /> Featured on the homepage rail</label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={editor.isActive} onChange={event => setEditor({ ...editor, isActive: event.target.checked })} /> Active (visible to shoppers)</label>
            </div>
            {notice && <p className="mt-3 text-xs text-red-700" role="alert">{notice}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditor(null)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : editor.id ? 'Save changes' : 'Create category'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
