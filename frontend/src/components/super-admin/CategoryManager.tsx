'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { clearPublicDataCache } from '@/lib/publicDataCache';
import { categoryIcon } from '@/lib/categoryIcon';

type Category = {
  id: number; name: string; slug: string; parent_id: number | null; is_active: boolean;
  icon?: string | null; _count?: { children: number; products: number };
};
const ICONS = [
  ['📦', 'Package'], ['📱', 'Phone'], ['💻', 'Computer'], ['👕', 'Clothing'], ['👟', 'Shoes'], ['👜', 'Bag'],
  ['⌚', 'Watch'], ['💄', 'Beauty'], ['🛋️', 'Furniture'], ['🍳', 'Kitchen'], ['🔌', 'Appliances'], ['🛒', 'Grocery'],
  ['🧸', 'Toys'], ['⚽', 'Sports'], ['💊', 'Health'], ['🚙', 'Vehicles'], ['📚', 'Books'], ['🎨', 'Art'],
  ['🏭', 'Industrial'], ['🌱', 'Garden'], ['🐶', 'Pets'], ['🎵', 'Music'], ['🎧', 'Audio'], ['🛠️', 'Services'],
  ['🍲', 'Food'], ['🏠', 'Home'], ['✈️', 'Travel'], ['👶', 'Baby'], ['🛡️', 'Safety'], ['🎁', 'Gifts'], ['☀️', 'Energy'], ['📿', 'Spiritual'],
] as const;
const PAGE_SIZE = 25;

