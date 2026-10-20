'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import api from '@/lib/api';
import { Shipment } from '@/types/session3.types';
import OrderTracking from '@/components/shipment/OrderTracking';
import TrackOrder from '@/components/shipment/TrackOrder';

export default function TrackOrderPage() {
  const isAuthenticated = useIsAuthenticated();
  const [ref, setRef] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [shipment, setShipment] = useState<Shipment | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setShipment(null);
    if (!ref.trim()) return;
    try {
      const res = await api.get(`/shipments/track/${encodeURIComponent(ref.trim())}`);
      if (res.data?.data?.id) {
        setShipment(res.data.data as Shipment);
      }
    } catch {
      // Fallback to status notice below
    }
  };

  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="border-b border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_52%,#A8B0BA_100%)] text-[#1F2937]">
        <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-[#374151]">Orders</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">Track your order</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#4B5563]">Enter the order reference from your confirmation email. Signed-in customers get live, item-level tracking for every order.</p>
        </div>
      </section>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <form className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200" onSubmit={(e) => void handleTrack(e)}>
          <label htmlFor="order-ref" className="text-sm font-bold">Order reference</label>
          <div className="mt-3 flex gap-2">
            <input id="order-ref" value={ref} onChange={(e) => setRef(e.target.value)} required placeholder="e.g. WMPC-2026-001234"
              className="min-w-0 flex-1 rounded-lg px-3 py-2.5 text-sm ring-1 ring-slate-300 focus:outline-none focus:ring-primary-500" />
            <button type="submit" className="shrink-0 rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700">Track</button>
          </div>
          {shipment && (
            <div className="mt-4">
              <OrderTracking shipment={shipment} />
            </div>
          )}
          {submitted && !shipment && (
            <div className="mt-4 rounded-lg border border-[#A8B0BA] bg-[#E5E7EB] p-4 text-sm text-[#1F2937]">
              {isAuthenticated ? (
                <>We&apos;re locating <strong>{ref}</strong>. View live status in <Link href="/orders" className="font-bold underline">My Orders</Link>.</>
              ) : (
                <>To protect buyer privacy, live tracking for <strong>{ref}</strong> is shown after sign-in. <Link href="/login" className="font-bold underline">Sign in</Link> to see real-time status.</>
              )}
            </div>
          )}
        </form>
        {isAuthenticated && <TrackOrder />}
        <section className="grid gap-4 sm:grid-cols-3">
          {[['📦', 'Processing', 'Vendor confirms & packs'], ['🚚', 'In transit', 'Tracked, insured delivery'], ['✅', 'Delivered', 'Confirm & release payment']].map(([i, t, d]) => (
            <div key={t} className="rounded-2xl bg-white p-5 text-center shadow-sm ring-1 ring-slate-200"><div className="text-2xl">{i}</div><h2 className="mt-2 text-sm font-extrabold">{t}</h2><p className="mt-1 text-xs text-slate-500">{d}</p></div>
          ))}
        </section>
      </div>
    </main>
  );
}

