'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { exact, gold, input, panel, silver } from '@/components/cars/lib';
import { useAction } from '@/components/cars/useAction';
import Feedback from '@/components/cars/Feedback';
import { KINDS, describeFitment, type CatalogRow, type Fitment } from '@/components/mobility/lib';

interface Listing { id: number; name: string; status: string; price: number; currency: string; stock: number; is_featured: boolean; description: string | null; fitments: Fitment[]; category: { name: string } | null }
interface Category { id: number; name: string; slug: string; parent_id: number | null; is_active: boolean }
const DEPARTMENTS = ['automotive-vehicles', 'automotive-parts', 'motorcycles-bikes', 'motorcycle-parts', 'bicycles', 'bicycle-parts'];

function Mobility() {
  const superAdmin = useSelector((s: RootState) => s.auth.user?.roleName === 'SUPER_ADMIN');
  const [status, setStatus] = useState('PENDING_REVIEW');
  const [listings, setListings] = useState<Listing[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [rates, setRates] = useState<Array<{ category_id: number; rate: string }>>([]);
  const [disputes, setDisputes] = useState<Array<{ id: number; order_id: number; reason: string; status: string }>>([]);
  const load = useCallback(async () => {
    const [l, c, r] = await Promise.all([api.get('/admin/mobility/listings', { params: { status } }), api.get('/admin/mobility/catalog'), api.get('/admin/mobility/commissions')]);
    setDisputes((await api.get('/disputes')).data.data);
    setListings(l.data.data); setCatalog(c.data.data); setRates(r.data.data);
    if (superAdmin) setCategories((await api.get('/products/categories/manage')).data.data);
  }, [status, superAdmin]);
  const { error, notice, busy, act } = useAction(load);

  const departments = categories.filter((c) => c.parent_id === null && DEPARTMENTS.includes(c.slug));
  const addBrand = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    void act(() => api.post('/admin/mobility/catalog', {
      kind: data.kind, make: data.make, model: data.model,
      ...(data.yearFrom ? { yearFrom: Number(data.yearFrom) } : {}), ...(data.yearTo ? { yearTo: Number(data.yearTo) } : {}),
    }), 'Added').then((ok) => ok && form.reset());
  };
  const addSubcategory = (parentId: number) => {
    const name = window.prompt('New subcategory name');
    if (name?.trim()) void act(() => api.post('/products/categories', { name: name.trim(), parentId }), 'Subcategory added');
  };
  const rename = (c: Category) => {
    const name = window.prompt('Category name', c.name);
    if (name?.trim() && name.trim() !== c.name) void act(() => api.patch(`/products/categories/${c.id}`, { name: name.trim() }), 'Renamed');
  };
  const commission = (c: Category) => {
    const rate = window.prompt(`Commission % for ${c.name}`);
    if (rate !== null && rate !== '') void act(() => api.post('/admin/mobility/commissions', { categoryId: c.id, rate: Number(rate) }), 'Commission saved');
  };
  const toggle = (c: Category) => void act(() => api.patch(`/products/categories/${c.id}`, { isActive: !c.is_active }), c.is_active ? 'Disabled' : 'Enabled');

  return (
    <main className="space-y-6 p-4">
      <header>
        <h1 className="text-2xl font-bold">Parts and bicycles</h1>
        <p className="text-sm text-slate-600"><Link className="underline" href="/dashboard/admin/automotive">Vehicles</Link> · Refunds, returns and shipping use the platform pages: <Link className="underline" href="/dashboard/admin/refunds">Refunds</Link>, <Link className="underline" href="/returns">Returns</Link>, <Link className="underline" href="/admin/delivery">Shipping and delivery</Link>.</p>
      </header>
      <Feedback error={error} notice={notice} />

      <section>
        <h2 className="text-lg font-bold">Listings</h2>
        <label className="text-sm">Status <select className={`${input} ml-2 w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}><option value="PENDING_REVIEW">Waiting for review</option><option value="ACTIVE">Live</option><option value="REJECTED">Rejected</option></select></label>
        {listings.length === 0 && <p className="mt-2 text-sm">No listings here.</p>}
        {listings.map((p) => (
          <div key={p.id} className={`${panel} mt-2 flex flex-wrap items-center gap-2 text-sm`}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{p.name}</p>
              <p className="text-xs text-slate-600">{p.category?.name} · {exact(p.price, p.currency)} · {p.stock} in stock</p>
              <p className="text-xs">{p.description}</p>
              {p.fitments.map((f, i) => <p key={i} className="text-xs text-slate-500">{describeFitment(f)}</p>)}
            </div>
            {p.status === 'PENDING_REVIEW' && <button className={gold} disabled={busy} onClick={() => act(() => api.post(`/admin/mobility/listings/${p.id}/review`, { approve: true }), 'Approved')}>Approve</button>}
            {p.status !== 'REJECTED' && <button className={silver} disabled={busy} onClick={() => { const note = window.prompt('Reason for rejection'); if (note) void act(() => api.post(`/admin/mobility/listings/${p.id}/review`, { approve: false, note }), 'Rejected'); }}>Reject</button>}
            {p.status === 'ACTIVE' && <button className={silver} disabled={busy} onClick={() => act(() => api.post(`/admin/mobility/listings/${p.id}/feature`, { featured: !p.is_featured }))}>{p.is_featured ? 'Unfeature' : 'Feature'}</button>}
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-bold">Order disputes</h2>
        <p className="text-xs text-slate-600">All marketplace order disputes. Resolving records a decision; money is returned from Refunds.</p>
        {disputes.length === 0 && <p className="mt-2 text-sm">No disputes.</p>}
        {disputes.map((d) => (
          <div key={d.id} className={`${panel} mt-2 flex flex-wrap items-center gap-2 text-sm`}>
            <p className="flex-1">Order #{d.order_id}: {d.reason} · {d.status.replace(/_/g, ' ')}</p>
            {!['RESOLVED', 'CLOSED'].includes(d.status) && (['UNDER_REVIEW', 'RESOLVED'] as const).map((next) => (
              <button key={next} className={silver} disabled={busy} onClick={() => { const resolution = window.prompt('Note for this decision'); if (resolution) void act(() => api.put(`/disputes/${d.id}/resolve`, { status: next, resolution })); }}>{next === 'RESOLVED' ? 'Resolve' : 'Review'}</button>
            ))}
          </div>
        ))}
      </section>

      {superAdmin && (
        <section>
          <h2 className="text-lg font-bold">Categories and commission</h2>
          <p className="text-xs text-slate-600">Disabling closes listing, search and checkout for that category. A vendor-specific commission rate still overrides the category rate.</p>
          {departments.map((d) => (
            <details key={d.id} className={`${panel} mt-2`}>
              <summary className="cursor-pointer font-semibold">{d.name}{d.is_active ? '' : ' (disabled)'}</summary>
              <div className="mt-2 flex flex-wrap gap-2">
                <button className={silver} disabled={busy} onClick={() => toggle(d)}>{d.is_active ? 'Disable department' : 'Enable department'}</button>
                <button className={silver} disabled={busy} onClick={() => addSubcategory(d.id)}>Add subcategory</button>
                <button className={silver} disabled={busy} onClick={() => commission(d)}>Commission for all</button>
              </div>
              <ul className="mt-2 divide-y text-sm">
                {categories.filter((c) => c.parent_id === d.id).map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2 py-1">
                    <span className="flex-1">{c.name}{c.is_active ? '' : ' (disabled)'}{rates.find((r) => r.category_id === c.id) ? ` · ${Number(rates.find((r) => r.category_id === c.id)!.rate)}%` : ''}</span>
                    <button className="underline" disabled={busy} onClick={() => toggle(c)}>{c.is_active ? 'Disable' : 'Enable'}</button>
                    <button className="underline" disabled={busy} onClick={() => rename(c)}>Rename</button>
                    <button className="underline" disabled={busy} onClick={() => commission(c)}>Commission</button>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      )}

      <section>
        <h2 className="text-lg font-bold">Brands and compatibility database</h2>
        <p className="text-xs text-slate-600">Leave model empty to add a brand. Disabling a brand blocks new or edited listings that use it.</p>
        {superAdmin && (
          <form onSubmit={addBrand} className={`${panel} mt-2 grid gap-2 sm:grid-cols-6`}>
            <select name="kind" aria-label="Type" className={input}>{KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            <input name="make" aria-label="Brand" placeholder="Brand" required className={input} />
            <input name="model" aria-label="Model" placeholder="Model (optional)" className={input} />
            <input name="yearFrom" aria-label="From year" placeholder="From year" type="number" className={input} />
            <input name="yearTo" aria-label="To year" placeholder="To year" type="number" className={input} />
            <button className={gold} disabled={busy}>Add</button>
          </form>
        )}
        <ul className="mt-2 divide-y text-sm">
          {catalog.map((c) => (
            <li key={c.id} className="flex gap-2 py-1">
              <span className="flex-1">{KINDS.find(([v]) => v === c.kind)?.[1]} · {c.make} {c.model}{c.year_from ? ` (${c.year_from}–${c.year_to ?? ''})` : ''}{c.is_active ? '' : ' (disabled)'}</span>
              {superAdmin && <button className="underline" disabled={busy} onClick={() => act(() => api.patch(`/admin/mobility/catalog/${c.id}`, { isActive: !c.is_active }))}>{c.is_active ? 'Disable' : 'Enable'}</button>}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

export default function AdminMobilityPage() {
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><Mobility /></DashboardLayout></ProtectedRoute>;
}
