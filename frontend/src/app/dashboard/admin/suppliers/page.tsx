'use client';

import { useCallback, useState } from 'react';
import api from '@/lib/api';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { exact, gold, input, panel, silver } from '@/components/cars/lib';
import { useAction } from '@/components/cars/useAction';
import Feedback from '@/components/cars/Feedback';
import { countryName, label, saveDocument, type Profile, type SupplierDoc, type Terms } from '@/components/suppliers/lib';

interface Detail { profile: Profile; documents: SupplierDoc[]; missing: string[]; allowed: string[]; history: Array<{ action_type: string; created_at: string; metadata: { reason?: string } | null }> }
interface Pending { id: number; name: string; description: string | null; price: string; wholesale_price: string | null; min_order_qty: number; currency: string; stock: number; country_of_origin: string | null; images: unknown; supplier: { business_name: string; status: string; country: string }; terms: Terms | null }

const STATUSES = ['PENDING_VERIFICATION', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'SUSPENDED', 'RESTRICTED'];
const images = (value: unknown): string[] => {
  const list = Array.isArray(value) ? value : (value as { images?: unknown[] } | null)?.images ?? [];
  return list.map((i) => (typeof i === 'string' ? i : (i as { url?: string })?.url ?? '')).filter(Boolean).slice(0, 4);
};

