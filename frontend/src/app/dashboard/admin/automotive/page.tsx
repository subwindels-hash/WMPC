'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import Feedback from '@/components/cars/Feedback';
import { useAction } from '@/components/cars/useAction';
import { gold, input, label, exact, panel, silver } from '@/components/cars/lib';

interface Overview {
  analytics: { listings: Record<string, number>; orders: Record<string, number>; completedValue: number; commissionEarned: number; views: number; pendingSellers: number };
  sellers: Array<{ id: number; display_name: string; seller_type: string; status: string; city: string; country: string; phone: string; registration_number: string | null }>;
  vehicles: Array<{ id: number; slug: string; title: string; price: number; currency: string; status: string; featured: boolean; seller: { display_name: string; status: string } }>;
  documents: Array<{ id: string; seller_id: number; doc_type: string; file_name: string }>;
  reports: Array<{ id: number; vehicle_id: number; reason: string }>;
  reviews: Array<{ id: number; rating: number; comment: string | null; hidden: boolean }>;
  events: Array<{ id: number; entity_type: string; entity_id: number; action: string; actor_id: number | null; created_at: string }>;
}
interface Order { id: number; status: string; price: number; amount_held: number; currency: string; buyer_id: number; seller_user_id: number; vehicle: { title: string } }
interface Config { [key: string]: boolean | number | string | null }

const TOGGLES: Array<[string, string]> = [['marketplace_enabled', 'Cars & Vehicles category'], ['inspections_enabled', 'Inspection bookings'], ['financing_enabled', 'Financing information'], ['auctions_enabled', 'Vehicle auctions section']];
const NUMBERS: Array<[string, string]> = [['commission_bps', 'Commission (basis points, 250 = 2.5%)'], ['listing_fee', 'Listing fee (NGN)'], ['deposit_bps', 'Reservation deposit (basis points)'], ['reservation_hours', 'Reservation length (hours)']];

