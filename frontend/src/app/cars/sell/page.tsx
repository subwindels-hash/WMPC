'use client';

import Link from 'next/link';
import { useCallback, useState, type FormEvent } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import api from '@/lib/api';
import Feedback from '@/components/cars/Feedback';
import ListingForm from '@/components/cars/ListingForm';
import { useAction } from '@/components/cars/useAction';
import { COUNTRIES, gold, input, label, exact, panel, silver, type Vehicle } from '@/components/cars/lib';

interface SellerProfile { status: string; review_note: string | null; [key: string]: unknown }
interface Mine extends Vehicle { status: string; view_count: number; review_note: string | null; _count: { inquiries: number; orders: number } }
interface Order { id: number; status: string; price: number; commission: number; currency: string; vehicle: { title: string }; completed_at: string | null }
interface Inquiry { id: number; type: string; status: string; message: string; response: string | null; preferred_at: string | null; vehicle: { title: string } }
interface Doc { id: string; doc_type: string; file_name: string; status: string }

const PROFILE: Array<[string, string, boolean]> = [['display_name', 'Seller or dealership name', true], ['phone', 'Phone', true], ['state', 'State', false], ['city', 'City', true], ['address', 'Address', false], ['registration_number', 'Business registration number (dealerships)', false], ['about', 'About', false]];
const DOC_TYPES = ['IDENTITY', 'BUSINESS_REGISTRATION', 'OWNERSHIP', 'CUSTOMS', 'REGISTRATION', 'INSPECTION_REPORT', 'SERVICE_HISTORY'];

