'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import api from '@/lib/api';
import Feedback from '@/components/cars/Feedback';
import { useAction } from '@/components/cars/useAction';
import { gold, label, exact, panel, silver } from '@/components/cars/lib';

interface Order {
  id: number; status: string; price: number; amount_held: number; currency: string; expires_at: string | null; reviewed?: boolean; review?: unknown;
  vehicle: { title: string; slug: string };
}
interface Inquiry { id: number; type: string; status: string; message: string; response: string | null; preferred_at: string | null; vehicle: { title: string; slug: string } }

function MyVehicles() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const load = useCallback(async () => {
    const [o, i] = await Promise.all([api.get('/automotive/me/orders'), api.get('/automotive/me/inquiries')]);
    setOrders(o.data.data); setInquiries(i.data.data);
  }, []);
  const { error, notice, busy, act } = useAction(load);

  const step = (order: Order, action: string, confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    const note = action === 'dispute' ? window.prompt('Describe the problem') ?? '' : undefined;
    if (action === 'dispute' && !note) return;
    void act(() => api.post(`/automotive/orders/${order.id}/${action}`, note ? { note } : {}), 'Order updated');
  };
  const review = (order: Order) => {
    const rating = Number(window.prompt('Rate this seller from 1 to 5'));
    if (!rating) return;
    const comment = window.prompt('Add a comment (optional)') ?? '';
    void act(() => api.post(`/automotive/orders/${order.id}/review`, { rating, ...(comment ? { comment } : {}) }), 'Thank you for your review');
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">My vehicle orders</h1>
      <Feedback error={error} notice={notice} />
      {!orders.length && <p className={`${panel} mt-4`}>No reservations or purchases yet. <Link href="/cars" className="underline">Browse vehicles</Link></p>}
      {orders.map((o) => (
        <article key={o.id} className={`${panel} mt-4`}>
          <div className="flex flex-wrap justify-between gap-2">
            <Link href={`/cars/${o.vehicle.slug}`} className="font-bold underline">{o.vehicle.title}</Link>
            <span className="rounded bg-silver-200 px-2 py-0.5 text-sm font-semibold">{label(o.status)}</span>
          </div>
          <p className="mt-1 text-sm">Price {exact(o.price, o.currency)} · held by WMPC {exact(o.amount_held, o.currency)}</p>
          {o.status === 'RESERVED' && o.expires_at && <p className="text-xs text-slate-600">Pay the balance before {new Date(o.expires_at).toLocaleString()}, or the deposit is refunded.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {o.status === 'RESERVED' && <button className={gold} disabled={busy} onClick={() => step(o, 'pay-balance', 'Pay the remaining balance from your wallet?')}>Pay balance</button>}
            {o.status === 'HANDOVER' && <button className={gold} disabled={busy} onClick={() => step(o, 'confirm', 'Confirm only if you have inspected and received the vehicle and its documents. Continue?')}>Confirm I received the vehicle</button>}
            {['RESERVED', 'PAID'].includes(o.status) && <button className={silver} disabled={busy} onClick={() => step(o, 'cancel', 'Cancel this order and refund the held money?')}>Cancel</button>}
            {['PAID', 'HANDOVER', 'BUYER_CONFIRMED'].includes(o.status) && <button className={silver} disabled={busy} onClick={() => step(o, 'dispute', 'Open a dispute? Funds stay held until WMPC resolves it.')}>Open dispute</button>}
            {o.status === 'COMPLETED' && !o.review && <button className={gold} disabled={busy} onClick={() => review(o)}>Leave a review</button>}
          </div>
        </article>
      ))}
      <h2 className="mt-10 text-xl font-bold">Enquiries and inspections</h2>
      {!inquiries.length && <p className="mt-2 text-sm text-slate-500">Nothing yet.</p>}
      {inquiries.map((i) => (
        <article key={i.id} className={`${panel} mt-3 text-sm`}>
          <p><Link href={`/cars/${i.vehicle.slug}`} className="font-semibold underline">{i.vehicle.title}</Link> · {label(i.type)} · {label(i.status)}</p>
          {i.preferred_at && <p className="text-slate-600">Requested for {new Date(i.preferred_at).toLocaleString()}</p>}
          <p className="mt-1">{i.message}</p>
          {i.response && <p className="mt-1 text-slate-700">Seller: {i.response}</p>}
          {['OPEN', 'SCHEDULED'].includes(i.status) && <button className={`${silver} mt-2`} disabled={busy} onClick={() => act(() => api.patch(`/automotive/inquiries/${i.id}`, { status: 'CANCELLED' }), 'Cancelled')}>Cancel request</button>}
        </article>
      ))}
    </main>
  );
}

export default function Page() {
  return <ProtectedRoute><MyVehicles /></ProtectedRoute>;
}
