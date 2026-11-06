'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { formatNaira } from '@/lib/constants';
import {
  acceptFulfilment,
  dispatchFulfilment,
  errorMessage,
  listVendorFulfilments,
  markFulfilmentPrepared,
  markFulfilmentReady,
  methodLabel,
  rejectFulfilment,
  shipmentLabel,
  vendorPerformance,
  type VendorFulfilment,
  type VendorPerformance,
} from '@/lib/delivery';

/**
 * Vendor → Orders & Delivery.
 *
 * Every action here is a real workflow step on a fulfilment group the vendor
 * OWNS: the API refuses another vendor's group, refuses dispatch without a
 * handover reference, and refuses to mark anything delivered — only the
 * customer's code, a signature or a courier event can close a delivery.
 */
const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'PENDING_ACCEPTANCE', label: 'Awaiting acceptance' },
  { value: 'ACCEPTED', label: 'Preparing' },
  { value: 'READY_FOR_DISPATCH', label: 'Ready' },
  { value: 'DISPATCHED', label: 'In transit' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'EXCEPTION', label: 'Exceptions' },
];

export default function VendorDeliveryPage() {
  const [rows, setRows] = useState<VendorFulfilment[]>([]);
  const [performance, setPerformance] = useState<VendorPerformance | null>(null);
  const [status, setStatus] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [dispatchFor, setDispatchFor] = useState<number | null>(null);
  const [dispatchForm, setDispatchForm] = useState({ trackingNumber: '', carrierName: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [list, stats] = await Promise.all([
        listVendorFulfilments({ status: status || undefined, overdueOnly }),
        vendorPerformance().catch(() => null),
      ]);
      setRows(list.items);
      setPerformance(stats);
    } catch (err) {
      setError(errorMessage(err, 'Could not load your deliveries'));
    } finally {
      setLoading(false);
    }
  }, [status, overdueOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    return rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.status] = (acc[row.status] ?? 0) + 1;
      return acc;
    }, {});
  }, [rows]);

  async function run(groupId: number, action: () => Promise<unknown>, success: string) {
    setBusy(groupId);
    setNotice('');
    try {
      await action();
      setNotice(success);
      await load();
    } catch (err) {
      setError(errorMessage(err, 'That action could not be completed'));
    } finally {
      setBusy(null);
    }
  }

  const canDispatch = (row: VendorFulfilment) =>
    ['ACCEPTED', 'PREPARING', 'READY_FOR_DISPATCH'].includes(row.status);

  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">Vendor workspace</p>
              <h1 className="text-2xl font-black text-slate-900">Orders &amp; Delivery</h1>
              <p className="mt-1 text-sm text-slate-600">
                Accept orders, get them packed, book the handover and watch the delivery status your customers see.
              </p>
            </div>
            <div className="flex gap-2">
              <Link href="/vendor/fulfillment" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800">
                Warehouse &amp; stock
              </Link>
              <button type="button" onClick={() => void load()} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">
                Refresh
              </button>
            </div>
          </header>

          {performance && (
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['On-time dispatch', performance.onTimeRate == null ? 'No data yet' : `${Math.round(performance.onTimeRate * 100)}%`],
                ['Delivered', `${performance.delivered} of ${performance.totalShipments}`],
                ['Open exceptions', String(performance.exceptionsOpen)],
                ['Shipping cost (charged)', formatNaira(Number(performance.shippingCost ?? 0))],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
                  <p className="mt-1 text-lg font-black text-slate-900">{value}</p>
                </div>
              ))}
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatus(tab.value)}
                aria-pressed={status === tab.value}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 ${
                  status === tab.value ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-300'
                }`}
              >
                {tab.label}
                {counts[tab.value] ? ` · ${counts[tab.value]}` : ''}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-[11px] font-bold text-slate-700">
              <input type="checkbox" checked={overdueOnly} onChange={(event) => setOverdueOnly(event.target.checked)} />
              Only overdue
            </label>
          </div>

          {notice && <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800 ring-1 ring-emerald-200">{notice}</p>}
          {error && <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700 ring-1 ring-rose-200">{error}</p>}

          {loading ? (
            <p className="text-sm text-slate-500">Loading your orders…</p>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-bold text-slate-900">Nothing to fulfil here</p>
              <p className="mt-1 text-xs text-slate-500">
                Paid orders appear the moment they are placed. Filters above decide what you see.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => {
                const shipment = row.shipments?.[0];
                const overdue = row.overdue === true;
                return (
                  <article key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-black text-slate-900">
                          {row.order_number ?? `Order #${row.order_id}`} · {methodLabel(row.method)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Group {row.group_ref} · Delivery charged {formatNaira(Number(row.shipping_fee ?? 0))}
                          {shipment?.tracking_number ? ` · Tracking ${shipment.tracking_number}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase tracking-wider ${
                          overdue ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {row.status.replace(/_/g, ' ').toLowerCase()}
                          {overdue ? ' · overdue' : ''}
                        </span>
                        {row.dispatch_deadline_at && (
                          <p className="mt-1 text-[10px] text-slate-500">
                            Dispatch by {new Date(row.dispatch_deadline_at).toLocaleString(undefined)}
                          </p>
                        )}
                      </div>
                    </div>

                    {row.items && row.items.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                        {row.items.map((item, index) => (
                          <li key={`${row.id}-${index}`} className="rounded bg-slate-100 px-2 py-1">
                            {item.product_name ?? 'Item'} × {item.quantity}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      {row.status === 'PENDING_ACCEPTANCE' && (
                        <>
                          <button
                            type="button"
                            disabled={busy === row.id}
                            onClick={() => void run(row.id, () => acceptFulfilment(row.id), 'Order accepted — pack it before the dispatch deadline.')}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-60"
                          >
                            Accept order
                          </button>
                          <button
                            type="button"
                            disabled={busy === row.id}
                            onClick={() => {
                              const reason = window.prompt('Why can you not fulfil this order? (shared with the customer)');
                              if (reason && reason.trim().length >= 5) {
                                void run(row.id, () => rejectFulfilment(row.id, reason.trim()), 'Order rejected — the customer is notified.');
                              }
                            }}
                            className="rounded-lg border border-rose-300 px-3 py-1.5 text-[11px] font-bold text-rose-700 disabled:opacity-60"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {row.status === 'ACCEPTED' && (
                        <button
                          type="button"
                          disabled={busy === row.id}
                          onClick={() => void run(row.id, () => markFulfilmentPrepared(row.id), 'Marked as packed.')}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-60"
                        >
                          Mark packed
                        </button>
                      )}
                      {row.status === 'PREPARING' && (
                        <button
                          type="button"
                          disabled={busy === row.id}
                          onClick={() => void run(row.id, () => markFulfilmentReady(row.id), 'Ready for dispatch / courier pickup.')}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-60"
                        >
                          Ready for dispatch
                        </button>
                      )}
                      {canDispatch(row) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDispatchFor(row.id);
                            setDispatchForm({ trackingNumber: shipment?.tracking_number ?? '', carrierName: '' });
                          }}
                          className="rounded-lg bg-primary-700 px-3 py-1.5 text-[11px] font-bold text-white"
                        >
                          Record handover
                        </button>
                      )}
                      {shipment && (
                        <button
                          type="button"
                          onClick={() => {
                            void shipmentLabel(shipment.id)
                              .then((label) => {
                                if (label.labelUrl) window.open(label.labelUrl, '_blank', 'noopener');
                                else setNotice('This shipment has no carrier label — print the packing slip and hand the parcel over with the recorded tracking reference.');
                              })
                              .catch((err) => setError(errorMessage(err, 'Label unavailable')));
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-800"
                        >
                          Label / waybill
                        </button>
                      )}
                      {shipment?.tracking_number && (
                        <Link
                          href={`/track/${encodeURIComponent(shipment.tracking_number)}`}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-800"
                        >
                          Customer tracking
                        </Link>
                      )}
                    </div>

                    {dispatchFor === row.id && (
                      <form
                        className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_auto]"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void run(
                            row.id,
                            () => dispatchFulfilment(row.id, {
                              trackingNumber: dispatchForm.trackingNumber.trim(),
                              carrierName: dispatchForm.carrierName.trim() || null,
                            }),
                            'Handover recorded — the customer can now track this parcel.',
                          ).then(() => setDispatchFor(null));
                        }}
                      >
                        <label className="text-[11px] font-bold text-slate-700">
                          Carrier / waybill reference
                          <input
                            required
                            value={dispatchForm.trackingNumber}
                            onChange={(event) => setDispatchForm({ ...dispatchForm, trackingNumber: event.target.value })}
                            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-xs font-normal"
                            placeholder="Required — printed on the courier receipt"
                          />
                        </label>
                        <label className="text-[11px] font-bold text-slate-700">
                          Carrier name (optional)
                          <input
                            value={dispatchForm.carrierName}
                            onChange={(event) => setDispatchForm({ ...dispatchForm, carrierName: event.target.value })}
                            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-xs font-normal"
                          />
                        </label>
                        <div className="flex items-end gap-2">
                          <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white">
                            Save handover
                          </button>
                          <button type="button" onClick={() => setDispatchFor(null)} className="text-[11px] font-bold text-slate-600">
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <p className="rounded-xl bg-slate-100 p-4 text-[11px] leading-5 text-slate-600">
            Vendors cannot mark an order delivered. Delivery is confirmed by the customer&apos;s verification code, a
            signature/photo captured at handover, or a verified carrier event — settlement follows that confirmation, not a
            vendor status change.
          </p>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