export default function CategoryManager() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [icon, setIcon] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('all');
  const [status, setStatus] = useState('all');
  const [kind, setKind] = useState('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmHide, setConfirmHide] = useState<Category | null>(null);
  const cancelHideRef = useRef<HTMLButtonElement>(null);
  const hideTriggerRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { if (confirmHide) cancelHideRef.current?.focus(); }, [confirmHide]);
  const cancelHide = () => { setConfirmHide(null); hideTriggerRef.current?.focus(); };

  const load = useCallback(async () => {
    const response = await api.get('/products/categories/manage');
    if (!Array.isArray(response.data?.data)) throw new Error('Invalid category response');
    setCategories(response.data.data);
  }, []);
  const retry = useCallback(async () => {
    setLoading(true); setError('');
    try { await load(); } catch { setError('Could not load categories. Please try again.'); }
    finally { setLoading(false); }
  }, [load]);
  useEffect(() => { void retry(); }, [retry]);

  const roots = useMemo(() => categories.filter(category => category.parent_id === null), [categories]);
  const rootById = useMemo(() => new Map(roots.map(root => [root.id, root])), [roots]);
  const editingCategory = categories.find(category => category.id === editing);
  const visible = useMemo(() => categories.filter(category => {
    const parent = category.parent_id === null ? undefined : rootById.get(category.parent_id);
    const actualStatus = !category.is_active ? 'hidden' : parent && !parent.is_active ? 'parent-hidden' : 'active';
    return (!query.trim() || `${category.name} ${category.slug} ${parent?.name ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
      && (department === 'all' || category.id === Number(department) || category.parent_id === Number(department))
      && (status === 'all' || actualStatus === status)
      && (kind === 'all' || (kind === 'department' ? category.parent_id === null : category.parent_id !== null));
  }), [categories, rootById, query, department, status, kind]);
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const reset = () => { setEditing(null); setName(''); setParentId(''); setIcon(''); };
  const beginEdit = (category: Category) => {
    setEditing(category.id); setName(category.name); setParentId(category.parent_id?.toString() ?? ''); setIcon(category.icon ?? '');
    setError(''); setMessage(''); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(''); setMessage('');
    try {
      if (editing !== null) await api.patch(`/products/categories/${editing}`, { name: name.trim(), parentId: parentId ? Number(parentId) : null, icon: icon || null });
      else await api.post('/products/categories', { name: name.trim(), ...(parentId ? { parentId: Number(parentId) } : {}), icon: icon || null });
      clearPublicDataCache('/products/categories');
      reset(); setMessage('Category saved successfully.');
      try { await load(); } catch { setError('Saved, but the list could not be refreshed. Please retry.'); }
    } catch (err: any) { setError(err.response?.data?.error?.message || 'Could not save category.'); }
    finally { setBusy(false); }
  }
  async function setVisibility(category: Category, active: boolean) {
    if (busy) return; setBusy(true); setError(''); setMessage('');
    try {
      await api.patch(`/products/categories/${category.id}`, { isActive: active });
      clearPublicDataCache('/products/categories'); setConfirmHide(null);
      setMessage(active ? 'Category restored.' : 'Category hidden. Its products and subcategories have been preserved.');
      try { await load(); } catch { setError('Updated, but the list could not be refreshed. Please retry.'); }
    } catch (err: any) { setError(err.response?.data?.error?.message || 'Could not update category.'); }
    finally { setBusy(false); }
  }
  const inputClass = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900';
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold text-gray-900">Category management</h1><p className="mt-1 max-w-3xl text-sm text-gray-600">Manage marketplace departments and subcategories, choose their icons, and control what shoppers see.</p></div><Link href="/categories" className="text-sm font-semibold text-orange-700 hover:underline">View storefront categories →</Link></div>
    {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error} <button type="button" onClick={() => void retry()} className="font-semibold underline">Retry list</button></div>}
    {message && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
    <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg border bg-white p-4"><p className="text-sm text-gray-500">Departments</p><strong className="text-xl">{roots.length}</strong></div><div className="rounded-lg border bg-white p-4"><p className="text-sm text-gray-500">Subcategories</p><strong className="text-xl">{categories.length - roots.length}</strong></div><div className="rounded-lg border bg-white p-4"><p className="text-sm text-gray-500">Hidden by admin</p><strong className="text-xl">{categories.filter(category => !category.is_active).length}</strong></div></div>
    <form onSubmit={save} className="space-y-4 rounded-lg border bg-white p-5">
      <div><h2 className="text-lg font-bold">{editing !== null ? 'Edit category' : 'Add category'}</h2><p className="text-sm text-gray-500">Choose a department for a subcategory, or leave it empty to create a department.</p></div>
      <div className="grid gap-4 md:grid-cols-3">
        <label className="text-sm font-medium">Category name<input required minLength={2} maxLength={120} className={inputClass} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Mobile Phones" /></label>
        <label className="text-sm font-medium">Parent department<select className={inputClass} value={parentId} disabled={!!editingCategory?._count?.children} onChange={e => setParentId(e.target.value)}><option value="">None — department</option>{roots.filter(root => (root.is_active || root.id === editingCategory?.parent_id) && root.id !== editing).map(root => <option key={root.id} value={root.id}>{root.name}{root.is_active ? '' : ' (hidden)'}</option>)}</select>{!!editingCategory?._count?.children && <span className="mt-1 block text-xs text-gray-500">Move its subcategories first to make this a subcategory.</span>}</label>
        <label className="text-sm font-medium">Category icon<select aria-label="Category icon" className={inputClass} value={icon} onChange={e => setIcon(e.target.value)}><option value="">Automatic (based on category)</option>{ICONS.map(([value, label]) => <option key={value} value={value}>{value} {label}</option>)}</select><span className="mt-1 block text-xs text-gray-500">Preview: <span aria-label="Selected category icon">{categoryIcon(editingCategory?.slug, name, icon || null)}</span></span></label>
      </div>
      <div className="flex items-center gap-3"><button disabled={busy || loading} className="rounded-lg bg-orange-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{editing !== null ? 'Save changes' : 'Add category'}</button>{editing !== null && <button type="button" onClick={reset} className="text-sm font-medium text-gray-600 underline">Cancel edit</button>}</div>
    </form>
    <section className="rounded-lg border bg-white p-5" aria-labelledby="category-list-title">
      <div className="mb-4"><h2 id="category-list-title" className="text-lg font-bold">All categories</h2><p className="text-sm text-gray-500">Hide categories to remove them from navigation without deleting products or relationships. Restoring a department preserves each child’s own visibility.</p></div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm font-medium">Search<input className={inputClass} value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder="Name, slug or department" /></label>
        <label className="text-sm font-medium">Department<select className={inputClass} value={department} onChange={e => { setDepartment(e.target.value); setPage(1); }}><option value="all">All departments</option>{roots.map(root => <option key={root.id} value={root.id}>{root.name}</option>)}</select></label>
        <label className="text-sm font-medium">Type<select className={inputClass} value={kind} onChange={e => { setKind(e.target.value); setPage(1); }}><option value="all">All types</option><option value="department">Departments</option><option value="subcategory">Subcategories</option></select></label>
        <label className="text-sm font-medium">Visibility<select className={inputClass} value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="all">All statuses</option><option value="active">Active</option><option value="hidden">Hidden</option><option value="parent-hidden">Hidden by department</option></select></label>
      </div>
      {loading ? <p role="status" className="py-6 text-sm text-gray-500">Loading categories…</p> : <><p className="mb-2 text-sm text-gray-500">{visible.length} {visible.length === 1 ? 'category' : 'categories'} found</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b bg-gray-50 text-gray-600"><th scope="col" className="p-3">Category</th><th scope="col" className="p-3">Department</th><th scope="col" className="p-3">Direct products</th><th scope="col" className="p-3">Visibility</th><th scope="col" className="p-3">Actions</th></tr></thead><tbody>{rows.map(category => {
        const parent = category.parent_id === null ? undefined : rootById.get(category.parent_id);
        const hiddenByParent = category.is_active && parent && !parent.is_active;
        return <tr key={category.id} className="border-b"><td className="p-3"><span aria-hidden="true" className="mr-2">{categoryIcon(category.slug, category.name, category.icon)}</span><span className="font-semibold">{category.name}</span><span className="mt-0.5 block text-xs text-gray-500">{category.parent_id === null ? `Department · ${category._count?.children ?? 0} subcategories` : 'Subcategory'}</span></td><td className="p-3">{parent?.name ?? '—'}</td><td className="p-3">{category._count?.products ?? 0}</td><td className="p-3">{!category.is_active ? 'Hidden' : hiddenByParent ? 'Hidden by department' : 'Active'}</td><td className="whitespace-nowrap p-3"><button type="button" aria-label={`Edit ${category.name}`} disabled={busy} className="mr-3 font-medium text-orange-700 underline disabled:opacity-50" onClick={() => beginEdit(category)}>Edit<span className="sr-only"> {category.name}</span></button>{category.is_active ? <button type="button" aria-label={`Hide ${category.name}`} disabled={busy} className="font-medium text-orange-700 underline disabled:opacity-50" onClick={event => { hideTriggerRef.current = event.currentTarget; setConfirmHide(category); }}>Hide<span className="sr-only"> {category.name}</span></button> : <button type="button" aria-label={`Restore ${category.name}`} disabled={busy || (!!parent && !parent.is_active)} title={parent && !parent.is_active ? 'Restore the department first' : undefined} className="font-medium text-orange-700 underline disabled:opacity-50" onClick={() => void setVisibility(category, true)}>Restore<span className="sr-only"> {category.name}</span></button>}</td></tr>;
      })}</tbody></table></div>{!visible.length && <p className="py-6 text-sm text-gray-500">No matching categories.</p>}{visible.length > PAGE_SIZE && <div className="mt-4 flex items-center justify-between text-sm"><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="rounded border px-3 py-2 disabled:opacity-40">Previous</button><span>Page {currentPage} of {totalPages}</span><button type="button" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)} className="rounded border px-3 py-2 disabled:opacity-40">Next</button></div>}</>}
    </section>
    {confirmHide && <div className="rounded-lg border border-amber-300 bg-amber-50 p-4" role="alertdialog" aria-modal="false" aria-labelledby="hide-category-title" aria-describedby="hide-category-description"><h2 id="hide-category-title" className="font-bold">Hide {confirmHide.name}?</h2><p id="hide-category-description" className="mt-1 text-sm text-gray-700">{confirmHide.parent_id === null ? 'Its subcategories will also be hidden from navigation. ' : ''}Existing products and category relationships will not be deleted. You can restore it later.</p><div className="mt-3 flex gap-3"><button type="button" disabled={busy} onClick={() => void setVisibility(confirmHide, false)} className="rounded bg-orange-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Confirm hide</button><button type="button" disabled={busy} ref={cancelHideRef} onClick={cancelHide} className="text-sm underline">Cancel</button></div></div>}
  </div>;
}
