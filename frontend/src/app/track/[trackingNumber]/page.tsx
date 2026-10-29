'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatDate } from '@/lib/constants';
import { errorMessage, trackShipment, type TrackingView } from '@/lib/delivery';

/**
 * Public tracking page — /track/<tracking-number>
 *
 * The tracking number is the credential, exactly as the API treats it, so this
 * page is reachable without an account and never exposes the recipient's
 * street, phone or name.
 *
 * Honesty rules enforced here:
 *  - The timeline is the VERIFIED status history supplied by the API; nothing
 *    is interpolated locally and no step is marked done before it happened.
 *  - A map is drawn only when the API returns a fresh courier coordinate. When
 *    it returns null we say so instead of showing a guessed location.
 *  - An ETA appears only when the API has one; otherwise we say the window is
 *    confirmed at dispatch.
 */
export default function TrackShipmentPage() {
  const params = useParams<{ trackingNumber: string }>();
  const trackingNumber = decodeURIComponent(
    Array.isArray(params?.trackingNumber) ? params.trackingNumber[0] : (params?.trackingNumber ?? ''),
  );
  const [view, setView] = useState<TrackingView | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!trackingNumber) return;
    setStatus('loading');
    try {
      const result = await trackShipment(trackingNumber);
      setView(result);
      setStatus('ready');
    } catch (error) {
      const text = errorMessage(error, 'We could not load this tracking number');
      const code = (error as { response?: { status?: number } })?.response?.status;
      setMessage(text);
      setStatus(code === 404 ? 'missing' : 'error');
    }
  }, [trackingNumber]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <section className="border-b border-[#9CA3AF] wmpc-metallic-silver text-[#1F2937]">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-[#374151]">Delivery tracking</p>
          <h1 className="mt-2 break-all text-2xl font-black sm:text-3xl">{trackingNumber || 'Tracking'}</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[#4B5563]">
            Verified delivery events only. Statuses come from WMPC or the carrier that physically handled the parcel.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        {status === 'loading' && (
          <div className="rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
            Checking with the delivery network…
          </div>
        )}

        {status === 'missing' && (
          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-base font-extrabold text-slate-900">No shipment found for this tracking number</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Check the number from your order confirmation email. Tracking numbers are created the moment an order is
              placed, so a brand-new order can take a minute to appear.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/track-order" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white">Try another number</Link>
              <Link href="/contact" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-800">Contact support</Link>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-base font-extrabold text-slate-900">Tracking is temporarily unavailable</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-4 rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white"
            >
              Try again
            </button>
          </div>
        )}

        {status === 'ready' && view && (
          <>
            <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Current status</p>
                  <h2 className="mt-1 text-xl font-black text-slate-900">{view.statusLabel}</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {view.provider ? `Carrier: ${view.provider}` : 'Handled by WMPC fulfilment'}
                    {view.serviceLevel ? ` · ${view.serviceLevel.toLowerCase()}` : ''}
                    {view.orderNumber ? ` · Order ${view.orderNumber}` : ''}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider ring-1 ${
                    view.delivered
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                      : 'bg-slate-100 text-slate-700 ring-slate-300'
                  }`}
                >
                  {view.delivered ? 'Delivered' : 'In progress'}
                </span>
              </div>

              <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Delivery window</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900">
                    {view.eta.text ?? 'Confirmed at dispatch'}
                  </dd>
                  {view.eta.isEstimate && <dd className="text-[10px] text-amber-700">Estimate, not a guarantee</dd>}
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Created</dt>
                  <dd className="mt-1 text-sm text-slate-800">{view.createdAt ? formatDate(view.createdAt) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Method</dt>
                  <dd className="mt-1 text-sm text-slate-800">{view.method ? view.method.replace(/_/g, ' ').toLowerCase() : '—'}</dd>
                </div>
              </dl>
            </section>

            {view.pickup && (
              <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h2 className="text-base font-extrabold text-slate-900">Collection point</h2>
                <p className="mt-1 text-sm font-semibold text-slate-800">{view.pickup.name}</p>
                <p className="text-xs text-slate-600">
                  {view.pickup.address}, {view.pickup.city}, {view.pickup.state}
                </p>
                {view.pickup.phone && <p className="text-xs text-slate-600">Phone: {view.pickup.phone}</p>}
                {view.pickup.collectionDeadlineAt && (
                  <p className="mt-2 text-xs font-bold text-slate-800">
                    Collect by {formatDate(view.pickup.collectionDeadlineAt)}
                  </p>
                )}
                <p className="mt-2 text-[11px] leading-5 text-slate-500">{view.pickup.instructions}</p>
                <p className="mt-2 text-[11px] leading-5 text-slate-500">
                  Bring the collection code sent to you and a matching ID. We never display the code on this page.
                </p>
              </section>
            )}

            <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h2 className="text-base font-extrabold text-slate-900">Status history</h2>
              <ol className="mt-4 space-y-4">
                {view.timeline.map((step) => (
                  <li key={`${step.status}-${step.at ?? 'pending'}`} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                        step.isBranch ? 'bg-rose-500' : step.reached ? 'bg-emerald-500' : step.current ? 'bg-amber-500 ring-4 ring-amber-100' : 'bg-slate-300'
                      }`}
                    />
                    <div>
                      <p className={`text-sm ${step.current ? 'font-extrabold text-slate-900' : step.reached ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>
                        {step.label}
                      </p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">
                        {step.at ? formatDate(step.at) : step.reached ? 'Recorded' : 'Not yet'}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h2 className="text-base font-extrabold text-slate-900">Courier location</h2>
              {view.map ? (
                <div className="mt-2 text-sm text-slate-700">
                  <p>
                    Reported at {view.map.label ? `${view.map.label} · ` : ''}
                    {view.map.latitude.toFixed(4)}, {view.map.longitude.toFixed(4)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Last courier update {formatDate(view.map.recordedAt)}. Positions are only shown while fresh.
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  No reliable live position is available for this parcel. Rather than show an approximate pin, we show the
                  verified status history above.
                </p>
              )}
            </section>

            {view.proofOfDelivery && (
              <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                <h2 className="text-base font-extrabold text-slate-900">Delivery confirmation</h2>
                <p className="mt-1 text-sm text-slate-700">
                  Confirmed by {view.proofOfDelivery.method.replace(/_/g, ' ').toLowerCase()}
                  {view.proofOfDelivery.verifiedAt ? ` on ${formatDate(view.proofOfDelivery.verifiedAt)}` : ''}.
                </p>
              </section>
            )}

            <section className="rounded-2xl bg-slate-100 p-5 text-xs leading-6 text-slate-700 ring-1 ring-slate-200">
              <p className="font-bold text-slate-900">{view.support.message}</p>
              <Link href={view.support.contactPath} className="mt-2 inline-block font-bold text-primary-700 hover:underline">
                Get help with this delivery →
              </Link>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
