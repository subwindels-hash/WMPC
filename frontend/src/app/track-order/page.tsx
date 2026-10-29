'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { errorMessage, trackShipment, type TrackingView } from '@/lib/delivery';
import TrackOrder from '@/components/shipment/TrackOrder';

/**
 * Public tracking entry point.
 *
 * Accepts either a WMPC tracking number (created when the order is placed) or
 * a carrier waybill, because both are stored on the shipment. Nothing is
 * guessed: an unknown reference says so, and a delivery window is shown only
 * when the API returns one.
 */
export default function TrackOrderPage() {
  const router = useRouter();
  const isAuthenticated = useIsAuthenticated();
  const [ref, setRef] = useState('');
  const [view, setView] = useState<TrackingView | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleTrack(event: React.FormEvent) {
    event.preventDefault();
    const reference = ref.trim();
    if (!reference) return;
    setLoading(true);
    setError('');
    setView(null);
    try {
      const result = await trackShipment(reference);
      setView(result);
      router.push(`/track/${encodeURIComponent(result.trackingNumber || reference)}`);
    } catch (err) {
      setError(errorMessage(err, 'We could not find that reference'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="border-b border-[#9CA3AF] wmpc-metallic-silver text-[#1F2937]">
        <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-[#374151]">Orders</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">Track your order</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#4B5563]">
            Enter the WMPC tracking number from your confirmation — it exists from the moment an order is placed. Signed-in
            customers also get item-level tracking for every order.
          </p>
        </div>
      </section>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
        <form className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200" onSubmit={(event) => void handleTrack(event)}>
          <label htmlFor="order-ref" className="text-sm font-bold">Tracking or waybill number</label>
          <div className="mt-3 flex gap-2">
            <input
              id="order-ref"
              value={ref}
              onChange={(event) => setRef(event.target.value)}
              required
              placeholder="e.g. WMPC-TRK-8F3K2Q"
              className="min-w-0 flex-1 rounded-lg px-3 py-2.5 text-sm ring-1 ring-slate-300 focus:outline-none focus:ring-primary-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="shrink-0 rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-700 disabled:opacity-60"
            >
              {loading ? 'Checking…' : 'Track'}
            </button>
          </div>
          {error && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-700">
              {error}. Double-check the number, or{' '}
              <Link href="/contact" className="font-bold underline">contact support</Link>.
            </p>
          )}
          {view && (
            <div className="mt-4 rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-extrabold text-slate-900">{view.statusLabel}</p>
              <p className="text-xs text-slate-600">
                {view.eta.text ?? 'Delivery window confirmed at dispatch'}
                {view.provider ? ` · ${view.provider}` : ''}
              </p>
              <Link href={`/track/${encodeURIComponent(view.trackingNumber)}`} className="mt-2 inline-block text-[11px] font-bold text-primary-700 hover:underline">
                View full status history →
              </Link>
            </div>
          )}
        </form>
        {isAuthenticated && <TrackOrder />}
        <section className="grid gap-4 sm:grid-cols-3">
          {[
            ['📦', 'Processing', 'Vendor confirms, packs and books the handover'],
            ['🚚', 'In transit', 'Status events from the carrier that holds the parcel'],
            ['✅', 'Delivered', 'Confirmed by code, signature or photo before settlement'],
          ].map(([icon, title, copy]) => (
            <div key={title} className="rounded-2xl bg-white p-5 text-center shadow-sm ring-1 ring-slate-200">
              <div className="text-2xl" aria-hidden="true">{icon}</div>
              <h2 className="mt-2 text-sm font-extrabold">{title}</h2>
              <p className="mt-1 text-xs text-slate-500">{copy}</p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
