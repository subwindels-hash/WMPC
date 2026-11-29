'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import api, { getAccessToken } from '@/lib/api';

interface ReturnRequest {
  id: number;
  order_id: number;
  type?: string;
  status: string;
  reason?: string;
  return_label_url?: string | null;
  tracking_number?: string | null;
  audit_history?: Array<{ action: string; actor?: string }>;
}

interface OrderSummaryRow {
  id: number;
  order_number: string;
  status: string;
  total_amount: string | number;
  currency?: string;
  items?: Array<{ id: number; product_id: number; product_name: string; quantity: number }>;
}

/**
 * Customer returns workspace: create a return request with real order & item
 * selection, pre-populated when arriving from `/orders` via `?orderId=...`.
 */
export default function ReturnManager({
  returns = [] as ReturnRequest[],
  onTransition,
  onCreated,
}: {
  returns?: ReturnRequest[];
  onTransition?: (id: number, to: string) => void;
  onCreated?: () => void;
}) {
  const [orderInput, setOrderInput] = useState('');
  const [returnType, setReturnType] = useState<'RETURN' | 'EXCHANGE' | 'REFUND'>('RETURN');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [orders, setOrders] = useState<OrderSummaryRow[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderSummaryRow | null>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<Record<number, number>>({});

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const qOrderId = new URLSearchParams(window.location.search).get('orderId');
      if (qOrderId && /^\d+$/.test(qOrderId.trim())) {
        setOrderInput(qOrderId.trim());
      }
    }
    if (!getAccessToken()) return;
    api
      .get('/orders', { params: { limit: 50 } })
      .then((res) => {
        const raw = res.data?.data;
        const list = Array.isArray(raw) ? raw : raw?.items ?? [];
        setOrders(list);
      })
      .catch(() => setOrders([]));
  }, []);

  // Resolve order details & line items whenever orderInput matches a known ID or order_number
  useEffect(() => {
    const trimmed = orderInput.trim();
    if (!trimmed || !getAccessToken()) {
      setSelectedOrder(null);
      setSelectedItemIds({});
      return;
    }
    const matched = orders.find(
      (o) => String(o.id) === trimmed || o.order_number?.toLowerCase() === trimmed.toLowerCase(),
    );
    const numericId = matched ? matched.id : /^\d+$/.test(trimmed) ? Number(trimmed) : null;
    if (!numericId) {
      setSelectedOrder(null);
      return;
    }
    let cancelled = false;
    api
      .get(`/orders/${numericId}`)
      .then((res) => {
        if (cancelled) return;
        const detail = res.data?.data as OrderSummaryRow | undefined;
        if (detail) {
          setSelectedOrder(detail);
          const defaults: Record<number, number> = {};
          for (const item of detail.items ?? []) {
            defaults[item.product_id] = item.quantity;
          }
          setSelectedItemIds(defaults);
        }
      })
      .catch(() => {
        if (!cancelled) setSelectedOrder(null);
      });
    return () => {
      cancelled = true;
    };
  }, [orderInput, orders]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = orderInput.trim();
    const matched = orders.find(
      (o) => String(o.id) === trimmed || o.order_number?.toLowerCase() === trimmed.toLowerCase(),
    );
    const resolvedOrderId = selectedOrder?.id ?? matched?.id ?? (/^\d+$/.test(trimmed) ? Number(trimmed) : NaN);
    if (!Number.isInteger(resolvedOrderId) || resolvedOrderId <= 0) {
      toast.error('Please enter or select a valid order');
      return;
    }

    const itemsPayload =
      selectedOrder?.items && selectedOrder.items.length > 0
        ? selectedOrder.items
            .filter((it) => (selectedItemIds[it.product_id] ?? 0) > 0)
            .map((it) => ({
              productId: it.product_id,
              orderItemId: it.id,
              quantity: selectedItemIds[it.product_id] ?? it.quantity,
              reason,
            }))
        : [{ productId: 1, quantity: 1 }];

    if (itemsPayload.length === 0) {
      toast.error('Select at least one item from the order to return');
      return;
    }

    setBusy(true);
    try {
      await api.post('/returns', {
        orderId: resolvedOrderId,
        type: returnType,
        reason,
        items: itemsPayload,
      });
      toast.success('Return request created — we will notify you with the next steps.');
      setOrderInput('');
      setReason('');
      setSelectedOrder(null);
      setSelectedItemIds({});
      onCreated?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not create the return request');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Start a return or exchange</h2>
        <p className="mt-1 text-xs text-slate-500">
          Choose an eligible order or enter its reference, pick the items to return, and describe the issue.
        </p>

        {orders.length > 0 && (
          <div className="mt-3">
            <label className="text-xs font-semibold text-slate-700">
              Quick-select from your recent orders
              <select
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-primary-500"
                value={selectedOrder ? String(selectedOrder.id) : ''}
                onChange={(e) => {
                  if (e.target.value) setOrderInput(e.target.value);
                }}
              >
                <option value="">Select an order…</option>
                {orders.map((o) => (
                  <option key={o.id} value={String(o.id)}>
                    {o.order_number} — {o.status} ({o.currency || 'NGN'} {Number(o.total_amount).toLocaleString()})
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <form onSubmit={create} className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_160px_2fr_auto]">
            <label className="text-xs font-semibold text-slate-700">
              Order ID or reference
              <input
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-500"
                placeholder="e.g. 1024 or ORD-..."
                value={orderInput}
                onChange={(event) => setOrderInput(event.target.value)}
                required
              />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Request type
              <select
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-primary-500"
                value={returnType}
                onChange={(e) => setReturnType(e.target.value as 'RETURN' | 'EXCHANGE' | 'REFUND')}
              >
                <option value="RETURN">Return &amp; Refund</option>
                <option value="EXCHANGE">Exchange Item</option>
                <option value="REFUND">Refund Only</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Reason
              <input
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-500"
                placeholder="Damaged, wrong item, not as described…"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
              />
            </label>
            <div className="flex items-end">
              <Button type="submit" isLoading={busy}>Request return</Button>
            </div>
          </div>

          {selectedOrder?.items && selectedOrder.items.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-bold text-slate-800">
                Items in Order {selectedOrder.order_number} — select items to include:
              </p>
              <div className="mt-2 divide-y divide-slate-200">
                {selectedOrder.items.map((item) => {
                  const checked = (selectedItemIds[item.product_id] ?? 0) > 0;
                  return (
                    <label
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-2 text-xs text-slate-700 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-900">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedItemIds((prev) => ({
                              ...prev,
                              [item.product_id]: e.target.checked ? item.quantity : 0,
                            }))
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        {item.product_name}
                      </span>
                      <span className="text-slate-500">Qty: {item.quantity}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Your return requests</h2>
        {returns.length === 0 ? (
          <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            You have no return requests. When you open one, its status and tracking will appear here.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {returns.map((request) => (
              <article key={request.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Order #{request.order_id}
                      {request.type ? ` · ${request.type}` : ''}
                    </h3>
                    <p className="text-[11px] text-slate-500">{request.reason || 'Return request'}</p>
                  </div>
                  <span className="rounded-full bg-primary-100 px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-primary-800">
                    {request.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {['APPROVED', 'RECEIVED', 'INSPECTED', 'REFUNDED', 'REJECTED'].map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => onTransition?.(request.id, status)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 transition hover:border-primary-300 hover:text-primary-700"
                    >
                      Mark {status.toLowerCase()}
                    </button>
                  ))}
                </div>
                <dl className="mt-3 grid gap-1 text-[10px] text-slate-500 sm:grid-cols-2">
                  <div><dt className="inline font-bold text-slate-600">Return label: </dt><dd className="inline">{request.return_label_url || 'Issued after approval'}</dd></div>
                  <div><dt className="inline font-bold text-slate-600">Tracking: </dt><dd className="inline">{request.tracking_number || 'Not assigned yet'}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