function ControlCentre() {
  const superAdmin = useSelector((s: RootState) => s.auth.user?.roleName === 'SUPER_ADMIN');
  const [data, setData] = useState<Overview | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const load = useCallback(async () => {
    const [o, list, c] = await Promise.all([api.get('/admin/automotive/overview'), api.get('/admin/automotive/orders'), api.get('/admin/automotive/config')]);
    setData(o.data.data); setOrders(list.data.data); setConfig(c.data.data);
  }, []);
  const { error, notice, busy, act } = useAction(load);
  if (!data || !config) return <p className="p-6">{error || 'Loading…'}</p>;

  const post = (url: string, body: object) => void act(() => api.post(url, body), 'Done');
  const withNote = (url: string, body: object, prompt: string) => { const note = window.prompt(prompt); if (note) post(url, { ...body, note }); };
  const download = (id: string, name: string) => void act(async () => {
    const res = await api.get(`/automotive/documents/${id}/download`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    URL.revokeObjectURL(url);
  }, 'Downloaded (access recorded)');
  const a = data.analytics;

  return (
    <div className="space-y-8">
      <div><h1 className="text-2xl font-bold">Automotive control centre</h1>
        <a className="text-sm font-semibold underline" href="/dashboard/admin/automotive/mobility">Parts, accessories and bicycles</a><Feedback error={error} notice={notice} /></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Live listings', a.listings.APPROVED ?? 0], ['Awaiting review', a.listings.PENDING_REVIEW ?? 0], ['Sellers awaiting verification', a.pendingSellers], ['Listing views', a.views], ['Open orders', (a.orders.RESERVED ?? 0) + (a.orders.PAID ?? 0) + (a.orders.HANDOVER ?? 0) + (a.orders.BUYER_CONFIRMED ?? 0)], ['Disputes', a.orders.DISPUTED ?? 0], ['Completed value', exact(a.completedValue)], ['Commission earned', exact(a.commissionEarned)]].map(([k, v]) => (
          <div key={String(k)} className={panel}><p className="text-xs text-slate-500">{k}</p><p className="text-xl font-bold">{v}</p></div>
        ))}
      </div>

      <section className={panel}>
        <h2 className="text-lg font-bold">Settings, commissions and fees</h2>
        {!superAdmin && <p className="text-sm text-slate-600">Only a Super Admin can change these.</p>}
        <form className="mt-2 grid gap-3 sm:grid-cols-2" key={String(config.updated_at)} onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void act(() => api.patch('/admin/automotive/config', {
            ...Object.fromEntries(TOGGLES.map(([k]) => [k, form.get(k) === 'on'])),
            ...Object.fromEntries(NUMBERS.map(([k]) => [k, Number(form.get(k))])),
          }), 'Settings saved');
        }}>
          {TOGGLES.map(([k, t]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" name={k} defaultChecked={Boolean(config[k])} disabled={!superAdmin} /> {t}</label>)}
          {NUMBERS.map(([k, t]) => <label key={k} className="text-xs font-semibold">{t}<input name={k} type="number" min={0} step={k === 'listing_fee' ? '0.01' : '1'} className={input} defaultValue={Number(config[k])} disabled={!superAdmin} /></label>)}
          {superAdmin && <div className="sm:col-span-2"><button className={gold} disabled={busy}>Save settings</button></div>}
        </form>
      </section>

      <section>
        <h2 className="text-lg font-bold">Seller and dealership verification</h2>
        {data.sellers.map((s) => (
          <div key={s.id} className={`${panel} mt-2 flex flex-wrap items-center gap-2 text-sm`}>
            <p className="min-w-0 flex-1"><strong>#{s.id} {s.display_name}</strong> · {label(s.seller_type)} · {s.city}, {s.country} · {s.phone}{s.registration_number ? ` · Reg ${s.registration_number}` : ''} · <strong>{label(s.status)}</strong></p>
            {s.status !== 'VERIFIED' && <button className={gold} disabled={busy} onClick={() => post(`/admin/automotive/sellers/${s.id}/review`, { status: 'VERIFIED' })}>Verify</button>}
            {s.status === 'PENDING' && <button className={silver} disabled={busy} onClick={() => withNote(`/admin/automotive/sellers/${s.id}/review`, { status: 'REJECTED' }, 'Reason for rejection')}>Reject</button>}
            {s.status === 'VERIFIED' && <button className={silver} disabled={busy} onClick={() => withNote(`/admin/automotive/sellers/${s.id}/review`, { status: 'REVOKED' }, 'Reason for revoking. All live listings will be suspended.')}>Revoke</button>}
          </div>
        ))}
        {data.documents.length > 0 && <h3 className="mt-4 font-semibold">Documents to review</h3>}
        {data.documents.map((d) => (
          <div key={d.id} className={`${panel} mt-2 flex flex-wrap items-center gap-2 text-sm`}>
            <p className="flex-1">Seller #{d.seller_id} · {label(d.doc_type)} · {d.file_name}</p>
            <button className={silver} onClick={() => download(d.id, d.file_name)}>Download</button>
            <button className={gold} disabled={busy} onClick={() => post(`/admin/automotive/documents/${d.id}/review`, { status: 'APPROVED' })}>Approve</button>
            <button className={silver} disabled={busy} onClick={() => post(`/admin/automotive/documents/${d.id}/review`, { status: 'REJECTED' })}>Reject</button>
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-bold">Listings and featured placement</h2>
        {data.vehicles.map((v) => (
          <div key={v.id} className={`${panel} mt-2 flex flex-wrap items-center gap-2 text-sm`}>
            <p className="min-w-0 flex-1"><Link href={`/cars/${v.slug}`} className="font-semibold underline">{v.title}</Link> · {exact(v.price, v.currency)} · {v.seller.display_name} · <strong>{label(v.status)}</strong>{v.featured ? ' · Featured' : ''}</p>
            {v.status !== 'APPROVED' && <button className={gold} disabled={busy} onClick={() => post(`/admin/automotive/vehicles/${v.id}/moderate`, { action: 'approve' })}>Approve</button>}
            {v.status === 'PENDING_REVIEW' && <button className={silver} disabled={busy} onClick={() => withNote(`/admin/automotive/vehicles/${v.id}/moderate`, { action: 'reject' }, 'Reason for rejection')}>Reject</button>}
            {v.status === 'APPROVED' && <>
              <button className={silver} disabled={busy} onClick={() => post(`/admin/automotive/vehicles/${v.id}/moderate`, { action: v.featured ? 'unfeature' : 'feature' })}>{v.featured ? 'Unfeature' : 'Feature'}</button>
              <button className={silver} disabled={busy} onClick={() => withNote(`/admin/automotive/vehicles/${v.id}/moderate`, { action: 'suspend' }, 'Reason for suspension')}>Suspend</button>
            </>}
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-bold">Reservations, orders, disputes and releases</h2>
        <p className="text-sm text-slate-600">Releasing pays the seller’s wallet less commission. Check the handover documents first. Seller withdrawals then go through the existing <Link href="/dashboard/super-admin/security" className="underline">Security &amp; Payouts</Link> review.</p>
        {!orders.length && <p className="text-sm text-slate-500">No orders yet.</p>}
        {orders.map((o) => (
          <div key={o.id} className={`${panel} mt-2 flex flex-wrap items-center gap-2 text-sm`}>
            <p className="flex-1">#{o.id} {o.vehicle.title} · {exact(o.price, o.currency)} · held {exact(o.amount_held, o.currency)} · buyer #{o.buyer_id} → seller #{o.seller_user_id} · <strong>{label(o.status)}</strong></p>
            {superAdmin && ['BUYER_CONFIRMED', 'DISPUTED'].includes(o.status) && <button className={gold} disabled={busy} onClick={() => withNote(`/admin/automotive/orders/${o.id}/resolve`, { decision: 'release' }, 'Release funds to the seller. Record what you checked:')}>Release to seller</button>}
            {superAdmin && ['RESERVED', 'PAID', 'HANDOVER', 'BUYER_CONFIRMED', 'DISPUTED'].includes(o.status) && <button className={silver} disabled={busy} onClick={() => withNote(`/admin/automotive/orders/${o.id}/resolve`, { decision: 'refund' }, 'Refund the buyer. Record the reason:')}>Refund buyer</button>}
          </div>
        ))}
      </section>

      <section>
        <h2 className="text-lg font-bold">Reports and review moderation</h2>
        {data.reports.map((r) => <div key={r.id} className={`${panel} mt-2 flex gap-2 text-sm`}><p className="flex-1">Vehicle #{r.vehicle_id}: {r.reason}</p><button className={silver} disabled={busy} onClick={() => post(`/admin/automotive/reports/${r.id}/resolve`, {})}>Resolve</button></div>)}
        {data.reviews.map((r) => <div key={r.id} className={`${panel} mt-2 flex gap-2 text-sm`}><p className="flex-1">{r.rating}/5 · {r.comment}{r.hidden ? ' · Hidden' : ''}</p><button className={silver} disabled={busy} onClick={() => post(`/admin/automotive/reviews/${r.id}/moderate`, { hidden: !r.hidden })}>{r.hidden ? 'Restore' : 'Hide'}</button></div>)}
        {!data.reports.length && !data.reviews.length && <p className="text-sm text-slate-500">Nothing to moderate.</p>}
      </section>

      <section className={panel}>
        <h2 className="text-lg font-bold">Audit trail</h2>
        <div className="max-h-80 overflow-auto text-xs">
          {data.events.map((e) => <p key={e.id} className="border-b border-silver-200 py-1">{new Date(e.created_at).toLocaleString()} · {label(e.entity_type.toUpperCase())} #{e.entity_id} · {e.action} · {e.actor_id ? `user #${e.actor_id}` : 'system'}</p>)}
        </div>
      </section>
    </div>
  );
}

export default function Page() {
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><ControlCentre /></DashboardLayout></ProtectedRoute>;
}