function ProfileForm({ seller, save, busy }: { seller: SellerProfile | null; save: (body: Record<string, string>) => void; busy: boolean }) {
  const [form, setForm] = useState<Record<string, string>>(() => ({
    seller_type: String(seller?.seller_type ?? 'INDIVIDUAL'), country: String(seller?.country ?? 'NG'),
    ...Object.fromEntries(PROFILE.map(([k]) => [k, String(seller?.[k] ?? '')])),
  }));
  const set = (key: string, value: string) => setForm({ ...form, [key]: value });
  return (
    <form className={`${panel} mt-3 grid gap-3 sm:grid-cols-2`} onSubmit={(e: FormEvent) => { e.preventDefault(); save(form); }}>
      <label className="text-xs font-semibold">Seller type<select className={input} value={form.seller_type} onChange={(e) => set('seller_type', e.target.value)}><option value="INDIVIDUAL">Individual</option><option value="DEALERSHIP">Dealership</option></select></label>
      <label className="text-xs font-semibold">Country<select className={input} value={form.country} onChange={(e) => set('country', e.target.value)}>{COUNTRIES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
      {PROFILE.map(([key, title, required]) => <label key={key} className="text-xs font-semibold">{title}<input required={required} className={input} value={form[key]} onChange={(e) => set(key, e.target.value)} /></label>)}
      <p className="text-xs text-slate-600 sm:col-span-2">Changing your name, type, phone, country or registration number sends your profile back for verification.</p>
      <div className="sm:col-span-2"><button className={gold} disabled={busy}>{seller ? 'Update profile' : 'Apply to sell'}</button></div>
    </form>
  );
}

function SellerDashboard() {
  const [seller, setSeller] = useState<SellerProfile | null>(null);
  const [ready, setReady] = useState(false);
  const [vehicles, setVehicles] = useState<Mine[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [editing, setEditing] = useState<Mine | 'new' | null>(null);
  const [docType, setDocType] = useState(DOC_TYPES[0]);

  const load = useCallback(async () => {
    const [s, v, o, i, d] = await Promise.all(['/automotive/seller', '/automotive/seller/vehicles', '/automotive/seller/orders', '/automotive/seller/inquiries', '/automotive/documents'].map((url) => api.get(url)));
    setSeller(s.data.data); setVehicles(v.data.data); setOrders(o.data.data); setInquiries(i.data.data); setDocs(d.data.data); setReady(true);
  }, []);
  const { error, notice, busy, act } = useAction(load);
  if (!ready) return <main className="p-10 text-center">{error || 'Loading…'}</main>;

  const verified = seller?.status === 'VERIFIED';
  const sales = orders.filter((o) => o.status === 'COMPLETED');
  const total = (pick: (o: Order) => number) => sales.reduce((sum, o) => sum + Number(pick(o)), 0);
  const reply = (i: Inquiry, status: string) => {
    const response = window.prompt('Your reply', i.response ?? '') ?? '';
    if (status === 'ANSWERED' && !response) return;
    void act(() => api.patch(`/automotive/inquiries/${i.id}`, { status, ...(response ? { response } : {}) }), 'Reply sent');
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-2xl font-bold">Seller automotive dashboard</h1>
      <Feedback error={error} notice={notice} />
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Verification', seller ? label(seller.status) : 'Not applied'], ['Listings', vehicles.length], ['Completed sales', exact(total((o) => o.price))], ['Commission paid', exact(total((o) => o.commission))]].map(([k, v]) => (
          <div key={String(k)} className={panel}><p className="text-xs text-slate-500">{k}</p><p className="text-lg font-bold">{v}</p></div>
        ))}
      </div>
      <p className="mt-2 text-sm">Sale proceeds arrive in your <Link href="/wallet" className="underline">WMPC wallet</Link> after review. Withdraw them through the usual wallet payout process.</p>
      {seller?.review_note && <p className="mt-2 rounded bg-silver-100 p-2 text-sm">Reviewer note: {seller.review_note}</p>}

      <details className="mt-6" open={!seller}>
        <summary className="cursor-pointer text-lg font-bold">{seller?.seller_type === 'DEALERSHIP' ? 'Dealership profile' : 'Seller profile'}</summary>
        <ProfileForm key={String(seller?.updated_at ?? 'new')} seller={seller} busy={busy} save={(body) => void act(() => api.put('/automotive/seller', body), 'Profile saved')} />
        {seller && (
          <div className={`${panel} mt-3`}>
            <h3 className="font-semibold">Private verification documents</h3>
            <p className="text-xs text-slate-600">PDF, JPEG or PNG up to 8 MB. Visible only to you and WMPC reviewers.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <select aria-label="Document type" className={`${input} !w-auto`} value={docType} onChange={(e) => setDocType(e.target.value)}>{DOC_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select>
              <input type="file" aria-label="Upload document" accept="application/pdf,image/jpeg,image/png" disabled={busy} onChange={(e) => {
                const file = e.target.files?.[0]; e.target.value = '';
                if (file) void act(() => api.post('/automotive/documents', file, { params: { docType, fileName: file.name }, headers: { 'Content-Type': file.type } }), 'Document uploaded');
              }} />
            </div>
            {docs.map((d) => <p key={d.id} className="mt-1 text-sm">{label(d.doc_type)} · {d.file_name} · <strong>{label(d.status)}</strong></p>)}
          </div>
        )}
      </details>

      <section className="mt-8">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Inventory</h2><button className={gold} disabled={!verified} onClick={() => setEditing('new')}>Add vehicle</button></div>
        {!verified && <p className="text-sm text-slate-600">You can add vehicles once WMPC has verified your seller profile.</p>}
        {editing && <ListingForm key={editing === 'new' ? 'new' : editing.id} vehicle={editing === 'new' ? null : editing} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); void act(async () => undefined, 'Listing saved. Submit drafts for review when ready.'); }} />}
        {vehicles.map((v) => (
          <article key={v.id} className={`${panel} mt-3 flex flex-wrap items-center gap-3`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {v.images[0] && <img src={v.images[0].url} alt="" className="h-16 w-24 rounded object-cover" />}
            <div className="min-w-0 flex-1">
              <Link href={`/cars/${v.slug}`} className="font-semibold underline">{v.title}</Link>
              <p className="text-sm">{exact(v.price, v.currency)} · {label(v.status)} · {label(v.availability)}</p>
              <p className="text-xs text-slate-500">{v.view_count} views · {v._count.inquiries} enquiries · {v._count.orders} orders{v.review_note ? ` · ${v.review_note}` : ''}</p>
            </div>
            {v.availability === 'AVAILABLE' && verified && (
              <div className="flex flex-wrap gap-2">
                {v.status !== 'SUSPENDED' && <button className={silver} onClick={() => setEditing(v)}>Edit / price</button>}
                {['DRAFT', 'REJECTED', 'ARCHIVED'].includes(v.status) && <button className={gold} disabled={busy} onClick={() => act(() => api.post(`/automotive/seller/vehicles/${v.id}/submit`), 'Submitted for review')}>Submit for review</button>}
                {v.status === 'APPROVED' && <button className={silver} disabled={busy} onClick={() => window.confirm('Mark as sold outside WMPC?') && act(() => api.post(`/automotive/seller/vehicles/${v.id}/mark-sold`), 'Marked sold')}>Mark sold</button>}
                {!['SUSPENDED', 'ARCHIVED'].includes(v.status) && <button className={silver} disabled={busy} onClick={() => act(() => api.post(`/automotive/seller/vehicles/${v.id}/archive`), 'Archived')}>Archive</button>}
              </div>
            )}
          </article>
        ))}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-bold">Reservations, deliveries and sales history</h2>
        {!orders.length && <p className="text-sm text-slate-500">No orders yet.</p>}
        {orders.map((o) => (
          <article key={o.id} className={`${panel} mt-3 text-sm`}>
            <p className="font-semibold">{o.vehicle.title} · {label(o.status)}</p>
            <p>{exact(o.price, o.currency)}{o.status === 'COMPLETED' ? ` · commission ${exact(o.commission, o.currency)}` : ''}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {o.status === 'PAID' && <button className={gold} disabled={busy} onClick={() => window.confirm('Confirm you have delivered the vehicle and its documents to the buyer?') && act(() => api.post(`/automotive/orders/${o.id}/handover`, {}), 'Handover recorded')}>Record delivery / handover</button>}
              {['RESERVED', 'PAID'].includes(o.status) && <button className={silver} disabled={busy} onClick={() => window.confirm('Cancel and refund the buyer?') && act(() => api.post(`/automotive/orders/${o.id}/cancel`, {}), 'Cancelled and refunded')}>Cancel order</button>}
              {['PAID', 'HANDOVER', 'BUYER_CONFIRMED'].includes(o.status) && <button className={silver} disabled={busy} onClick={() => { const note = window.prompt('Describe the problem'); if (note) void act(() => api.post(`/automotive/orders/${o.id}/dispute`, { note }), 'Dispute opened'); }}>Open dispute</button>}
            </div>
          </article>
        ))}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-bold">Enquiries and inspections</h2>
        {!inquiries.length && <p className="text-sm text-slate-500">No enquiries yet.</p>}
        {inquiries.map((i) => (
          <article key={i.id} className={`${panel} mt-3 text-sm`}>
            <p className="font-semibold">{i.vehicle.title} · {label(i.type)} · {label(i.status)}</p>
            {i.preferred_at && <p>Requested for {new Date(i.preferred_at).toLocaleString()}</p>}
            <p>{i.message}</p>{i.response && <p className="text-slate-600">You: {i.response}</p>}
            {!['COMPLETED', 'CANCELLED'].includes(i.status) && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button className={silver} disabled={busy} onClick={() => reply(i, 'ANSWERED')}>Reply</button>
                {i.type === 'INSPECTION' && <><button className={gold} disabled={busy} onClick={() => reply(i, 'SCHEDULED')}>Schedule</button><button className={silver} disabled={busy} onClick={() => reply(i, 'COMPLETED')}>Mark completed</button></>}
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}

export default function Page() {
  return <ProtectedRoute><SellerDashboard /></ProtectedRoute>;
}