function Suppliers() {
  const [status, setStatus] = useState('PENDING_VERIFICATION');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [items, setItems] = useState<Profile[]>([]);
  const [total, setTotal] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const load = useCallback(async () => {
    const [list, listings] = await Promise.all([
      api.get('/admin/suppliers', { params: { ...(status ? { status } : {}), ...(search ? { search } : {}) } }),
      api.get('/admin/suppliers/listings/pending'),
    ]);
    setItems(list.data.data.items); setTotal(list.data.data.total); setPending(listings.data.data);
    setDetail(selected ? (await api.get(`/admin/suppliers/${selected}`)).data.data : null);
  }, [status, search, selected]);
  const { error, notice, busy, act } = useAction(load);

  const decide = (next: string) => {
    const needsReason = ['REJECTED', 'SUSPENDED', 'RESTRICTED'].includes(next);
    const reason = needsReason ? window.prompt('Reason shown to the supplier') : undefined;
    if (needsReason && !reason?.trim()) return;
    void act(() => api.post(`/admin/suppliers/${selected}/status`, { status: next, ...(reason ? { reason } : {}) }), `Supplier is now ${label(next).toLowerCase()}`);
  };
  const reviewListing = (id: number, approve: boolean) => {
    const note = approve ? undefined : window.prompt('Reason for rejection');
    if (!approve && !note?.trim()) return;
    void act(() => api.post(`/admin/suppliers/listings/${id}/review`, { approve, ...(note ? { note } : {}) }), approve ? 'Listing approved' : 'Listing rejected');
  };

  return (
    <main className="space-y-6 p-4">
      <header><h1 className="text-2xl font-bold">Supplier control centre</h1><p className="text-sm text-slate-600">Verify businesses and approve their listings. Every decision is recorded.</p></header>
      <Feedback error={error} notice={notice} />

      <section>
        <div className="flex flex-wrap gap-2">
          <label className="text-sm">Status <select className={`${input} w-auto`} value={status} onChange={(e) => { setStatus(e.target.value); setSelected(null); }}><option value="">All</option>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
          <label className="text-sm">Search <input className={`${input} w-auto`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Business name" /></label>
          <span className="self-center text-sm text-slate-600">{total} found</span>
        </div>
        {items.map((s) => (
          <button key={s.id} onClick={() => setSelected(s.id)} aria-pressed={selected === s.id} className={`${panel} mt-2 block w-full text-left text-sm ${selected === s.id ? 'border-[#c9a227]' : ''}`}>
            <span className="font-semibold">{s.business_name}</span> · {label(s.supplier_type)} · {countryName(s.country)} · {label(s.status)}{s.status === 'PENDING_VERIFICATION' && !s.submitted_at ? ' (not submitted)' : ''}
          </button>
        ))}
      </section>

      {detail && (
        <section className={`${panel} space-y-2 text-sm`} aria-label="Supplier detail">
          <h2 className="text-lg font-bold">{detail.profile.business_name}</h2>
          <dl className="grid gap-1 sm:grid-cols-2">
            {([['Registration', detail.profile.registration_number], ['Tax ID', detail.profile.tax_id], ['Address', detail.profile.address], ['Website', detail.profile.website],
              ['Email', detail.profile.business_email], ['Phone', detail.profile.business_phone], ['Representative', [detail.profile.representative_name, detail.profile.representative_title].filter(Boolean).join(', ')],
              ['Manufactures', detail.profile.manufacturing_categories.join(', ')], ['Product categories', detail.profile.product_categories.join(', ')], ['Capabilities', detail.profile.capabilities],
              ['Export experience', detail.profile.export_experience], ['Shipping', detail.profile.shipping_capabilities], ['Payment methods', detail.profile.payment_methods.join(', ')]] as Array<[string, string | null]>)
              .filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="inline font-medium">{k}: </dt><dd className="inline">{v}</dd></div>)}
          </dl>
          <h3 className="font-semibold">Documents</h3>
          {detail.documents.length === 0 && <p>None uploaded.</p>}
          {detail.documents.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-2">
              <span>{label(d.doc_type)} · <button className="underline" onClick={() => act(() => saveDocument(`/admin/suppliers/documents/${d.id}/download`, d.file_name), 'Downloaded')}>{d.file_name}</button> · {label(d.status)}</span>
              {d.status !== 'APPROVED' && <button className="underline" disabled={busy} onClick={() => act(() => api.post(`/admin/suppliers/documents/${d.id}/review`, { status: 'APPROVED' }), 'Document approved')}>Approve</button>}
              {d.status !== 'REJECTED' && <button className="underline" disabled={busy} onClick={() => act(() => api.post(`/admin/suppliers/documents/${d.id}/review`, { status: 'REJECTED' }), 'Document rejected')}>Reject</button>}
            </div>
          ))}
          {detail.missing.length > 0 && <p className="text-amber-800">Missing: {detail.missing.map(label).join(', ')}</p>}
          <div className="flex flex-wrap gap-2">{detail.allowed.map((next) => <button key={next} className={next === 'VERIFIED' ? gold : silver} disabled={busy} onClick={() => decide(next)}>Mark {label(next).toLowerCase()}</button>)}</div>
          <h3 className="font-semibold">History</h3>
          <ul className="text-xs text-slate-600">{detail.history.map((h, i) => <li key={i}>{new Date(h.created_at).toLocaleString()} · {label(h.action_type.replace(/^supplier_/, ''))}{h.metadata?.reason ? ` · ${h.metadata.reason}` : ''}</li>)}</ul>
        </section>
      )}

      <section>
        <h2 className="text-lg font-bold">Listings waiting for approval</h2>
        {pending.length === 0 && <p className="text-sm">Nothing to review.</p>}
        {pending.map((p) => (
          <div key={p.id} className={`${panel} mt-2 space-y-1 text-sm`}>
            <p className="font-semibold">{p.name} · {p.supplier.business_name} ({countryName(p.supplier.country)}, {label(p.supplier.status).toLowerCase()})</p>
            <p>{exact(p.price, p.currency)}{p.wholesale_price && ` · wholesale ${exact(p.wholesale_price, p.currency)}`} · minimum {p.min_order_qty} · {p.stock} in stock{p.country_of_origin && ` · made in ${p.country_of_origin}`}</p>
            <div className="flex gap-2">{images(p.images).map((src) => <img key={src} src={src} alt="" className="h-16 w-16 rounded object-cover" />)}</div>
            <p className="text-xs">{p.description}</p>
            {p.terms ? <p className="text-xs">Lead {p.terms.lead_time_days} d · dispatch {p.terms.dispatch_days} d · ships to {p.terms.ship_to.join(', ') || 'any country'}{p.terms.certifications.length > 0 && ` · ${p.terms.certifications.join(', ')}`} · Returns: {p.terms.return_terms}</p>
              : <p className="text-xs text-amber-800">Waiting for the supplier’s trade terms.</p>}
            <div className="flex gap-2">
              <button className={gold} disabled={busy || !p.terms || p.supplier.status !== 'VERIFIED'} onClick={() => reviewListing(p.id, true)}>Approve</button>
              <button className={silver} disabled={busy} onClick={() => reviewListing(p.id, false)}>Reject</button>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}

export default function AdminSuppliersPage() {
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><Suppliers /></DashboardLayout></ProtectedRoute>;
}
